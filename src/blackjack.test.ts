import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cardMove,
  emptyCards,
  points,
  allowed,
  playRound,
  visibleCards,
  validCards,
  shoeSize,
  recentLimit,
  type CardRoom,
  type CardRequest,
  type Play,
} from "./blackjack";
import {
  balance,
  validAuthor,
  newAuthor,
  creditWriting,
  updateTown,
  grantAchievements,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { revision } from "./town";
import { wealthReport } from "./wealth";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const now = Date.UTC(2026, 11, 27, 12);
function rig(ranks: number[]) {
  const ids: number[] = [];
  for (const rank of ranks) {
    let id = rank - 1;
    while (ids.includes(id)) id += 13;
    ids.push(id);
  }
  return {
    ...emptyCards(),
    shoe: [
      ...Array.from({ length: shoeSize }, (_, i) => i).filter(
        (n) => !ids.includes(n),
      ),
      ...ids.reverse(),
    ],
  };
}
const deal = (bet = 10, budget = 100): CardRequest => ({
  type: "deal",
  bet,
  budget,
  table: 0,
});
function start(ranks: number[], bet = 10, budget = 100) {
  return cardMove(rig(ranks), deal(bet, budget), 100, 0, now).room;
}
function play(room: CardRoom, type: Play) {
  return cardMove(room, { type }, 100, 0, now).room;
}
function funded(ranks: number[]): Author {
  return {
    ...creditWriting(newAuthor(), [
      { date: "2026-12-27", words: 10000, ms: 0 },
    ]),
    town: { orders: [], deals: [], cards: rig(ranks) },
  };
}
function action(a: Author, request: CardRequest) {
  return {
    kind: "town",
    op: "cards",
    revision: revision(a.town),
    request,
  } as const;
}
function move(a: Author, request: CardRequest) {
  const next = updateTown(a, action(a, request), now);
  assert(validAuthor(next));
  return next;
}

test("软点、多 A、软 17 停牌与庄家明牌查验", () => {
  assert.deepEqual(points([0, 13, 4]), { value: 17, soft: true });
  assert.equal(points([0, 13, 4, 10]).value, 17);
  const room = play(play(start([10, 1, 8, 6]), "decline"), "stand");
  assert.equal(room.stats.profit2, 20);
  assert.equal(room.recent[0].round.draws.length, 4);
  assert.equal(start([9, 10, 9, 1]).stats.profit2, -20);
  assert.equal(start([1, 10, 12, 1]).stats.ties, 1);
  assert.equal(start([10, 9, 1, 9]).stats.profit2, 30);
});
test("买保险、两家自然牌及投降的半滴墨水可跨局结清", () => {
  const initial = funded([1, 9, 10, 8, 10, 9, 6, 7]);
  const first = move(initial, deal(1));
  assert.equal(first.town!.cards!.half, 1);
  assert.equal(balance(first).ink, balance(initial).ink + 1);
  const second = move(move(first, deal(1)), { type: "surrender" });
  assert.equal(second.town!.cards!.half, 0);
  assert.equal(balance(second).ink, balance(initial).ink + 1);
  const insured = play(start([10, 1, 8, 13], 3), "insurance");
  assert.equal(insured.stats.profit2, 0);
  assert.equal(insured.stats.insuranceNet2, 6);
  assert.equal(play(start([1, 1, 13, 10], 3), "insurance").stats.profit2, 6);
  const after = play(start([10, 1, 7, 6], 3), "insurance");
  assert.equal(after.half, 1);
  assert(validCards(after, 5, 0));
  assert.equal(play(after, "stand").stats.profit2, -3);
});
test("分牌与加倍逐手推进，分 A 只补一张，拆出的 21 点不算自然牌", () => {
  const base = start([8, 6, 8, 10, 3, 2, 9, 8]);
  const split = play(base, "split");
  assert.equal(playRound(split.active!).hands.length, 2);
  const double = play(split, "double");
  assert.equal(playRound(double.active!).turn, 1);
  const end = play(double, "stand");
  assert.equal(end.stats.profit2, 60);
  assert.equal(end.stats.doubleNet2, 40);
  assert.equal(end.stats.splitNet2, 60);
  assert.equal(end.recent[0].round.draws.length, 8);
  const aces = play(start([1, 10, 1, 7, 13, 12]), "split");
  assert.equal(aces.stats.profit2, 40);
  assert.equal(aces.stats.naturals, 0);
  const four = play(
    play(play(start([8, 6, 8, 10, 8, 8, 8, 8, 8, 8]), "split"), "split"),
    "split",
  );
  assert(!allowed(playRound(four.active!)).includes("split"));
  assert.throws(() => play(four, "surrender"));
});
test("快照和动作不能绕过余额、额度、合约欠款和轮次检查", () => {
  const base = start([8, 5, 8, 10], 10, 10);
  assert.throws(() => play(base, "double"));
  assert.throws(() => play(base, "split"));
  assert.throws(() => cardMove(base, { type: "leave" }, 10, 0, now));
  assert.throws(() => cardMove(base, deal(), 100, 0, now));
  assert.throws(() => cardMove(undefined, deal(), 8, 0, now));
  assert.throws(() => cardMove(undefined, deal(0), 100, 0, now));
  assert.throws(() => cardMove(undefined, deal(100.2, 200), 200, 0, now));
  assert.throws(() => cardMove(undefined, deal(), 100, 3, now));
  const partial = start([9, 6, 8, 8]);
  assert.throws(() => cardMove(partial, { type: "double" }, 2, 0, now));
  assert.throws(() => cardMove(partial, { type: "double" }, 100, 3, now));
  assert.equal(
    cardMove(partial, { type: "stand" }, 0, 3, now).room.stats.rounds,
    1,
  );
  const a = funded([8, 5, 8, 10]),
    cmd = action(a, deal());
  assert.throws(() => updateTown(updateTown(a, cmd, now), cmd, now));
  assert.deepEqual(a.town!.cards, rig([8, 5, 8, 10]));
});
test("原子写盘失败可重试，旧请求不能重结算，暗牌和未发牌不传给窗口", () => {
  const base = funded([8, 6, 8, 10, 10]);
  let raw = base,
    fail = true;
  const store = authorStore(
    () => raw,
    (a) => {
      if (fail) throw Error();
      raw = structuredClone(a);
    },
  );
  const first = action(base, deal());
  assert(store.view(first).error);
  assert.deepEqual(raw, base);
  fail = false;
  const live = store.view(first);
  assert(!live.error);
  assert(validAuthor(raw));
  const visible = visibleCards(live).data!.town!.cards!;
  assert.equal(visible.active!.draws[3], -1);
  assert(visible.shoe.every((n) => n === -1));
  assert.notEqual(raw.town!.cards!.active!.draws[3], -1);
  const resumed = authorStore(
    () => raw,
    (a) => {
      raw = a;
    },
  );
  const end = action(raw, { type: "stand" });
  assert(!resumed.view(end).error);
  const after = balance(raw).ink;
  assert(resumed.view(end).error);
  assert.equal(balance(raw).ink, after);
  assert.equal(raw.town!.cards!.stats.rounds, 1);
  assert.deepEqual(
    grantAchievements(raw, undefined, undefined, "economy"),
    raw,
  );
  const damaged = structuredClone(raw);
  damaged.town!.cards!.recent[0].net2++;
  assert(!validAuthor(damaged));
});
test("含未结牌局的备份能继续，报表净值匹配，不能夹带损坏牌靴", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "mtw-card-"));
  t.after(() => tmp.remove());
  const a = move(funded([7, 1, 4, 7, 10]), deal(3));
  const data = packLibrary(tmp.path, a);
  const b: Author = JSON.parse(
    unpackLibrary(data)
      .find((e) => e.name === "author.json")!
      .bytes.toString(),
  );
  assert.deepEqual(b, a);
  const after = move(move(b, { type: "decline" }), { type: "double" });
  assert.equal(after.town!.cards!.stats.profit2, 12);
  assert.equal(wealthReport(after, now).last.net, balance(after).ink);
  b.town!.cards!.shoe.push(b.town!.cards!.active!.draws[0]);
  assert(!validAuthor(b));
});
test("连续随机操作与存档往返保持账目一致，回放历史限制为最近五十局", () => {
  let seed = 42;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  let room = emptyCards(),
    cash = 10000,
    spent = 0,
    paid = 0;
  for (let step = 0; step < 1200; step++) {
    const actions = room.active ? allowed(playRound(room.active)) : [];
    const request: CardRequest = room.active
      ? { type: actions[Math.floor(random() * actions.length)] }
      : deal(1 + Math.floor(random() * 3), 5000);
    const next = cardMove(room, request, cash, 0, now + step, random);
    room = structuredClone(next.room);
    cash += next.credit - next.debit;
    spent += next.debit;
    paid += next.credit;
    assert(validCards(room, spent, paid));
    assert(cash >= 0);
  }
  assert.equal(room.recent.length, recentLimit);
  assert(room.stats.rounds > 300);
});
