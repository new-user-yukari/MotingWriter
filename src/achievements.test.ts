import { test } from "node:test";
import assert from "node:assert/strict";
import {
  achievements,
  badges,
  earned,
  emptyShelfFacts,
  shelfFacts,
} from "./achievements";
import {
  newAuthor,
  creditWriting,
  unreadBadges,
  grantAchievements,
  balance,
  updateAuthor,
  validAuthor,
} from "./author";
import { authorStore } from "./authorStore";
import { parseNovel } from "./importText";
import type { Book } from "./shelf";
import type { PlotEvent } from "./plot";
const date = "2024-3-1",
  review = grantAchievements;
function book(id = "a"): Book {
  return { ...parseNovel("山上开满了花。", "春山"), id };
}
const grant = (words: number, ms = 0) =>
  creditWriting(newAuthor(), [{ date, words, ms }]);
const day = (added: number, removed: number, ms: number) => ({
  added,
  removed,
  ms,
  ai: 0,
});
test("成就 ID 唯一，隐藏成就无提示，所有奖励为正数", () => {
  assert.equal(new Set(badges.map((b) => b.id)).size, badges.length);
  assert.equal(badges.length, 81);
  assert.equal(badges.filter((b) => b.title).length, 42);
  assert.equal(badges.filter((b) => b.category === "隐藏").length, 21);
  for (const b of badges) {
    assert(b.ink > 0 && b.target > 0);
    assert(!("hint" in b));
  }
});
test("升级旧账本按手打历史补发，奖励只入账一次且和旧奖励分开", () => {
  const old = grant(10000);
  const snapshot = structuredClone(old);
  assert(validAuthor(old));
  const a = review(old, emptyShelfFacts, date);
  assert.deepEqual(snapshot, old);
  assert.deepEqual(unreadBadges(a), ["first", "ten", "sprint"]);
  assert.equal(balance(a).ink - balance(old).ink, 170);
  assert.equal(balance(a).xp, balance(old).xp);
  const seen = updateAuthor(a, { kind: "seen" });
  assert.deepEqual(unreadBadges(seen), []);
  assert.equal(unreadBadges(a).length, 3);
  assert.equal(review(seen, emptyShelfFacts, "2024-4-1"), seen);
  assert.equal(earned(seen).get("first"), date);
});
test("称号只允许已解锁且有专属称号的成就，支持切回等级称号", () => {
  const old = grant(10000);
  assert.throws(() => updateAuthor(old, { kind: "title", value: "first" }));
  const a = review(old);
  assert.throws(() => updateAuthor(a, { kind: "title", value: "ten" }));
  assert.throws(() => updateAuthor(a, { kind: "title", value: "unknown" }));
  const b = updateAuthor(a, { kind: "title", value: "first" });
  assert(validAuthor(JSON.parse(JSON.stringify(b))));
  assert(!validAuthor({ ...b, title: "owl" }));
  assert.equal(updateAuthor(b, { kind: "title", value: 1 }).title, 1);
  assert.equal(updateAuthor(b, { kind: "title", value: 0 }).title, 0);
});
test("历史最佳连续签到与动笔跨月保留，断签不清除，签到账目不当写作日", () => {
  let a = newAuthor();
  for (let n = 24; n <= 30; n++) {
    const key = n === 30 ? "2024-3-1" : `2024-2-${n}`;
    a = updateAuthor(a, { kind: "sign" }, key);
    a = creditWriting(a, [{ date: key, words: 0, ms: 1 }]);
  }
  a = updateAuthor(a, { kind: "sign" }, "2024-3-24");
  assert.deepEqual(unreadBadges(review(a)), ["week", "streak"]);
  const day30 = creditWriting(a, [{ date: "2024-3-31", words: 1, ms: 0 }]);
  assert(!earned(review(day30)).has("back"));
  const day31 = creditWriting(a, [{ date: "2024-4-1", words: 1, ms: 0 }]);
  assert(earned(review(day31)).has("back"));
});
test("签到天数、总时长、目标和跨档进度可以从旧版重建", () => {
  let a = newAuthor();
  for (let m = 1; m <= 4; m++)
    for (let n = 1; n <= 28; n++) {
      const key = `2024-${m}-${n}`;
      a = updateAuthor(a, { kind: "sign" }, key);
      a = creditWriting(a, [{ date: key, words: 9000, ms: 3600000 }]);
    }
  const ids = earned(review(a));
  for (const id of ["month", "visits", "hours", "goals", "million"])
    assert(ids.has(id), id);
  assert(!ids.has("sprint"));
});
test("夜间成就要求实际手打，普通时长和调目标不会伪造或清除夜间标志", () => {
  const a = creditWriting(newAuthor(), [
    { date, words: 0, ms: 100, night: true },
  ]);
  assert(!earned(review(a)).has("owl"));
  const b = creditWriting(a, [
    { date, words: 2, ms: 0, night: true },
    { date, words: 10, ms: 0 },
  ]);
  assert(
    earned(review(updateAuthor(b, { kind: "goal", value: 10 }, date))).has(
      "owl",
    ),
  );
});
test("同一章反复定稿只算一次，归档无关完结，空章和损坏书跳过", () => {
  const b = book();
  b.chapters[0].id = "c";
  b.chapters[0].stage = "已定稿";
  b.archived = true;
  b.writing = {
    days: {
      "2024-2-28": { finalized: ["c"] },
      "2024-2-29": { finalized: ["c", "c2"] },
    },
  };
  const empty = book("empty");
  empty.chapters[0].text = "";
  empty.chapters[0].stage = "已定稿";
  empty.tags = ["已完结"];
  const books = [
    b,
    empty,
    { broken: true } as Book,
    { ...b, id: "copy", workOrigin: b.id },
  ];
  const stats = shelfFacts(books, date);
  assert.equal(stats.finals, 2);
  assert.equal(stats.drafts, 1);
  assert.equal(stats.finished, 0);
  assert.equal(stats.ongoing, 0);
  b.tags = ["已完结"];
  const next = shelfFacts(books, date);
  assert.equal(next.finished, 1);
  const a = review(newAuthor(), next);
  assert(earned(a).has("book"));
  assert.equal(review(a, stats), a);
});
test("按全书架当日净增计算删稿与零进度，排除当日临时零与重复 LW 日历", () => {
  const a = book(),
    b = book("b");
  a.writing = {
    days: {
      [date]: { body: day(0, 3100, 3600001) },
      "2024-2-28": { body: day(5, 4, 3600001) },
    },
  };
  b.writing = {
    days: {
      [date]: { rough: day(100, 0, 20) },
      "2024-2-28": { rough: day(0, 1, 0) },
    },
  };
  const f = shelfFacts([a, b, { ...a, id: "copy", workOrigin: "a" }], date);
  assert.equal(f.cut, 3000);
  assert.equal(f.zero, 1);
  assert(!earned(review(newAuthor(), f)).has("cuts"));
  assert(earned(review(newAuthor(), shelfFacts([a], date))).has("cuts"));
  assert.equal(shelfFacts([a, b], "2024-2-28").zero, 0);
});
test("伏笔去重并排除废弃和失联，人物按单本具名卡统计", () => {
  const a = book(),
    b = book("other");
  a.plot = {
    version: 1,
    idle: 0,
    lines: [],
    proposals: [],
    events: [
      { id: "1", kind: "埋设" },
      { id: "2", kind: "埋设" },
      { id: "3", kind: "埋设", dropped: true },
      ...["1", "1", "3", "4"].map((parent) => ({ kind: "回收", parent })),
    ] as PlotEvent[],
  };
  a.collections = {
    world: [],
    ideas: [],
    people: Array.from({ length: 100 }, (_, n) => ({
      id: String(n),
      title: n ? "访客" + n : "",
      content: "",
    })),
  };
  b.collections = structuredClone(a.collections);
  const facts = shelfFacts([a, b], date);
  assert.equal(facts.paidOff, 1);
  assert.equal(facts.loose, 1);
  assert.equal(facts.people, 99);
  const secret = achievements(newAuthor(), facts).find(
    (x) => x.id === "crowd",
  )!;
  assert.equal(secret.progress, 99);
  assert.equal(secret.date, undefined);
});
test("写盘失败不会提前宣告解锁，重试与重启后不重复，非法指标拒绝入账", () => {
  let saved = grant(1000),
    fails = true,
    writes = 0;
  const reopen = () =>
    authorStore(
      () => structuredClone(saved),
      (a) => {
        if (fails) throw Error();
        writes++;
        saved = structuredClone(a);
      },
    );
  const store = reopen();
  const action = { kind: "review", facts: emptyShelfFacts } as const;
  assert(store.view(action).error);
  assert.equal(earned(saved).size, 0);
  fails = false;
  assert.equal(unreadBadges(store.view(action).data).length, 1);
  assert.equal(writes, 1);
  const next = reopen();
  assert.equal(earned(next.view(action).data!).size, 1);
  assert.equal(writes, 1);
  assert(
    next.view({ ...action, facts: { ...emptyShelfFacts, finals: -1 } }).error,
  );
  assert.equal(writes, 1);
});

test("新旧成就共用账本，补发后保留旧称号、入账日期和已读状态", () => {
  const prev = updateAuthor(
    updateAuthor(review(grant(10000), emptyShelfFacts, date), { kind: "seen" }),
    { kind: "title", value: "first" },
  );
  const upgraded = creditWriting(prev, [
    { words: 40000, ms: 0, date: "2024-3-2" },
  ]);
  const result = review(upgraded, emptyShelfFacts, "2024-3-3");
  assert.deepEqual(unreadBadges(result), ["novella"]);
  assert.equal(result.title, "first");
  assert.deepEqual(result.days[date], prev.days[date]);
  assert.equal(balance(result).ink, balance(upgraded).ink + 80);
  assert.equal(review(result, emptyShelfFacts, "2024-3-4"), result);
});
test("按自然月分别汇总手打与写作天数，连续目标按日计算", () => {
  let a = newAuthor();
  for (let i = 0; i < 20; i++) {
    const key = i < 10 ? `2024-2-${20 + i}` : `2024-3-${i - 9}`;
    a = creditWriting(a, [
      { date: key, words: 2500, ms: 0 },
      { date: key, words: 2500, ms: 0 },
    ]);
  }
  const ids = earned(review(a));
  for (const id of ["dailyK", "dailyFive", "weeklyGoals"]) assert(ids.has(id));
  assert(!ids.has("monthly"));
  assert(!ids.has("calendar"));
  for (let n = 11; n <= 20; n++)
    a = creditWriting(a, [{ date: `2024-3-${n}`, words: 5000, ms: 0 }]);
  const next = earned(review(a));
  assert(next.has("monthly"));
  assert(next.has("calendar"));
  assert(next.has("flow"));
});
test("作品进度按单本统计，跳过空章、空卡与同源副本", () => {
  const a = book(),
    b = book("other");
  a.chapters = Array.from({ length: 4 }, (_, i) => ({
    ...a.chapters[0],
    volume: `v${i}`,
    text: i === 3 ? " " : "正文",
    rough: { text: i === 2 ? "粗稿" : " ", body: {} },
  }));
  const entries = [
    { id: "x", title: "渡口", content: "岸边" },
    { id: "x", title: "渡口", content: "重复" },
    { id: "y", title: "松树", content: " " },
  ];
  a.collections = { world: entries, ideas: entries, people: [] };
  b.collections = structuredClone(a.collections);
  const f = shelfFacts([a, b, { ...a, id: "clone", workOrigin: a.id }], date);
  assert.equal(f.volumes, 3);
  assert.equal(f.paired, 1);
  assert.equal(f.places, 1);
  assert.equal(f.ideas, 1);
  const ids = earned(review(newAuthor(), f));
  assert(ids.has("volumes"));
  assert(!ids.has("both"));
});
test("未结束的当日记录保留到次日结算，旧账本不受影响", () => {
  const a = creditWriting(
    newAuthor(),
    [1, 2, 3].map((n) => ({ date: `2024-3-${n}`, words: 1000, ms: 1 })),
  );
  assert(!earned(review(a, emptyShelfFacts, "2024-3-3")).has("exact"));
  assert(earned(review(a, emptyShelfFacts, "2024-3-4")).has("exact"));
  const b = creditWriting(a, [{ date: "2024-3-3", words: 1, ms: 0 }]);
  assert(!earned(review(b, emptyShelfFacts, "2024-3-4")).has("exact"));
});
test("写作图鉴可达，所有专属称号可佩戴并通过重载校验，重复检查不发奖励", () => {
  let a = newAuthor();
  for (let i = 0; i < 366; i++) {
    const dt = new Date(2024, 0, i + 1, 12);
    const key = `2024-${dt.getMonth() + 1}-${dt.getDate()}`;
    a = updateAuthor(a, { kind: "sign" }, key);
    a = creditWriting(a, [
      { date: key, words: i < 3 ? 1000 : 10000, ms: 3600000, night: i === 7 },
    ]);
  }
  a = creditWriting(a, [{ date: "2025-2-2", words: 1, ms: 0 }]);
  const works = Array.from({ length: 13 }, (_, index) => {
    const b = book("id" + index);
    if (index < 3) b.tags = ["已完结"];
    b.writing = {
      days: {
        "2024-1-1": { body: day(1000, 0, 3000) },
        "2024-1-2": { body: day(0, 4000, 3000) },
        "2024-1-3": { body: day(40, 40, 3600001) },
      },
    };
    b.chapters = Array.from({ length: 10 }, (_, n) => ({
      ...b.chapters[0],
      id: "chapter" + n,
      volume: "v" + (n % 3),
      stage: "已定稿",
      rough: { text: "初稿", body: {} },
    }));
    return b;
  });
  const cards = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    title: "标题" + i,
    content: "记录",
  }));
  works[0].collections = { people: cards, world: cards, ideas: cards };
  works[0].plot = {
    version: 1,
    proposals: [],
    idle: 0,
    lines: [1, 2, 3].map((n) => ({
      id: String(n),
      name: "剧情" + n,
      note: "",
      color: "松绿",
      done: true,
    })),
    events: [
      ...cards.map((x) => ({ kind: "埋设", id: x.id })),
      ...cards.slice(0, 50).map((x) => ({ kind: "回收", parent: x.id })),
    ] as PlotEvent[],
  };
  const facts = shelfFacts(works, "2025-2-2");
  const writing = badges.filter(
    (b) => !b.id.startsWith("angle") && !b.id.startsWith("economy"),
  );
  const all = review(a, facts, "2025-2-2");
  const earnedIds = earned(all);
  assert.deepEqual(
    writing.filter((b) => !earnedIds.has(b.id)).map((b) => b.id),
    [],
  );
  assert.equal(earnedIds.size, 48);
  assert.equal(unreadBadges(all).length, 48);
  assert.equal(
    balance(all).ink - balance(a).ink,
    writing.reduce((n, b) => n + b.ink, 0),
  );
  for (const b of writing)
    if (b.title)
      assert(
        validAuthor(
          JSON.parse(
            JSON.stringify(updateAuthor(all, { kind: "title", value: b.id })),
          ),
        ),
      );
  const seen = updateAuthor(all, { kind: "seen" });
  assert.equal(review(seen, facts, "2025-3-1"), seen);
  assert.equal(unreadBadges(seen).length, 0);
});
