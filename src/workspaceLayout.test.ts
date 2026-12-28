import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseLayouts,
  normalizeLayout,
  railGroups,
  setVisible,
  startPage,
  moveItem,
  toolboxOrder,
  shelfOrder,
} from "./workspaceLayout";

test("旧账号与损坏布局回退默认，忽略未知项并补齐新增项", () => {
  const fresh = normalizeLayout();
  for (const raw of [
    null,
    "undefined",
    "null",
    "[]",
    "1",
    '{"current":{"shelf":[],"tools":42}}',
  ])
    assert.deepEqual(parseLayouts(raw).current, fresh);
  const { current } = parseLayouts(
    JSON.stringify({
      current: {
        tools: ["words", "unknown", "words", "chat"],
        groups: ["leisure", "works", "leisure"],
        shelf: { works: ["archive", "fishing", "archive"] },
        hidden: ["settings", "home", "archive", "words", "words", "x"],
      },
    }),
  );
  assert.deepEqual(current.groups, ["leisure", "works", "management"]);
  assert.deepEqual(current.tools, [
    "words",
    ...toolboxOrder.filter((k) => k !== "words"),
  ]);
  assert.deepEqual(current.shelf.works, [
    "archive",
    ...shelfOrder.works.filter((k) => k !== "archive"),
  ]);
  assert.deepEqual(current.hidden.sort(), ["archive", "words"]);
});
test("书架常驻、隐藏启动页回退、整组隐藏和休闲开关各自生效", () => {
  const original = normalizeLayout();
  const hidden = setVisible(
    original,
    [...original.shelf.works, ...original.shelf.management],
    false,
  );
  assert.deepEqual(railGroups(hidden, false), [
    { group: "works", items: ["home"] },
  ]);
  assert.deepEqual(railGroups(hidden, true)[1].items, shelfOrder.leisure);
  assert.equal(startPage(hidden, "recent"), "home");
  const shown = setVisible(hidden, ["recent"], true);
  assert.equal(startPage(shown, "recent"), "recent");
  assert.deepEqual(original.hidden, []);
});
test("排序不改原方案，已隐藏入口保留位置，越界移动无效", () => {
  const original = normalizeLayout();
  const hidden = setVisible(original, ["outline"], false);
  const moved = moveItem(hidden.tools, 1, 4);
  assert.equal(moved[4], "outline");
  assert.equal(original.tools[1], "outline");
  assert.deepEqual(moveItem(moved, 4, 1), original.tools);
  assert.equal(moveItem(moved, 0, -1), moved);
  assert.equal(moveItem(moved, 1, moved.length), moved);
  assert.equal(
    setVisible({ ...hidden, tools: moved }, ["outline"], true).tools[4],
    "outline",
  );
});
test("布局方案往返排除重名、坏数据，不覆盖命名快照", () => {
  const layout = { ...normalizeLayout(), metrics: false, ideaList: false };
  const saved = [
    { name: "  写作 ", layout },
    null,
    { name: "写作", layout: {} },
    { name: "", layout },
    { name: "另一个", layout: [] },
    { name: "超".repeat(33), layout },
  ];
  const state = parseLayouts(JSON.stringify({ saved, selected: "写作" }));
  assert.deepEqual(state.saved, [{ name: "写作", layout }]);
  assert.deepEqual(state.current, layout);
  const changed = setVisible(state.current, ["plot"], false);
  const again = parseLayouts(
    JSON.stringify({ ...state, selected: "丢失", current: changed }),
  );
  assert.equal(again.selected, "");
  assert.deepEqual(again.saved[0].layout.hidden, []);
  assert.deepEqual(again.current.hidden, ["plot"]);
});
