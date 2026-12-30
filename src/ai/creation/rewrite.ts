import { Fragment, Slice } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import type { Editor } from "@tiptap/core";
import type { RangeNote } from "./ai";
import { detached } from "./aiEdits";
import { editingStudio } from "./editingStudio";
import type { PromptPreset } from "../prompts/prompts";
import type { Book } from "../../library/shelf";
export const modes = [
  "自定义修改",
  "扩写选段",
  "精简选段",
  "调整文风",
  "优化对白",
  "补充细节",
] as const;
export function rewriteTarget(
  ed: Editor,
  from: number,
  to: number,
  rough: boolean,
  book: Book,
  notes: RangeNote[],
  preset?: PromptPreset,
) {
  const doc = ed.state.doc;
  from = Math.max(1, from);
  to = Math.min(doc.content.size - 1, to);
  const original = doc.textBetween(from, to, "\n", "\n");
  return {
    ed,
    doc,
    from,
    to,
    rough,
    original,
    chapter: book.chapters[book.index].id,
    chapterName: book.chapters[book.index].title,
    before: doc.textBetween(Math.max(0, from - 400), from, "\n", "\n"),
    after: doc.textBetween(
      to,
      Math.min(doc.content.size, to + 400),
      "\n",
      "\n",
    ),
    notes: notes
      .filter((n) => from < n.to && to > n.from)
      .map((n) => ({ ...n, text: doc.textBetween(n.from, n.to, "\n", "\n") })),
    studio: editingStudio(book,preset,"局部改写"),
  };
}
export type RewriteTarget = ReturnType<typeof rewriteTarget>;
export function rewriteTransaction(
  t: RewriteTarget,
  text: string,
  append: boolean,
) {
  const { ed, doc, from, to } = t;
  if (
    ed.isDestroyed ||
    !ed.state.doc.eq(doc) ||
    !text.trim() ||
    !t.original.trim()
  )
    throw Error("稿件已变化，请重新选择原文。");
  const { tr, schema } = ed.state;
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) =>
      schema.nodes.paragraph.create(null, line ? schema.text(line) : undefined),
    );
  if (append) {
    tr.insert(doc.resolve(to).after(1), paragraphs);
  } else {
    const pending = detached(doc).slice();
    for (const n of t.notes) {
      tr.removeMark(n.from, n.to, schema.marks.note);
      pending.push({
        uid: n.uid,
        memo: n.memo,
        text: n.text,
        ...(n.kind && { kind: n.kind }),
        ...(n.done !== undefined && { done: n.done }),
      });
    }
    tr.replace(from, to, new Slice(Fragment.fromArray(paragraphs), 1, 1));
    if (t.notes.length) tr.setDocAttribute("detached", pending);
  }
  return closeHistory(tr.scrollIntoView());
}
