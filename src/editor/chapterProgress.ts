import { stageFinalized } from "./writingStats";
import type { Book, Chapter } from "../library/shelf";
import { Plugin, type Transaction } from "@tiptap/pm/state";
import { Extension } from "@tiptap/core";
import { AddMarkStep, RemoveMarkStep } from "@tiptap/pm/transform";

export const stages = [
  "未写",
  "写作中",
  "初稿完成",
  "修订中",
  "已定稿",
] as const;
export type Stage = (typeof stages)[number];
export type StageChoice = Stage | "解除保护";
export function chapterStage(c: Chapter): Stage {
  return c.stage ?? (c.text.trim() || c.rough?.text.trim() ? "写作中" : "未写");
}
export function validStage(c: Chapter) {
  return (
    (c.stage === undefined || stages.includes(c.stage)) &&
    (c.sealed === undefined || typeof c.sealed === "boolean") &&
    (!c.sealed || c.stage === "已定稿")
  );
}
export const protectedMessage =
  "章节已启用定稿保护，请先在目录的「管理 → 调整进度」中解除保护。";
export function guardChapter(c: Chapter) {
  if (c.sealed) throw Error(protectedMessage);
}
// Annotation-only transactions may still be made while reading the locked manuscript.
export function allowedTransaction(c: Chapter, tr: Transaction) {
  return (
    !c.sealed ||
    !tr.docChanged ||
    tr.steps.every(
      (s) =>
        (s instanceof AddMarkStep || s instanceof RemoveMarkStep) &&
        s.mark.type.name === "note",
    )
  );
}
export const protection = (chapter: Chapter) =>
  Extension.create({
    name: "finalProtection",
    addProseMirrorPlugins() {
      return [
        new Plugin({
          filterTransaction: (tr) => allowedTransaction(chapter, tr),
        }),
      ];
    },
  });
export function protectExisting(b: Book, next: Book) {
  const chapters = new Map(next.chapters.map((c) => [c.id, c]));
  for (const c of b.chapters) {
    if (!c.sealed) continue;
    const other = chapters.get(c.id);
    if (
      !other?.sealed ||
      other.stage !== "已定稿" ||
      other.title !== c.title ||
      other.volume !== c.volume ||
      other.text !== c.text ||
      other.rough?.text !== c.rough?.text ||
      ((other.body !== c.body || other.rough?.body !== c.rough?.body) &&
        JSON.stringify([other.body, other.rough?.body]) !==
          JSON.stringify([c.body, c.rough?.body]))
    )
      throw Error(`《${c.title}》${protectedMessage}`);
  }
}
export function progressBatch(
  book: Book,
  ids: string[],
  stage: StageChoice,
  seal: boolean,
) {
  const wanted = new Set(ids);
  if (
    !wanted.size ||
    wanted.size !== ids.length ||
    (!stages.includes(stage as Stage) && stage !== "解除保护")
  )
    throw Error("请核对所选章节和状态。");
  const patches = book.chapters
    .filter((c) => wanted.has(c.id!))
    .map((c) => {
      if (stage === "解除保护") return { c, patch: { sealed: false } };
      if (c.sealed && (stage !== "已定稿" || !seal))
        throw Error(`《${c.title}》请先选择「解除保护」，再调整状态。`);
      return { c, patch: { stage, sealed: stage === "已定稿" && seal } };
    });
  if (patches.length !== wanted.size) throw Error("目录已变化，请重新选择。");
  const changes = patches.filter(
    ({ c, patch }) =>
      ("stage" in patch && patch.stage !== c.stage) ||
      !!c.sealed !== patch.sealed,
  );
  if (!changes.length) throw Error("所选章节没有需要修改的状态。");
  const map = new Map(changes.map(({ c, patch }) => [c, patch]));
  const next = {
    ...book,
    chapters: book.chapters.map((c) =>
      map.has(c) ? { ...c, ...map.get(c) } : c,
    ),
  };
  const finalized = changes
    .filter(({ c }) => stage === "已定稿" && c.stage !== "已定稿")
    .map(({ c }) => c.id!);
  if (finalized.length) next.writing = stageFinalized(book, finalized);
  return {
    next,
    commit: () => {
      if (finalized.length) book.writing = next.writing;
      for (const { c, patch } of changes) Object.assign(c, patch);
    },
  };
}
