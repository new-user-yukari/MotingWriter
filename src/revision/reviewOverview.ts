import type { Schema } from "@tiptap/pm/model";
import type { Book, Chapter } from "../library/shelf";
import { compareManuscripts } from "./versionDiff";
import { count } from "../editor/counts";
import { inReviewScope, type ReviewRound } from "./reviewDesk";

export type ReviewDelta = {
  id: string;
  title: string;
  oldTitle?: string;
  kind: "新增" | "删除" | "修改" | "未改";
  added: number;
  removed: number;
  inScope: boolean;
  newDraft?: boolean;
  error?: boolean;
};
export type ReviewReport = {
  token: string;
  rows: ReviewDelta[];
  error?: string;
};
// Snapshot just the chapter references used by the diff. Editor transactions
// replace manuscript bodies, so a later keystroke won't mix two states in one scan.
export async function overview(
  source: Book,
  book: Book,
  round: ReviewRound,
  rough: boolean,
  schema: Schema,
  signal: AbortSignal,
) {
  const current = book.chapters.map((c) => ({
    ...c,
    rough: c.rough && { ...c.rough },
  }));
  const before = new Map(source.chapters.map((c) => [c.id, c]));
  const rows: ReviewDelta[] = [];
  const inside = inReviewScope(round.scope);
  const text = (c: Chapter) => (rough ? (c.rough?.text ?? "") : c.text);
  let start = performance.now();
  for (const c of current) {
    if (performance.now() - start > 14) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      start = performance.now();
    }
    signal.throwIfAborted();
    const old = before.get(c.id);
    before.delete(c.id);
    const row: ReviewDelta = {
      id: c.id!,
      title: c.title,
      kind: "未改",
      added: 0,
      removed: 0,
      inScope: inside(c),
    };
    if (!old) {
      row.kind = "新增";
      row.added = count(text(c));
    } else {
      if (old.title !== c.title || old.volume !== c.volume) {
        row.kind = "修改";
        row.oldTitle = old.title;
      }
      if (rough && !old.rough) row.newDraft = true;
      if (text(c) !== text(old)) {
        row.kind = "修改";
        if (row.newDraft) row.added = count(text(c));
        else
          try {
            const { view } = compareManuscripts(
              { ...source, chapters: [old] },
              { ...book, chapters: [c] },
              c.id!,
              rough,
              "",
              schema,
            );
            row.added = view.added;
            row.removed = view.removed;
          } catch {
            row.error = true;
          }
      }
    }
    rows.push(row);
  }
  for (const c of before.values())
    rows.push({
      id: c.id!,
      title: c.title,
      kind: "删除",
      added: 0,
      removed: count(text(c)),
      inScope: inside(c),
    });
  return rows;
}
