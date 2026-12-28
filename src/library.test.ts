import {
  exportProject,
  packProject,
  openProject,
  importProject,
} from "./projectFile";
import { personaState } from "./personaStore";
import { promptState } from "./promptStore";
import {
  comparisonChapter,
  historicalChapter,
  preferredPin,
  splitRatio,
  validSource,
} from "./compare";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { gunzipSync, gzipSync } from "node:zlib";
import { archive } from "./archive";
import { parseNovel, decodeText } from "./importText";
import {
  memoryParts,
  memoryScopes,
  memoryMessages,
  parseMemory,
  emptyOptions,
  validMemories,
} from "./memory";
import { reviewPlan, readerBook } from "./reading";
import { planChat, firstReading, newThread, loadLibrary } from "./chatModel";
import { defaultPreset } from "./prompts";
import { builtInPersonas } from "./personas";
import { selectedReferences, contextFor } from "./ai";
import {
  packItems,
  packLibrary,
  restoreLibrary,
  exportLibrary,
  unpackLibrary,
} from "./libraryBackup";
import { chatStore, draftStore } from "./chatBackend";
import { validDrafts } from "./drafts";
import type { Book } from "./shelf";
const sample =
  "雾港\r\n\r\n第一卷 夜航\n第1章 信\n　　他拆开信。\n\n铜扣落地。\n\n第二卷 归来\n第二章 名簿\n墨迹未干。\n第3.5章 揭晓\n未来答案。";
function book() {
  const b = parseNovel(sample, "雾港");
  b.index = 1;
  return b;
}
function confirm(b: Book, key: string, summary: string) {
  const group = memoryScopes(b).find((s) => s.key === key)!;
  (b.memories ??= {})[key] = {
    confirmed: {
      fields: {
        剧情摘要: summary,
        作者设定: "作者机密",
        剧情推测: "推测机密",
        未来构思: "计划机密",
      },
      stamp: group.stamp,
    },
  };
}
const all = {
  book: true,
  volumes: true,
  recent: 9,
  privateNotes: true,
  search: true,
};
test("TXT 跨卷、空行、中文和小数章名、前言、整篇导入与编码", () => {
  const b = book();
  assert.equal(b.chapters.length, 3);
  assert.equal(b.volumes?.length, 2);
  assert.equal(b.chapters[0].text, "　　他拆开信。\n\n铜扣落地。");
  assert.equal(b.chapters[2].title, "第3.5章 揭晓");
  assert.equal(b.chapters[0].body.content?.length, 3);
  assert.equal(
    parseNovel("留在开头\n第一章\n第二章\n正文", "书").chapters.length,
    3,
  );
  assert.equal(parseNovel(sample, "雾港", false).chapters.length, 1);
  assert.equal(
    decodeText(new Uint8Array([0xd6, 0xd0, 0xce, 0xc4]).buffer),
    "中文",
  );
  assert.equal(decodeText(new Uint8Array([255, 254, 65, 0]).buffer), "A");
  assert.throws(() => parseNovel("   ", "空"));
});
test("仅确认的记忆可被选用，改正文后各层过期，撤销可恢复，粗稿不影响", () => {
  const b = book(),
    k = "chapter:" + b.chapters[0].id;
  confirm(b, k, "青铜钥匙");
  confirm(b, "volume:" + b.volumes![0].id, "第一卷证据");
  confirm(b, "book", "全书证据");
  b.memories![k].pending = { stamp: "draft", fields: { 剧情摘要: "未审稿" } };
  const raw = () => JSON.stringify(memoryParts(b, all, "钥匙"));
  assert.equal(memoryParts(b, all, "钥匙").length, 3);
  assert.doesNotMatch(raw(), /未审稿/);
  assert.doesNotMatch(
    JSON.stringify(memoryMessages(memoryScopes(b)[0])),
    /机密/,
  );
  b.chapters[0].rough = { text: "粗稿改动", body: { type: "doc" } };
  assert.match(raw(), /青铜钥匙/);
  b.chapters[0].text += "新情节";
  assert.equal(raw(), "[]");
  b.chapters[0].text = b.chapters[0].text.slice(0, -3);
  assert.match(raw(), /全书证据/);
  assert.equal(
    memoryParts(b, { ...emptyOptions, search: true }, "青铜钥匙").length,
    1,
  );
  assert(
    !validMemories({
      book: { confirmed: { stamp: "a", fields: { 剧情摘要: 42 } } },
    }),
  );
});
test("初读和独立试读排除未来摘要、全书与卷摘要及作者笔记，创作与作者对话显式选择", () => {
  const b = book();
  confirm(b, "chapter:" + b.chapters[0].id, "已读事实");
  confirm(b, "chapter:" + b.chapters[2].id, "未来摘要");
  confirm(b, "volume:" + b.volumes![0].id, "卷末机密");
  confirm(b, "book", "全书机密");
  const t = firstReading(b, b.chapters[1].id!);
  t.memory = all;
  const scoped = readerBook(b, t.reading!)!;
  const plan = planChat(b, [], t, defaultPreset, "回顾");
  const review = reviewPlan(
    scoped,
    {
      chapterId: b.chapters[1].id!,
      readers: ["reader"],
      kinds: ["段落反应"],
      previous: 0,
      memory: all,
    },
    builtInPersonas,
    8000,
  );
  for (const msg of [plan.messages, review[0].messages]) {
    assert.match(JSON.stringify(msg), /已读事实/);
    assert.doesNotMatch(JSON.stringify(msg), /机密|未来摘要|未来答案/);
  }
  const regular = planChat(
    b,
    [],
    { ...newThread(), memory: all },
    defaultPreset,
    "回顾",
  );
  assert.match(JSON.stringify(regular.messages), /全书机密/);
  assert(regular.sources.some((s) => s.kind === "章节记忆"));
  const task = {
    style: "细纲生成" as const,
    goal: 1000,
    tolerance: 10,
    refs: [],
    picked: [],
    previous: 0,
    requirement: "",
  };
  assert(
    !JSON.stringify(
      selectedReferences(b, contextFor(b, task.style), task),
    ).includes("已读事实"),
  );
  assert.match(
    JSON.stringify(
      selectedReferences(b, contextFor(b, task.style), {
        ...task,
        memory: all,
      }),
    ),
    /作者机密/,
  );
});
test("模型摘要不接受编造的作者决定，错误格式不会清空原记录", () => {
  assert.deepEqual(
    parseMemory(
      '```json\n{"剧情摘要":"回家","重要事件":["A","B"],"作者设定":"不可采纳"}\n```',
    ),
    { 剧情摘要: "回家", 重要事件: "A\nB" },
  );
  assert.throws(() => parseMemory("[]"));
  assert.throws(() => parseMemory("随意回答"));
});
test("备份往返覆盖版本、书稿、日历、对话、草稿、人格和预设，原库保留，密钥与未知文件不参与", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-library-"));
  t.after(() => tmp.remove());
  const root = path.join(tmp.path, "manuscript");
  fs.mkdirSync(root);
  const b = book();
  confirm(b, "book", "全书记忆");
  b.writing = {
    target: 50000,
    days: {
      "2026-12-1": {
        body: { added: 300, removed: 800, ai: 75, ms: 625000 },
        rough: { added: 0, removed: 0, ai: 0, ms: 0, legacy: -12 },
        finalized: [b.chapters[0].id!],
      },
    },
  };
  const file = path.join(root, b.id + ".json");
  fs.writeFileSync(file, JSON.stringify(b));
  archive(root, b.id).save(JSON.stringify(b), "manual");
  chatStore(root).save(b.id, loadLibrary(undefined));
  draftStore(root, "id", validDrafts).save(b.id, { active: "", versions: [] });
  for (const name of ["prompts", "personas"])
    fs.writeFileSync(
      path.join(root, name + ".json"),
      JSON.stringify({
        [name === "prompts" ? "presets" : name]: [],
        selected: {},
      }),
    );
  fs.writeFileSync(path.join(root, "model.json"), "本机密钥");
  fs.writeFileSync(path.join(root, "notes.txt"), "用户文件");
  const data = packLibrary(root);
  assert.equal(unpackLibrary(data).length, 6);
  assert.throws(() => exportLibrary(root, path.join(root, "backup.lwbak")));
  fs.writeFileSync(file, "恢复前内容");
  fs.writeFileSync(path.join(root, "model.json"), "当前密钥");
  const backup = restoreLibrary(root, data);
  assert.equal(
    fs.readFileSync(path.join(backup, b.id + ".json"), "utf8"),
    "恢复前内容",
  );
  assert.equal(fs.readFileSync(file, "utf8"), JSON.stringify(b));
  assert.equal(
    fs.readFileSync(path.join(root, "model.json"), "utf8"),
    "当前密钥",
  );
  assert.equal(
    fs.readFileSync(path.join(root, "notes.txt"), "utf8"),
    "用户文件",
  );
  const restored = archive(root, b.id);
  assert.equal(restored.list().length, 1);
  assert.deepEqual(restored.read(restored.list()[0].key).writing, b.writing);
});
test("损坏包、路径越界、重复条目及伪造校验值在写入前被拒绝", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-check-"));
  t.after(() => tmp.remove());
  const b = book(),
    p = path.join(tmp.path, b.id + ".json");
  const text = JSON.stringify(b);
  fs.writeFileSync(p, text);
  const raw = JSON.parse(gunzipSync(packLibrary(tmp.path)).toString());
  const item = raw.items[0];
  for (const items of [
    [item, item],
    [{ ...item, hash: "wrong" }],
    ...[
      "../book.json",
      "model.json",
      "chats/../../book.json",
      "chats\\book.json",
    ].map((name) => [{ ...item, name }]),
  ]) {
    assert.throws(() =>
      restoreLibrary(tmp.path, gzipSync(JSON.stringify({ ...raw, items }))),
    );
    assert.equal(fs.readFileSync(p, "utf8"), text);
  }
});

test("双栏的上一章按目录跨卷跟随，指定章节按 ID 固定，重排和改名不会改指向", () => {
  const b = book();
  const [a, c, d] = b.chapters;
  assert.equal(preferredPin(b), a.id);
  assert.equal(comparisonChapter(b, "previous", ""), a);
  assert.equal(comparisonChapter(b, "chapter", d.id!), d);
  b.chapters = [d, c, a];
  d.title = c.title;
  assert.equal(comparisonChapter(b, "chapter", d.id!), d);
  assert.equal(comparisonChapter(b, "previous", ""), d);
  b.index = 0;
  assert.equal(comparisonChapter(b, "previous", ""), undefined);
  assert.equal(comparisonChapter(b, "chapter", d.id!), undefined);
  assert.equal(preferredPin(b), c.id);
  b.chapters = [c, a];
  assert.equal(comparisonChapter(b, "chapter", d.id!), undefined);
});
test("历史对照不以同名或目录位置替代缺失章节，单章作品可以安全打开对照", () => {
  const b = book();
  const original = b.chapters[1];
  const saved = { ...b, chapters: [{ ...original, title: "旧标题" }] };
  assert.equal(historicalChapter(saved, original.id!)?.title, "旧标题");
  assert(
    !historicalChapter(
      { ...saved, chapters: [{ ...original, id: "other" }] },
      original.id!,
    ),
  );
  assert(!historicalChapter(null, original.id!));
  b.chapters = [original];
  b.index = 0;
  assert.equal(preferredPin(b), "");
  assert.equal(comparisonChapter(b, "chapter", ""), undefined);
  assert.equal(comparisonChapter(b, "pair", ""), original);
});
test("双栏比例有边界，遇到损坏的本地偏好回到默认值", () => {
  assert.equal(splitRatio(-5), 27);
  assert.equal(splitRatio(400), 73);
  assert.equal(splitRatio(48.7), 49);
  assert.equal(splitRatio(NaN), 50);
  assert.equal(validSource("outline"), "outline");
  assert.equal(validSource("unknown"), "pair");
  assert.equal(validSource("constructor"), "pair");
  assert.equal(validSource(null), "pair");
});
import { ChapterSession, chapterMatches, type Place } from "./chapterSession";
function tabBook() {
  return parseNovel(
    "第一卷 夜航\n第1章 旧信\n甲\n第2章 渡口\n乙\n第二卷 归途\n第3章 钟声\n丙\n第4章 渡口\n丁",
    "测试书稿",
  );
}
test("临时预览复用单个槽位，编辑、固定、拖动和批量关闭不改变目录", () => {
  const book = tabBook(),
    session = new ChapterSession(book);
  const ids = book.chapters.map((c) => c.id!);
  const [a, b, c, d] = ids;
  session.open(b, "preview", true);
  session.open(c, "preview", true);
  assert.deepEqual(
    session.tabs.map((t) => t.id),
    [a, c],
  );
  session.retain(c);
  session.open(b, "preview", false);
  session.pin(b);
  session.open(d, "preview", false);
  session.move(d, c, false);
  assert.deepEqual(
    session.tabs.map((t) => t.id),
    [a, d, c, b],
  );
  assert.equal(session.close(b, "one", b), b);
  assert.equal(session.close(d, "right", c), d);
  assert.deepEqual(
    session.tabs.map((t) => t.id),
    [a, d, b],
  );
  assert.equal(session.close(a, "others", d), a);
  assert.deepEqual(
    session.tabs.map((t) => t.id),
    [a, b],
  );
  assert.deepEqual(
    book.chapters.map((x) => x.id),
    ids,
  );
});
test("跳转栈保留同章跨稿、选区和滚动，跳入新来源后清空前进记录", () => {
  const book = tabBook(),
    session = new ChapterSession(book);
  const a: Place = {
      id: book.chapters[0].id!,
      rough: false,
      top: 125,
      from: 5,
      to: 10,
    },
    b = { ...a, rough: true },
    c = { ...a, top: 30, from: 1, to: 1 };
  session.record(a);
  session.record(a);
  session.record(b);
  assert.equal(session.previous.length, 2);
  assert.deepEqual(session.travel("previous", c), b);
  assert.deepEqual(session.travel("previous", b), a);
  assert.deepEqual(session.travel("next", a), b);
  session.record(b);
  assert.equal(session.next.length, 0);
  assert.equal(session.place(a.id, false)?.top, 125);
  for (let i = 0; i < 130; i++) session.record({ ...a, top: i * 3 });
  assert.equal(session.previous.length, 100);
});
test("恢复标签按章节 ID 对齐，跳过已删除章节、重复标签和无效位置", () => {
  const b = tabBook(),
    session = new ChapterSession(b);
  const [a, x, c] = b.chapters.map((v) => v.id!);
  session.open(c, "pin", false);
  session.open(x, "preview", true);
  const p = { id: x, rough: true, from: 8, to: 10, top: 120 };
  session.record(p);
  session.last = p;
  session.remember({ ...p, id: c });
  const data = JSON.parse(session.serialize());
  data.tabs.push({ ...data.tabs[0] });
  data.positions.push({ ...p, id: a, from: -42 });
  b.chapters = b.chapters.filter((v) => v.id !== x).reverse();
  b.index = b.chapters.findIndex((v) => v.id === a);
  const restored = new ChapterSession(b, JSON.stringify(data));
  assert.deepEqual(
    restored.tabs.map((t) => t.id),
    [a, c],
  );
  assert.equal(restored.tab(c)?.pinned, true);
  assert.equal(restored.last, undefined);
  assert.equal(restored.place(a, true), undefined);
  assert.equal(restored.place(c, true)?.top, 120);
  session.reconcile(b);
  assert.equal(session.previous.length, 0);
  assert.equal(new ChapterSession(b, "{").tabs[0].id, a);
  assert.equal(session.serialize().includes("旧信"), false);
});
test("快速跳章支持全角全书序号、卷名和章名组合，跨卷同名不混淆", () => {
  const b = tabBook();
  assert.deepEqual(
    chapterMatches(b, "渡口").map((c) => c.index),
    [1, 3],
  );
  assert.equal(chapterMatches(b, "归途 渡口")[0].index, 3);
  assert.equal(chapterMatches(b, "２")[0].index, 1);
  assert.equal(chapterMatches(b, "#4")[0].index, 3);
  assert.equal(chapterMatches(b, "999").length, 0);
  assert.equal(chapterMatches(b, "").length, 4);
});
import {
  allowedTransaction,
  chapterStage,
  validStage,
  progressBatch,
  protectExisting,
} from "./chapterProgress";
import { bookNotes, readMarks, aiNote, findMark } from "./notesData";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { scan } from "./search";
import { propose } from "./workData";
import { draftTransaction } from "./aiEdits";
import type { Editor } from "@tiptap/core";
import type { Plan } from "./ai";
const progressSchema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { detached: { default: null } } },
    paragraph: { content: "text*" },
    text: {},
  },
  marks: {
    note: {
      attrs: {
        uid: { default: "" },
        memo: { default: "" },
        kind: { default: "批注" },
        done: { default: false },
      },
    },
    strong: {},
  },
});
test("空白旧章和粗稿自动推断初始状态，批量定稿原子校验并显式解锁", () => {
  const b = tabBook(),
    [a, c] = b.chapters;
  a.text = "";
  assert.equal(chapterStage(a), "未写");
  a.rough = { text: "计划", body: a.body };
  assert.equal(chapterStage(a), "写作中");
  const ids = [a.id!, c.id!];
  const batch = progressBatch(b, ids, "已定稿", true);
  assert.equal(a.sealed, undefined);
  assert.ok(batch.next.chapters[0].sealed);
  batch.commit();
  assert.equal(a.stage, "已定稿");
  assert.ok(c.sealed);
  assert.throws(() => progressBatch(b, ids, "修订中", false));
  assert.throws(() => progressBatch(b, [a.id!, "missing"], "解除保护", false));
  assert.ok(a.sealed);
  progressBatch(b, [a.id!], "解除保护", false).commit();
  assert.equal(a.stage, "已定稿");
  assert.equal(a.sealed, false);
  assert.ok(c.sealed);
  assert.ok(!validStage({ ...c, stage: "修订中" }));
});
test("定稿保护拦截修改、整章恢复、删除和 AI 调整章名，不影响只读选择及批注", () => {
  const b = tabBook(),
    c = b.chapters[0];
  progressBatch(b, [c.id!], "已定稿", true).commit();
  const state = EditorState.create({
    doc: progressSchema.nodeFromJSON(c.body),
  });
  assert.ok(!allowedTransaction(c, state.tr.insertText("误改", 1)));
  assert.ok(
    !allowedTransaction(
      c,
      state.tr.addMark(1, 2, progressSchema.mark("strong")),
    ),
  );
  assert.ok(
    allowedTransaction(c, state.tr.addMark(1, 2, progressSchema.mark("note"))),
  );
  assert.ok(allowedTransaction(c, state.tr));
  assert.throws(() =>
    protectExisting(b, { ...b, chapters: b.chapters.slice(1) }),
  );
  assert.throws(() =>
    protectExisting(b, {
      ...b,
      chapters: [{ ...c, title: "改变" }, ...b.chapters.slice(1)],
    }),
  );
  assert.doesNotThrow(() => protectExisting(b, structuredClone(b)));
  const plan = propose(b, "t", [
    { kind: "章名", chapter: 1, text: "篡改" },
    { kind: "移章", chapter: 1, volume: 2 },
    { kind: "章名", chapter: 2, text: "允许的标题" },
  ]);
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.skipped.length, 2);
});
test("全书查找保留定稿命中，替换只作用于未锁章节，状态变化使旧结果失效", () => {
  const b = tabBook();
  for (const c of b.chapters) {
    c.text = "渡船";
    c.body = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "渡船" }] },
      ],
    };
    c.rough = { text: c.text, body: c.body };
  }
  const q = { scope: "book" as const, term: "渡船", exact: false };
  const old = scan(b, progressSchema, q);
  progressBatch(b, [b.chapters[0].id!], "已定稿", true).commit();
  assert.ok(!old.valid());
  for (const rough of [false, true]) {
    const s = scan(b, progressSchema, q, rough);
    assert.equal(s.page().locked, 1);
    assert.equal(s.page().total, 4);
    assert.ok(s.page().rows[0].locked);
    const next = s.replace("渡轮", new Set(), false);
    assert.equal(next.count, 3);
    assert.equal(next.chapters[0], b.chapters[0]);
    assert.equal(
      rough ? next.chapters[1].rough?.text : next.chapters[1].text,
      "渡轮",
    );
    assert.throws(() => s.replace("改动", new Set([0]), true));
  }
});
test("全书批注兼容旧格式，区分正文粗稿，空书签和已处理标记不附带给 AI", () => {
  const b = tabBook(),
    c = b.chapters[0];
  const body = (attrs: object) => ({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "铜扣", marks: [{ type: "note", attrs }] },
        ],
      },
    ],
  });
  c.body = body({ uid: "a", memo: "检查" });
  c.rough = { text: "铜扣", body: body({ uid: "b", memo: "", kind: "书签" }) };
  const list = bookNotes(b, progressSchema);
  assert.equal(list.length, 2);
  assert.equal(list[0].kind, "批注");
  assert.equal(list[1].rough, true);
  assert.equal(list[1].text, "铜扣");
  assert.ok(aiNote(list[0]));
  assert.ok(!aiNote(list[1]));
  assert.ok(!aiNote({ ...list[0], done: true }));
  assert.ok(findMark(progressSchema.nodeFromJSON(c.body), list[0]));
  assert.ok(
    !findMark(progressSchema.nodeFromJSON(c.body), {
      ...list[0],
      text: "别的内容",
    }),
  );
});
test("AI 替换保留唯一锚点的类型和处理状态，失去锚点的书签保留到待关联列表", () => {
  const state = EditorState.create({
    doc: progressSchema.node("doc", null, [
      progressSchema.node("paragraph", null, progressSchema.text("林初的铜扣")),
    ]),
  });
  const editor = { state } as Editor;
  const plan = {
    append: false,
    toRough: false,
    data: { 本章正文: "林初的铜扣" },
  } as Plan;
  const tr = draftTransaction(
    editor,
    plan,
    [
      {
        uid: "a",
        memo: "确认过",
        kind: "待核对",
        done: true,
        text: "林初",
        from: 1,
        to: 3,
        paragraph: 1,
        offset: 0,
      },
      {
        uid: "b",
        memo: "",
        kind: "书签",
        done: false,
        text: "铜扣",
        from: 4,
        to: 6,
        paragraph: 1,
        offset: 3,
      },
    ],
    "林初拿起旧信",
  );
  const n = readMarks(tr.doc)[0];
  assert.equal(n.kind, "待核对");
  assert.ok(n.done);
  assert.equal(tr.doc.attrs.detached[0].kind, "书签");
});

test("LW 单书往返保留粗稿、历史、草稿、对话、预设及统计，隔离其他书和本机配置", (t) => {
  const temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-project-"));
  t.after(() => temp.remove());
  const root = path.join(temp.path, "manuscript");
  fs.mkdirSync(root);
  const b = book(),
    other = book();
  other.title = "绝不能带走的作品";
  const write = (name: string, value: unknown) =>
    fs.writeFileSync(path.join(root, name + ".json"), JSON.stringify(value));
  const read = (name: string) =>
    JSON.parse(fs.readFileSync(path.join(root, name + ".json"), "utf8"));
  const chapter = b.chapters[0].id!;
  const backup = archive(root, b.id);
  backup.save(JSON.stringify(b), "manual");
  const key = backup.list()[0].key;
  backup.keep(key, "修订 · 核对时间线");
  b.revisionDesk = {
    active: "pass1",
    rounds: [
      { id: "pass1", name: "核对时间线", done: [chapter], snapshot: key },
    ],
  };
  b.tools = { outline: "秘密大纲" };
  b.chapters[0].rough = { text: "旧稿", body: { type: "doc" } };
  b.writing = {
    days: {
      "2026-12-1": { rough: { added: 4, removed: 15, ms: 2000, ai: 1 } },
    },
  };
  confirm(b, "book", "概要");
  write(b.id, b);
  write(other.id, other);
  write("model", { key: "秘密凭据" });
  archive(root, other.id).save(JSON.stringify(other), "manual");
  const chat = loadLibrary(undefined)!;
  chat.threads[0].title = "对话一";
  assert(chatStore(root).save(b.id, chat));
  assert(chatStore(root).save(other.id, loadLibrary(undefined)));
  const drafts = {
    active: "draft1",
    versions: [
      {
        token: "draft1",
        text: "未采纳的候选文字",
        originals: "原始文字",
        plan: {
          system: "历史草稿的私有要求",
          presetName: "自用预设",
          sampling: { temperature: 0.62 },
          label: "第一章",
          append: false,
          toRough: false,
          data: {
            章名: "第一章",
            本章正文: "原始文字",
            本章批注: [],
            参考资料: { 本章细纲: "试读" },
            目标全章字数: 1000,
            允许偏差百分比: 10,
            任务: "细纲生成",
          },
        },
        task: {
          style: "细纲生成",
          requirement: "写初稿",
          goal: 1000,
          tolerance: 10,
          previous: 0,
          smartLimit: 8000,
          refs: [],
          picked: [],
        },
      },
    ],
  };
  drafts.versions.push({
    ...drafts.versions[0],
    token: "draft2",
    plan: { ...drafts.versions[0].plan, system: "另一版的私有要求" },
  });
  assert(draftStore(root, chapter, validDrafts).save(b.id, drafts));
  const custom = {
    ...defaultPreset,
    id: crypto.randomUUID(),
    name: "自用预设",
    system: "偏好简练",
    privateBase: ["通用"],
  };
  const persona = {
    id: crypto.randomUUID(),
    name: "作者",
    voice: "语气温和",
    example: "你好",
  };
  write("prompts", {
    presets: [
      custom,
      { ...custom, id: crypto.randomUUID(), name: "其他书私有预设" },
    ],
    history: [
      {
        key: "snap",
        at: 1,
        label: "私人快照",
        preset: { ...custom, system: "历史正文不随作品" },
      },
    ],
    selected: { [b.id]: custom.id },
  });
  write("personas", {
    personas: [
      persona,
      { ...persona, id: crypto.randomUUID(), name: "其他书私有人格" },
    ],
    selected: { [b.id]: persona.id },
  });
  const bareFile = exportProject(
    root,
    b.id,
    path.join(temp.path, "不附带预设"),
  );
  const bare = openProject(fs.readFileSync(bareFile));
  assert(!bare.entries.some((e) => e.name === "prompts.json"));
  const plain = bare.entries.map((e) => e.bytes.toString()).join(" ");
  assert.doesNotMatch(plain, /自用预设|偏好简练|私有要求|temperature/);
  assert.match(plain, /未采纳的候选文字/);
  const cleanRoot = path.join(temp.path, "clean");
  fs.mkdirSync(cleanRoot);
  const clean = importProject(cleanRoot, bare);
  assert(!fs.existsSync(path.join(cleanRoot, "prompts.json")));
  const cleanDrafts = draftStore(cleanRoot, chapter, validDrafts).load(
    clean.id,
  )!;
  assert(validDrafts(cleanDrafts));
  assert.equal(cleanDrafts.versions.length, 2);
  for (const answer of cleanDrafts.versions) {
    assert.equal(answer.plan.presetName, defaultPreset.name);
    assert.ok(answer.plan.system.includes(defaultPreset.tasks.细纲生成));
    assert.equal(answer.plan.sampling, undefined);
    const source = drafts.versions.find((d) => d.token === answer.token)!;
    assert.equal(answer.referenceSystemLength, source.plan.system.length);
    assert.deepEqual(answer.plan.data, drafts.versions[0].plan.data);
  }
  assert.deepEqual(draftStore(root, chapter, validDrafts).load(b.id), drafts);
  assert.equal(read("prompts").presets[0].system, custom.system);
  const libraryItems = unpackLibrary(packLibrary(root));
  const shared = libraryItems.find((e) => e.name === "prompts.json")!;
  assert.deepEqual(JSON.parse(shared.bytes.toString()).presets[0], custom);
  assert.equal(
    JSON.parse(shared.bytes.toString()).history[0].label,
    "私人快照",
  );
  const file = exportProject(root, b.id, path.join(temp.path, "雾港"), true);
  assert(file.endsWith(".mtw"));
  const data = fs.readFileSync(file);
  const project = openProject(data);
  assert.throws(() => unpackLibrary(data));
  assert.throws(() => openProject(packLibrary(root)));
  assert.throws(() =>
    exportProject(root, b.id, path.join(root, "禁止写入.mtw")),
  );
  const contents = project.entries.map((e) => e.bytes.toString()).join(" ");
  assert(!contents.includes(other.id));
  assert.doesNotMatch(contents, /私人快照|历史正文不随作品/);
  assert.doesNotMatch(contents, /其他书私有|秘密凭据|绝不能带走/);
  const copy = importProject(root, project);
  assert.notEqual(copy.id, b.id);
  assert.equal(copy.title, "雾港（导入）");
  assert.deepEqual(read(b.id), b);
  assert.deepEqual(read(copy.id), {
    ...b,
    title: copy.title,
    id: copy.id,
    workOrigin: b.id,
  });
  assert.equal(archive(root, copy.id).read(key).id, copy.id);
  assert.equal(
    archive(root, copy.id)
      .list()
      .find((v) => v.key === key)?.label,
    "修订 · 核对时间线",
  );
  assert.deepEqual(read(copy.id).revisionDesk, b.revisionDesk);
  assert.deepEqual(chatStore(root).load(copy.id), chat);
  assert.deepEqual(
    draftStore(root, chapter, validDrafts).load(copy.id),
    drafts,
  );
  assert.equal(read("prompts").presets.length, 2);
  assert.equal(read("personas").personas.length, 2);
  const target = path.join(temp.path, "new");
  fs.mkdirSync(target);
  fs.writeFileSync(
    path.join(target, "prompts.json"),
    JSON.stringify({
      presets: [{ ...custom, system: "本机原来的" }],
      selected: { [other.id]: custom.id },
    }),
  );
  fs.writeFileSync(
    path.join(target, "personas.json"),
    JSON.stringify({
      personas: [{ ...persona, voice: "本机人格" }],
      selected: { [other.id]: persona.id },
    }),
  );
  const first = importProject(target, project),
    second = importProject(target, project);
  assert.notEqual(first.id, second.id);
  const state = (name: string) =>
    JSON.parse(fs.readFileSync(path.join(target, name + ".json"), "utf8"));
  const prompts = promptState(first.id, state("prompts"), undefined, () => {}),
    personas = personaState(first.id, state("personas"), undefined, () => {});
  assert.equal(
    prompts.presets.find((p) => p.id === prompts.activeId)?.system,
    custom.system,
  );
  assert.equal(
    personas.personas.find((p) => p.id === personas.activeId)?.voice,
    persona.voice,
  );
  assert.equal(state("prompts").selected[other.id], custom.id);
  assert.equal(state("personas").selected[other.id], persona.id);
  assert.equal(state("prompts").presets.length, 2);
  assert.equal(state("personas").personas.length, 2);
  assert(!fs.existsSync(path.join(target, "model.json")));
});
test("LW 拒绝损坏包、重复书稿、其他书的附属文件和夹带的共享预设", (t) => {
  const temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-bad-"));
  t.after(() => temp.remove());
  const b = book(),
    other = book(),
    root = temp.path;
  fs.writeFileSync(path.join(root, b.id + ".json"), JSON.stringify(b));
  const data = packProject(root, b.id),
    { entries } = openProject(data);
  const raw = JSON.parse(gunzipSync(data).toString());
  raw.items[0].hash = "broken";
  assert.throws(() => openProject(gzipSync(JSON.stringify(raw))));
  const extra = (name: string, item: unknown) =>
    packItems(
      [...entries, { name, bytes: Buffer.from(JSON.stringify(item)) }],
      "LoreWeaverProject",
    );
  const legacy = { personas: [], selected: { [b.id]: "konata" } };
  const legacyProject = openProject(extra("personas.json", legacy));
  assert.equal(legacyProject.book.id, b.id);
  const migrated = path.join(temp.path, "legacy-import");
  fs.mkdirSync(migrated);
  const importedLegacy = importProject(migrated, legacyProject);
  assert(!fs.existsSync(path.join(migrated, "personas.json")));
  assert(fs.existsSync(path.join(migrated, importedLegacy.id + ".json")));
  assert.throws(() =>
    openProject(
      extra("personas.json", {
        ...legacy,
        selected: { ...legacy.selected, [other.id]: "plain" },
      }),
    ),
  );
  assert.throws(() =>
    openProject(
      extra("personas.json", {
        ...legacy,
        personas: [
          {
            id: crypto.randomUUID(),
            name: "不相关",
            voice: "应拒绝夹带",
            example: "",
          },
        ],
      }),
    ),
  );
  assert.throws(() => openProject(extra(other.id + ".json", other)));
  assert.throws(() =>
    openProject(
      extra(`chats/${other.id}.json`, {
        version: 1,
        bookId: other.id,
        data: loadLibrary(undefined),
      }),
    ),
  );
  assert.throws(() =>
    openProject(
      extra("prompts.json", {
        presets: [],
        selected: { [other.id]: "default" },
      }),
    ),
  );
  assert.deepEqual(
    fs.readdirSync(root).sort(),
    [b.id + ".json", "legacy-import"].sort(),
  );
});

test("LW 最后一步写入失败时回退预设和对话，不在书架留下半本书", (t) => {
  const temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-rollback-"));
  t.after(() => temp.remove());
  const b = book(),
    root = path.join(temp.path, "shelf");
  fs.mkdirSync(root);
  const preset = {
    ...defaultPreset,
    id: crypto.randomUUID(),
    name: "作者预设",
  };
  const store = path.join(root, "prompts.json");
  const original = JSON.stringify({
    presets: [preset],
    selected: { [b.id]: preset.id },
  });
  fs.writeFileSync(store, original);
  fs.writeFileSync(path.join(root, b.id + ".json"), JSON.stringify(b));
  assert(chatStore(root).save(b.id, loadLibrary(undefined)));
  const project = openProject(packProject(root, b.id));
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from: fs.PathLike, to: fs.PathLike) => {
    if (
      path.dirname(String(to)) === root &&
      path.basename(String(to)).startsWith("book-")
    )
      throw Error("模拟磁盘写入错误");
    return rename(from, to);
  });
  assert.throws(() => importProject(root, project), /回退/);
  assert.equal(fs.readFileSync(store, "utf8"), original);
  assert.deepEqual(fs.readdirSync(path.join(root, "chats")), [b.id + ".json"]);
  assert.deepEqual(
    fs.readdirSync(root).filter((n) => n.startsWith("book-")),
    [b.id + ".json"],
  );
  assert.deepEqual(fs.readdirSync(temp.path), ["shelf"]);
});

import { editRound, validRevisionDesk, reviewView } from "./reviewDesk";
test("修订轮次独立记录，章节移动保留进度，删除轮次不动稿件和定稿保护", () => {
  const b = book();
  assert(validRevisionDesk(undefined));
  assert.equal(reviewView(b).desk.rounds.length, 0);
  const first = b.chapters[0];
  first.stage = "已定稿";
  first.sealed = true;
  const before = structuredClone(b);
  b.revisionDesk = editRound(b, { op: "create", name: "第一轮" });
  const id = b.revisionDesk.active;
  b.revisionDesk = editRound(b, {
    op: "mark",
    id,
    chapter: first.id!,
    done: true,
  });
  b.revisionDesk = editRound(b, { op: "create", name: "第二轮" });
  assert.deepEqual(b.revisionDesk.rounds[1].done, []);
  assert.throws(() =>
    editRound(b, { op: "mark", id, chapter: first.id!, done: false }),
  );
  assert.throws(() => editRound(b, { op: "create", name: " 第一轮 " }));
  b.chapters.reverse();
  b.revisionDesk = editRound(b, { op: "select", id });
  assert.deepEqual(b.revisionDesk.rounds[0].done, [first.id]);
  assert.throws(() =>
    editRound(b, { op: "mark", id, chapter: "missing", done: true }),
  );
  b.revisionDesk = editRound(b, { op: "rename", id, name: "第一轮 · 校对" });
  b.revisionDesk = editRound(
    b,
    { op: "snapshot", id },
    () => "1770000000000-manual.gz",
  );
  assert.equal(b.revisionDesk.rounds[0].snapshot, "1770000000000-manual.gz");
  b.revisionDesk = editRound(b, { op: "delete", id });
  assert.equal(b.revisionDesk.rounds.length, 1);
  assert.equal(b.revisionDesk.active, b.revisionDesk.rounds[0].id);
  assert.deepEqual(b.chapters.reverse(), before.chapters);
});
test("修订记录拒绝悬空轮次、异常快照键和重复的完成章号，旧书不写空数据", () => {
  const b = book();
  const desk = editRound(b, { op: "create", name: "初校" });
  assert.equal(b.revisionDesk, undefined);
  assert(!validRevisionDesk({ ...desk, active: "missing" }));
  for (const patch of [
    { snapshot: "../../outside" },
    { done: ["a", "a"] },
    { name: "" },
  ]) {
    const bad = { ...desk, rounds: [{ ...desk.rounds[0], ...patch }] };
    assert(!validRevisionDesk(bad));
    assert.throws(() =>
      editRound({ ...b, revisionDesk: bad }, { op: "create", name: "复核" }),
    );
  }
  assert.throws(() =>
    editRound(
      { ...b, revisionDesk: desk },
      { op: "snapshot", id: desk.active },
      () => {
        throw Error("未保存");
      },
    ),
  );
  assert(!desk.rounds[0].snapshot);
});
