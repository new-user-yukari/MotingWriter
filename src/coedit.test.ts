import test from "node:test";
import assert from "node:assert/strict";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { history, undo } from "@tiptap/pm/history";
import type { Editor } from "@tiptap/core";
import {
  differences,
  editTarget,
  editTransaction,
  parseSuggestions,
  touches,
  type Suggestion,
} from "./coedit";
import {
  checkCommands,
  commandFile,
  importCommand,
  freshCommand,
  builtins,
} from "./quickEdits";
import { editRequest } from "./editRequest";
import { parseNovel } from "./importText";
import { routeFor, loadProfiles } from "./profiles";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { detached: { default: null } } },
    paragraph: { content: "text*" },
    text: {},
  },
  marks: { note: { attrs: { uid: {}, memo: {} } }, strong: {} },
});
const note = { from: 1, to: 3, memo: "保存称呼", uid: "a" };
function fixture() {
  const paragraph = schema.nodes.paragraph;
  const doc = schema.node("doc", null, [
    paragraph.create(null, [
      schema.text("林初", [schema.mark("note", note)]),
      schema.text("推开了门。", [schema.mark("strong")]),
    ]),
    paragraph.create(null, schema.text("门口有人。门口有人。")),
    paragraph.create(null, schema.text("她向前走了两步。")),
  ]);
  const state = EditorState.create({
    doc,
    plugins: [history()],
    selection: TextSelection.create(doc, 3, 6),
  });
  const ed = { state, isDestroyed: false } as unknown as Editor;
  return {
    ed,
    state,
    doc,
    target: editTarget(ed, "c", "雾港", false, [note], false),
  };
}
const change = (paragraph: number, before: string, after: string) => ({
  paragraph,
  before,
  after,
  reason: "调整措辞",
});
const accept = (s: Suggestion) => ({ ...s, choice: "接受" as const });
test("同段有重复原文、越界、重叠或缺失改文均不可采用，无变化和重复建议跳过", () => {
  const { target } = fixture();
  const good = change(3, "两步", "一步");
  const result = parseSuggestions(
    "```json\n" +
      JSON.stringify([
        change(2, "门口有人", "空无一人"),
        change(12, "她", "他"),
        change(1, "林初", "她"),
        change(1, "林初推开", "推开"),
        { paragraph: 1, before: "门" },
        change(3, "她", "她"),
        good,
        good,
      ]) +
      "\n```",
    target.lines,
  );
  assert.equal(result.edits.length, 1);
  assert.equal(result.warnings.length, 5);
  assert.equal(result.edits[0].number, 3);
  assert.throws(() => parseSuggestions("not JSON", target.lines));
});
test("差异预览保留组合字和表情，可还原原文及改文，长段落能降级", () => {
  for (const [a, b] of [
    ["甲👩‍🚀乙", "甲👩‍🔧乙"],
    ["第一句", ""],
    ["甲乙丙", "甲丁丙！"],
    ["原文".repeat(800), "改文".repeat(810)],
  ]) {
    const d = differences(a, b);
    assert.equal(
      d
        .filter((x) => x.kind !== "add")
        .map((x) => x.text)
        .join(""),
      a,
    );
    assert.equal(
      d
        .filter((x) => x.kind !== "remove")
        .map((x) => x.text)
        .join(""),
      b,
    );
    if (a.includes("👩")) assert.equal(d[1].text, "👩‍🚀");
  }
});
test("写入同章多处时保留未动的字、格式、批注，拒绝项不写入，可一次撤销", () => {
  const { target, state, doc } = fixture();
  const list = parseSuggestions(
    JSON.stringify([
      change(1, "林初推开了门。", "林初推开木门。"),
      change(2, "门口有人。门口有人。", "门外站着船夫。"),
      change(3, "两步", "半步"),
    ]),
    target.lines,
  ).edits;
  const edits = [accept(list[0]), list[1], accept(list[2])];
  assert(!touches(edits[0], note));
  const tr = editTransaction(target, edits);
  let current = state.apply(tr);
  assert.equal(
    current.doc.textBetween(0, current.doc.content.size, "\n"),
    "林初推开木门。\n门口有人。门口有人。\n她向前走了半步。",
  );
  assert(current.doc.rangeHasMark(1, 3, schema.marks.note));
  assert(current.doc.rangeHasMark(3, 5, schema.marks.strong));
  assert(
    undo(current, (t) => {
      current = current.apply(t);
    }),
  );
  assert(current.doc.eq(doc));
});
test("改动批注锚点只转移一次，过期稿、重叠和未采纳操作拒绝写入", () => {
  const { target, ed } = fixture();
  const list = parseSuggestions(
    JSON.stringify([change(1, "林", "陈"), change(1, "初", "清")]),
    target.lines,
  ).edits;
  assert.throws(() => editTransaction(target, list));
  const [one, two] = list.map(accept);
  assert.throws(() => editTransaction(target, [one, one]));
  const tr = editTransaction(target, [one, two]);
  assert.equal(tr.doc.attrs.detached.length, 1);
  assert.equal(tr.doc.attrs.detached[0].text, "林初");
  Object.assign(ed, { state: ed.state.apply(tr) });
  assert.throws(() => editTransaction(target, [one]));
});
test("只发送选段，定位采用选段绝对位置，支持整段删除和新增段落", () => {
  const { target, ed } = fixture();
  const part = editTarget(ed, "c", "夜航", false, [note], true);
  assert.equal(part.lines[0].text, "推开了");
  const result = parseSuggestions(
    JSON.stringify([change(1, "林初", "她"), change(1, "推开了", "叩了叩")]),
    part.lines,
  );
  assert.equal(result.edits.length, 1);
  const book = parseNovel("第一章 旧事\n秘密。", "书");
  const msg = editRequest(book, part, { ...builtins[1], refs: [] });
  assert.doesNotMatch(msg[1].content, /林初|门口有人|保存称呼/);
  const list = parseSuggestions(
    JSON.stringify([
      change(2, "门口有人。门口有人。", ""),
      change(3, "两步", "两步\n又停下"),
    ]),
    target.lines,
  ).edits;
  const next = editTransaction(target, list.map(accept)).doc;
  assert.equal(
    next.textBetween(0, next.content.size, "\n"),
    "林初推开了门。\n她向前走了两步\n又停下。",
  );
});
test("快捷指令导入只保留允许的字段，处理快捷键、重名和无效格式", () => {
  const c = {
    ...freshCommand(),
    key: "Y",
    name: "对话节奏",
    prompt: "保留口癖",
    model: "private-service",
  };
  const raw = commandFile(c);
  assert(!raw.includes("private-service"));
  const copy = importCommand(raw, [c]);
  assert.equal(copy.key, "");
  assert.notEqual(copy.id, c.id);
  assert.equal(copy.model, "");
  assert.equal(copy.name, "对话节奏 2");
  assert(checkCommands([c, { ...copy, key: "Y" }]));
  assert.throws(() => importCommand("[]", []));
  assert.throws(() => importCommand(raw.replace("前后文", "不支持"), []));
  const config = loadProfiles(undefined);
  config.profiles.push({ ...config.profiles[0], id: "write" });
  config.routes.creation = "write";
  assert.equal(routeFor(config, "协同改稿").id, "write");
});
