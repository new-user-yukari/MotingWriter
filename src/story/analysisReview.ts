import type { Book } from "../library/shelf";
import type { Collections, Entry } from "../tools/plugins";
import {
  cardLinks,
  emptyEvent,
  emptyPlot,
  mergeProposals,
  validPlot,
  type Proposal,
} from "./plot";
import { fingerprint, validMemories } from "./memory";
import { newStudio, type Finding, type Card } from "./studio";

export type LoreKind = "people" | "world";
export function loreKind(kind: Finding["kind"]) {
  return kind === "人物" ? "people" : kind === "世界观" ? "world" : undefined;
}
export function matchingEntries(list: Entry[], name: string) {
  const key = name.trim().toLowerCase();
  if (!key) return [];
  return list.filter((e) =>
    [e.title, ...(e.rules?.aliases ?? "").split(/[,，、;；\n]/)].some(
      (alias) => alias.trim().toLowerCase() === key,
    ),
  );
}
export function containsNote(content: string, note: string) {
  return ("\n" + content.trim().replace(/\r\n/g, "\n") + "\n").includes(
    "\n" + note.trim().replace(/\r\n/g, "\n") + "\n",
  );
}
export function entryStamp(e: Entry) {
  return fingerprint(JSON.stringify([e.title, e.content, e.rules]));
}
export function acceptLore(
  collections: Collections,
  kind: LoreKind,
  name: string,
  text: string,
  target?: { id: string; stamp: string },
) {
  const list = collections[kind],
    title = name.trim(),
    note = text.trim();
  const matches = matchingEntries(list, title);
  if (!title || !note) throw Error("请填写名称和内容。");
  if (!target) {
    if (matches.length)
      throw Error("已有同名或同别名资料，请选择要合并的条目，或修改名称。");
    return {
      ...collections,
      [kind]: [{ id: crypto.randomUUID(), title, content: note }, ...list],
    };
  }
  const entry = matches.find((e) => e.id === target.id);
  if (!entry || entryStamp(entry) !== target.stamp)
    throw Error("资料已变动，请重新核对合并目标。");
  if (containsNote(entry.content, note)) return collections;
  const content = entry.content + (entry.content.trim() ? "\n\n" : "") + note;
  return {
    ...collections,
    [kind]: list.map((e) =>
      e !== entry ? e : { ...e, content, mergeToken: crypto.randomUUID() },
    ),
  };
}

// A combined analysis makes one request per chapter. Route its results before saving
// so a failed save can't leave a candidate in one window and a copy in another.
export function routeFindings(
  book: Book,
  results: Finding[],
  memoryInUse: (key: string) => boolean,
) {
  const studio = book.studio ?? newStudio();
  const extras: Partial<Book> = {};
  const ordinary: Finding[] = [];
  const transferred = new Set<string>();
  const summaries = new Map<string, Finding[]>();
  const identity = (f: Finding) =>
    JSON.stringify([f.chapter, f.stamp, f.kind, f.title, f.text, f.quote]);
  const seen = new Set(studio.findings.map(identity));
  const hooks: Proposal[] = [];
  for (const f of results) {
    if (f.kind === "剧情") {
      const k = "chapter:" + f.chapter;
      summaries.set(k, [...(summaries.get(k) ?? []), f]);
      continue;
    }
    const key = identity(f);
    if (seen.has(key)) continue;
    seen.add(key);
    if (f.kind === "伏笔") {
      hooks.push({
        event: {
          ...emptyEvent(f.chapter, "埋设"),
          title: f.title,
          detail: f.text,
          quote: f.quote,
        },
        source: "正文",
        stamp: f.stamp,
        suggested: [],
      });
    } else ordinary.push(f);
  }
  if (hooks.length) {
    if (!validPlot(book.plot)) throw Error("剧情记录异常，未写入。");
    extras.plot = mergeProposals(book.plot ?? emptyPlot(), hooks);
  }
  for (const [key, group] of summaries) {
    if (!validMemories(book.memories)) throw Error("记忆记录异常，未写入。");
    const pair = book.memories?.[key] ?? {},
      stamp = group[0].stamp;
    const text = [...new Set(group.map((f) => f.text.trim()))].join("\n");
    const same = studio.findings.filter(
      (f) =>
        f.kind === "剧情" &&
        f.chapter === group[0].chapter &&
        f.stamp === stamp &&
        f.text.trim() === text,
    );
    const known = [pair.pending, pair.confirmed].some(
      (r) => r?.stamp === stamp && r.fields.剧情摘要?.trim() === text,
    );
    if (!known && (pair.pending || memoryInUse(key))) {
      if (!same.length) ordinary.push({ ...group[0], text });
      continue;
    }
    for (const f of same) transferred.add(f.id);
    if (known) continue;
    const fields = pair.confirmed?.fields;
    const keep =
      pair.confirmed?.stamp === stamp
        ? fields
        : {
            ...(fields?.作者设定 && { 作者设定: fields.作者设定 }),
            ...(fields?.未来构思 && { 未来构思: fields.未来构思 }),
          };
    extras.memories = {
      ...(extras.memories ?? book.memories),
      [key]: {
        ...pair,
        pending: { stamp, fields: { ...keep, 剧情摘要: text } },
      },
    };
  }
  return {
    studio: {
      ...studio,
      findings: [
        ...ordinary,
        ...studio.findings.filter((f) => !transferred.has(f.id)),
      ],
    },
    extras,
  };
}

export function linkedCards(book: Book) {
  return book.plot
    ? Array.from(cardLinks(book, book.plot), ([card, e]) => ({
        card,
        title: e.title,
        text: e.detail,
      }))
    : [];
}
export function sameMaterial(a: Card, b: Card) {
  return (
    a.kind === b.kind &&
    a.category.trim() === b.category.trim() &&
    a.title.trim() === b.title.trim() &&
    a.text.trim() === b.text.trim() &&
    a.origin?.chapter === b.origin?.chapter &&
    !!a.origin?.rough === !!b.origin?.rough &&
    a.origin?.quote === b.origin?.quote &&
    a.origin?.thread === b.origin?.thread &&
    a.origin?.post === b.origin?.post &&
    a.origin?.at === b.origin?.at &&
    a.origin?.label === b.origin?.label
  );
}

export function sameName(a: Entry, b: Entry) {
  return a.id !== b.id && !!a.title.trim() && a.title.trim() === b.title.trim();
}
// Preserve the retained record's reference policy. Never combine a disabled or
// manual-only profile with a profile eligible for automatic selection.
export function combineEntries(keep: Entry, other: Entry): Entry | undefined {
  if (!sameName(keep, other) || keep.draft || other.draft) return;
  const a = keep.rules ?? {},
    b = other.rules ?? {};
  if (
    (a.enabled !== false) !== (b.enabled !== false) ||
    (a.mode ?? "keyword") !== (b.mode ?? "keyword") ||
    !!a.selected !== !!b.selected ||
    (a.priority ?? 50) !== (b.priority ?? 50)
  )
    return;
  const rules = { ...a };
  for (const k of [
    "category",
    "identity",
    "goal",
    "relations",
    "appearance",
    "habits",
    "voice",
    "inner",
  ] as const) {
    if (a[k] && b[k] && a[k] !== b[k]) return;
    if (b[k]) rules[k] = b[k];
  }
  for (const k of ["aliases", "keywords"] as const) {
    if (!b[k]) continue;
    rules[k] = [
      ...new Set(
        [a[k], b[k]]
          .join("、")
          .split(/[,，、;；\n]/)
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ].join("、");
  }
  const content =
    !other.content.trim() || containsNote(keep.content, other.content)
      ? keep.content
      : containsNote(other.content, keep.content) || !keep.content.trim()
        ? other.content
        : keep.content + "\n\n" + other.content;
  return {
    ...keep,
    content,
    rules,
    mergedIds: [
      ...new Set([
        ...(keep.mergedIds ?? []),
        other.id,
        ...(other.mergedIds ?? []),
      ]),
    ].filter((id) => id !== keep.id),
  };
}
