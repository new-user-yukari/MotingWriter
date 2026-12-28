import { validDiscussion, type Discussion } from "./fanClub";
import type { Book, Chapter } from "../library/shelf";
import { count } from "../editor/counts";
import { TownError } from "../market/contracts";
import { draw, dayMs } from "../market/worldV2";
import { genres, marketSlot, readerMarket } from "./readerMarket";
import { manuscript, type Manuscript } from "../storage/manuscripts";

// Version 1 stores a reading profile, never text, editor JSON, notes or drafts.
export type ChapterFacts = {
  id: string;
  title: string;
  words: number;
  paragraphs: number;
  speech: number;
  ending: "question" | "pause" | "other";
  signature: number;
};
export type Episode = ChapterFacts & {
  at: number;
  paid: boolean;
  through: number;
  discussion?: Discussion;
};
export type Serial = {
  version: 1;
  book: string;
  title: string;
  pen: string;
  genre: number;
  episodes: Episode[];
};
export type SerialRequest =
  | {
      type: "post";
      book: string;
      chapter: string;
      signature: number;
      genre: number;
      pen: string;
      paid: boolean;
    }
  | { type: "submit"; book: string };
export type SerialSource = (id: string) => Book | undefined;
export const pulse = dayMs / 4,
  pulses = 5;
const bookKey = (id: string) =>
  typeof id === "string" && /^book(-[a-f0-9-]{36})?$/.test(id);
const label = (v: string, max: number) =>
  typeof v === "string" &&
  !!v.trim() &&
  v === v.trim() &&
  v.length <= max &&
  !/[\u0000-\u001f\u007f]/.test(v);
const clean = (s: string, alt: string) =>
  s
    ?.replace(/[\s\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, 150)
    .trim() || alt;
const time = (v: number) =>
  Number.isSafeInteger(v) && Math.abs(v) <= 8.64e15 - 9 * dayMs;
export function chapterFacts(ch: Chapter): ChapterFacts {
  const text = ch.text.trim(),
    words = count(text),
    title = clean(ch.title, "未命名章节");
  const speech = (text.match(/[“「『"][^”」』"\n]+[”」』"]/g) ?? []).reduce(
    (n, s) => n + count(s),
    0,
  );
  const end = text.replace(/[”」』"’）】]+$/, "");
  return {
    id: ch.id ?? "",
    title,
    words,
    paragraphs: text.split(/\n+/).filter((x) => x.trim()).length,
    speech: words ? Math.round((speech * 100) / words) : 0,
    ending: /[?？]$/.test(end)
      ? "question"
      : /(?:…|—|\.{3})$/.test(end)
        ? "pause"
        : "other",
    signature: draw("serial/text/v1/" + text, words),
  };
}
export function postChapter(
  previous: Serial | undefined,
  req: Extract<SerialRequest, { type: "post" }>,
  at: number,
  read?: SerialSource,
): Serial {
  if (
    !time(at) ||
    !bookKey(req.book) ||
    !label(req.chapter, 200) ||
    typeof req.paid !== "boolean" ||
    !Number.isInteger(req.genre) ||
    !genres[req.genre] ||
    !label(req.pen, 20)
  )
    throw new TownError("请核对作品、题材、笔名和章节。");
  if (!previous && req.paid)
    throw new TownError("首章免费，下一章起可选择订阅。");
  if (
    previous &&
    (previous.book !== req.book ||
      previous.genre !== req.genre ||
      previous.pen !== req.pen)
  )
    throw new TownError("连载信息已更新，请重新选择。");
  if (previous && lastReading(previous) > at)
    throw new TownError("当前时间早于最近的连载记录。");
  const book = read?.(req.book);
  if (
    !book ||
    book.id !== req.book ||
    book.broken ||
    !Array.isArray(book.chapters)
  )
    throw new TownError("找不到本账号中已保存的作品。");
  const matches = book.chapters.filter((x) => x.id === req.chapter);
  if (matches.length !== 1 || typeof matches[0].text !== "string")
    throw new TownError("章节已失效，请保存作品后重试。");
  const facts = chapterFacts(matches[0]);
  if (!facts.words) throw new TownError("请先写入章节正文。");
  if (facts.signature !== req.signature)
    throw new TownError("正文已变化，请核对后重新发布。");
  if (
    previous?.episodes.some(
      (e) => e.id === facts.id || e.signature === facts.signature,
    )
  )
    throw new TownError("本章或相同正文已发布，不能重复发布。");
  const series = previous ?? {
    version: 1 as const,
    book: req.book,
    title: clean(book.title, "未命名作品"),
    pen: req.pen,
    genre: req.genre,
    episodes: [],
  };
  return {
    ...series,
    episodes: [
      ...series.episodes,
      { ...facts, at, paid: req.paid, through: 1 },
    ],
  };
}
export function lastReading(s: Serial) {
  return s.episodes.reduce(
    (latest, e) => Math.max(latest, e.at + (e.through - 1) * pulse),
    -Infinity,
  );
}
export function nextReading(series?: Serial[]) {
  let at = Infinity;
  for (const s of series ?? [])
    for (const e of s.episodes)
      if (e.through < pulses) at = Math.min(at, e.at + e.through * pulse);
  return at;
}
export const serialRevision = (series?: Serial[]) =>
  series?.reduce(
    (n, s) => s.episodes.reduce((sum, e) => sum + e.through, n),
    0,
  ) ?? 0;
export const serialTitleId = (book: string) => "own-" + book;
export const validPen = (s: string) => label(s, 20);

// New chapters draw returning readers from the following built by that time.
// Each of the five streams is chronological, including simultaneous postings.
const phaseWeights = [40, 24, 16, 12, 8];
export function serialReport(
  s: Serial,
  cutoff = Infinity,
  limit = s.episodes.length,
) {
  const chapters = s.episodes.slice(0, limit).filter((e) => e.at <= cutoff);
  const rows = chapters.map((e) => ({
    episode: e,
    readers: 0,
    returning: 0,
    finished: 0,
    added: 0,
    paid: 0,
    score: 0,
    base: 0,
    heat: 0,
    groups: [0, 0, 0, 0],
  }));
  const cursor = phaseWeights.map(() => 0);
  let followers = 0,
    readers = 0,
    paid = 0,
    finished = 0,
    points = 0,
    words = 0;
  for (;;) {
    let at = Infinity,
      phase = -1;
    for (let k = 0; k < pulses; k++) {
      const e = chapters[cursor[k]];
      if (e && k < e.through && e.at + k * pulse <= at) {
        at = e.at + k * pulse;
        phase = k;
      }
    }
    if (phase < 0 || at > cutoff) break;
    const i = cursor[phase]++,
      row = rows[i],
      e = row.episode,
      market = readerMarket(marketSlot(at))[s.genre];
    const roll = (name: string, n: number) =>
      draw(`serial/read/v1/${s.genre}/${e.signature}/${name}`, phase) % n;
    const span = i ? (e.at - chapters[i - 1].at) / dayMs : 0;
    if (phase === 0) {
      row.base = followers;
      row.heat = market.heat;
      words += e.words;
    }
    const completion = Math.max(
      38,
      88 -
        Math.floor(Math.max(0, e.words - 3500) / 250) -
        (e.words / e.paragraphs > 250 ? 12 : 0) +
        roll("completion", 11) -
        5,
    );
    const hook = e.ending === "question" ? 6 : e.ending === "pause" ? 4 : 0;
    const weight = phaseWeights[phase] / 100;
    const sample = Math.min(1, 0.15 + e.words / 1000);
    const visitors = Math.round(
      (((36 + roll("reach", 40)) * sample * market.heat) / 100) *
        weight *
        (e.paid ? 0.36 : 1),
    );
    const retention = Math.max(0.25, 0.82 - Math.max(0, span - 2) * 0.045);
    const returning = Math.floor(
      row.base * weight * retention * (e.paid ? 0.68 : 1),
    );
    const current = visitors + returning;
    const completed = Math.round((current * completion) / 100);
    const gain = Math.min(
      visitors,
      Math.round(
        (visitors * (completion + hook) * (0.23 + roll("follow", 13) / 100)) /
          100,
      ),
    );
    const rating = Math.max(
      30,
      Math.min(
        98,
        Math.round(completion * 0.42) +
          25 +
          Math.min(12, Math.floor(e.words / 160)) +
          hook +
          roll("rating", 15) -
          7,
      ),
    );
    let assigned = 0,
      acc = 0;
    market.readers.forEach((r, g) => {
      acc += r;
      const n = Math.round((acc * current) / market.total);
      row.groups[g] += n - assigned;
      assigned = n;
    });
    row.readers += current;
    row.returning += returning;
    row.finished += completed;
    row.added += gain;
    row.score += current * rating;
    followers += gain;
    readers += current;
    finished += completed;
    points += current * rating;
    if (e.paid) {
      paid += current;
      row.paid += current;
    }
  }
  const rating = readers ? Math.round(points / readers) : 0;
  return {
    rows,
    followers,
    readers,
    finished,
    paid,
    words,
    rating,
    income: Math.floor(paid / 10),
  };
}
export type SerialRow = ReturnType<typeof serialReport>["rows"][number];
// A local signal, independent of any model response.
export function nudges(row: SerialRow) {
  return Math.min(
    row.finished,
    Math.round(
      (row.added + row.returning) *
        (row.episode.ending === "question" ? 0.32 : 0.19),
    ),
  );
}
export function settleSerials(list: Serial[], at: number) {
  let income = 0;
  const series = list.map((s) => {
    if (nextReading([s]) > at) return s;
    const episodes = s.episodes.map((e) => ({
      ...e,
      through: Math.max(
        e.through,
        Math.min(pulses, 1 + Math.floor((at - e.at) / pulse)),
      ),
    }));
    const next = { ...s, episodes };
    income += serialReport(next).income - serialReport(s).income;
    return next;
  });
  return { series, income };
}
export function validSerials(series: Serial[] | undefined, earned: number) {
  if (series === undefined) return earned === 0;
  if (!Array.isArray(series)) return false;
  let income = 0;
  const books = new Set<string>();
  for (const s of series) {
    if (
      s?.version !== 1 ||
      !bookKey(s.book) ||
      books.has(s.book) ||
      !label(s.title, 150) ||
      !validPen(s.pen) ||
      !Number.isInteger(s.genre) ||
      !genres[s.genre] ||
      !Array.isArray(s.episodes) ||
      !s.episodes.length
    )
      return false;
    books.add(s.book);
    const ids = new Set<string>(),
      signatures = new Set<number>();
    let last = -Infinity,
      seen = -Infinity,
      next = Infinity;
    for (const e of s.episodes) {
      if (
        (e.discussion !== undefined && !validDiscussion(e.discussion)) ||
        !label(e.id, 200) ||
        !label(e.title, 150) ||
        ids.has(e.id) ||
        !time(e.at) ||
        e.at < last ||
        !Number.isInteger(e.through) ||
        e.through < 1 ||
        e.through > pulses ||
        typeof e.paid !== "boolean" ||
        (!ids.size && e.paid) ||
        !Number.isSafeInteger(e.words) ||
        e.words < 1 ||
        !Number.isSafeInteger(e.paragraphs) ||
        e.paragraphs < 1 ||
        e.paragraphs > e.words ||
        !Number.isInteger(e.speech) ||
        e.speech < 0 ||
        e.speech > 100 ||
        !["question", "pause", "other"].includes(e.ending) ||
        !Number.isInteger(e.signature) ||
        e.signature < 0 ||
        e.signature > 0xffffffff ||
        signatures.has(e.signature)
      )
        return false;
      ids.add(e.id);
      signatures.add(e.signature);
      last = e.at;
      seen = Math.max(seen, e.at + (e.through - 1) * pulse);
      if (e.through < pulses) next = Math.min(next, e.at + e.through * pulse);
    }
    if (seen >= next) return false;
    income += serialReport(s).income;
  }
  return income === earned;
}

export type Original = {
  book: string;
  title: string;
  pen: string;
  genre: number;
  count: number;
  words: number;
  followers: number;
  rating: number;
};
export function originalOf(
  s: Serial,
  at: number,
  limit = s.episodes.length,
): Original {
  const r = serialReport(s, at, limit);
  return {
    book: s.book,
    title: s.title,
    pen: s.pen,
    genre: s.genre,
    count: r.rows.length,
    words: r.words,
    followers: r.followers,
    rating: r.rating,
  };
}
export function validOriginal(o: Original, at: number, series?: Serial[]) {
  const s = series?.find((x) => x.book === o?.book);
  if (
    !s ||
    !Number.isInteger(o.count) ||
    o.count < 1 ||
    o.count > s.episodes.length ||
    s.episodes[o.count - 1].at > at ||
    (s.episodes[o.count]?.at ?? Infinity) < at
  )
    return false;
  const expected = originalOf(s, at, o.count);
  return (Object.keys(expected) as (keyof Original)[]).every(
    (k) => o[k] === expected[k],
  );
}
export function titleManuscript(book: {
  id: string;
  original?: Original;
}): Manuscript {
  const o = book.original;
  if (!o) return manuscript(book.id);
  const fame = Math.min(95, 15 + Math.round(Math.sqrt(o.followers) * 6)),
    rating = Math.max(35, o.rating),
    category = genres[o.genre];
  return {
    id: book.id,
    title: o.title,
    category,
    genre: o.genre,
    rights: false,
    tier: o.followers >= 120 ? 2 : o.followers >= 30 ? 1 : 0,
    length: Math.max(1, Math.ceil(o.words / 10000)),
    rating,
    fee: 0,
    specialty: category,
    author: {
      name: o.pen,
      craft: rating,
      idea: rating,
      steady: 75,
      trait: "连载",
      fame,
      specialty: o.genre,
    },
    intro: `本社原创连载 · ${o.count} 章 · ${o.words} 字`,
    note: "",
  };
}
