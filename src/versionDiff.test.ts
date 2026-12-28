import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { Schema } from "@tiptap/pm/model";
import {
  compareManuscripts,
  restoreParts,
  type Comparison,
} from "./versionDiff";
import { archive, validLabels } from "./archive";
import { importProject, openProject, packProject } from "./projectFile";
import { packLibrary, restoreLibrary } from "./libraryBackup";
import { bookNotes } from "./notesData";
import { todayWords } from "./writingStats";
import type { Book } from "./shelf";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { detached: { default: null } } },
    paragraph: { content: "inline*" },
    text: { group: "inline" },
    hardBreak: { inline: true, group: "inline" },
  },
  marks: {
    strong: {},
    note: { attrs: { uid: {}, memo: {}, kind: {}, done: {} } },
  },
});
const mark = schema.mark("note", {
  uid: "pin",
  memo: "查来源",
  kind: "书签",
  done: true,
});
function ms(text: string, tag = -1) {
  return {
    text,
    body: schema
      .node(
        "doc",
        null,
        text
          .split("\n")
          .map((line, i) =>
            schema.node(
              "paragraph",
              null,
              line
                ? schema.text(
                    line,
                    i === tag ? [mark, schema.mark("strong")] : [],
                  )
                : undefined,
            ),
          ),
      )
      .toJSON(),
  };
}
function sample(text: string, rough = "草稿"): Book {
  return {
    id: "book",
    title: "雾港",
    index: 0,
    volumes: [{ id: "v", title: "卷一" }],
    chapters: [
      { id: "a", title: "潮汐", volume: "v", ...ms(text), rough: ms(rough) },
      { id: "b", title: "明天", volume: "v", ...ms("原稿中的其他章节") },
    ],
    writing: { days: {}, target: 60000 },
  };
}
const compare = (old: Book, b: Book, rough = false, against = "") =>
  compareManuscripts(old, b, "a", rough, against, schema);
const all = (plan: Comparison) => plan.patches.map((p, i) => i);
function folder(t: TestContext) {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-version-"));
  t.after(() => tmp.remove());
  const root = path.join(tmp.path, "manuscript");
  fs.mkdirSync(root);
  return root;
}
test("同段多处改动可单独恢复，保留同段新稿、其他章和粗稿，按选择计入字数", () => {
  const old = sample("雨下大了。她还在码头等他。"),
    now = sample("雪下大了。她还在码头等最后一班船。");
  const plan = compare(old, now);
  assert.equal(plan.view.rows.length, 1);
  assert.equal(plan.patches.length, 2);
  const result = restoreParts(now, old, plan, [1]).next;
  assert.equal(result.chapters[0].text, "雪下大了。她还在码头等他。");
  assert.equal(now.chapters[0].text, "雪下大了。她还在码头等最后一班船。");
  assert.equal(result.chapters[0].rough, now.chapters[0].rough);
  assert.equal(result.chapters[1], now.chapters[1]);
  assert.equal(todayWords(result, 0), -4);
  assert.equal(result.writing?.target, 60000);
});
test("整段增删、首尾空段、重复原句以及连续段落恢复保持原顺序", () => {
  const old = sample("开头\n\n钟声\n陌生人\n旧信\n钟声\n结尾"),
    b = sample("钟声\n钟声\n结尾\n多写的一段");
  const plan = compare(old, b);
  assert.equal(
    restoreParts(b, old, plan, all(plan)).next.chapters[0].text,
    old.chapters[0].text,
  );
  const one = restoreParts(b, old, plan, [2]).next;
  assert.equal(one.chapters[0].text, "钟声\n陌生人\n钟声\n结尾\n多写的一段");
});
test("修改触及批注会转入待确认，不受影响的标记及格式完整保留，旧书签不复活", () => {
  const old = sample("甲\n旧船\n丙"),
    b = sample("甲\n新船\n丙");
  Object.assign(old.chapters[0], ms(old.chapters[0].text, 1));
  Object.assign(b.chapters[0], ms(b.chapters[0].text, 1));
  const plan = compare(old, b);
  const restored = restoreParts(b, old, plan, [0]);
  assert.equal(restored.detached, 1);
  const notes = bookNotes(restored.next, schema);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, "新船");
  assert(notes[0].loose && notes[0].done);
  Object.assign(b.chapters[0], ms(b.chapters[0].text, 0));
  const kept = restoreParts(b, old, compare(old, b), [0]).next;
  assert.equal(bookNotes(kept, schema)[0].text, "甲");
  assert(!bookNotes(kept, schema)[0].loose);
  assert(
    schema
      .nodeFromJSON(kept.chapters[0].body)
      .firstChild?.firstChild?.marks.some((m) => m.type.name === "strong"),
  );
});
test("粗稿独立恢复，空白或缺失的当前粗稿可补回，不触碰正文", () => {
  const old = sample("原正文", "旧粗稿"),
    b = sample("现正文", "新粗稿");
  delete b.chapters[0].rough;
  const plan = compare(old, b, true);
  const next = restoreParts(b, old, plan, all(plan)).next;
  assert.equal(next.chapters[0].rough?.text, "旧粗稿");
  assert.equal(next.chapters[0].text, "现正文");
  assert.equal(todayWords(next, 0, true), 3);
  assert.throws(() => compare(b, old, true), /没有这章的粗稿/);
});
test("拒绝目标或来源变动、重复或越界编号、定稿保护与历史对历史的写入", () => {
  const old = sample("上山"),
    b = sample("下山");
  const plan = compare(old, b);
  for (const ids of [[], [0, 0], [-1], [1], [0.5]])
    assert.throws(() => restoreParts(b, old, plan, ids));
  assert.throws(
    () => restoreParts(b, old, compare(old, b, false, "another"), [0]),
    /只读/,
  );
  assert.throws(() => restoreParts(b, sample("海边"), plan, [0]), /变化/);
  b.chapters[0].sealed = true;
  assert.throws(() => restoreParts(b, old, plan, [0]), /保护/);
  b.chapters[0].sealed = false;
  Object.assign(b.chapters[0], ms("下山", 0));
  assert.throws(() => restoreParts(b, old, plan, [0]), /变化/);
});
test("多段文本和表情的随机差异全部恢复后逐字等于历史原稿", () => {
  let state = 911;
  const random = (n: number) =>
    (state = (state * 1664525 + 1013904223) >>> 0) % n;
  const text = () =>
    Array.from(
      { length: 1 + random(14) },
      () =>
        ["晴", "晴", "雨", "渡船", "好🌕", "👩‍💻", "这是另一行。", "", "原稿"][
          random(9)
        ],
    ).join("\n");
  for (let trial = 0; trial < 250; trial++) {
    const old = sample(text()),
      b = sample(text());
    const plan = compare(old, b);
    if (!plan.patches.length) {
      assert.equal(old.chapters[0].text, b.chapters[0].text);
      continue;
    }
    assert.equal(
      restoreParts(b, old, plan, all(plan)).next.chapters[0].text,
      old.chapters[0].text,
    );
  }
});
test("大章跨段改动对齐并可单独恢复", () => {
  const lines = Array.from({ length: 3000 }, (_, i) => "第" + i + "段内容");
  const old = sample(lines.join("\n"));
  lines[0] = "第一处变化";
  lines[2999] = "第二处变化";
  const b = sample(lines.join("\n"));
  const plan = compare(old, b);
  assert.equal(plan.view.rows.length, 2);
  assert.equal(
    restoreParts(b, old, plan, all(plan)).next.chapters[0].text,
    old.chapters[0].text,
  );
});
test("星标不占用常规或删除轮换名额，重命名不改变版本键，取消后可再轮换", (t) => {
  const root = folder(t),
    store = archive(root, "book"),
    b = JSON.stringify(sample("旧信"));
  store.save(b, "manual");
  const key = store.list()[0].key;
  store.keep(key, " 初稿 ");
  store.keep(key, "投稿版");
  store.save(b, "delete", { kind: "chapter", id: "a", title: "潮汐" });
  const deleted = store.list()[0].key;
  store.keep(deleted, "留存删章");
  for (let i = 0; i < 55; i++) {
    store.save(b, "manual");
    store.save(b, "delete", { kind: "chapter", id: "c" + i, title: "章" + i });
  }
  const list = archive(root, "book").list();
  assert.equal(list.length, 102);
  assert.equal(list.find((v) => v.key === key)?.label, "投稿版");
  assert.equal(list.filter((v) => v.target).length, 51);
  assert.equal(store.read(key).title, "雾港");
  store.keep(key, null);
  store.save(b, "manual");
  assert(!store.list().some((v) => v.key === key));
  assert(store.list().some((v) => v.key === deleted));
});
test("星标索引损坏时不轮换旧版本，不覆盖错误索引，拒绝异常名称和路径", (t) => {
  const root = folder(t),
    store = archive(root, "book"),
    b = JSON.stringify(sample("归港"));
  store.save(b, "manual");
  const key = store.list()[0].key;
  for (const name of [" ", "例\n子", "a".repeat(61)])
    assert.throws(() => store.keep(key, name));
  assert.throws(() => store.keep("../x", "名字"));
  assert(!validLabels({ "../../other": "名字" }));
  const index = path.join(root, "versions", "book", "kept.json");
  fs.writeFileSync(index, "broken");
  for (let i = 0; i < 52; i++) store.save(b, "manual");
  assert.equal(store.list().length, 53);
  assert(store.list()[0].labelsDamaged);
  assert.throws(() => store.keep(key, "新名"));
  assert.equal(fs.readFileSync(index, "utf8"), "broken");
});
test("星标随 LW 和整库备份迁移，副本重命名不改原书", (t) => {
  const root = folder(t),
    store = archive(root, "book"),
    b = JSON.stringify(sample("雾港"));
  fs.writeFileSync(path.join(root, "book.json"), b);
  store.save(b, "manual");
  const key = store.list()[0].key;
  store.keep(key, "编辑审阅前");
  const data = packLibrary(root),
    copy = importProject(root, openProject(packProject(root, "book")));
  const other = archive(root, copy.id);
  assert.equal(other.list()[0].label, "编辑审阅前");
  other.keep(key, "新标题");
  assert.equal(store.list()[0].label, "编辑审阅前");
  store.keep(key, null);
  restoreLibrary(root, data);
  assert.equal(store.list()[0].label, "编辑审阅前");
});

import {
  editRound,
  inReviewScope,
  nextReviewChapter,
  reviewView,
  validRevisionDesk,
} from "./reviewDesk";
import { overview } from "./reviewOverview";
test("修订范围随卷更新，区间和手选按章号固定，拒绝过期范围", () => {
  const b = sample("雨");
  const v = editRound(b, {
    op: "create",
    name: "卷",
    scope: { kind: "volume", volume: "v" },
  });
  const range = editRound(b, {
    op: "create",
    name: "区间",
    scope: { kind: "range", ids: ["a", "b"] },
  });
  b.chapters.splice(1, 0, { ...b.chapters[0], id: "mid" });
  assert.equal(b.chapters.filter(inReviewScope(v.rounds[0].scope)).length, 3);
  assert.equal(
    b.chapters.filter(inReviewScope(range.rounds[0].scope)).length,
    2,
  );
  assert.throws(() =>
    editRound(b, {
      op: "create",
      name: "区间",
      scope: { kind: "range", ids: ["a", "b"] },
    }),
  );
  b.revisionDesk = editRound(b, {
    op: "create",
    name: "手选",
    scope: { kind: "manual", ids: ["a", "b"] },
  });
  assert.throws(() =>
    editRound(b, {
      op: "mark",
      id: b.revisionDesk!.active,
      chapter: "mid",
      done: true,
    }),
  );
  assert(
    !validRevisionDesk({
      active: "a",
      rounds: [
        { id: "a", name: "坏", done: [], scope: { kind: "range", ids: [] } },
      ],
    }),
  );
});
test("已完成章节仅在章名、正文或粗稿变化时提示，复核不会取消完成或解锁", () => {
  const b = sample("雨");
  b.revisionDesk = editRound(b, { op: "create", name: "一校" });
  const id = b.revisionDesk.active;
  b.revisionDesk = editRound(b, { op: "mark", id, chapter: "a", done: true });
  const c = b.chapters[0];
  c.sealed = true;
  c.stage = "已定稿";
  c.body = ms("雨", 0).body;
  assert.deepEqual(reviewView(b).recheck, []);
  c.text = "雪";
  assert.deepEqual(reviewView(b).recheck, ["a"]);
  c.text = "雨";
  assert.deepEqual(reviewView(b).recheck, []);
  c.rough!.text = "新稿";
  assert.deepEqual(reviewView(b).recheck, ["a"]);
  b.revisionDesk = editRound(b, { op: "confirm", id, chapter: "a" });
  assert.deepEqual(reviewView(b).recheck, []);
  assert.deepEqual(b.revisionDesk.rounds[0].done, ["a"]);
  assert(c.sealed);
  c.title = "潮声";
  assert.deepEqual(reviewView(b).recheck, ["a"]);
  delete b.revisionDesk.rounds[0].checked;
  assert(validRevisionDesk(b.revisionDesk));
  assert.deepEqual(reviewView(b).recheck, []);
  assert.throws(() => editRound(b, { op: "confirm", id, chapter: "b" }));
});
test("下一待修章节按目录循环，包括待复核且跳过已完成", () => {
  const ids = ["a", "b", "c"],
    done = new Set(["a", "c"]);
  assert.equal(nextReviewChapter(ids, "a", done, new Set()), "b");
  assert.equal(nextReviewChapter(ids, "c", done, new Set(["a"])), "a");
  assert.equal(nextReviewChapter(ids, "", new Set(ids), new Set()), undefined);
  assert.equal(nextReviewChapter([], "a", done, new Set()), undefined);
});
test("变更总览与逐章对比字数一致，等长改写、改名、增删章和新粗稿均可辨认", async () => {
  const a = sample("雾中有一盏灯。\n去码头。"),
    b = sample("雾中有两盏灯。\n去码头。", "新粗稿");
  b.chapters[1].title = "改名";
  a.chapters.push({ ...a.chapters[0], id: "removed", ...ms(" 旧 章 ") });
  b.chapters.push({ ...b.chapters[0], id: "new", ...ms(" 新 来 的 ") });
  b.chapters[1].rough = ms("刚写");
  const round = editRound(b, {
    op: "create",
    name: "初校",
    scope: { kind: "manual", ids: ["a"] },
  }).rounds[0];
  const actual = await overview(
    a,
    b,
    round,
    false,
    schema,
    new AbortController().signal,
  );
  const detail = compare(a, b).view;
  assert.equal(actual[0].added, detail.added);
  assert.equal(actual[0].removed, detail.removed);
  assert.deepEqual(
    actual.map((r) => [r.id, r.kind, r.added, r.removed, r.inScope]),
    [
      ["a", "修改", 1, 1, true],
      ["b", "修改", 0, 0, false],
      ["new", "新增", 3, 0, false],
      ["removed", "删除", 0, 2, false],
    ],
  );
  const drafts = await overview(
    a,
    b,
    round,
    true,
    schema,
    new AbortController().signal,
  );
  assert.equal(drafts[0].added, compare(a, b, true).view.added);
  assert.equal(drafts[1].added, 2);
  assert(drafts[1].newDraft);
  await assert.rejects(() =>
    overview(a, b, round, false, schema, AbortSignal.abort()),
  );
});
