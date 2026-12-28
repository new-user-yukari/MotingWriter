import { test } from "node:test";
import assert from "node:assert/strict";
import { Schema } from "@tiptap/pm/model";
import { planChapters, chineseNumber, type ChapterCommand } from "./chapterOps";
import type { Book } from "./shelf";
import { emptyCast, emptyChange } from "./cast";
import { emptyPlot, emptyEvent } from "./plot";
import { bookNotes } from "./notesData";
import { bookWords } from "./counts";
import { todayWords } from "./writingStats";
import { initialOutput, initialRange, publication } from "./edition";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { detached: { default: null } } },
    paragraph: { content: "text*" },
    text: {},
  },
  marks: {
    strong: {},
    note: { attrs: { uid: {}, memo: {}, kind: {}, done: {} } },
  },
});
const note = schema.mark("note", {
  uid: "bookmark",
  memo: "旧信",
  kind: "书签",
  done: true,
});
function ms(text: string) {
  return {
    text,
    body: schema
      .node(
        "doc",
        null,
        text
          .split("\n")
          .map((s) =>
            schema.node(
              "paragraph",
              null,
              s
                ? schema.text(
                    s,
                    s === "信封" ? [note, schema.mark("strong")] : [],
                  )
                : undefined,
            ),
          ),
      )
      .toJSON(),
  };
}
function book(): Book {
  const plot = emptyPlot();
  plot.events.push({
    ...emptyEvent("a", "埋设"),
    title: "失踪的信",
    quote: "信封",
    due: "b",
  });
  const cast = emptyCast();
  cast.changes.push(
    { ...emptyChange("p", "a"), quote: "信封", value: "失踪" },
    { ...emptyChange("p", "a"), quote: "", value: "发现" },
  );
  return {
    id: "book",
    title: "测试",
    index: 0,
    plot,
    cast,
    volumes: [
      { id: "v", title: "第一卷" },
      { id: "w", title: "第二卷" },
    ],
    chapters: [
      {
        id: "a",
        title: "第二章 雾港",
        volume: "v",
        ...ms("钟声\n信封"),
        rough: ms("未完成"),
      },
      {
        id: "b",
        title: "第10章 旧信",
        volume: "v",
        ...ms("渡船"),
        rough: ms("起航"),
      },
      { id: "c", title: "番外一", volume: "w", ...ms("第三声钟") },
      { id: "d", title: "归途", volume: "w", ...ms("返航") },
    ],
    tools: { "outline-a": "细纲一", "outline-b": "细纲二" },
    writing: { days: {} },
  };
}
const run = (b: Book, ids: string[], op: ChapterCommand) =>
  planChapters(b, ids, op, schema).next;
const split = {
  type: "split",
  at: 5,
  rough: false,
  title: "新信",
  other: false,
  outline: "copy",
  follow: true,
} as const;
test("段首拆章保留格式、书签和原章编号，只转移有唯一原句的人物与剧情记录", () => {
  const b = book(),
    prior = JSON.stringify(b),
    next = run(b, ["a"], split);
  assert.equal(JSON.stringify(b), prior);
  const [a, n] = next.chapters;
  assert.equal(a.text, "钟声");
  assert.equal(n.text, "信封");
  assert.equal(a.rough?.text, "未完成");
  assert.equal(n.rough, undefined);
  assert.equal(next.tools?.["outline-" + n.id], "细纲一");
  assert.equal(a.id, "a");
  assert.equal(next.index, 1);
  assert.equal(bookNotes(next, schema)[0].chapterId, n.id);
  assert.equal(bookNotes(next, schema)[0].done, true);
  assert(
    schema
      .nodeFromJSON(n.body)
      .firstChild?.firstChild?.marks.some((m) => m.type.name === "strong"),
  );
  assert.equal(next.plot?.events[0].chapter, n.id);
  assert.deepEqual(
    next.cast?.changes.map((c) => c.chapter),
    [n.id, "a"],
  );
  assert.equal(bookWords(next), bookWords(b));
  assert.deepEqual(next.writing, b.writing);
});
test("段内拆分、移动另一稿件和细纲；不允许截断书签、空章和半个字符", () => {
  const b = book();
  const next = run(b, ["a"], {
    ...split,
    at: 2,
    other: true,
    outline: "move",
    follow: false,
  });
  assert.equal(next.chapters[0].text, "钟");
  assert.equal(next.chapters[1].text, "声\n信封");
  assert.equal(next.chapters[1].rough?.text, "未完成");
  assert.equal(next.tools?.["outline-a"], undefined);
  assert.equal(next.plot?.events[0].chapter, "a");
  assert.throws(() => run(b, ["a"], { ...split, at: 6 }), /批注/);
  assert.throws(() => run(b, ["a"], { ...split, at: 1 }), /保留文字/);
  Object.assign(b.chapters[0], ms("海🌙港"));
  assert.throws(() => run(b, ["a"], { ...split, at: 3 }), /完整字符/);
});
test("粗稿可独立拆分，正文及剧情来源留在原稿", () => {
  const b = book(),
    result = run(b, ["a"], { ...split, rough: true, at: 2 });
  assert.equal(result.chapters[0].rough?.text, "未");
  assert.equal(result.chapters[1].rough?.text, "完成");
  assert.equal(result.chapters[0].text, b.chapters[0].text);
  assert.equal(result.chapters[1].text, "");
  assert.equal(result.plot?.events[0].chapter, "a");
});
test("相邻章按目录顺序合并两套稿件、细纲、批注和伏笔期限，拒绝跳章合并", () => {
  const b = book();
  b.cast!.pending.push({ ...emptyChange("p", "b"), value: "过桥" });
  const cmd = { type: "merge", title: "渡口" } as const;
  assert.throws(() => run(b, ["a", "c"], cmd), /相邻/);
  const merged = run(b, ["b", "a"], cmd);
  assert.equal(merged.chapters[0].text, "钟声\n信封\n渡船");
  assert.equal(merged.chapters[0].rough?.text, "未完成\n起航");
  assert.equal(merged.tools?.["outline-a"], "细纲一\n\n细纲二");
  assert.equal(merged.plot?.events[0].due, "a");
  assert.equal(merged.cast?.pending[0].chapter, "a");
  assert.equal(bookNotes(merged, schema).length, 1);
});
test("选段移动带走完整批注并保留全书字数；目标定稿和部分书签受保护", () => {
  const b = book();
  const cmd = {
    type: "excerpt",
    from: 5,
    to: 7,
    rough: false,
    destination: "d",
    front: true,
    follow: true,
  } as const;
  const next = run(b, ["a"], cmd);
  assert.equal(next.chapters[3].text, "信封\n返航");
  assert.equal(bookNotes(next, schema)[0].chapterId, "d");
  assert.equal(bookWords(next), bookWords(b));
  assert.equal(next.plot?.events[0].chapter, "d");
  assert.deepEqual(next.writing, b.writing);
  assert.throws(() => run(b, ["a"], { ...cmd, from: 6 }), /书签/);
  b.chapters[3].sealed = true;
  assert.throws(() => run(b, ["a"], cmd), /保护/);
});
test("全书、分卷和中文编号保留副标题，跳过特殊章且不占序号", () => {
  assert.deepEqual(
    [1, 10, 11, 20, 101, 1005, 10010, 99999].map(chineseNumber),
    [
      "一",
      "十",
      "十一",
      "二十",
      "一百零一",
      "一千零五",
      "一万零一十",
      "九万九千九百九十九",
    ],
  );
  const b = book(),
    ids = b.chapters.map((c) => c.id!);
  const cmd = {
    type: "number",
    start: 9,
    chinese: true,
    perVolume: true,
    skip: true,
  } as const;
  assert.deepEqual(
    run(b, ids, cmd).chapters.map((c) => c.title),
    ["第九章 雾港", "第十章 旧信", "番外一", "第九章　归途"],
  );
  assert.equal(
    run(b, ids, { ...cmd, perVolume: false, chinese: false }).chapters[3].title,
    "第11章　归途",
  );
  assert.throws(() => run(b, ids, { ...cmd, start: 0 }));
});
test("卷内插入和跨卷排序使用章节 ID，保留当前章和关联，不计为写作", () => {
  const b = book();
  const added = run(b, ["b"], {
    type: "insert",
    title: "过渡章",
    before: true,
  });
  assert.equal(added.index, 1);
  assert.equal(added.chapters[1].volume, "v");
  assert.equal(added.chapters[2].id, "b");
  const moved = run(b, ["d", "a"], {
    type: "move",
    volume: "w",
    anchor: "c",
    before: true,
  });
  assert.deepEqual(
    moved.chapters.map((c) => c.id),
    ["b", "a", "d", "c"],
  );
  assert.equal(moved.index, 1);
  assert.equal(moved.chapters[1].volume, "w");
  assert.equal(b.chapters[0].volume, "v");
  assert.deepEqual(moved.writing, b.writing);
});
test("批量删除扣回正文和粗稿，拒绝删除全书、定稿及过期选择", () => {
  const b = book();
  const removed = planChapters(b, ["d", "a"], { type: "delete" }, schema);
  assert.equal(removed.deleted?.kind, "batch");
  assert.equal(todayWords(removed.next, 5), -6);
  assert.equal(todayWords(removed.next, 2, true), -3);
  assert.deepEqual(b.writing, { days: {} });
  assert.throws(() => run(b, ["a", "b", "c", "d"], { type: "delete" }));
  assert.throws(() => run(b, ["missing"], { type: "delete" }));
  b.chapters[0].sealed = true;
  assert.throws(() => run(b, ["a", "b"], { type: "delete" }), /保护/);
});
test("不连续章节导出保持目录顺序，定稿与粗稿筛选一致", () => {
  const b = book();
  b.chapters[3].stage = "已定稿";
  const range = { ...initialRange(b, false), picked: ["d", "a"] };
  assert.deepEqual(
    publication(b, range, initialOutput, schema).chapters.map((c) => c.text),
    ["钟声\n信封", "返航"],
  );
  assert.deepEqual(
    publication(
      b,
      { ...range, finals: true, rough: true },
      initialOutput,
      schema,
    ).chapters.map((c) => c.text),
    [""],
  );
});
