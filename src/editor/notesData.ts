import type { Editor, JSONContent } from "@tiptap/core";
import type { Schema, Node } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import type { Book } from "../library/shelf";
import type { RangeNote } from "../ai/creation/ai";
import { detached } from "../ai/creation/aiEdits";
export const noteKinds = ["批注", "书签", "待修改", "待核对", "灵感"] as const;
export type NoteKind = (typeof noteKinds)[number];
export type NoteFields = { kind?: NoteKind; done?: boolean };
export type NoteItem = RangeNote & {
  chapterId: string;
  title: string;
  volume: string;
  volumeId: string;
  rough: boolean;
  text: string;
  loose?: boolean;
};
export type NoteAction = { type: "annotation"; item: NoteItem } & (
  | { op: "locate" | "remove"; fromReview?: boolean }
  | { op: "save"; memo: string; kind: NoteKind; done: boolean }
);
export function normalizedNote(attrs: Record<string, any>) {
  const kind: NoteKind = noteKinds.includes(attrs.kind) ? attrs.kind : "批注";
  return {
    uid: String(attrs.uid ?? ""),
    memo: String(attrs.memo ?? ""),
    kind,
    done: attrs.done === true,
  };
}
export function aiNote(n: NoteFields & { memo: string }) {
  return !n.done && n.kind !== "书签" && !!n.memo.trim();
}
export function readMarks(doc: Node) {
  const list: RangeNote[] = [];
  doc.descendants((node, pos) => {
    const mark = node.marks.find((m) => m.type.name === "note");
    if (!mark) return;
    const attrs = normalizedNote(mark.attrs),
      prev = list.at(-1);
    if (
      prev &&
      prev.uid === attrs.uid &&
      prev.memo === attrs.memo &&
      prev.kind === attrs.kind &&
      prev.done === attrs.done &&
      (prev.to === pos ||
        (prev.to < pos && !doc.textBetween(prev.to, pos, "", "\n")))
    )
      prev.to = pos + node.nodeSize;
    else list.push({ from: pos, to: pos + node.nodeSize, ...attrs });
  });
  return list;
}
type Snippet = RangeNote & { text: string; loose?: boolean };
const snapshots = new WeakMap<JSONContent, Snippet[]>();
function snippets(body: JSONContent, schema: Schema) {
  let cached = snapshots.get(body);
  if (cached) return cached;
  const doc = schema.nodeFromJSON(body);
  cached = readMarks(doc).map((n) => ({
    ...n,
    text: doc.textBetween(n.from, n.to, "\n", "\n"),
  }));
  for (const n of detached(doc))
    cached.push({
      ...normalizedNote(n),
      from: 0,
      to: 0,
      text: n.text,
      loose: true,
    });
  snapshots.set(body, cached);
  return cached;
}
export function bookNotes(book: Book, schema: Schema) {
  const titles = new Map(book.volumes?.map((v) => [v.id, v.title]));
  const rows: NoteItem[] = [];
  for (const c of book.chapters)
    for (const rough of [false, true]) {
      const body = rough ? c.rough?.body : c.body;
      if (!body) continue;
      for (const n of snippets(body, schema))
        rows.push({
          ...n,
          chapterId: c.id!,
          title: c.title,
          volume: titles.get(c.volume ?? "") ?? "",
          volumeId: c.volume ?? "",
          rough,
        });
    }
  return rows;
}
export function findMark(doc: Node, item: NoteItem) {
  return readMarks(doc).find(
    (n) =>
      n.uid === item.uid &&
      n.from === item.from &&
      n.to === item.to &&
      n.memo === item.memo &&
      n.kind === item.kind &&
      n.done === item.done &&
      doc.textBetween(n.from, n.to, "\n", "\n") === item.text,
  );
}
export function changeNote(
  ed: Editor,
  range: { from: number; to: number; uid?: string },
  patch?: { memo: string; kind: NoteKind; done: boolean },
) {
  const { from, to } = range,
    { tr, schema } = ed.state;
  if (
    to <= from ||
    to > tr.doc.content.size ||
    !tr.doc.textBetween(from, to, "\n", "\n").trim()
  )
    throw Error("请先选择原文。");
  const hit = readMarks(tr.doc).filter((n) => n.to > from && n.from < to);
  if (
    hit.length &&
    !(
      hit.length === 1 &&
      hit[0].from === from &&
      hit[0].to === to &&
      hit[0].uid === range.uid
    )
  )
    throw Error("选段与已有标记重叠，请重新选择。");
  if (
    patch &&
    (!noteKinds.includes(patch.kind) ||
      typeof patch.done !== "boolean" ||
      (patch.kind !== "书签" && !patch.memo.trim()))
  )
    throw Error("请填写批注内容，或选择书签。");
  tr.removeMark(from, to, schema.marks.note);
  if (patch)
    tr.addMark(
      from,
      to,
      schema.marks.note.create({
        ...patch,
        uid: range.uid || crypto.randomUUID(),
      }),
    );
  ed.view.dispatch(closeHistory(tr));
}
