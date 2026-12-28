import { test } from "node:test";
import assert from "node:assert/strict";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import type { Book } from "./shelf";
import { progressBatch } from "./chapterProgress";
import { localDay, bookWords } from "./counts";
import {
  addChange,
  chapterChanges,
  changedText,
  dayDate,
  editorChange,
  monthDates,
  session,
  stageWriting,
  startWriting,
  streak,
  summarize,
  todayWords,
  validWriting,
  writingClock,
} from "./writingStats";
const ms = (text: string) => ({ text, body: { type: "doc" } });
function sample(): Book {
  return {
    id: "book",
    index: 0,
    title: "雾港",
    chapters: [
      { id: "a", title: "渡口", ...ms("一二三四五"), rough: ms("草稿") },
      { id: "b", title: "归途", ...ms("灯火") },
    ],
  };
}
test("升级旧书保留最后一天的负净增，不伪造历史写入、时长或导入增量", () => {
  const b = sample();
  b.daily = { date: localDay(), baseline: 15 };
  b.roughDaily = { date: "2024-2-29", baseline: 1 };
  assert.equal(todayWords(b, 7), -8);
  const log = startWriting(b);
  assert.equal(todayWords(b, 7), -8);
  assert.equal(log.days["2024-2-29"].rough?.legacy, 1);
  assert.equal(b.daily, undefined);
  assert.equal(log.days[localDay()].body?.removed, 0);
  addChange(log, false, { added: 3, removed: 1 });
  assert.equal(todayWords(b, 9), -6);
  assert.equal(startWriting(b), log);
  assert.deepEqual(startWriting(sample()), { days: {} });
});
test("跨年、闰月、负数日和净增为零的日期都能计入连续写作", () => {
  const log = startWriting(sample());
  addChange(log, false, { added: 1, removed: 9 }, false, "2025-12-31");
  addChange(log, false, { added: 4, removed: 4 }, false, "2026-1-1");
  addChange(log, true, { added: 2, removed: 0 }, true, "2026-1-1");
  addChange(log, true, { added: 0, removed: 0 }, false, "2026-1-2");
  assert.equal(streak(log, "body", dayDate("2026-1-1")), 2);
  assert.equal(streak(log, "rough", dayDate("2026-1-1")), 1);
  assert.equal(streak(log, "both", dayDate("2026-1-2")), 0);
  assert.equal(monthDates(dayDate("2024-2-29")).length, 29);
  assert.equal(monthDates(dayDate("2025-2-1")).length, 28);
  const total = summarize(Object.values(log.days), "both");
  assert.equal(total.days, 2);
  assert.equal(total.ai, 2);
  assert.equal(total.net, -6);
  assert.equal(summarize([log.days["2025-12-31"]], "body").net, -8);
});
test("调序、删卷和恢复均按章节 ID 处理，恢复不覆盖日历，未提交不影响原书", () => {
  const b = sample(),
    log = startWriting(b);
  log.target = 50000;
  const original = structuredClone(b);
  chapterChanges(log, b.chapters, [...b.chapters].reverse());
  assert.deepEqual(log.days, {});
  chapterChanges(log, b.chapters, []);
  b.chapters = [];
  assert.equal(todayWords(b, 0), -7);
  assert.equal(todayWords(b, 0, true), -2);
  stageWriting(b, original);
  assert.equal(todayWords(b, 0), -7);
  assert.equal(todayWords(original, 7), 0);
  assert.equal(original.writing?.target, 50000);
  assert.equal(original.writing?.days[localDay()].body?.removed, 7);
  assert.equal(original.writing?.days[localDay()].body?.added, 7);
});
test("批量替换按命中次数统计，两个匹配项之间的原文不计入增删", () => {
  const b = sample();
  b.chapters[0].text = "雾港没有雾";
  const next = structuredClone(b);
  next.chapters[0].text = "港没有";
  stageWriting(b, next, { rough: false, term: "雾", value: "", matches: 2 });
  assert.equal(todayWords(next, bookWords(next)), -2);
  assert.deepEqual(next.writing?.days[localDay()].body, {
    added: 0,
    removed: 2,
    ms: 0,
    ai: 0,
  });
});
test("多段局部编辑逐步计算，等长改写、空白与段落调序分开处理", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*" },
      text: {},
    },
  });
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, schema.text("一二三四五")),
  ]);
  const state = EditorState.create({ doc });
  const tr = state.tr.insertText("六", 1, 2).insertText("七", 5, 6);
  assert.deepEqual(editorChange(tr, "一二三四五", "六二三四七", 0), {
    added: 2,
    removed: 2,
  });
  assert.deepEqual(changedText("甲 乙", "甲\n乙"), { added: 0, removed: 0 });
  assert.deepEqual(changedText("天色已黑", "天已黑"), { added: 0, removed: 1 });
  assert.deepEqual(editorChange(tr, "乙\n甲", "甲\n乙", 0), {
    added: 0,
    removed: 0,
  });
});
test("双栏只用一个计时器，停笔封顶 30 秒，跨零点和时钟回拨不多计", () => {
  const b = sample(),
    log = startWriting(b),
    clock = writingClock(b),
    body = session(),
    rough = session();
  const d = "2025-12-31",
    t = dayDate(d).getTime();
  for (const r of [true, false])
    addChange(log, r, { added: 1, removed: 0 }, false, d);
  clock.begin(body, false, new Date(t));
  clock.begin(rough, true, new Date(t + 5000));
  clock.pause(t + 70000);
  assert.equal(body.active, 5000);
  assert.equal(rough.active, 30000);
  clock.pause(t + 90000);
  clock.begin(body, false, new Date(t));
  clock.pause(t - 30);
  const midnight = new Date(2026, 0, 1).getTime();
  clock.begin(body, false, new Date(midnight - 3000));
  clock.pause(midnight + 20000);
  assert.equal(body.active, 8000);
  assert.equal(summarize([log.days[d]], "both").ms, 38000);
  assert.equal(log.days["2026-1-1"], undefined);
});
test("定稿以章节去重，保护切换、取消及重设定稿不重复计数", () => {
  const b = sample();
  const log = startWriting(b);
  const p = progressBatch(b, ["a", "b"], "已定稿", true);
  assert.deepEqual(log.days, {});
  p.commit();
  progressBatch(b, ["a"], "解除保护", false).commit();
  progressBatch(b, ["a"], "修订中", false).commit();
  progressBatch(b, ["a"], "已定稿", false).commit();
  const results = summarize(
    [...Object.values(b.writing!.days), { finalized: ["b"] }],
    "both",
  );
  assert.equal(results.finalized, 2);
  assert.equal(results.days, 0);
});
test("书库验证兼容无统计的旧书，拒绝非法日期和负时长，允许负净增", () => {
  const b = sample();
  assert.ok(validWriting(b.writing));
  const log = startWriting(b);
  addChange(log, true, { added: 0, removed: 50 });
  assert.ok(validWriting(JSON.parse(JSON.stringify(log))));
  assert.equal(validWriting({ days: { "2026-2-29": {} } }), false);
  assert.equal(validWriting({ ...log, target: -4 }), false);
  log.days[localDay()].rough!.ms = -1;
  assert.equal(validWriting(log), false);
});
