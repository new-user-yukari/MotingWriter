import { Extension, type Editor } from "@tiptap/core";
import type { Node, Schema } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import type { Plan, Quote } from "./ai";

// Store detached notes on the document, so undo, redo and chapter recovery
// move them together with the exact revision that lost their anchors.
export type Detached = Pick<Quote, "uid" | "memo" | "text" | "kind" | "done">;
export const DetachedNotes = Extension.create({
  name: "detachedNotes",
  addGlobalAttributes() {
    return [
      {
        types: ["doc"],
        attributes: { detached: { default: null, rendered: false } },
      },
    ];
  },
});
export function detached(doc: Node): Detached[] {
  return doc.attrs.detached ?? [];
}
export function resolveNote(ed: Editor, index: number, attach: boolean) {
  const {
    tr,
    schema,
    selection: { from, to },
  } = ed.state;
  const pending = detached(tr.doc).slice();
  const note = pending[index];
  if (!note) return;
  if (attach) {
    if (from === to || tr.doc.rangeHasMark(from, to, schema.marks.note)) return;
    tr.addMark(
      from,
      to,
      schema.marks.note.create({ ...note, uid: crypto.randomUUID() }),
    );
  }
  pending.splice(index, 1);
  tr.setDocAttribute("detached", pending.length ? pending : null);
  ed.view.dispatch(closeHistory(tr));
}
// Paragraphs are flat text blocks. Each line break between two paragraphs
// consumes one plain-text character and two ProseMirror positions.
function uniqueSpan(text: string, needle: string) {
  const start = text.indexOf(needle);
  if (!needle.trim() || start < 0 || text.indexOf(needle, start + 1) !== -1)
    return;
  const pos = (at: number) => at + text.slice(0, at).split("\n").length;
  return { from: pos(start), to: pos(start + needle.length) };
}
export function draftParagraphs(schema: Schema, text: string) {
  return text
    .split(/\r?\n/)
    .map((line) =>
      schema.nodes.paragraph.create(null, line ? schema.text(line) : undefined),
    );
}
export function composeTransaction(ed: Editor, text: string, append: boolean) {
  const { tr, schema } = ed.state;
  if (!text.trim() || (!append && tr.doc.textContent.length))
    throw Error("起稿需要空稿，请重新核对。");
  const paragraphs = draftParagraphs(schema, text);
  if (append) tr.insert(tr.doc.content.size, paragraphs);
  else tr.replaceWith(0, tr.doc.content.size, paragraphs);
  return closeHistory(tr);
}
export function draftTransaction(
  ed: Editor,
  plan: Plan,
  quotes: Quote[],
  text: string,
) {
  const { schema, tr } = ed.state;
  const paragraphs = draftParagraphs(schema, text);
  if (plan.append) {
    tr.insert(tr.doc.content.size, paragraphs);
    return closeHistory(tr);
  }

  const updated = text.replace(/\r\n/g, "\n");
  const pending = detached(tr.doc).slice();
  tr.replaceWith(0, tr.doc.content.size, paragraphs);
  for (const { uid, memo, text, kind, done } of quotes) {
    const hit =
      uniqueSpan(
        plan.toRough ? (plan.data.本章粗稿 ?? "") : plan.data.本章正文,
        text,
      ) && uniqueSpan(updated, text);
    if (!hit || tr.doc.rangeHasMark(hit.from, hit.to, schema.marks.note))
      pending.push({
        uid,
        text,
        memo,
        ...(kind && { kind }),
        ...(done !== undefined && { done }),
      });
    else
      tr.addMark(
        hit.from,
        hit.to,
        schema.marks.note.create({ uid, memo, kind, done }),
      );
  }
  if (pending.length) tr.setDocAttribute("detached", pending);
  return closeHistory(tr);
}
