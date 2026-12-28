import { getText, getTextSerializersFromSchema } from "@tiptap/core";
import { Fragment, type Node as Doc, type Schema } from "@tiptap/pm/model";
import { Transform } from "@tiptap/pm/transform";
import type { Book, Chapter, Manuscript } from "../library/shelf";
import { differences } from "../ai/creation/coedit";
import { readMarks } from "../editor/notesData";
import { detached } from "../ai/creation/aiEdits";
import { guardChapter } from "../editor/chapterProgress";
import { addChange, startWriting } from "../editor/writingStats";
import { count } from "../editor/counts";

export type DiffBit =
  { same: string } | { id: number; old: string; now: string; notes: number };
export type DiffRow = {
  oldLine?: number;
  nowLine?: number;
  bits: DiffBit[];
  context?: string;
};
export type ComparisonView = {
  token: string;
  against: string;
  rough: boolean;
  rows: DiffRow[];
  locked: boolean;
  added: number;
  removed: number;
  issue?: string;
};
type Patch = {
  from: number;
  to: number;
  content: Fragment;
  added: number;
  removed: number;
};
type Line = { node: Doc; pos: number; text: string };
function lines(doc: Doc) {
  const result: Line[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name !== "paragraph")
      throw Error("此章包含暂不支持的段落类型。");
    const text = node.textBetween(0, node.content.size, "\n", "\n");
    if (text.length !== node.content.size)
      throw Error("段落含无法定位的内容，请核对稿件。");
    result.push({ node, pos, text });
  });
  return result;
}
// Align equal paragraphs before looking at characters. Prefix/suffix and the
// large-input path keep the matrix bounded even for a book imported as one chapter.
function anchors(a: Line[], b: Line[]) {
  const pairs: [number, number][] = [];
  let i = 0,
    j = 0,
    n = a.length,
    m = b.length;
  while (i < n && j < m && a[i].text === b[j].text) pairs.push([i++, j++]);
  while (n > i && m > j && a[n - 1].text === b[m - 1].text) {
    n--;
    m--;
  }
  if ((n - i + 1) * (m - j + 1) <= 1000000) {
    const w = m - j + 1,
      top = i,
      left = j,
      dp = new Uint32Array((n - i + 1) * w);
    for (let x = n - 1; x >= i; x--)
      for (let y = m - 1; y >= j; y--) {
        const k = (x - top) * w + y - left;
        dp[k] =
          a[x].text === b[y].text
            ? 1 + dp[k + w + 1]
            : Math.max(dp[k + 1], dp[k + w]);
      }
    while (i < n && j < m) {
      const k = (i - top) * w + j - left;
      if (a[i].text === b[j].text) pairs.push([i++, j++]);
      else if (dp[k + w] >= dp[k + 1]) i++;
      else j++;
    }
  } else {
    const positions = new Map<string, number>();
    for (let y = j; y < m; y++)
      positions.set(b[y].text, positions.has(b[y].text) ? -1 : y);
    for (let x = i; x < n; x++) {
      const y = positions.get(a[x].text);
      if (y !== undefined && y >= j) {
        pairs.push([x, y]);
        j = y + 1;
      }
    }
  }
  while (n < a.length) pairs.push([n++, m++]);
  pairs.push([a.length, b.length]);
  return pairs;
}
function clean(fragment: Fragment) {
  const nodes: Doc[] = [];
  fragment.forEach((node) =>
    nodes.push(
      node.isInline
        ? node.mark(node.marks.filter((m) => m.type.name !== "note"))
        : node.copy(clean(node.content)),
    ),
  );
  return Fragment.fromArray(nodes);
}
function manuscript(c: Chapter, rough: boolean) {
  return rough ? c.rough : c;
}
function documentOf(ms: Manuscript | undefined, schema: Schema) {
  const doc = ms
    ? schema.nodeFromJSON(ms.body)
    : schema.topNodeType.createAndFill()!;
  doc.check();
  return doc;
}
function touches(p: Patch, n: { from: number; to: number }) {
  return p.from < n.to && p.to > n.from;
}
export function compareManuscripts(
  source: Book,
  target: Book,
  chapterId: string,
  rough: boolean,
  against: string,
  schema: Schema,
) {
  const old = source.chapters.find((c) => c.id === chapterId),
    current = target.chapters.find((c) => c.id === chapterId);
  if (!old || !current)
    throw Error(
      against
        ? "对照版本没有此章，请选择其他版本。"
        : "当前书稿没有此章，可先从版本预览恢复章节。",
    );
  const before = manuscript(old, rough),
    now = manuscript(current, rough);
  if (!before) throw Error("所选历史版本没有这章的粗稿。");
  const older = documentOf(before, schema),
    doc = documentOf(now, schema);
  const a = lines(older),
    b = lines(doc),
    notes = readMarks(doc);
  const patches: Patch[] = [],
    rows: DiffRow[] = [];
  let added = 0,
    removed = 0;
  function patch(
    from: number,
    to: number,
    content: Fragment,
    old: string,
    now: string,
  ): DiffBit {
    const id = patches.length;
    const p = {
      from,
      to,
      content: clean(content),
      added: count(old),
      removed: count(now),
    };
    patches.push(p);
    added += p.removed;
    removed += p.added;
    return { id, old, now, notes: notes.filter((n) => touches(p, n)).length };
  }
  function pair(i: number, j: number) {
    const left = a[i],
      right = b[j],
      bits: DiffBit[] = [];
    let start = 0,
      end = 0,
      at = 0,
      to = 0;
    function flush() {
      if (start !== end || at !== to)
        bits.push(
          patch(
            right.pos + 1 + at,
            right.pos + 1 + to,
            left.node.content.cut(start, end),
            left.text.slice(start, end),
            right.text.slice(at, to),
          ),
        );
    }
    for (const part of differences(left.text, right.text)) {
      if (part.kind === "same") {
        flush();
        bits.push({ same: part.text });
        start = end += part.text.length;
        at = to += part.text.length;
      } else if (part.kind === "remove") end += part.text.length;
      else to += part.text.length;
    }
    flush();
    if (bits.some((bit) => "id" in bit))
      rows.push({ oldLine: i + 1, nowLine: j + 1, bits });
  }
  let i = 0,
    j = 0;
  for (const [x, y] of anchors(a, b)) {
    while (i < x && j < y) pair(i++, j++);
    while (i < x) {
      const line = a[i],
        pos = b[j]?.pos ?? doc.content.size;
      rows.push({
        oldLine: i + 1,
        context: b[j]?.text.slice(0, 36),
        bits: [patch(pos, pos, Fragment.from(line.node), line.text, "")],
      });
      i++;
    }
    while (j < y) {
      const line = b[j];
      rows.push({
        nowLine: j + 1,
        bits: [
          patch(
            line.pos,
            line.pos + line.node.nodeSize,
            Fragment.empty,
            "",
            line.text,
          ),
        ],
      });
      j++;
    }
    i = x + 1;
    j = y + 1;
  }
  const view: ComparisonView = {
    token: crypto.randomUUID(),
    rough,
    against,
    rows,
    added,
    removed,
    locked: !!current.sealed || !!against,
  };
  return {
    view,
    chapterId,
    doc,
    older,
    patches,
    title: current.title,
    volume: current.volume,
    missing: !now,
  };
}
export type Comparison = ReturnType<typeof compareManuscripts>;
// Only the writing window owns patches. The separate history window may return
// identifiers from its current preview, never replacement text or raw positions.
export function restoreParts(
  book: Book,
  source: Book,
  comparison: Comparison,
  ids: number[],
) {
  const { view, chapterId, doc, older, patches, title, volume, missing } =
    comparison;
  if (view.against || view.locked)
    throw Error("只读对照不能恢复，请与可编辑的当前稿件比较。");
  const i = book.chapters.findIndex((c) => c.id === chapterId),
    chapter = book.chapters[i];
  if (!chapter) throw Error("当前章节已移除，请刷新。");
  guardChapter(chapter);
  const live = manuscript(chapter, view.rough),
    original = source.chapters.find((c) => c.id === chapterId);
  const base = original && manuscript(original, view.rough),
    schema = doc.type.schema;
  if (
    !base ||
    !older.eq(documentOf(base, schema)) ||
    chapter.title !== title ||
    chapter.volume !== volume ||
    missing !== !live ||
    !doc.eq(documentOf(live, schema))
  )
    throw Error("原稿、批注或历史版本已变化，请刷新对比后重新选择。");
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => Number.isInteger(id) && id >= 0 && id < patches.length)
  )
    throw Error("所选差异已失效，请重新选择。");
  const edits = [...ids].sort((x, y) => y - x).map((id) => patches[id]);
  const tr = new Transform(doc),
    pending = detached(doc).slice();
  for (const n of readMarks(doc)) {
    if (!edits.some((p) => touches(p, n))) continue;
    tr.removeMark(n.from, n.to, schema.marks.note);
    pending.push({
      uid: n.uid,
      memo: n.memo,
      kind: n.kind,
      done: n.done,
      text: doc.textBetween(n.from, n.to, "\n", "\n"),
    });
  }
  if (pending.length !== detached(doc).length)
    tr.setDocAttribute("detached", pending);
  let added = 0,
    removed = 0;
  for (const p of edits) {
    tr.replaceWith(p.from, p.to, p.content);
    added += p.added;
    removed += p.removed;
  }
  tr.doc.check();
  const text = getText(tr.doc, {
    blockSeparator: "\n",
    textSerializers: getTextSerializersFromSchema(schema),
  });
  if (count(text) - count(live?.text ?? "") !== added - removed)
    throw Error("恢复字数校验失败，未修改原稿。");
  const ms = { body: tr.doc.toJSON(), text };
  const changed: Chapter = view.rough
    ? { ...chapter, rough: ms }
    : { ...chapter, ...ms };
  const next = {
    ...book,
    chapters: book.chapters.with(i, changed),
    writing: structuredClone(startWriting({ ...book })),
  };
  addChange(next.writing, view.rough, { added, removed });
  return { next, detached: pending.length - detached(doc).length };
}
