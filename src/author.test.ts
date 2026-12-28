import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  checkIns,
  creditWriting,
  minute,
  newAuthor,
  rank,
  updateAuthor,
  validAuthor,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { localDay } from "./counts";
import { session, writingClock } from "./writingStats";
import { parseNovel } from "./importText";
const date = "2024-2-28",
  next = "2024-2-29";
function earn(words: number, mins: number, a = newAuthor(), key = date) {
  return creditWriting(a, [{ date: key, words, ms: mins * minute }]);
}
function sign(a: Author, key: string) {
  return updateAuthor(a, { kind: "sign" }, key);
}
test("基础收益、阶梯和目标独立叠加，修订日按时长发放", () => {
  for (const [w, m, i] of [
    [1000, 30, 55],
    [3000, 60, 150],
    [5000, 120, 280],
    [0, 120, 120],
  ]) {
    const a = earn(w, m, { ...newAuthor(), goal: 20000 });
    assert.equal(balance(a).ink, i);
    assert(validAuthor(a));
  }
  assert.deepEqual(balance(earn(3000, 60)), { ink: 180, xp: 820 });
  assert.deepEqual(balance(earn(0, 120)), { ink: 120, xp: 540 });
});
test("跨作品、跨保存累计，批量跨档与单次结算一致，基础收益无上限", () => {
  const start = earn(1000, 10),
    snapshot = structuredClone(start);
  const a = earn(9999, 180, start);
  assert.deepEqual(a, earn(10999, 190));
  assert.deepEqual(start, snapshot);
  assert.equal(balance(earn(100000, 10)).ink, 2000 + 5 + 110 + 30);
  assert.equal(balance(earn(100, 0, a)).ink, balance(a).ink + 2);
});
test("跨天结转基础进度，每日目标和阶梯重新计算", () => {
  const a = earn(999, 9),
    b = earn(1, 1, a, next);
  assert.deepEqual(balance(b, next), { ink: 7, xp: 30 });
  assert.equal(b.days[next].words, 1);
  assert.equal(b.days[next].entries.words1000, undefined);
  const c = earn(1000, 20, earn(3000, 30), next);
  assert.equal(balance(c, next).ink, 40);
  assert.equal(c.days[next].entries.goal, undefined);
});
test("目标降低到已达标时只发一次，改高不追扣，次日按新目标结算", () => {
  const a = earn(700, 0);
  const b = updateAuthor(a, { kind: "goal", value: 700 }, date);
  assert.equal(balance(b).ink, 44);
  const c = updateAuthor(b, { kind: "goal", value: 900 }, date);
  assert.equal(balance(c).ink, 44);
  assert.equal(balance(earn(200, 0, c)).ink, 48);
  assert.equal(balance(earn(900, 0, c, next), next).ink, 48);
  for (const value of [0, -1, 0.5, 1000000, Infinity])
    assert.throws(() => updateAuthor(a, { kind: "goal", value }, date));
});
test("签到按本地日期去重，断签只影响连续天数，累计奖励叠加", () => {
  let a = newAuthor();
  for (let n = 1; n <= 28; n++) {
    const key = `2024-5-${n + Number(n > 1)}`;
    a = sign(a, key);
    assert.deepEqual(sign(a, key), a);
  }
  assert.deepEqual(balance(a), {
    ink: 28 * 20 + 30 + 50 + 100 + 150 + 300,
    xp: 0,
  });
  assert.deepEqual(checkIns(a, "2024-5-30"), {
    month: 28,
    streak: 27,
    done: false,
  });
  assert.equal(checkIns(a, "2024-5-31").streak, 0);
});
test("闰日与跨月签到，连续天数跨月、累计奖励不跨月", () => {
  const a = sign(sign(sign(newAuthor(), date), next), "2024-3-1");
  assert.deepEqual(checkIns(a, "2024-3-1"), {
    month: 1,
    streak: 3,
    done: true,
  });
  assert.equal(balance(a).ink, 60);
  assert.equal(
    checkIns(sign(sign(newAuthor(), "2024-12-31"), "2025-1-1"), "2025-1-1")
      .streak,
    2,
  );
});
test("多级跃升、满级和称号校验，手选称号不随等级变化", () => {
  assert.equal(rank(299).level, 1);
  assert.equal(rank(300).level, 2);
  assert.equal(rank(1800).name, "文字学徒");
  const a = earn(20000, 0);
  assert.equal(rank(balance(a).xp).level >= 5, true);
  assert.throws(() => updateAuthor(a, { kind: "title", value: 10 }));
  assert.throws(() => updateAuthor(a, { kind: "title", value: 3 }));
  const b = earn(10000000, 0, updateAuthor(a, { kind: "title", value: 5 }));
  assert.equal(b.title, 5);
  assert.equal(rank(balance(b).xp).name, "造物主");
  assert.equal(rank(balance(b).xp).level, 100);
});
test("损坏的账本只读保护，非法变动不会覆盖旧数据", () => {
  for (const bad of [
    null,
    {},
    { ...newAuthor(), version: 2 },
    { ...newAuthor(), title: 10 },
    { ...newAuthor(), days: { [date]: { words: -3, ms: 0, entries: {} } } },
  ]) {
    let writes = 0;
    const store = authorStore(
      () => bad,
      () => {
        writes++;
      },
    );
    assert(store.view({ kind: "sign" }).error);
    assert(!store.record([{ date, words: 100, ms: 0 }]));
    assert.equal(writes, 0);
  }
  for (const x of [
    { date: "2023-2-29", ms: 0, words: 1 },
    { date, ms: -1, words: 0 },
    { date, words: 1.5, ms: 0 },
  ])
    assert.throws(() => creditWriting(newAuthor(), [x]));
});
test("账号互相独立，失败的写作入账会重试，签到写盘失败可重新签到", () => {
  let saved: Author | undefined,
    fail = true;
  const load = () =>
    authorStore(
      () => saved,
      (a) => {
        if (fail) throw Error();
        saved = structuredClone(a);
      },
    );
  const store = load();
  assert(store.view({ kind: "sign" }).error);
  assert(!store.record([{ date: localDay(), words: 111, ms: 0 }]));
  fail = false;
  assert.equal(balance(store.view().data!).ink, 2);
  assert.equal(balance(load().view({ kind: "sign" }).data!).ink, 22);
  assert.equal(balance(load().view().data!).ink, 22);
  const other = authorStore(
    () => undefined,
    () => {},
  );
  assert.equal(balance(other.view().data!).ink, 0);
});
test("双栏共用时钟，午夜切断，粘贴与历史操作不续计奖励时长", () => {
  const book = parseNovel("一", "二"),
    start = new Date(2024, 1, 28, 23, 59, 55),
    stats = session();
  const records: { date: string; ms: number }[] = [];
  const clock = writingClock(book, (date, ms) => records.push({ date, ms }));
  clock.begin(stats, false, start);
  clock.begin(stats, true, new Date(+start + 7000), false);
  clock.begin(stats, false, new Date(+start + 8000));
  clock.pause(+start + 60000);
  clock.pause(+start + 70000);
  assert.deepEqual(records, [
    { date, ms: 5000 },
    { date: next, ms: 30000 },
  ]);
});
