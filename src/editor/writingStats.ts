import type { Transaction } from "@tiptap/pm/state";
import type { Book, Chapter } from "../library/shelf";
import { bookWords, localDay } from "./counts";

export type Scope = "body" | "rough" | "both";
type Change = { added: number; removed: number };
type RecordTotals = Change & { ai: number; ms: number; legacy?: number };
type Day = { body?: RecordTotals; rough?: RecordTotals; finalized?: string[] };
export type WritingLog = { days: Record<string, Day>; target?: number };
const blank = (): RecordTotals => ({ added: 0, removed: 0, ai: 0, ms: 0 });
export const net = (v: RecordTotals) => v.added - v.removed + (v.legacy ?? 0);
export const modeKey = (rough: boolean) => (rough ? "rough" : "body");
export function dayDate(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}
const validDay = (s: string) =>
  typeof s === "string" &&
  /^\d{4}-\d{1,2}-\d{1,2}$/.test(s) &&
  localDay(dayDate(s)) === s;
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
function validRecord(v?: RecordTotals) {
  return (
    v === undefined ||
    (!!v &&
      [v.added, v.removed, v.ms, v.ai].every(natural) &&
      v.ai <= v.added &&
      (v.legacy === undefined || Number.isSafeInteger(v.legacy)) &&
      Number.isSafeInteger(net(v)))
  );
}
export function validWriting(log?: WritingLog) {
  return (
    log === undefined ||
    (!!log?.days &&
      typeof log.days === "object" &&
      !Array.isArray(log.days) &&
      (log.target === undefined || (natural(log.target) && log.target > 0)) &&
      Object.entries(log.days).every(
        ([key, day]) =>
          validDay(key) &&
          !!day &&
          typeof day === "object" &&
          !Array.isArray(day) &&
          validRecord(day.body) &&
          validRecord(day.rough) &&
          (day.finalized === undefined ||
            (Array.isArray(day.finalized) &&
              day.finalized.every((id) => typeof id === "string" && !!id))),
      ))
  );
}
// Only the last day with a baseline is recoverable. The old format did not
// distinguish a zero balance from a day with directory-only changes.
export function startWriting(book: Book): WritingLog {
  if (book.writing) return book.writing;
  const log: WritingLog = { days: {} };
  for (const rough of [false, true]) {
    const old = rough ? book.roughDaily : book.daily;
    if (!old || !validDay(old.date) || !natural(old.baseline)) continue;
    const legacy = bookWords(book, rough) - old.baseline;
    if (legacy)
      (log.days[old.date] ??= {})[modeKey(rough)] = { ...blank(), legacy };
  }
  delete book.daily;
  delete book.roughDaily;
  return (book.writing = log);
}
export function todayWords(book: Book, total: number, rough = false) {
  const date = localDay();
  const record = book.writing?.days?.[date]?.[modeKey(rough)];
  if (record) return net(record);
  const old = rough ? book.roughDaily : book.daily;
  return old?.date === date && natural(old.baseline) ? total - old.baseline : 0;
}
export function addChange(
  log: WritingLog,
  rough: boolean,
  change: Change,
  ai = false,
  date = localDay(),
) {
  if (!change.added && !change.removed) return;
  const day = (log.days[date] ??= {});
  const current = (day[modeKey(rough)] ??= blank());
  current.added += change.added;
  current.removed += change.removed;
  if (ai) current.ai += change.added;
}
// Trim unchanged edges of a replacement (including IME recomposition).
export function changedText(a: string, b: string): Change {
  let i = 0,
    j = a.length,
    k = b.length;
  while (i < j && i < k && a[i] === b[i]) i++;
  while (j > i && k > i && a[j - 1] === b[k - 1]) {
    j--;
    k--;
  }
  const from = a.slice(i, j).replace(/\s/g, ""),
    to = b.slice(i, k).replace(/\s/g, "");
  return from === to
    ? { added: 0, removed: 0 }
    : { added: to.length, removed: from.length };
}
// Read each changed range in its own step's coordinate space. A transaction
// may replace multiple disjoint passages or also contain mark-only steps.
export function editorChange(
  tr: Transaction,
  oldText: string,
  text: string,
  delta: number,
): Change {
  let added = 0,
    removed = 0;
  tr.mapping.maps.forEach((map, i) => {
    const prev = tr.docs[i],
      next = tr.docs[i + 1] ?? tr.doc;
    map.forEach((a, b, c, d) => {
      const change = changedText(
        prev.textBetween(a, b, "\n"),
        next.textBetween(c, d, "\n"),
      );
      added += change.added;
      removed += change.removed;
    });
  });
  // Appended editor transactions can change the final text after this map.
  if (added - removed !== delta) return changedText(oldText, text);
  if (
    !delta &&
    added &&
    oldText.split("\n").sort().join("\n") === text.split("\n").sort().join("\n")
  )
    return { added: 0, removed: 0 };
  return { added, removed };
}
export function chapterChanges(
  log: WritingLog,
  before: Chapter[],
  after: Chapter[],
  date = localDay(),
) {
  const old = new Map(before.map((c) => [c.id, c]));
  function compare(a?: Chapter, b?: Chapter) {
    if (a === b) return;
    for (const rough of [false, true]) {
      const prev = (rough ? a?.rough : a)?.text ?? "";
      const next = (rough ? b?.rough : b)?.text ?? "";
      if (prev !== next)
        addChange(log, rough, changedText(prev, next), false, date);
    }
  }
  for (const c of after) {
    compare(old.get(c.id), c);
    old.delete(c.id);
  }
  for (const c of old.values()) compare(c);
}
// Restore content, never roll the author's calendar or target back in time.
// Stage on the copy so a failed checkpoint/save cannot advance the live log.
export function stageWriting(
  book: Book,
  next: Book,
  replacement?: {
    rough: boolean;
    term: string;
    value: string;
    matches: number;
  },
) {
  const log = structuredClone(book.writing ?? startWriting({ ...book }));
  if (replacement) {
    const { term, value, rough, matches } = replacement;
    const change = changedText(term, value);
    const delta = bookWords(next, rough) - bookWords(book, rough);
    if ((change.added - change.removed) * matches === delta)
      addChange(log, rough, {
        added: change.added * matches,
        removed: change.removed * matches,
      });
    else chapterChanges(log, book.chapters, next.chapters);
  } else chapterChanges(log, book.chapters, next.chapters);
  delete next.daily;
  delete next.roughDaily;
  next.writing = log;
}
export function stageFinalized(book: Book, ids: string[], date = localDay()) {
  const log = structuredClone(book.writing ?? startWriting({ ...book }));
  const day = (log.days[date] ??= {});
  day.finalized = [...new Set([...(day.finalized ?? []), ...ids])];
  return log;
}
export const idleLimit = 30000;
export function session() {
  return { start: Date.now(), last: 0, active: 0, words: 0 };
}
export type Session = ReturnType<typeof session>;
// One clock for both editor panes. Stop at the local day's end so an idle
// window over midnight never creates an activity record on a new date.
export function writingClock(
  book: Book,
  onActive?: (date: string, ms: number) => void,
) {
  let pending:
    | {
        stats: Session;
        date: string;
        rough: boolean;
        eligible: boolean;
        end: number;
      }
    | undefined;
  function pause(now = Date.now()) {
    if (!pending) return false;
    const { stats, date, rough, end, eligible } = pending;
    pending = undefined;
    const ms = Math.max(0, Math.min(now, end) - stats.last);
    stats.last = 0;
    stats.active += ms;
    const day = book.writing?.days[date]?.[modeKey(rough)];
    if (day) day.ms += ms;
    if (ms && eligible) onActive?.(date, ms);
    return !!ms;
  }
  function begin(
    stats: Session,
    rough: boolean,
    now = new Date(),
    eligible = true,
  ) {
    pause(now.getTime());
    stats.last = now.getTime();
    const tomorrow = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    pending = {
      stats,
      date: localDay(now),
      rough,
      eligible,
      end: Math.min(stats.last + idleLimit, tomorrow.getTime()),
    };
  }
  return { begin, pause };
}
export function summarize(days: (Day | undefined)[], scope: Scope) {
  const result = { ...blank(), days: 0, finalized: 0 };
  const ids = new Set<string>();
  for (const day of days) {
    if (!day) continue;
    for (const id of day.finalized ?? []) ids.add(id);
    const records = scope === "both" ? [day.body, day.rough] : [day[scope]];
    if (records.some(Boolean)) result.days++;
    for (const v of records)
      if (v) {
        result.added += v.added;
        result.removed += v.removed;
        result.ai += v.ai;
        result.ms += v.ms;
        if (v.legacy !== undefined)
          result.legacy = (result.legacy ?? 0) + v.legacy;
      }
  }
  result.finalized = ids.size;
  return { ...result, net: net(result) };
}
export function monthDates(date: Date) {
  const y = date.getFullYear(),
    m = date.getMonth();
  return Array.from(
    { length: new Date(y, m + 1, 0).getDate() },
    (_, i) => new Date(y, m, i + 1, 12),
  );
}
export function streak(log: WritingLog, scope: Scope, asOf: Date) {
  const date = new Date(asOf);
  let n = 0;
  while (summarize([log.days[localDay(date)]], scope).days) {
    n++;
    date.setDate(date.getDate() - 1);
  }
  return n;
}
