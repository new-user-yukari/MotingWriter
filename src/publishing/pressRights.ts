import { TownError } from "../market/contracts";
import { dayMs, draw } from "../market/worldV2";
import { houses } from "./readerMarket";
import { titleManuscript } from "./serials";
import { postingDay } from "../storage/manuscripts";
import type { Title, sales } from "./press";

// These contracts are separate from the original publishing rights. All
// valuations use sales posted by the relevant timestamp, never lifetime sales.
export const rightsKinds = ["audio", "translation"] as const;
export type LicenseKind = (typeof rightsKinds)[number];
export const formats = ["film", "series"] as const;
export type Format = (typeof formats)[number];
export const formatsText = { film: "电影", series: "剧集" };
export const licenseText = { audio: "有声书", translation: "海外译本" };
export const entryFee = 6;
const week = 7 * dayMs;
export const ceremony = (at: number) =>
  (Math.floor((at - 4 * dayMs) / week) + 1) * week + 4 * dayMs;
const buyers = {
  audio: ["拾音剧场", "鹿鸣听书", "枕边电台", "山谷有声"],
  translation: ["群岛图书", "渡海文库", "千帆译社", "深蓝国际"],
  film: ["映山影业", "逐光电影", "白昼制片厂", "长镜影业"],
  series: ["云台剧场", "夜航视界", "七月传媒", "青橘影视"],
};
export type RightsRequest = { type: "rights"; id: string; day: number } & (
  | { action: "license"; kind: LicenseKind }
  | { action: "adapt"; format: Format; mode: "license" | "joint" }
  | { action: "enter" }
);
type Sale = ReturnType<typeof sales>;
type License = { at: number; fee: number };
type Project = {
  at: number;
  format: Format;
  mode: "license" | "joint";
  fee: number;
  investment: number;
  result?: { gross: number; score: number; share: number };
};
type Entry = {
  at: number;
  result?: { rank: number; score: number; prize: number };
};
export type Rights = {
  version: 1;
  audio?: License;
  translation?: License;
  screen?: Project;
  award?: Entry;
};
export const rightsLabels = {
  pressLicense: "出版社 · 版权授权",
  pressScreen: "出版社 · 影视分成",
  pressInvest: "出版社 · 影视合拍",
  pressEntry: "出版社 · 文学奖报名",
  pressPrize: "出版社 · 文学奖奖金",
};
export const emptyRightsLedger = () => ({
  pressLicense: 0,
  pressScreen: 0,
  pressInvest: 0,
  pressEntry: 0,
  pressPrize: 0,
});
export function rightsLedger(r?: Rights) {
  return {
    pressLicense:
      (r?.audio?.fee ?? 0) + (r?.translation?.fee ?? 0) + (r?.screen?.fee ?? 0),
    pressScreen: r?.screen?.result?.share ?? 0,
    pressInvest: -(r?.screen?.investment ?? 0),
    pressEntry: r?.award ? -entryFee : 0,
    pressPrize: r?.award?.result?.prize ?? 0,
  };
}
export function rightsTotals(r?: Rights) {
  const sums = rightsLedger(r);
  const income = sums.pressLicense + sums.pressScreen + sums.pressPrize,
    cost = -(sums.pressInvest + sums.pressEntry);
  return { ...sums, income, cost, net: income - cost };
}
export const rightsRevision = (r?: Rights) =>
  r
    ? [
        r.audio,
        r.translation,
        r.screen,
        r.screen?.result,
        r.award,
        r.award?.result,
      ].filter(Boolean).length
    : 0;
export const productionDays = { film: 2, series: 3 };
export const premiere = (s: Pick<Project, "at" | "format">) =>
  s.at + productionDays[s.format] * dayMs;
export function nextRights(r?: Rights) {
  return Math.min(
    r?.screen && !r.screen.result ? premiere(r.screen) : Infinity,
    r?.award && !r.award.result ? ceremony(r.award.at) : Infinity,
  );
}
export function awardBoost(r: Rights | undefined, at: number) {
  const entry = r?.award;
  if (!entry?.result || at < ceremony(entry.at)) return 0;
  return entry.result.rank === 1 ? 30 : entry.result.rank <= 3 ? 12 : 0;
}
export function trackRecord(book: Title, s: Sale, at: number) {
  const m = titleManuscript(book),
    quality = Math.min(100, m.rating + (book.edition?.crew?.quality ?? 0));
  let copies = 0,
    score: number | undefined;
  for (const h of s.history) {
    if (h.at > at) break;
    copies += h.paper + h.digital;
    score = h.market?.rating;
  }
  return {
    m,
    copies,
    score,
    quality,
    opinion: score === undefined ? quality : Math.round(score * 10),
  };
}
// Version 1 daily quotes. A prize changes only offers accepted after the ceremony.
export function offer(
  book: Title,
  s: Sale,
  at: number,
  kind: LicenseKind | Format,
) {
  const { m, copies, opinion, quality } = trackRecord(book, s, at),
    day = postingDay(at);
  const roll = (name: string, n: number) =>
    draw(`press/ip/v1/${book.id}/${kind}/${name}`, day) % n;
  const partner = buyers[kind][roll("buyer", buyers[kind].length)];
  const boost = awardBoost(book.rights, at);
  const demand = roll("rate", 51) + 75;
  const base = { audio: 6, translation: 8, film: 13, series: 16 }[kind];
  const fit =
    kind === "audio"
      ? m.author.craft
      : kind === "translation"
        ? quality
        : kind === "film"
          ? m.author.idea
          : Math.min(95, 45 + m.length * 2);
  const value =
    ((base + (Math.sqrt(copies) * base) / 10) * (opinion + quality + fit)) /
    220;
  const fee = Math.max(
    2,
    Math.round((((value * demand) / 100) * (100 + boost)) / 100),
  );
  const investment = Math.max(18, Math.round(value * 2));
  return { partner, fee, boost, investment };
}
export const shareRate = 20;
function screening(book: Title, s: Sale, project: Project) {
  const { m, copies, opinion } = trackRecord(book, s, project.at);
  const key = `press/ip/v1/screen/${book.id}/${project.format}`;
  const drawOn = (name: string, n: number) =>
    draw(key + name, postingDay(project.at)) % n;
  const score = Math.max(
    15,
    Math.min(
      99,
      Math.round(
        opinion * 0.52 + m.author.idea * 0.48 + drawOn("review", 51) - 25,
      ),
    ),
  );
  const film = project.format === "film";
  const attention = film
    ? drawOn("opening", 181) + 20
    : drawOn("opening", 101) + 58;
  const budget = offer(book, s, project.at, project.format).investment;
  const gross = Math.floor(
    (((((budget * (film ? 8 : 7.5) * attention) / 100) * score) / 75) *
      (85 + Math.min(30, Math.sqrt(copies)))) /
      100,
  );
  return {
    gross,
    score,
    share: project.mode === "joint" ? Math.floor((gross * shareRate) / 100) : 0,
  };
}
export const distinction = (rank: number) =>
  rank === 1 ? "金奖" : rank <= 3 ? "入围" : "未入围";
export function jury(book: Title, s: Sale, at: number) {
  const end = ceremony(at),
    { m, copies, quality, opinion } = trackRecord(book, s, end);
  const craft = Math.round(quality * 0.45),
    readers = Math.round(opinion * 0.3),
    reach = Math.min(10, Math.floor(Math.sqrt(copies) * 0.7));
  const panel = draw("press/ip/v1/panel/" + m.id, end) % 16;
  const score = craft + readers + reach + panel;
  const others = houses.map((name, i) => ({
    name,
    score: 50 + (draw("press/ip/v1/award/" + i, end) % 34),
  }));
  const rank = 1 + others.filter((x) => x.score >= score).length;
  return {
    others,
    craft,
    readers,
    reach,
    panel,
    rank,
    score,
    prize: rank === 1 ? 80 : rank <= 3 ? 20 : 0,
  };
}
export function nominee(books: Title[], at: number) {
  return books.find(
    (b) => b.rights?.award && ceremony(b.rights.award.at) === ceremony(at),
  );
}
export function rightsBlock(book: Title, s: Sale, at: number) {
  if (!s.history.length) return "首份销售报告发布后开放。";
  const r = book.rights;
  if (
    at <
    Math.max(
      s.history.at(-1)!.at,
      r?.audio?.at ?? -Infinity,
      r?.translation?.at ?? -Infinity,
      r?.screen?.at ?? -Infinity,
      r?.award?.at ?? -Infinity,
      r?.award?.result ? ceremony(r.award.at) : -Infinity,
      r?.screen?.result ? premiere(r.screen) : -Infinity,
    )
  )
    return "当前时间早于本书的最近记录，请核对本机时间。";
  return "";
}
export function tradeRights(
  books: Title[],
  b: Title,
  s: Sale,
  r: RightsRequest,
  at: number,
  ink: number,
  debt: number,
) {
  if (r.day !== postingDay(at))
    throw new TownError("今日报价已更新，请重新核对。");
  const issue = rightsBlock(b, s, at);
  if (issue) throw new TownError(issue);
  const rights: Rights = { version: 1, ...b.rights };
  let key: keyof typeof rightsLabels, amount: number;
  if (r.action === "license" && rightsKinds.includes(r.kind)) {
    if (rights[r.kind]) throw new TownError("该项版权已经授权。");
    const { fee } = offer(b, s, at, r.kind);
    rights[r.kind] = { at, fee };
    key = "pressLicense";
    amount = fee;
  } else if (
    r.action === "adapt" &&
    formats.includes(r.format) &&
    ["license", "joint"].includes(r.mode)
  ) {
    if (rights.screen) throw new TownError("影视改编权已签约，不能重复授权。");
    const quote = offer(b, s, at, r.format),
      joint = r.mode === "joint";
    rights.screen = {
      at,
      mode: r.mode,
      format: r.format,
      fee: joint ? 0 : quote.fee,
      investment: joint ? quote.investment : 0,
    };
    key = joint ? "pressInvest" : "pressLicense";
    amount = joint ? -quote.investment : quote.fee;
  } else if (r.action === "enter") {
    if (rights.award || nominee(books, at))
      throw new TownError("每届限本社一本，每本书只能参评一次。");
    rights.award = { at };
    key = "pressEntry";
    amount = -entryFee;
  } else throw new TownError("无效的版权操作。");
  if (amount < 0 && debt)
    throw new TownError("请先还清合约欠款。仍可签订固定授权。");
  if (ink + amount < 0) throw new TownError("墨水不足，未签约或报名。");
  return { rights, key, amount };
}
export function settleRights(b: Title, s: Sale, at: number) {
  const rights: Rights = { version: 1, ...b.rights };
  let prize = 0,
    share = 0;
  const { award, screen } = rights;
  if (award && !award.result && ceremony(award.at) <= at) {
    const { rank, score, prize: pay } = jury(b, s, award.at);
    prize = pay;
    rights.award = { ...award, result: { rank, score, prize } };
  }
  if (screen && !screen.result && premiere(screen) <= at) {
    const result = screening(b, s, screen);
    share = result.share;
    rights.screen = { ...screen, result };
  }
  return { rights, prize, share };
}
export function validRights(book: Title, s: Sale, rounds: Set<number>) {
  const r = book.rights;
  if (r === undefined) return true;
  if (!r || r.version !== 1 || !rightsRevision(r) || !s.history.length)
    return false;
  const validAt = (at: number) =>
    Number.isSafeInteger(at) &&
    at >= s.history[0].at &&
    at <= 8.64e15 - 9 * dayMs;
  for (const k of rightsKinds) {
    const item = r[k];
    if (
      item !== undefined &&
      (!item ||
        !validAt(item.at) ||
        item.fee !== offer(book, s, item.at, k).fee)
    )
      return false;
  }
  if (r.screen !== undefined) {
    const p = r.screen;
    if (
      !p ||
      !validAt(p.at) ||
      !formats.includes(p.format) ||
      !["joint", "license"].includes(p.mode)
    )
      return false;
    const q = offer(book, s, p.at, p.format);
    if (
      p.fee !== (p.mode === "license" ? q.fee : 0) ||
      p.investment !== (p.mode === "joint" ? q.investment : 0)
    )
      return false;
    if (p.result !== undefined) {
      const expected = screening(book, s, p);
      if (
        !p.result ||
        p.result.score !== expected.score ||
        p.result.share !== expected.share ||
        p.result.gross !== expected.gross
      )
        return false;
    }
  }
  if (r.award !== undefined) {
    const a = r.award;
    if (!a || !validAt(a.at) || rounds.has(ceremony(a.at))) return false;
    rounds.add(ceremony(a.at));
    if (a.result !== undefined) {
      const j = jury(book, s, a.at);
      if (
        !a.result ||
        a.result.score !== j.score ||
        a.result.prize !== j.prize ||
        a.result.rank !== j.rank
      )
        return false;
    }
  }
  return true;
}
