import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import {
  AllSelection,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { readMarks } from "./notesData";
import { detached } from "../ai/creation/aiEdits";
import type { EditorFlags } from "./editorPrefs";

export const pairs = new Map(
  [
    "“”",
    "‘’",
    "「」",
    "『』",
    "《》",
    "〈〉",
    "（）",
    "【】",
    "〔〕",
    "〖〗",
    "()",
    "[]",
    "{}",
  ].map((pair) => [pair[0], pair[1]]),
);
const ends = new Set(pairs.values());
function select(tr: Transaction, from: number, to = from) {
  tr.setSelection(
    TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(to)),
  );
  return closeHistory(tr.scrollIntoView());
}
export function punctuation(
  state: EditorState,
  key: string,
  prefs: Pick<EditorFlags, "pairs" | "wrap">,
) {
  const end = pairs.get(key);
  if (!end && !ends.has(key) && key !== "Backspace") return;
  const selection = state.selection;
  const s =
    selection instanceof AllSelection
      ? TextSelection.create(state.doc, 1, state.doc.content.size - 1)
      : selection;
  if (!(s instanceof TextSelection)) return;
  const { from, to, $from } = s;
  const tr = state.tr;
  if (!s.empty) {
    if (!prefs.wrap || !end) return;
    // Insert around the original slice so that styled spans, annotations and line breaks survive.
    tr.insertText(end, to, to).insertText(key, from, from);
    return select(tr, s.anchor + 1, s.head + 1);
  }
  if (!prefs.pairs) return;
  const n = $from.parentOffset,
    p = $from.parent;
  const before = n ? p.textBetween(n - 1, n, "", "\n") : "",
    after = n < p.content.size ? p.textBetween(n, n + 1, "", "\n") : "";
  if (key === "Backspace" && before && pairs.get(before) === after)
    return select(tr.delete(from - 1, to + 1), from - 1);
  if (ends.has(key) && after === key) return select(tr, from + 1);
  if (end) return select(tr.insertText(key + end, from, to), from + 1);
}
// Keep displaced anchors on the document so undo restores the original text and annotations together.
function detachRange(tr: Transaction, doc: PMNode, from: number, to: number) {
  if (from === to) return;
  const pending = detached(doc).slice();
  for (const { from: a, to: b, uid, memo, kind, done } of readMarks(doc)) {
    if (b <= from || a >= to) continue;
    tr.removeMark(a, b, doc.type.schema.marks.note);
    pending.push({
      uid,
      memo,
      kind,
      done,
      text: doc.textBetween(a, b, "\n", "\n"),
    });
  }
  if (pending.length !== detached(doc).length)
    tr.setDocAttribute("detached", pending);
}
export function pasteText(state: EditorState, text: string) {
  if (!text) return;
  const { schema, tr, selection } = state;
  detachRange(tr, state.doc, selection.from, selection.to);
  const localNotes = selection.empty
    ? selection.$from.marks().filter((m) => m.type.name === "note")
    : [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const nodes = lines.map((s) =>
    schema.nodes.paragraph.create(
      null,
      s ? schema.text(s, localNotes) : undefined,
    ),
  );
  tr.replaceSelection(new Slice(Fragment.fromArray(nodes), 1, 1));
  return closeHistory(tr.scrollIntoView());
}
export type ParagraphAction = "up" | "down" | "duplicate" | "remove";
function blockSpan(state: EditorState, all = false) {
  const { selection, doc } = state;
  const start = all
    ? 0
    : Math.min(selection.$from.index(0), doc.childCount - 1);
  const atNext =
    !selection.empty &&
    selection.$to.depth === 1 &&
    selection.$to.parentOffset === 0;
  const end = all
    ? doc.childCount
    : Math.min(
        doc.childCount,
        Math.max(start + 1, selection.$to.index(0) + (atNext ? 0 : 1)),
      );
  const blocks: PMNode[] = [];
  const offsets: number[] = [];
  doc.forEach((node, pos) => {
    blocks.push(node);
    offsets.push(pos);
  });
  offsets.push(doc.content.size);
  if (blocks.some((b) => b.type.name !== "paragraph"))
    throw Error("仅支持普通文字段落。");
  return {
    start,
    end,
    blocks,
    offsets,
    from: offsets[start],
    to: offsets[end],
  };
}
function splitMark(doc: PMNode, bounds: number[]) {
  return readMarks(doc).some((n) =>
    bounds.some((pos) => n.from < pos && n.to > pos),
  );
}
function withoutNotes(block: PMNode) {
  const content: PMNode[] = [];
  block.forEach((node) =>
    content.push(node.mark(node.marks.filter((m) => m.type.name !== "note"))),
  );
  return block.copy(Fragment.fromArray(content));
}
export function paragraphChange(state: EditorState, action: ParagraphAction) {
  const { tr, doc, selection } = state;
  const { start, end, from, to, blocks, offsets } = blockSpan(state);
  const group = blocks.slice(start, end);
  if (
    (action === "up" && !start) ||
    (action === "down" && end === blocks.length)
  )
    return;
  let delta = 0;
  if (action === "duplicate") {
    if (splitMark(doc, [to]))
      throw Error("插入位置位于跨段批注内，请选择完整批注所在段落。");
    tr.insert(to, group.map(withoutNotes));
    delta = to - from;
  } else if (action === "remove") {
    if (splitMark(doc, [from, to]))
      throw Error("所选段落包含部分跨段批注，请选中整条批注。");
    detachRange(tr, doc, from, to);
    tr.replaceWith(
      from,
      to,
      group.length === blocks.length
        ? state.schema.nodes.paragraph.create()
        : [],
    );
    return select(tr, Math.min(from + 1, tr.doc.content.size - 1));
  } else {
    const up = action === "up",
      neighbor = blocks[up ? start - 1 : end];
    const left = up ? offsets[start - 1] : from,
      right = up ? to : offsets[end + 1];
    if (splitMark(doc, [left, from, to, right]))
      throw Error("移动会拆开跨段批注，请选中完整范围。");
    tr.replaceWith(
      left,
      right,
      up ? [...group, neighbor] : [neighbor, ...group],
    );
    delta = up ? -neighbor.nodeSize : neighbor.nodeSize;
  }
  const move = (pos: number) =>
    Math.max(from + 1, Math.min(to - 1, pos)) + delta;
  return select(tr, move(selection.anchor), move(selection.head));
}
export type TidyOptions = {
  all: boolean;
  trim: boolean;
  spaces: boolean;
  han: boolean;
  blanks: "keep" | "one" | "none";
  breaks: boolean;
};
export const defaultTidy: TidyOptions = {
  all: true,
  trim: true,
  spaces: true,
  han: false,
  blanks: "one",
  breaks: false,
};
export type TidyPreview = {
  from: number;
  to: number;
  blocks: PMNode[];
  beforeCount: number;
  changed: number;
  skipped: number;
  examples: { line: number; before: string; after: string }[];
};
const lineText = (n: PMNode) => n.textBetween(0, n.content.size, "", "\n");
function tidyLine(block: PMNode, prefs: TidyOptions) {
  const original = lineText(block),
    cuts: { from: number; to: number }[] = [];
  for (const match of original.matchAll(/[ \t\u00a0\u3000]+/g)) {
    const from = match.index!,
      to = from + match[0].length;
    const edge =
      from === 0 ||
      to === original.length ||
      original[from - 1] === "\n" ||
      original[to] === "\n";
    const han = /\p{Script=Han}/u;
    if (
      (prefs.trim && edge) ||
      (prefs.han &&
        han.test(original[from - 1] ?? "") &&
        han.test(original[to] ?? ""))
    )
      cuts.push({ from, to });
    else if (!edge && prefs.spaces && match[0].length > 1)
      cuts.push({ from: from + 1, to });
  }
  if (!cuts.length) return block;
  // Copy original inline nodes so surviving characters keep all formatting.
  let content = Fragment.empty,
    cursor = 0;
  for (const cut of cuts) {
    content = content.append(block.content.cut(cursor, cut.from));
    cursor = cut.to;
  }
  return block.copy(content.append(block.content.cut(cursor)));
}
function splitBreaks(block: PMNode) {
  const lines: PMNode[] = [];
  let offset = 0;
  block.forEach((n, pos) => {
    if (n.type.name === "hardBreak") {
      lines.push(block.cut(offset, pos));
      offset = pos + n.nodeSize;
    }
  });
  lines.push(block.cut(offset));
  return lines;
}
export function previewTidy(
  state: EditorState,
  prefs: TidyOptions,
): TidyPreview {
  const { blocks, start, end, from, to, offsets } = blockSpan(state, prefs.all);
  const result: PMNode[] = [],
    examples: TidyPreview["examples"] = [];
  let changed = 0,
    skipped = 0,
    blank = false;
  const marks = readMarks(state.doc);
  let m = 0;
  for (let i = start; i < end; i++) {
    const block = blocks[i];
    while (m < marks.length && marks[m].to <= offsets[i]) m++;
    if (m < marks.length && marks[m].from < offsets[i + 1]) {
      result.push(block);
      skipped++;
      blank = false;
      continue;
    }
    const next: PMNode[] = [];
    for (const piece of prefs.breaks ? splitBreaks(block) : [block]) {
      const cleaned = tidyLine(piece, prefs),
        empty = !lineText(cleaned).trim();
      if (
        empty &&
        (prefs.blanks === "none" || (prefs.blanks === "one" && blank))
      )
        continue;
      blank = empty;
      next.push(cleaned);
    }
    if (next.length !== 1 || !block.eq(next[0])) {
      changed++;
      if (examples.length < 8)
        examples.push({
          line: i + 1,
          before: lineText(block),
          after: next.length ? next.map(lineText).join("\n") : "〔删除空段〕",
        });
    }
    result.push(...next);
  }
  if (!result.length && start === 0 && end === blocks.length)
    result.push(state.schema.nodes.paragraph.create());
  if (
    result.length === end - start &&
    result.every((block, i) => block.eq(blocks[i + start]))
  ) {
    changed = 0;
    examples.length = 0;
  }
  return {
    from,
    to,
    blocks: result,
    beforeCount: end - start,
    changed,
    skipped,
    examples,
  };
}
export function tidyChange(state: EditorState, plan: TidyPreview) {
  if (!plan.changed) return;
  const tr = state.tr.replaceWith(plan.from, plan.to, plan.blocks);
  if (tr.doc.eq(state.doc)) return;
  return select(tr, Math.min(plan.from + 1, tr.doc.content.size - 1));
}
