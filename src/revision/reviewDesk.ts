import { fingerprint } from "../story/memory";
import type { Chapter } from "../library/shelf";
import type { Book } from "../library/shelf";
import type { NoteItem } from "../editor/notesData";

export type ReviewScope =
  | { kind: "volume"; volume: string }
  | { kind: "range" | "manual"; ids: string[] };
export type ReviewRound = {
  scope?: ReviewScope;
  checked?: Record<string, string>;

  id: string;
  name: string;
  done: string[];
  snapshot?: string;
};
export type RevisionDesk = { rounds: ReviewRound[]; active: string };
export type ReviewView = {
  bookId: string;
  recheck: string[];
  report?: import("./reviewOverview").ReviewReport;

  desk: RevisionDesk;
  chapters: { id: string; title: string; volume: string; sealed: boolean }[];
  volumes: { id: string; title: string }[];
  message?: string;
  error?: string;
};
export type RoundEdit =
  | { op: "create"; name: string; scope?: ReviewScope }
  | { op: "rename"; id: string; name: string }
  | { op: "select" | "delete"; id: string }
  | { op: "mark"; id: string; chapter: string; done: boolean }
  | { op: "confirm"; id: string; chapter: string }
  | { op: "snapshot"; id: string };
export type ReviewAction = { type: "review" } & (
  | RoundEdit
  | { op: "overview"; id: string; key: string; token: string; rough: boolean }
  | { op: "dismissOverview" }
  | { op: "go"; chapter: string; rough?: boolean }
  | {
      op: "compare";
      id: string;
      chapter: string;
      rough?: boolean;
      previewOnly?: boolean;
      key?: string;
    }
  | { op: "replace" }
  | { op: "consistency" }
  | { op: "versions" }
);
export const emptyDesk: RevisionDesk = { rounds: [], active: "" };
export const reviewNameLimit = 36;
const text = (s: unknown): s is string => typeof s === "string" && !!s.trim();
function validName(s: unknown): s is string {
  return text(s) && s.length <= reviewNameLimit && !/[\x00-\x1f\x7f]/.test(s);
}
const stampCache = new WeakMap<
  Chapter,
  { title: string; body: string; rough: string; stamp: string }
>();
function reviewStamp(c: Chapter) {
  const cached = stampCache.get(c),
    rough = c.rough?.text ?? "";
  if (
    cached &&
    cached.title === c.title &&
    cached.body === c.text &&
    cached.rough === rough
  )
    return cached.stamp;
  const stamp = [c.title, c.text, rough].map(fingerprint).join("/");
  stampCache.set(c, { title: c.title, body: c.text, rough, stamp });
  return stamp;
}
function validScope(scope: ReviewScope | undefined) {
  if (scope === undefined) return true;
  if (scope?.kind === "volume") return text(scope.volume);
  return (
    (scope?.kind === "range" || scope?.kind === "manual") &&
    Array.isArray(scope.ids) &&
    !!scope.ids.length &&
    scope.ids.every(text) &&
    new Set(scope.ids).size === scope.ids.length
  );
}
function validChecks(r: ReviewRound) {
  if (r.checked === undefined) return true;
  const done = new Set(r.done);
  return (
    !!r.checked &&
    typeof r.checked === "object" &&
    !Array.isArray(r.checked) &&
    Object.entries(r.checked).every(
      ([key, value]) =>
        done.has(key) &&
        typeof value === "string" &&
        /^\d+\.\d+\.\d+(?:\/\d+\.\d+\.\d+){2}$/.test(value),
    )
  );
}
export function inReviewScope(scope?: ReviewScope) {
  if (!scope) return () => true;
  if (scope.kind === "volume")
    return (c: { volume?: string }) => c.volume === scope.volume;
  const wanted = new Set(scope.ids);
  return (c: { id?: string }) => wanted.has(c.id!);
}
export function nextReviewChapter(
  ids: string[],
  after: string,
  done: Set<string>,
  recheck: Set<string>,
) {
  const start = ids.indexOf(after);
  for (let step = 1; step <= ids.length; step++) {
    const id = ids[(start + step) % ids.length];
    if (!done.has(id) || recheck.has(id)) return id;
  }
  return undefined;
}
export function validRevisionDesk(
  value: unknown,
): value is RevisionDesk | undefined {
  if (value === undefined) return true;
  const desk = value as RevisionDesk;
  if (!Array.isArray(desk?.rounds)) return false;
  const ids = new Set<string>(),
    names = new Set<string>();
  for (const r of desk.rounds) {
    if (
      !text(r?.id) ||
      ids.has(r.id) ||
      !validName(r.name) ||
      names.has(r.name.trim()) ||
      !Array.isArray(r.done) ||
      !r.done.every(text) ||
      new Set(r.done).size !== r.done.length ||
      !validScope(r.scope) ||
      !validChecks(r) ||
      (r.snapshot !== undefined &&
        (typeof r.snapshot !== "string" ||
          !/^\d{13}-manual\.gz$/.test(r.snapshot)))
    )
      return false;
    ids.add(r.id);
    names.add(r.name.trim());
  }
  return ids.size ? ids.has(desk.active) : desk.active === "";
}
export function reviewView(book: Book): ReviewView {
  if (!validRevisionDesk(book.revisionDesk))
    return {
      bookId: book.id,
      recheck: [],
      desk: emptyDesk,
      chapters: [],
      volumes: [],
      error: "修订记录损坏，已停止写入。请检查备份。",
    };
  const desk = book.revisionDesk ?? emptyDesk;
  const round = desk.rounds.find((r) => r.id === desk.active);
  const checks = round?.checked;
  const recheck = checks
    ? book.chapters
        .filter(inReviewScope(round.scope))
        .filter(
          (c) =>
            Object.hasOwn(checks, c.id!) && checks[c.id!] !== reviewStamp(c),
        )
        .map((c) => c.id!)
    : [];
  return {
    bookId: book.id,
    recheck,
    desk,
    chapters: book.chapters.map((c) => ({
      id: c.id!,
      title: c.title,
      volume: c.volume ?? "",
      sealed: !!c.sealed,
    })),
    volumes: (book.volumes ?? []).map(({ id, title }) => ({ id, title })),
  };
}
export function isReviewTask(item: NoteItem) {
  return item.kind === "待修改" || item.kind === "待核对";
}
// Store chapter identities so reordering and recycling do not move a checkmark.
export function editRound(
  book: Book,
  edit: RoundEdit,
  capture?: (name: string) => string,
): RevisionDesk {
  if (!validRevisionDesk(book.revisionDesk))
    throw Error("修订记录损坏，请检查备份。");
  const { rounds, active } = book.revisionDesk ?? emptyDesk;
  if (edit.op === "create" || edit.op === "rename") {
    if (!validName(edit.name)) throw Error("请填写有效的轮次名称。");
    const name = edit.name.trim();
    if (
      rounds.some(
        (r) =>
          r.name.trim() === name && (edit.op === "create" || edit.id !== r.id),
      )
    )
      throw Error("已有同名修订轮次，请换一个名称。");
    if (edit.op === "create") {
      const id = crypto.randomUUID();
      if (!validScope(edit.scope)) throw Error("修订范围无效。");
      const members = book.chapters.filter(inReviewScope(edit.scope));
      if (
        !members.length ||
        (edit.scope &&
          edit.scope.kind !== "volume" &&
          members.length !== edit.scope.ids.length)
      )
        throw Error("修订范围中的章节已变化，请重新选择。");
      if (edit.scope?.kind === "range") {
        const first = book.chapters.indexOf(members[0]);
        if (
          book.chapters.indexOf(members.at(-1)!) !==
          first + members.length - 1
        )
          throw Error("章节区间已变化，请重新选择。");
      }
      return {
        active: id,
        rounds: [
          ...rounds,
          { id, name, done: [], ...(edit.scope && { scope: edit.scope }) },
        ],
      };
    }
  }
  const row = rounds.find((r) => r.id === edit.id);
  if (!row || (edit.op !== "select" && active !== row.id))
    throw Error("轮次已变化，请重新选择。");
  if (edit.op === "select") return { rounds, active: row.id };
  if (edit.op === "delete") {
    const keep = rounds.filter((r) => r !== row);
    return { rounds: keep, active: keep.at(-1)?.id ?? "" };
  }
  const next = { ...row };
  if (edit.op === "mark" || edit.op === "confirm") {
    const chapter = book.chapters.find((c) => c.id === edit.chapter);
    if (!chapter || !inReviewScope(row.scope)(chapter))
      throw Error("章节不在当前修订范围内。");
    const done = new Set(row.done);
    if (
      (edit.op === "mark" && typeof edit.done !== "boolean") ||
      (edit.op === "confirm" && !done.has(edit.chapter))
    )
      throw Error("章节进度已变化，请重新核对。");
    const checked = { ...row.checked };
    if (edit.op === "confirm" || edit.done) {
      if (edit.op === "confirm" || !done.has(edit.chapter))
        next.checked = { ...checked, [edit.chapter]: reviewStamp(chapter) };
      done.add(edit.chapter);
    } else {
      done.delete(edit.chapter);
      delete checked[edit.chapter];
      next.checked = checked;
    }
    next.done = [...done];
  } else if (edit.op === "snapshot" && capture)
    next.snapshot = capture(row.name);
  else if (edit.op === "rename") next.name = edit.name.trim();
  else throw Error("无效的修订操作。");
  const desk = { active, rounds: rounds.map((r) => (r === row ? next : r)) };
  if (!validRevisionDesk(desk)) throw Error("修订记录无效。");
  return desk;
}
