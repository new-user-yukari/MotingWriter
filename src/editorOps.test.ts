import { test } from "node:test";
import assert from "node:assert/strict";
import { Schema, type Node as PMNode } from "@tiptap/pm/model";
import {
  EditorState,
  TextSelection,
  AllSelection,
  type Transaction,
} from "@tiptap/pm/state";
import { history, undo, redo } from "@tiptap/pm/history";
import {
  punctuation,
  paragraphChange,
  previewTidy,
  defaultTidy,
  tidyChange,
  pasteText,
} from "./editorOps";
import { readMarks } from "./notesData";
import {
  flags,
  bindingIssue,
  keyOf,
  readPrefs,
  defaultsForKeys,
} from "./editorPrefs";
import { searchDecorations } from "./writerFeatures";
import { allowedTransaction } from "./chapterProgress";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { detached: { default: null } } },
    paragraph: { content: "inline*" },
    text: { group: "inline" },
    hardBreak: { inline: true, group: "inline" },
  },
  marks: {
    strong: {},
    note: {
      inclusive: false,
      attrs: {
        uid: {},
        memo: {},
        kind: { default: "批注" },
        done: { default: false },
      },
    },
  },
});
const p = (...items: (string | PMNode)[]) =>
  schema.node(
    "paragraph",
    null,
    items.map((s) => (typeof s === "string" ? schema.text(s) : s)),
  );
const marked = (text: string) =>
  schema.text(text, [
    schema.mark("strong"),
    schema.mark("note", {
      uid: "memo1",
      memo: "核对",
      kind: "待核对",
      done: true,
    }),
  ]);
const create = (...nodes: PMNode[]) =>
  EditorState.create({
    doc: schema.node("doc", null, nodes),
    plugins: [history()],
  });
function select(s: EditorState, start: number, end = start) {
  return s.apply(s.tr.setSelection(TextSelection.create(s.doc, start, end)));
}
function lines(state: EditorState) {
  return Array.from({ length: state.doc.childCount }, (_, i) =>
    state.doc
      .child(i)
      .textBetween(0, state.doc.child(i).content.size, "", "\n"),
  );
}
function reversible(before: EditorState, tr: Transaction) {
  let s = before.apply(tr);
  const result = s;
  assert.ok(
    undo(s, (t) => {
      s = s.apply(t);
    }),
  );
  assert.ok(s.doc.eq(before.doc));
  assert.ok(
    redo(s, (t) => {
      s = s.apply(t);
    }),
  );
  assert.ok(s.doc.eq(result.doc));
  return result;
}
test("配对、跳过已有右标点、空对退格和开关", () => {
  for (const [opening, ending] of [
    ["“", "”"],
    ["「", "」"],
    ["（", "）"],
    ["【", "】"],
    ["《", "》"],
    ["『", "』"],
    ["〈", "〉"],
    ["〔", "〕"],
    ["‘", "’"],
    ["(", ")"],
  ]) {
    const original = create(p("甲"));
    const s = reversible(original, punctuation(original, opening, flags)!);
    assert.equal(s.doc.textContent, opening + ending + "甲");
    assert.equal(s.selection.from, 2);
    const over = s.apply(punctuation(s, ending, flags)!);
    assert.equal(over.selection.from, 3);
    assert.ok(over.doc.eq(s.doc));
    assert.ok(
      s.apply(punctuation(s, "Backspace", flags)!).doc.eq(original.doc),
    );
    assert.equal(
      punctuation(original, opening, { pairs: false, wrap: true }),
      undefined,
    );
  }
});
test("反向跨段包裹保留格式、选区方向和完整批注", () => {
  const s = select(create(p(marked("甲")), p("乙")), 5, 1);
  const result = reversible(s, punctuation(s, "「", flags)!);
  assert.deepEqual(lines(result), ["「甲", "乙」"]);
  assert.equal(result.selection.anchor, 6);
  assert.equal(result.selection.head, 2);
  assert.equal(readMarks(result.doc).length, 1);
  assert.equal(result.doc.textBetween(2, 3), "甲");
  assert.equal(readMarks(result.doc)[0].from, 2);
  assert.ok(readMarks(result.doc)[0].done);
  assert.equal(punctuation(s, "「", { wrap: false, pairs: true }), undefined);
});
test("整段上移下移、首尾边界、所选尾端在下一段开头", () => {
  const s = select(create(p("甲"), p(marked("乙")), p("丙"), p("丁")), 4, 10);
  const up = reversible(s, paragraphChange(s, "up")!);
  assert.deepEqual(lines(up), ["乙", "丙", "甲", "丁"]);
  assert.equal(readMarks(up.doc)[0].from, 1);
  assert.deepEqual(lines(s.apply(paragraphChange(s, "down")!)), [
    "甲",
    "丁",
    "乙",
    "丙",
  ]);
  assert.equal(paragraphChange(select(s, 1), "up"), undefined);
  assert.equal(paragraphChange(select(s, 11), "down"), undefined);
});
test("复制段落保留字形但不复制标记，删除整段保留待确认及已处理状态", () => {
  const s = create(p(marked("船票")), p("归家"));
  const copy = reversible(s, paragraphChange(s, "duplicate")!);
  assert.deepEqual(lines(copy), ["船票", "船票", "归家"]);
  assert.equal(readMarks(copy.doc).length, 1);
  assert.equal(copy.doc.child(1).child(0).marks[0].type.name, "strong");
  const del = reversible(s, paragraphChange(s, "remove")!);
  assert.deepEqual(lines(del), ["归家"]);
  assert.equal(del.doc.attrs.detached[0].text, "船票");
  assert.equal(del.doc.attrs.detached[0].done, true);
  const all = s.apply(s.tr.setSelection(new AllSelection(s.doc)));
  assert.deepEqual(lines(reversible(all, paragraphChange(all, "remove")!)), [
    "",
  ]);
});
test("拆开跨段批注的操作会被拦截，完整选择可移动", () => {
  const s = create(p(marked("甲")), p(marked("乙")), p("丙"));
  for (const op of ["down", "duplicate", "remove"] as const)
    assert.throws(() => paragraphChange(s, op), /跨段批注/);
  const both = select(s, 1, 5);
  const moved = reversible(both, paragraphChange(both, "down")!);
  assert.deepEqual(lines(moved), ["丙", "甲", "乙"]);
  assert.equal(readMarks(moved.doc).length, 1);
});
test("排版合并空格与空行，跳过标记并保留字形和软换行", () => {
  const s = create(
    p("　 雾   里　"),
    p(),
    p(),
    p(marked("　核对  这一句。 ")),
    p(
      schema.text("  末段  ", [schema.mark("strong")]),
      schema.node("hardBreak"),
      "  下一行  ",
    ),
  );
  const plan = previewTidy(s, defaultTidy);
  assert.equal(plan.skipped, 1);
  assert.equal(plan.changed, 3);
  const result = reversible(s, tidyChange(s, plan)!);
  assert.deepEqual(lines(result), [
    "雾 里",
    "",
    "　核对  这一句。 ",
    "末段\n下一行",
  ]);
  assert.equal(result.doc.lastChild!.child(0).marks[0].type.name, "strong");
  const more = previewTidy(s, {
    ...defaultTidy,
    blanks: "none",
    han: true,
    breaks: true,
  });
  assert.deepEqual(lines(s.apply(tidyChange(s, more)!)), [
    "雾里",
    "　核对  这一句。 ",
    "末段",
    "下一行",
  ]);
});
test("排版限定当前段，空稿不写入，定稿保护拒绝编辑事务", () => {
  const s = create(p("  原稿  "), p("  保留  "));
  const plan = previewTidy(s, { ...defaultTidy, all: false });
  const tr = tidyChange(s, plan)!;
  assert.deepEqual(lines(s.apply(tr)), ["原稿", "  保留  "]);
  assert.equal(
    allowedTransaction(
      { sealed: true, stage: "已定稿", title: "", text: "", body: {} },
      tr,
    ),
    false,
  );
  const blank = create(p());
  assert.equal(
    tidyChange(blank, previewTidy(blank, { ...defaultTidy, blanks: "none" })),
    undefined,
  );
});
test("纯文本粘贴保留空行并按原文插入 HTML 字符", () => {
  const s = select(create(p("甲乙")), 2);
  const result = reversible(s, pasteText(s, "<b>字</b>\r\n\r尾")!);
  assert.deepEqual(lines(result), ["甲<b>字</b>", "", "尾乙"]);
  assert.equal(pasteText(s, ""), undefined);
});
test("查找高亮与替换共用字面规则，跨格式、不跨段和软换行", () => {
  const s = create(
    p("A", marked(".b"), " a.b"),
    p("a.", schema.node("hardBreak"), "b"),
  );
  const hits = searchDecorations(s, "a.b", false);
  assert.deepEqual(
    hits.map((d) => [d.from, d.to]),
    [
      [1, 4],
      [5, 8],
    ],
  );
  assert.equal(searchDecorations(s, "a.b", true).length, 1);
  assert.equal(searchDecorations(s, "", false).length, 0);
});
test("快捷键保留基础编辑及改稿指令组合，校验冲突与旧设置", () => {
  assert.equal(bindingIssue(defaultsForKeys), "");
  assert.match(bindingIssue({ ...defaultsForKeys, up: "Ctrl+F" }), /都用了/);
  assert.match(bindingIssue({ ...defaultsForKeys, up: "Ctrl+Alt+J" }), /改稿/);
  assert.ok(bindingIssue({ ...defaultsForKeys, up: "Ctrl+Z" }));
  assert.ok(bindingIssue({ ...defaultsForKeys, up: "A" }));
  const prefs = readPrefs(
    JSON.stringify({ highlight: true, keys: { jump: "F6", remove: "" } }),
  );
  assert.equal(prefs.keys.jump, "F6");
  assert.equal(prefs.keys.remove, "");
  assert.ok(prefs.highlight);
  assert.deepEqual(readPrefs("坏档").keys, defaultsForKeys);
  const event = {
    key: "k",
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: true,
    isComposing: false,
    keyCode: 75,
  };
  assert.equal(keyOf(event), "Ctrl+Shift+K");
  assert.equal(keyOf({ ...event, keyCode: 229 }), "");
  assert.equal(keyOf({ ...event, isComposing: true }), "");
});
test("纯文本覆盖批注进入待确认，插入文字时维持同一批注", () => {
  const original = create(p(marked("旧船票")));
  const s = select(original, 2, 3);
  const pasted = reversible(s, pasteText(s, "车")!);
  assert.equal(pasted.doc.textContent, "旧车票");
  assert.equal(readMarks(pasted.doc).length, 0);
  assert.equal(pasted.doc.attrs.detached[0].text, "旧船票");
  const cursor = select(original, 2);
  const inserted = reversible(cursor, pasteText(cursor, "的")!);
  assert.equal(readMarks(inserted.doc).length, 1);
  assert.equal(readMarks(inserted.doc)[0].to, 5);
  assert.equal(inserted.doc.child(0).child(1).marks.length, 1);
});
test("全选多段包裹保留段落，整章空白预览不报告虚假改动", () => {
  const initial = create(p("雾"), p("海"));
  const all = initial.apply(
    initial.tr.setSelection(new AllSelection(initial.doc)),
  );
  assert.deepEqual(lines(reversible(all, punctuation(all, "《", flags)!)), [
    "《雾",
    "海》",
  ]);
  assert.equal(
    previewTidy(create(p()), { ...defaultTidy, blanks: "none" }).changed,
    0,
  );
});
