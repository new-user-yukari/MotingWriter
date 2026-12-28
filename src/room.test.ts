import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newAuthor,
  creditWriting,
  grantAchievements,
  validAuthor,
  balance,
  updateAuthor,
  updateFishing,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { type FishMove } from "./fishing";
import {
  finishes,
  newRoom,
  displayTrophies,
  lighting,
  displayBooks,
  capacity,
  eligible,
  type RoomMove,
} from "./room";
import { parseNovel } from "./importText";
import type { Book } from "./shelf";
const date = "2026-12-24",
  now = +new Date(2026, 11, 24, 12);
function funded() {
  return grantAchievements(
    creditWriting(newAuthor(), [{ date, words: 100000, ms: 3600000 }]),
    undefined,
    date,
  );
}
function change(a: Author, move: RoomMove) {
  return updateAuthor(
    a,
    { kind: "room", revision: a.room?.revision ?? 0, ...move },
    date,
  );
}
function fish(a: Author, move: FishMove, random = 0.37) {
  return updateFishing(
    a,
    { kind: "fish", revision: a.fishing?.revision ?? 0, ...move },
    move.op === "reel" ? a.fishing!.active!.bite : now,
    () => random,
  );
}
function collect(a: Author, random = 0.37) {
  const caught = fish(fish(a, { op: "cast" }), { op: "reel" }, random);
  return fish(caught, { op: "star", id: caught.fishing!.casts });
}
test("旧账本直接打开，天气、时段和开灯不扣款也不计写作日", () => {
  const old = newAuthor();
  assert(validAuthor(old));
  assert.equal(old.room, undefined);
  const a = change(
    change(change(old, { op: "lamp" }), { op: "time", value: "dusk" }),
    { op: "sky", value: "snow" },
  );
  assert.equal(a.room?.sky, "snow");
  assert(!a.room?.lamp);
  assert.equal(a.room?.time, "dusk");
  assert.deepEqual(a.days, {});
  assert(validAuthor(a));
  assert.deepEqual(
    [5, 6, 16, 17, 18, 19, 23].map((h) => lighting("auto", h)),
    ["night", "day", "day", "dusk", "dusk", "night", "night"],
  );
  assert.equal(lighting("day", 23), "day");
});
test("18 款装饰支持一次解锁及免费换回，原始余额、已读状态与经验保留", () => {
  let a = funded();
  const start = balance(a);
  const room = newRoom();
  let cost = 0;
  assert.equal(finishes.length, 18);
  assert.equal(new Set(finishes.map((f) => f.id)).size, 18);
  for (const f of finishes) {
    const old = structuredClone(a);
    if (f.cost) {
      assert.throws(() => change(a, { op: "finish", id: f.id }));
      assert.throws(() =>
        change(newAuthor(), { op: "finish", id: f.id, buy: true }),
      );
    }
    const next = change(a, { op: "finish", id: f.id, buy: !!f.cost });
    assert.deepEqual(a, old);
    a = next;
    cost += f.cost;
    assert.equal(a.room?.decor[f.slot], f.id);
    assert.throws(() => change(a, { op: "finish", id: f.id, buy: true }));
    a = change(a, { op: "finish", id: room.decor[f.slot] });
    a = change(a, { op: "finish", id: f.id });
    assert(validAuthor(JSON.parse(JSON.stringify(a))));
    assert.deepEqual(balance(a), { ink: start.ink - cost, xp: start.xp });
  }
  assert.equal(a.days[date].entries.roomDecor.ink, -cost);
  assert.equal(a.room?.owned.length, 12);
  assert.equal(a.days[date].entries["badge:first"].unread, true);
});
test("水族箱只允许当前账号已收藏且仍在鱼篓的生物，按渔获编号区分同种鱼", () => {
  const junk = collect(funded(), 0);
  assert.equal(eligible(junk.fishing!.bag[0]), false);
  assert.throws(() => change(junk, { op: "fish", id: 1 }));
  let a = funded();
  for (let i = 0; i < capacity + 1; i++) a = collect(a);
  const orig = a.fishing;
  for (let id = 1; id <= capacity; id++) a = change(a, { op: "fish", id });
  assert.deepEqual(a.fishing, orig);
  assert(validAuthor(a));
  assert.throws(() => change(a, { op: "fish", id: 7 }));
  assert.throws(() => change(a, { op: "fish", id: 100 }));
  assert.throws(() => fish(a, { op: "star", id: 1 }));
  assert.throws(() => fish(a, { op: "sell", ids: [1, 7] }));
  const out = change(a, { op: "fish", id: 1 });
  assert(out.fishing!.bag.find((c) => c.id === 1)?.star);
  const released = fish(out, { op: "star", id: 1 });
  assert.throws(() => change(released, { op: "fish", id: 1 }));
  const sold = fish(released, { op: "sell", ids: [1] });
  assert(validAuthor(sold));
  assert.equal(sold.room!.fish.length, 5);
  assert.equal(sold.fishing?.records[orig!.bag[0].species].count, capacity + 1);
});
test("手选奖杯仅限已解锁成就，允许清空和恢复自动展示，不改变奖励记录", () => {
  let a = funded();
  const prev = structuredClone(a.days),
    auto = displayTrophies(a);
  assert.equal(auto.length, 3);
  assert.throws(() => change(a, { op: "trophy", id: "million" }));
  assert.throws(() => change(a, { op: "trophy", id: "sprint" }));
  for (const id of auto) a = change(a, { op: "trophy", id });
  assert.deepEqual(displayTrophies(a), []);
  a = change(a, { op: "trophy", id: "hundred" });
  assert.deepEqual(displayTrophies(a), ["hundred"]);
  assert(validAuthor(a));
  a = change(a, { op: "autoTrophies" });
  assert.deepEqual(displayTrophies(a), auto);
  assert.deepEqual(a.days, prev);
});
test("完结书柜与成就使用同一套标签、同源去重和空书规则", () => {
  const a = parseNovel("一灯如豆", "山中来信"),
    b = parseNovel("大雾", "雾港"),
    empty = parseNovel("旧稿", "空");
  a.tags = [" 已完本 "];
  a.archived = true;
  empty.chapters[0].text = "";
  empty.tags = ["完本"];
  b.archived = true;
  const copy = { ...a, id: "copy", workOrigin: a.id },
    broken = { broken: true } as Book;
  const input = [copy, empty, broken, b, a];
  const old = structuredClone(input);
  assert.deepEqual(displayBooks(input), [a]);
  assert.deepEqual(input, old);
  b.tags = ["完结"];
  assert.deepEqual(displayBooks(input), [a, b]);
  a.tags = [];
  assert.deepEqual(displayBooks(input), [b]);
});
test("损坏书房记录受保护，不覆盖原账本，伪造价格与错误类别无效", () => {
  const a = change(funded(), { op: "finish", id: "linen", buy: true });
  const r = a.room!;
  for (const room of [
    { ...r, fish: [99] },
    { ...r, owned: ["linen", "linen"] },
    { ...r, owned: [] },
    { ...r, decor: { ...r.decor, floor: "sage" } },
    { ...r, trophies: ["owl"] },
    { ...r, time: "unknown" },
    undefined,
  ]) {
    const bad = { ...a, room } as Author;
    assert(!validAuthor(bad));
    let writes = 0;
    const store = authorStore(
      () => bad,
      () => {
        writes++;
      },
    );
    assert(store.view({ kind: "sign" }).error);
    assert.equal(writes, 0);
  }
  const ledger = structuredClone(a);
  ledger.days[date].entries.roomDecor.ink = -1;
  assert(!validAuthor(ledger));
  assert.throws(() =>
    change(a, { op: "finish", id: "constructor", buy: true }),
  );
});
test("装饰购买写入失败回滚，旧请求不会重扣，重新登录与账号切换互相隔离", () => {
  let a = funded(),
    fail = true;
  const start = balance(a).ink;
  const load = () =>
    authorStore(
      () => structuredClone(a),
      (v) => {
        if (fail) throw Error();
        a = structuredClone(v);
      },
    );
  const store = load();
  const req = {
    kind: "room",
    op: "finish",
    revision: 0,
    id: "coral",
    buy: true,
  } as const;
  assert(store.view(req).error);
  assert.equal(a.room, undefined);
  assert.equal(balance(store.view().data!).ink, start);
  fail = false;
  assert(!store.view(req).error);
  assert(store.view(req).error);
  assert.equal(balance(a).ink, start - 65);
  assert.equal(load().view().data?.room?.decor.tank, "coral");
  const other = authorStore(
    () => undefined,
    () => {},
  );
  assert.equal(other.view().data?.room, undefined);
  assert(other.view(req).error);
});
