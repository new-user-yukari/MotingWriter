import { aiNote } from "../../editor/notesData";
import { balance } from "./contextBudget";
import type { Quote } from "../creation/ai";
import type { Entry, EntryKind } from "../../tools/plugins";
import type { Book, Chapter } from "../../library/shelf";

export type ChatSource = {
  resourceId?: string;
  aliases?: string;
  id: string;
  title: string;
  kind: string;
  chapterId?: string;
  rough?: boolean;
  excerpt?: string;
  sample?: string;
};

export const chatFixed: string[] = [
  "本章内容",
  "本章批注",
  "本章细纲",
  "本卷大纲",
  "全书大纲",
  "作品简介",
  "上一章结尾",
];

// A thread remembers which references to use. The writer chooses the manuscript.
export function fixedLabel(key: string, rough: boolean) {
  if (key === "本章内容") return rough ? "本章粗稿" : "本章正文";
  if (key === "本章批注") return rough ? "粗稿批注" : "正文批注";
  if (key === "上一章结尾") return "上章正文结尾";
  return key;
}

function manuscript(c: Chapter | undefined, rough = false) {
  return (rough ? c?.rough?.text : c?.text) ?? "";
}

const labels = { people: "人物", world: "世界观", ideas: "随笔" };
type Card = { source: ChatSource; entry: Entry };
type Part = {
  source: ChatSource;
  body: string;
  focus?: number;
  quote?: string;
};

// Use the same manuscript for retrieval and jumps without reading unselected text.
function chapterSource(
  book: Book,
  index: number,
  roughMode: boolean,
): ChatSource {
  const c = book.chapters[index];
  const rough = roughMode && index >= book.index;
  return {
    id: c.id ? `chapter:${c.id}` : `chapter-index:${index}`,
    title: c.title.trim() || `第${index + 1}章`,
    kind: rough ? "粗稿" : "章节",
    ...(rough && { rough: true }),
    ...(c.id && { chapterId: c.id }),
  };
}

// collectionsFor migrates old books in place. Reading a chat must never do that.
function entries(book: Book, kind: EntryKind): Entry[] {
  if (book.collections) return book.collections[kind] ?? [];
  const content = book.tools?.[kind];
  return content?.trim()
    ? [{ id: "legacy", title: `旧版${labels[kind]}`, content }]
    : [];
}

function* cards(
  book: Book,
  picked?: Set<string>,
  auto = false,
): Generator<Card> {
  const groups =
    picked && new Set(Array.from(picked, (id) => id.split(":", 1)[0]));
  for (const key of ["people", "world", "ideas"] as const) {
    const search = auto && key !== "ideas";
    if (groups && !groups.has(key) && !search) continue;
    const kind = labels[key];
    for (const entry of entries(book, key)) {
      const id = `${key}:${entry.id}`;
      if (picked && !search && !picked.has(id)) continue;
      const r = entry.rules;
      if (r?.enabled === false) continue;
      // Only title/content have been saved. Never fall back to entry.draft.
      const title = entry.title.trim();
      if (key === "ideas" && !(title && entry.content.trim())) continue;
      if (
        !title &&
        !entry.content.trim() &&
        !r?.identity &&
        !r?.voice &&
        !r?.goal &&
        !r?.relations
      )
        continue;
      yield { source: { id, kind, title: title || `未命名${kind}` }, entry };
    }
  }
}

export function resolvePicks(book: Book, picked: string[]) {
  if (!picked.some((id) => /^(people|world):/.test(id)) || !book.collections)
    return picked;
  const redirects = new Map<string, string>();
  for (const kind of ["people", "world"] as const) {
    if (!picked.some((id) => id.startsWith(kind + ":"))) continue;
    const list = book.collections[kind] ?? [];
    const live = new Set(list.map((e) => e.id));
    for (const e of list)
      if (Array.isArray(e.mergedIds))
        for (const old of e.mergedIds)
          if (!live.has(old))
            redirects.set(kind + ":" + old, kind + ":" + e.id);
  }
  return [...new Set(picked.map((id) => redirects.get(id) ?? id))];
}
export function chatCatalog(book: Book, rough = false): ChatSource[] {
  return [
    ...book.chapters.map((_, i) => chapterSource(book, i, rough)),
    ...Array.from(cards(book), ({ source, entry }) =>
      entry.rules?.aliases
        ? { ...source, aliases: entry.rules.aliases }
        : source,
    ),
  ];
}

function cardPart({ source, entry }: Card): Part {
  const r = entry.rules;
  const fields = [
    ["分类", r?.category],
    ["别名", r?.aliases],
    ["身份", r?.identity],
    ["动机", r?.goal],
    ["关系", r?.relations],
    ["外貌与年龄", r?.appearance],
    ["言行习惯", r?.habits],
    ["语言风格", r?.voice !== r?.habits ? r?.voice : undefined],
    ["内在性格", r?.inner],
  ];
  const lines = fields
    .filter(([, value]) => value?.trim())
    .map(([k, v]) => `${k}：${v}`);
  if (entry.content.trim()) lines.push(entry.content);
  return { source, body: lines.join("\n") };
}

function fixedPart(
  book: Book,
  quotes: Quote[],
  key: string,
  rough: boolean,
): Part | undefined {
  const c = book.chapters[book.index];
  const tools = book.tools ?? {};
  const kind = fixedLabel(key, rough);
  const source = { id: `fixed:${key}`, kind, title: book.title };
  if (kind === "作品简介") return { source, body: book.summary ?? "" };
  if (kind === "全书大纲") return { source, body: tools.outline ?? "" };
  if (!c) return;
  const chapter = chapterSource(book, book.index, rough);
  switch (key) {
    case "本章内容":
      return {
        source: { ...chapter, kind },
        body: manuscript(c, chapter.rough),
      };
    case "本章批注": {
      const notes = quotes.filter((q) => q.text.trim() && aiNote(q));
      if (!notes.length) return;
      return {
        source: { ...chapter, id: source.id, kind },
        body: notes
          .map(
            (q) =>
              `第${q.paragraph}段第${q.offset}字「${q.text}」\n批注：${q.memo}`,
          )
          .join("\n"),
        quote: notes[0].text,
      };
    }
    case "本章细纲":
      if (c.id)
        return {
          source: { ...source, title: chapter.title },
          body: tools[`outline-${c.id}`] ?? "",
        };
      break;
    case "本卷大纲":
      if (c.volume)
        return {
          source: {
            ...source,
            title:
              book.volumes?.find((v) => v.id === c.volume)?.title || book.title,
          },
          body: tools[`outline-${c.volume}`] ?? "",
        };
      break;
    case "上一章结尾": {
      if (book.index === 0) return;
      const prev = chapterSource(book, book.index - 1, rough);
      const body = manuscript(book.chapters[book.index - 1], prev.rough);
      return {
        source: { ...prev, kind },
        ...sliceAround(body, body.length, 600),
      };
    }
  }
}

// All offsets, including the budget, are JS string offsets. Keep exact manuscript
// substrings for the editor, including when a cut would split a surrogate pair.
function sliceAround(text: string, at: number, size: number) {
  let start = Math.max(
    0,
    Math.min(text.length - size, at - Math.floor(size / 3)),
  );
  let end = Math.min(text.length, start + size);
  if (/[\uDC00-\uDFFF]/.test(text.charAt(start))) start++;
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end--;
  return { body: text.slice(start, end), focus: at - start };
}

// A jump searches within one paragraph. Keep the line containing the match.
function jumpText(body: string, focus: number) {
  const piece = sliceAround(body, focus, 64);
  const before = piece.body
    .slice(0, piece.focus)
    .split(/[\r\n]/)
    .at(-1);
  const after = piece.body.slice(piece.focus).split(/[\r\n]/, 1)[0];
  return (
    ((before ?? "") + after).trim() ||
    sliceAround(body.trim(), 0, 64).body.split(/[\r\n]/, 1)[0]
  );
}

const chapterNo = /第\s*([\d零〇一二三四五六七八九十百千万两]+)\s*[章回]/g;
function numberOf(s: string) {
  if (/^\d+$/.test(s)) return Number(s);
  const units: Record<string, number> = {
    十: 10,
    百: 100,
    千: 1000,
    万: 10000,
  };
  let total = 0,
    digit = 0;
  for (const ch of s.replaceAll("两", "二").replaceAll("〇", "零")) {
    if (!units[ch]) digit = digit * 10 + "零一二三四五六七八九".indexOf(ch);
    else {
      if (ch === "万") total = (total + digit || 1) * 10000;
      else total += (digit || 1) * units[ch];
      digit = 0;
    }
  }
  return total + digit;
}

function chapterTargets(book: Book, query: string) {
  const targets = new Set<number>();
  if (/本章|当前章|这一?章/.test(query)) targets.add(book.index);
  if (/[上前]一?章/.test(query)) targets.add(book.index - 1);
  if (/[下后]一?章/.test(query)) targets.add(book.index + 1);
  if (/最后一章|末章/.test(query)) targets.add(book.chapters.length - 1);
  const numbers = new Set(
    Array.from(query.matchAll(chapterNo), (m) => numberOf(m[1])),
  );
  book.chapters.forEach(({ title }, i) => {
    const name = title
      .toLowerCase()
      .replace(chapterNo, "")
      .replace(/^[\s:：.、—-]+/, "")
      .trim();
    const no = numbers.size && title.matchAll(chapterNo).next().value;
    if (
      numbers.has(no ? numberOf(no[1]) : i + 1) ||
      (name.length >= 2 && query.includes(name)) ||
      (name && query.includes(`《${name}》`))
    )
      targets.add(i);
  });
  return targets;
}

// Keep whole phrases as well as overlapping Chinese pairs. The cap bounds work
// even if a long paragraph was pasted into the question.
function queryTerms(query: string) {
  const words = new Map<string, number>();
  const clean = query
    .replace(chapterNo, " ")
    .replace(
      /为什么|是什么|怎么[样做]?|如何|什么|哪里|哪[个里章]|何时|谁|请问|帮我|一下|有没有|是否|第一次|出现|发生|原文|章节|结尾|末尾|章末|最后一段|本章|当前章|[这上下前后]一?章|最后一章|[的了吗呢吧呀和与他她它们]/g,
      " ",
    );
  for (const [word] of clean.matchAll(/[\p{Script=Han}]{2,}|[\da-z_]{2,}/gu)) {
    if (word.length <= 64) words.set(word, word.length >= 3 ? 3 : 2);
    if (/\p{Script=Han}/u.test(word)) {
      const chars = Array.from(word.slice(0, 128));
      for (let i = 1; i < chars.length && words.size < 36; i++) {
        const pair = chars[i - 1] + chars[i];
        if (!words.has(pair)) words.set(pair, 1);
      }
    }
    if (words.size >= 36) break;
  }
  return words;
}

// One scan of overlapping windows. Weight a term by how few windows contain it,
// so a recurring protagonist doesn't drown out a rare clue near the book's end.
function passages(
  book: Book,
  targets: Set<number>,
  words: Map<string, number>,
  end: boolean,
  used: Set<string>,
  rough: boolean,
) {
  const terms = Array.from(words, ([word, weight]) => ({
    word,
    weight,
    count: 0,
  }));
  const latin = terms.some((t) => /[a-z]/.test(t.word));
  type Hit = { term: (typeof terms)[number]; at: number };
  const windows: { index: number; hits: Hit[] }[] = [];
  const best = new Map<number, { at: number; score: number }>();
  let count = 0;
  book.chapters.forEach((c, index) => {
    const target = targets.has(index);
    if (!terms.length && !target) return;
    const source = chapterSource(book, index, rough);
    if (used.has(source.id)) return;
    const text = manuscript(c, source.rough);
    if (target && text.trim())
      best.set(index, { at: end ? text.length : 0, score: 0 });
    if (!terms.length) return;
    // No hit in this chapter: retain the same denominator for rarity scoring,
    // but avoid allocating and searching every overlapping substring.
    if (
      !latin &&
      terms.length <= 12 &&
      text.length > 480 &&
      !terms.some((t) => text.includes(t.word))
    ) {
      count += 1 + Math.ceil((text.length - 480) / 360);
      return;
    }
    for (let from = 0; from < text.length; from += 360) {
      let window = text.slice(from, from + 480);
      if (latin) window = window.replace(/[A-Z]+/g, (s) => s.toLowerCase());
      count++;
      const hits: Hit[] = [];
      for (const term of terms) {
        const at = window.indexOf(term.word);
        if (at < 0) continue;
        term.count++;
        hits.push({ term, at: from + at });
      }
      if (hits.length) windows.push({ index, hits });
      if (from + 480 >= text.length) break;
    }
  });
  for (const term of terms)
    term.weight *= 1 + Math.log((1 + count) / (1 + term.count));
  for (const { index, hits } of windows) {
    let score = 0,
      strongest = hits[0];
    for (const hit of hits) {
      score += hit.term.weight;
      if (hit.term.weight > strongest.term.weight) strongest = hit;
    }
    if (score > (best.get(index)?.score ?? 0))
      best.set(index, { at: strongest.at, score });
  }
  const result: Part[] = [];
  const seen = new Set<string>();
  for (const [index, { at }] of [...best].sort(
    ([a, x], [b, y]) =>
      Number(targets.has(b)) - Number(targets.has(a)) ||
      y.score - x.score ||
      a - b,
  )) {
    const source = chapterSource(book, index, rough);
    const snippet = sliceAround(
      manuscript(book.chapters[index], source.rough),
      at,
      480,
    );
    if (seen.has(snippet.body)) continue;
    seen.add(snippet.body);
    result.push({
      source: {
        ...source,
        kind: source.rough ? "粗稿片段" : "原文片段",
      },
      ...snippet,
    });
    if (result.length === 6) break;
  }
  return result;
}

function automatic(
  book: Book,
  available: Card[],
  query: string,
  used: Set<string>,
  rough: boolean,
) {
  query = query.trim().toLowerCase();
  const targets = chapterTargets(book, query);
  const words = queryTerms(query);
  const pronoun = /(?<!其)[他她它]|这[个位]人|主角/.test(query);
  // For an ambiguous follow-up, prefer the named chapter or the last scene.
  // The scene is a local hint, never a reason to include every card in the book.
  if (pronoun && !targets.size)
    targets.add(
      manuscript(book.chapters[book.index], rough).trim()
        ? book.index
        : book.index - 1,
    );
  const end = /结尾|末尾|章末|最后一段/.test(query) || pronoun;
  const target = targets.values().next().value;
  const context =
    target !== undefined && book.chapters[target]
      ? manuscript(
          book.chapters[target],
          chapterSource(book, target, rough).rough,
        )
      : "";
  const scene = (
    end ? context.slice(-1500) : context.slice(0, 1500)
  ).toLowerCase();
  const matches = [];
  for (const card of available) {
    const { entry, source } = card;
    if (source.kind === labels.ideas) continue;
    const r = entry.rules;
    if (r?.mode === "manual" && !r.selected && !used.has(source.id)) continue;
    const pinned = r?.mode === "always" || r?.mode === "manual";
    const names = [entry.title, ...(r?.aliases ?? "").split(/[,，、;；\n]/)]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const keys = [
      ...names,
      ...(r?.keywords ?? "")
        .toLowerCase()
        .split(/[,，、;；\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ];
    const direct = keys.some((k) => query.includes(k));
    let last = -1;
    if (scene)
      for (const key of keys) last = Math.max(last, scene.lastIndexOf(key));
    if (pinned || direct || last >= 0)
      matches.push({
        card,
        names,
        pinned,
        direct,
        last,
        priority: r?.priority ?? 50,
      });
  }
  matches.sort(
    (a, b) =>
      b.priority - a.priority ||
      Number(b.pinned) - Number(a.pinned) ||
      Number(b.direct) - Number(a.direct) ||
      b.last - a.last,
  );
  const refs: Part[] = [];
  let inferred = 0;
  for (const { card, names, pinned, direct, last } of matches) {
    if (!used.has(card.source.id)) {
      if (!direct && !pinned && ++inferred > 3) continue;
      refs.push(cardPart(card));
    }
    if (direct || (pronoun && last >= 0)) {
      for (const name of names) {
        if (name.length < 2 || words.size >= 48) continue;
        if (!words.has(name)) words.set(name, direct ? 2 : 1);
      }
    }
  }
  return [...refs, ...passages(book, targets, words, end, used, rough)];
}

export function chatSources(
  book: Book,
  quotes: Quote[],
  fixed: string[],
  picked: string[],
  query: string,
  auto: boolean,
  budget: number,
  {
    rough = false,
    previous = 0,
    smart = false,
    memories = [],
    meter,
  }: {
    rough?: boolean;
    smart?: boolean;
    previous?: number;
    memories?: import("../../story/memory").MemoryPart[];
    meter?: import("../models/tokenEstimate").InputMeter;
  } = {},
): {
  text: string;
  sources: ChatSource[];
  warning: string;
  allocation?: string[];
} {
  const sources: ChatSource[] = [];
  const used = new Set<string>();
  const chunks: string[] = [];
  let remaining = Number.isFinite(budget) ? Math.max(0, Math.floor(budget)) : 0;
  const allocation: string[] = [];
  let overflow = false;
  function add({ source, body, focus = 0, quote }: Part) {
    if (used.has(source.id) || !body.trim()) return;
    used.add(source.id);
    const header = `${sources.length ? "\n\n" : ""}[${sources.length + 1}] ${source.kind} · ${source.title}\n`;
    const room = remaining - header.length;
    if (room < body.length) {
      overflow = true;
      if (smart)
        allocation.push(source.title + (room <= 0 ? " · 已省略" : " · 已截断"));
    }
    if (room <= 0) return;
    const sent = sliceAround(body, focus, room);
    if (!sent.body.trim()) return;
    if (source.chapterId) {
      const excerpt = quote
        ? jumpText(quote, 0)
        : jumpText(sent.body, sent.focus);
      if (
        excerpt &&
        sent.body.includes(excerpt) &&
        (!quote ||
          manuscript(book.chapters[book.index], rough).includes(excerpt))
      )
        source.excerpt = excerpt;
      else delete source.chapterId;
    }
    // Keep a short snapshot of what was actually sent, even after a card or chapter changes.
    source.sample = sliceAround(sent.body, sent.focus, 320).body;
    sources.push(source);
    chunks.push(header, sent.body);
    meter?.source(source, sent.body);
    remaining -= header.length + sent.body.length;
  }

  const wanted = new Set(resolvePicks(book, picked));
  for (const label of new Set(fixed)) {
    if (label === "上一章结尾" && previous > 0) continue;
    const part = fixedPart(book, quotes, label, rough);
    // When both are selected, send the whole chapter only once.
    if (part && !(label === "上一章结尾" && wanted.has(part.source.id)))
      add(part);
  }
  // Keep the nearest chapters first when space is tight. Empty chapters still
  // occupy a position in the requested range and never fall back to the other draft.
  const start = smart ? book.index : Math.max(0, book.index - previous);
  for (let i = book.index - 1; i >= start; i--) {
    const source = chapterSource(book, i, rough);
    add({
      source: { ...source, kind: "前章正文" },
      body: manuscript(book.chapters[i], source.rough),
    });
  }
  const manual = new Map<string, Part>();
  if (picked.some((id) => /^chapter(?:-index)?:/.test(id)))
    book.chapters.forEach((c, i) => {
      const source = chapterSource(book, i, rough);
      if (wanted.has(source.id) && !used.has(source.id))
        manual.set(source.id, { source, body: manuscript(c, source.rough) });
    });
  const available: Card[] = [];
  if (auto || wanted.size)
    for (const card of cards(book, wanted, auto)) {
      if (wanted.has(card.source.id))
        manual.set(card.source.id, cardPart(card));
      if (auto) available.push(card);
    }
  for (const id of wanted) {
    const part = manual.get(id);
    if (part) add(part);
  }
  if (smart) for (const part of memories) add(part);
  if (smart) {
    const offset = sources.length;
    const { chosen, notes } = balance(
      book,
      previous,
      used,
      remaining,
      ({ source, body }, i) =>
        body.length +
        `${offset + i ? "\n\n" : ""}[${offset + i + 1}] ${source.kind} · ${source.title}\n`
          .length,
      new Set(memories.map((m) => m.source.id)),
    );
    allocation.push(...notes);
    for (const part of chosen) {
      add(part);
      if (part.source.id.startsWith("memory:"))
        used.add(part.source.id.slice(7));
    }
  }
  if (!smart) for (const part of memories) add(part);
  // A request to include both a chapter and its memory is explicit. Only
  // suppress the third, automatically retrieved snippet of that chapter.
  if (smart) {
    for (const source of sources)
      if (source.id.startsWith("memory:chapter:")) used.add(source.id.slice(7));
    if (chunks.length)
      allocation.push(
        "已选资料与前文 · " +
          (Math.floor(budget) - remaining) +
          " 字符，余 " +
          remaining +
          " 字符供检索",
      );
  }
  if (auto && !(remaining === 0 && overflow)) {
    for (const part of automatic(book, available, query, used, rough))
      add(part);
  }
  return {
    text: chunks.join(""),
    ...(smart && { allocation }),
    sources,
    warning: overflow ? "参考资料超出字符预算，部分内容已截断或未发送。" : "",
  };
}
