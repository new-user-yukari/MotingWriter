import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import type { Editor } from "@tiptap/core";
import { detached } from "./aiEdits";
import type { RangeNote } from "./ai";

export type Passage = { number: number; start: number; text: string };
export type EditTarget = {
  doc: Node;
  ed: Editor;
  chapter: string;
  title: string;
  rough: boolean;
  selection: boolean;
  lines: Passage[];
  before: string;
  after: string;
  notes: RangeNote[];
};
export type Suggestion = {
  number: number;
  from: number;
  to: number;
  before: string;
  after: string;
  reason: string;
  choice: "待定" | "接受" | "拒绝";
};
export function editTarget(
  ed: Editor,
  chapter: string,
  title: string,
  rough: boolean,
  notes: RangeNote[],
  selection: boolean,
): EditTarget {
  return {
    ed,
    ...editSnapshot(ed.state, chapter, title, rough, notes, selection),
  };
}
export type EditSnapshot = Omit<EditTarget, "ed">;
export function editSnapshot(
  state: EditorState,
  chapter: string,
  title: string,
  rough: boolean,
  notes: RangeNote[],
  selection = false,
): EditSnapshot {
  const { doc, selection: range } = state;
  const from = selection ? range.from : 0,
    to = selection ? range.to : doc.content.size;
  const lines: Passage[] = [];
  doc.forEach((node, pos, i) => {
    const start = Math.max(pos + 1, from),
      end = Math.min(pos + 1 + node.content.size, to);
    if (end > start) {
      const text = doc.textBetween(start, end, "\n", "\n");
      if (text.trim()) lines.push({ number: i + 1, start, text });
    }
  });
  return {
    doc,
    chapter,
    title,
    rough,
    selection,
    lines,
    notes: notes.filter((n) => n.to > from && n.from < to),
    before: selection
      ? doc.textBetween(Math.max(0, from - 400), from, "\n", "\n")
      : "",
    after: selection
      ? doc.textBetween(to, Math.min(doc.content.size, to + 400), "\n", "\n")
      : "",
  };
}
export function parseSuggestions(raw: string, lines: Passage[]) {
  let rows;
  try {
    rows = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {}
  if (!Array.isArray(rows))
    throw Error("模型未返回修改列表。请重试或换用支持 JSON 的模型。");
  if (rows.length > 1000) throw Error("本次建议过多，请分段改稿。");
  const sections = new Map(lines.map((p) => [p.number, p]));
  const candidates: Suggestion[] = [],
    warnings: string[] = [];
  for (const [i, r] of rows.entries()) {
    const p = sections.get(r?.paragraph);
    if (
      !p ||
      typeof r.before !== "string" ||
      !r.before.trim() ||
      typeof r.after !== "string" ||
      /[\uD800-\uDFFF]/u.test(r.after) ||
      /[\uD800-\uDFFF]/u.test(r.before)
    ) {
      warnings.push(`建议 ${i + 1} 缺少有效段号或原文、改文`);
      continue;
    }
    const before: string = r.before,
      after: string = r.after.replace(/\r\n?/g, "\n");
    if (before === after) continue;
    const at = p.text.indexOf(before);
    if (at < 0 || p.text.indexOf(before, at + 1) !== -1) {
      warnings.push(`第 ${p.number} 段的引文${at < 0 ? "不匹配" : "出现多次"}`);
      continue;
    }
    const from = p.start + at,
      to = from + before.length;
    if (
      candidates.some(
        (c) => c.from === from && c.after === after && c.to === to,
      )
    )
      continue;
    candidates.push({
      number: p.number,
      from,
      to,
      before,
      after,
      reason: typeof r.reason === "string" ? r.reason.trim() : "",
      choice: "待定",
    });
  }
  candidates.sort((a, b) => a.from - b.from);
  const edits = candidates.filter((p, i) => {
    if (
      !candidates.some(
        (other, j) => i !== j && other.from < p.to && other.to > p.from,
      )
    )
      return true;
    warnings.push(`第 ${p.number} 段有重叠建议`);
    return false;
  });
  return { edits, warnings };
}
export type Difference = { kind: "same" | "add" | "remove"; text: string };
const units = new Intl.Segmenter("zh-CN", { granularity: "grapheme" });
// The preview and the transaction share the same minimal changed spans. Keep long rewrites bounded.
export function differences(left: string, right: string): Difference[] {
  const a = Array.from(units.segment(left), (x) => x.segment),
    b = Array.from(units.segment(right), (x) => x.segment);
  let i = 0,
    j = 0,
    n = a.length,
    m = b.length;
  while (i < n && j < m && a[i] === b[j]) {
    i++;
    j++;
  }
  while (n > i && m > j && a[n - 1] === b[m - 1]) {
    n--;
    m--;
  }
  const result: Difference[] = [];
  function add(kind: Difference["kind"], text: string) {
    if (!text) return;
    const last = result.at(-1);
    if (last?.kind === kind) last.text += text;
    else result.push({ kind, text });
  }
  add("same", a.slice(0, i).join(""));
  if ((n - i + 1) * (m - j + 1) > 350000 || n === i || m === j) {
    add("remove", a.slice(i, n).join(""));
    add("add", b.slice(j, m).join(""));
  } else {
    const matrix = Array.from(
      { length: n - i + 1 },
      () => new Uint32Array(m - j + 1),
    );
    const x0 = i,
      y0 = j;
    for (let x = n - 1; x >= i; x--)
      for (let y = m - 1; y >= j; y--) {
        const u = x - i,
          v = y - j;
        matrix[u][v] =
          a[x] === b[y]
            ? matrix[u + 1][v + 1] + 1
            : Math.max(matrix[u + 1][v], matrix[u][v + 1]);
      }
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) {
        add("same", a[i++]);
        j++;
      } else if (
        j === m ||
        (i < n && matrix[i - x0 + 1][j - y0] >= matrix[i - x0][j - y0 + 1])
      )
        add("remove", a[i++]);
      else add("add", b[j++]);
    }
  }
  add("same", a.slice(n).join(""));
  return result;
}
function spans(s: Suggestion) {
  const parts: { from: number; to: number; text: string }[] = [];
  let from = s.from,
    to = from,
    text = "";
  function flush() {
    if (to > from || text) parts.push({ from, to, text });
    from = to;
    text = "";
  }
  for (const d of differences(s.before, s.after)) {
    if (d.kind === "same") {
      flush();
      to += d.text.length;
      from = to;
    } else if (d.kind === "remove") to += d.text.length;
    else text += d.text;
  }
  flush();
  return parts;
}
export function touches(s: Suggestion, n: RangeNote) {
  return (
    s.to >= n.from &&
    s.from <= n.to &&
    spans(s).some((p) => p.from < n.to && p.to > n.from)
  );
}
export function editTransaction(t: EditTarget, suggestions: Suggestion[]) {
  const { ed, doc } = t;
  if (ed.isDestroyed || !ed.state.doc.eq(doc))
    throw Error("原稿或批注已变化，请重新改稿。");
  return snapshotTransaction(ed.state, t, suggestions);
}
export function snapshotTransaction(
  state: EditorState,
  t: EditSnapshot,
  suggestions: Suggestion[],
) {
  const { doc } = t;
  if (!state.doc.eq(doc)) throw Error("原稿或批注已变化，请重新改稿。");
  const rows = suggestions
    .filter((s) => s.choice === "接受" && s.after !== s.before)
    .sort((a, b) => b.from - a.from);
  if (!rows.length) throw Error("请先接受需要写入的建议。");
  const parts = rows.flatMap((s, i) => {
    const p = t.lines.find((p) => p.number === s.number);
    if (
      !p ||
      s.from < p.start ||
      s.to > p.start + p.text.length ||
      s.to <= s.from ||
      s.to > (rows[i - 1]?.from ?? Infinity) ||
      doc.textBetween(s.from, s.to, "\n", "\n") !== s.before ||
      /[\uD800-\uDFFF]/u.test(s.after)
    )
      throw Error("修改位置失效或相互重叠，请重新核对。");
    return spans(s).reverse();
  });
  const { tr, schema } = state;
  const pending = detached(doc).slice();
  for (const n of t.notes) {
    if (!parts.some((p) => p.from < n.to && p.to > n.from)) continue;
    tr.removeMark(n.from, n.to, schema.marks.note);
    pending.push({
      uid: n.uid,
      memo: n.memo,
      ...(n.kind && { kind: n.kind }),
      ...(n.done !== undefined && { done: n.done }),
      text: doc.textBetween(n.from, n.to, "\n", "\n"),
    });
  }
  if (pending.length !== detached(doc).length)
    tr.setDocAttribute("detached", pending);
  for (const p of parts) {
    const start = tr.doc.resolve(p.from),
      end = tr.doc.resolve(p.to);
    const marks = (start.marksAcross(end) ?? start.marks()).filter(
      (m) => m.type !== schema.marks.note,
    );
    if (!p.text) {
      if (
        start.parentOffset === 0 &&
        end.parentOffset === end.parent.content.size &&
        tr.doc.childCount > 1
      )
        tr.delete(start.before(), end.after());
      else tr.delete(p.from, p.to);
    } else if (p.text.includes("\n")) {
      const paragraphs = p.text
        .split("\n")
        .map((line) =>
          schema.nodes.paragraph.create(
            null,
            line ? schema.text(line, marks) : undefined,
          ),
        );
      tr.replace(p.from, p.to, new Slice(Fragment.fromArray(paragraphs), 1, 1));
    } else tr.replaceWith(p.from, p.to, schema.text(p.text, marks));
  }
  if (tr.doc.eq(doc)) throw Error("选中的建议没有改变原文。");
  return closeHistory(tr.scrollIntoView());
}
