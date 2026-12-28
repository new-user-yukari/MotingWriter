import { aliases } from "../story/cast";
import type { Book } from "../library/shelf";
import type { ProofPart, ProofGroup, ProofOptions, ProofResult } from "./proof";
import { proofHit } from "./styleProfile";

export const consistencyKinds = ["重复段落", "跨章相似", "人物称呼"] as const;
export type ConsistencyKind = (typeof consistencyKinds)[number];
export type Names = { title: string; forms: string[] }[];
export function characterNames(book: Book): Names {
  return (book.collections?.people ?? [])
    .filter((p) => p.title.trim() && p.rules?.enabled !== false)
    .map((p) => ({ title: p.title.trim(), forms: aliases(p) }));
}
export function validConsistency(q: ProofOptions) {
  if (!["chapter", "volume", "book", "round"].includes(q.scope)) return false;
  if (q.check === "人物称呼") return q.length === 0 && q.threshold === 1;
  if (![12, 20, 40, 80, 120].includes(q.length)) return false;
  return q.check === "重复段落"
    ? q.threshold === 2
    : q.check === "跨章相似" &&
        q.scope !== "chapter" &&
        [70, 80, 85, 90, 95].includes(q.threshold);
}

type Place = { p: ProofPart; at: number; line: number; body: string };
function* paragraphs(parts: ProofPart[], min: number) {
  for (const p of parts) {
    let line = 0,
      at = 0;
    for (const raw of p.text.split("\n")) {
      line++;
      const body = raw.trim();
      if (
        body.length >= min &&
        (body.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= min
      )
        yield { p, at: at + raw.indexOf(body), line, body };
      at += raw.length + 1;
    }
  }
}
function hit({ p, at, line, body }: Place) {
  return { ...proofHit(p, at, body), line };
}
function short(text: string) {
  return text.length > 39
    ? text.slice(0, 38).replace(/[\uD800-\uDBFF]$/, "") + "…"
    : text;
}
function repeated(parts: ProofPart[], min: number): ProofResult {
  const rows = new Map<string, { count: number; places: Place[] }>();
  for (const place of paragraphs(parts, min)) {
    const key = place.body.replace(/\s+/g, "");
    const row = rows.get(key);
    if (!row) rows.set(key, { count: 1, places: [place] });
    else {
      row.count++;
      if (row.places.length < 20) row.places.push(place);
      else if (row.places.at(-1)!.p.id !== place.p.id) row.places[19] = place;
    }
  }
  const found = [...rows.values()]
    .filter((r) => r.count > 1)
    .sort(
      (a, b) =>
        b.count - a.count || b.places[0].body.length - a.places[0].body.length,
    );
  return {
    chapters: parts.length,
    total: found.length,
    groups: found.slice(0, 300).map(({ count, places }) => ({
      text: short(places[0].body),
      count,
      hits: places.map(hit),
    })),
  };
}

// A small sample of shared trigrams narrows the candidates for long books.
// Only compare original characters when scoring, never the index keys.
function anchors(chars: string[]) {
  const keys: number[] = [];
  for (let i = 2; i < chars.length; i++) {
    let h =
      Math.imul(chars[i - 2].codePointAt(0)!, 16777619) ^
      chars[i - 1].codePointAt(0)!;
    h = Math.imul(h, 16777619) ^ chars[i].codePointAt(0)!;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    if (keys.length === 8 && keys[7] <= h) continue;
    if (keys.includes(h)) continue;
    let j = 0;
    while (j < keys.length && keys[j] < h) j++;
    keys.splice(j, 0, h);
    if (keys.length > 8) keys.pop();
  }
  return keys;
}
function pairs(chars: string[]) {
  const counts = new Map<string, number>();
  for (let i = 1; i < chars.length; i++) {
    const key = chars[i - 1] + chars[i];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
function similarity(
  parts: ProofPart[],
  min: number,
  threshold: number,
): ProofResult {
  type Candidate = { first: Place; other?: Place; length: number };
  const seen = new Map<string, Candidate>();
  for (const place of paragraphs(parts, min)) {
    const key = place.body.replace(/\s+/g, "");
    const prior = seen.get(key);
    if (!prior) seen.set(key, { first: place, length: 0 });
    else if (!prior.other && prior.first.p.id !== place.p.id)
      prior.other = place;
  }
  const index = new Map<number, Candidate[]>();
  const groups: ProofGroup[] = [];
  const chars = (p: Place) =>
    Array.from(p.body.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  let total = 0;
  for (const candidate of seen.values()) {
    const a = chars(candidate.first);
    candidate.length = a.length;
    const keys = anchors(a),
      votes = new Map<Candidate, number>();
    for (const key of keys) {
      const bucket = index.get(key) ?? [];
      for (const prev of bucket) {
        if (
          candidate.first.p.id === prev.first.p.id &&
          !candidate.other &&
          !prev.other
        )
          continue;
        if (
          200 * (Math.min(prev.length, a.length) - 1) <
          threshold * (prev.length + a.length - 2)
        )
          continue;
        votes.set(prev, (votes.get(prev) ?? 0) + 1);
      }
      if (bucket.length < 24) bucket.push(candidate);
      else bucket[23] = candidate;
      index.set(key, bucket);
    }
    if (!votes.size) continue;
    const left = pairs(a);
    let best = 0,
      match: Candidate | undefined;
    for (const [prev] of [...votes].sort((x, y) => y[1] - x[1]).slice(0, 12)) {
      const b = chars(prev.first);
      let common = 0;
      for (const [pair, n] of pairs(b))
        common += Math.min(n, left.get(pair) ?? 0);
      const score = (200 * common) / (a.length + b.length - 2);
      if (score >= threshold && score > best) {
        best = score;
        match = prev;
      }
    }
    if (!match) continue;
    total++;
    const score = Math.floor(best);
    if (groups.length === 300 && groups[299].score! >= score) continue;
    let from = match.first,
      to = candidate.first;
    if (from.p.id === to.p.id) {
      if (match.other) from = match.other;
      else to = candidate.other!;
    }
    groups.push({
      text: short(from.body),
      count: 2,
      score,
      hits: [hit(from), hit(to)],
    });
    groups.sort((a, b) => b.score! - a.score!);
    if (groups.length > 300) groups.pop();
  }
  return {
    groups,
    total,
    chapters: parts.length,
    ...(parts.length < 2 && { hint: "跨章相似至少需要两章有文字的稿件。" }),
  };
}

// Match the longest registered name first, including ambiguous names, so
// that a short alias embedded in somebody else's name is not counted.
function nameUsage(parts: ProofPart[], people: Names): ProofResult {
  const owner = new Map<string, number>();
  const byFirst = new Map<string, string[]>();
  people.forEach((person, i) => {
    for (const form of person.forms) {
      if (Array.from(form).length < 2) continue;
      if (owner.has(form)) {
        if (owner.get(form) !== i) owner.set(form, -1);
        continue;
      }
      owner.set(form, i);
      const list = byFirst.get(form[0]) ?? [];
      list.push(form);
      byFirst.set(form[0], list);
    }
  });
  for (const list of byFirst.values()) list.sort((a, b) => b.length - a.length);
  const usable = new Set(
    people.flatMap(({ forms }, i) =>
      forms.filter((f) => owner.get(f) === i).length > 1 ? [i] : [],
    ),
  );
  if (!usable.size)
    return {
      groups: [],
      chapters: parts.length,
      total: 0,
      hint: "请在人物档案中登记姓名和别名。每人至少需要两种可唯一匹配的称呼，每种至少两个字。",
    };
  const counts = people.map(
    () => new Map<string, { count: number; places: Place[] }>(),
  );
  for (const p of parts) {
    let line = 1;
    for (let at = 0; at < p.text.length;) {
      if (p.text[at] === "\n") line++;
      const forms = byFirst.get(p.text[at]);
      const form = forms?.find((f) => p.text.startsWith(f, at));
      if (!form) {
        at++;
        continue;
      }
      const id = owner.get(form)!;
      if (usable.has(id)) {
        const usage = counts[id].get(form) ?? { count: 0, places: [] };
        usage.count++;
        if (usage.places.length < 20)
          usage.places.push({ p, at, line, body: form });
        counts[id].set(form, usage);
      }
      at += form.length;
    }
  }
  const groups: ProofGroup[] = [];
  for (const [i, used] of counts.entries()) {
    if (used.size < 2) continue;
    const hits: ProofGroup["hits"] = [];
    for (let k = 0; k < 20 && hits.length < 20; k++)
      for (const row of used.values())
        if (row.places[k] && hits.length < 20) hits.push(hit(row.places[k]));
    const variants = [...used].map(([name, r]) => ({ name, count: r.count }));
    groups.push({
      text: people[i].title,
      variants,
      count: variants.reduce((n, r) => n + r.count, 0),
      hits,
    });
  }
  groups.sort((a, b) => b.count - a.count);
  return {
    chapters: parts.length,
    total: groups.length,
    groups: groups.slice(0, 300),
  };
}
export function consistency(
  parts: ProofPart[],
  q: ProofOptions,
  names: Names = [],
): ProofResult {
  if (!validConsistency(q)) throw Error("请核对一致性检查条件。");
  if (q.check === "人物称呼") return nameUsage(parts, names);
  return q.check === "跨章相似"
    ? similarity(parts, q.length, q.threshold)
    : repeated(parts, q.length);
}
