import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseShelf,
  defaultShelf,
  shelfBooks,
  collectMaterials,
  shelfReport,
  lastWriting,
} from "./shelfModel";
import { parseNovel } from "./importText";
import { promptState } from "./promptStore";
import { personaState } from "./personaStore";
import { defaultPreset } from "./prompts";
import { builtInPersonas } from "./personas";
import { randomUUID } from "node:crypto";
import type { Book } from "./shelf";
function sample() {
  const a: Book = parseNovel("潮水", "潮汐2"),
    b: Book = parseNovel("大雾", "潮汐10"),
    c: Book = parseNovel("旧书", "月下");
  a.writing = {
    days: {
      "2024-2-29": { body: { added: 130, removed: 200, ai: 0, ms: 50000 } },
    },
  };
  b.writing = {
    days: {
      "2024-2-29": {
        body: { added: 50, removed: 0, ai: 0, ms: 4000 },
        rough: { added: 25, removed: 1, ai: 0, ms: 2000 },
      },
      "2024-2-24": { body: { added: 5, removed: 5, ai: 0, ms: 5000 } },
    },
  };
  b.lastWrittenAt = new Date(2024, 1, 29, 11).getTime();
  c.archived = true;
  return { a, b, c };
}
test("书架偏好缺失、错误和重复值都能安全回退", () => {
  assert.deepEqual(parseShelf("broken"), defaultShelf);
  assert.deepEqual(parseShelf(null), defaultShelf);
  assert.deepEqual(
    parseShelf(
      JSON.stringify({
        collapsed: true,
        sort: "invalid",
        summary: 123,
        home: "other",
        favorites: ["book", false, "book"],
      }),
    ),
    { ...defaultShelf, collapsed: true, favorites: ["book"] },
  );
});
test("最近写作按编辑日期倒序，不改变原有目录，归档不混入收藏", () => {
  const { a, b, c } = sample(),
    books = [a, c, b];
  const prefs = { ...defaultShelf, favorites: [a.id, c.id] };
  assert(lastWriting(b) > lastWriting(a));
  assert.deepEqual(shelfBooks(books, "recent", prefs), [b, a]);
  assert.deepEqual(shelfBooks(books, "favorites", prefs), [a]);
  assert.deepEqual(shelfBooks(books, "archive", prefs), [c]);
  assert.deepEqual(shelfBooks([b, a], "home", { ...prefs, sort: "name" }), [
    a,
    b,
  ]);
  assert.deepEqual(books, [a, c, b]);
});
test("全局统计保留负数、同日去重、零净增日和闰日，分开计算粗稿", () => {
  const { a, b } = sample();
  const date = new Date(2024, 1, 1),
    body = shelfReport([a, b], date, "body");
  assert.equal(body.net, -20);
  assert.equal(body.days, 2);
  assert.equal(body.daily.length, 29);
  assert.equal(body.daily[28].net, -20);
  assert(body.daily[23].active);
  assert.equal(body.ms, 59000);
  assert.equal(shelfReport([a, b], date, "both").net, 4);
  assert.equal(shelfReport([a, b], date, "rough").days, 1);
});
test("只读汇总旧书和素材时不改动书稿，也不展示未保存的草稿", () => {
  const { a, b } = sample();
  delete a.writing;
  a.daily = { date: "2024-2-29", baseline: 12 };
  a.tools = { world: "雾港" };
  b.collections = {
    world: [],
    people: [
      {
        id: "p",
        title: "林初",
        content: "古籍修复师",
        draft: { title: "未确认", content: "临时文字" },
      },
    ],
    ideas: [],
  };
  const before = JSON.stringify([a, b]);
  assert.equal(shelfReport([a], new Date(2024, 1, 1), "body").net, -10);
  assert.deepEqual(
    collectMaterials([a, b]).map((m) => m.content),
    ["雾港", "古籍修复师"],
  );
  assert.equal(JSON.stringify([a, b]), before);
});
test("共享库允许空书架新建和修改预设，不覆盖具体作品的选择", () => {
  let raw: any;
  const save = (s: string) => {
    raw = JSON.parse(s);
  };
  const p = { ...defaultPreset, id: randomUUID(), name: "雾港" };
  const lib = promptState(
    "shelf",
    undefined,
    { action: "save", preset: p },
    save,
  );
  assert.equal(lib.activeId, p.id);
  assert.deepEqual(raw.selected, {});
  promptState("book", raw, { action: "select", id: p.id }, save);
  promptState(
    "shelf",
    raw,
    { action: "save", preset: { ...p, id: randomUUID(), name: "夜航" } },
    save,
  );
  assert.deepEqual(raw.selected, { book: p.id });
  assert.throws(() =>
    promptState("shelf", raw, { action: "select", id: p.id }, save),
  );
});
test("共享人格保存不写伪作品编号，删除时只重置引用该条目的作品", () => {
  let raw: any;
  const save = (s: string) => {
      raw = JSON.parse(s);
    },
    persona = {
      id: randomUUID(),
      name: "读稿友人",
      voice: "沉稳",
      example: "你好",
    };
  personaState("shelf", undefined, { action: "save", persona }, save);
  assert.deepEqual(raw.selected, {});
  personaState("book", raw, { action: "select", id: persona.id }, save);
  const other = "book-" + randomUUID();
  personaState(
    other,
    raw,
    { action: "select", id: builtInPersonas[0].id },
    save,
  );
  personaState("shelf", raw, { action: "delete", id: persona.id }, save);
  assert.deepEqual(raw.selected, { [other]: builtInPersonas[0].id });
});
