import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  listing,
  resolveFirm,
  board,
  companies,
  listedAt,
  departure,
  stage,
  canOpen,
  tickMs,
  quote,
  noticeTicks,
  dividend,
  news,
  weekOf,
  monday,
  type Listing,
} from "./listings";
import {
  settleTown,
  balance,
  newAuthor,
  creditWriting,
  updateTown,
  validAuthor,
  type Author,
} from "./author";
import { revision, portfolio, nextDeparture } from "./town";
import { authorStore } from "./authorStore";
import { mark } from "./contracts";
import { barsFor, overview } from "./market";
import { wealthReport, assets } from "./wealth";
import { packLibrary, unpackLibrary } from "./libraryBackup";
const initial = () =>
  creditWriting(newAuthor(), [{ date: "2026-12-25", words: 5000000, ms: 0 }]);
function trade(a: Author, f: Listing, t: number, n: number) {
  return updateTown(
    a,
    {
      kind: "town",
      op: "trade",
      company: f.id,
      tick: t,
      units: Math.abs(n),
      side: n > 0 ? "buy" : "sell",
      revision: revision(a.town),
    },
    t * tickMs,
  );
}
function open(a: Author, f: Listing, t: number, leverage = 2) {
  return updateTown(
    a,
    {
      kind: "town",
      op: "contract",
      tick: t,
      request: {
        type: "open",
        company: f.id,
        margin: 200,
        leverage,
        direction: "long",
      },
      revision: revision(a.town),
    },
    t * tickMs,
  );
}
const cash = (a: Author) => balance(a).ink;
test("40 家企业稳定轮换，每次退市在同一报价点补位，重新上市使用新编号", () => {
  assert.equal(new Set(companies.flat()).size, 40);
  const reasons = new Set<string>();
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 30; j++) {
      const f = listing(i, j),
        end = departure(f),
        later = listing(i, j + 1);
      assert.equal(end.at, later.since);
      assert.equal(listedAt(i, end.at - 1).id, f.id);
      assert.equal(listedAt(i, end.at).id, later.id);
      assert.equal(stage(f, end.at), "已退市");
      assert.equal(stage(later, end.at), "新股");
      assert.equal(quote(later, end.at), later.base * 100);
      assert.equal(listing(i, j + 5).name, f.name);
      assert.notEqual(listing(i, j + 5).id, f.id);
      assert(listing(i, j + 5).since - end.at >= 120 * 96);
      assert.equal(new Set(board(end.at).map((l) => l.id)).size, 8);
      assert.equal(resolveFirm(f.id)?.id, f.id);
      reasons.add(end.cause);
    }
  assert.equal(reasons.size, 5);
  for (const id of ["fake", "MT.0", "MT.01", "GG.-1", "YX.3.1", "BY.999999999"])
    assert.equal(resolveFirm(id), undefined);
});
test("整理期拒绝买入和合约新开仓，允许卖出，退市批次不可交易", () => {
  const f = listing(5, 0),
    end = departure(f),
    t = end.at - noticeTicks;
  assert.equal(stage(f, t - 1), "ST");
  assert.equal(stage(f, t), "整理期");
  assert(canOpen(f, t - 1));
  assert(!canOpen(f, t));
  const a = trade(initial(), f, t - 1, 6);
  assert.throws(() => trade(a, f, t, 1), /整理/);
  assert.throws(() => open(a, f, t), /整理/);
  const b = trade(a, f, end.at - 1, -2);
  assert.throws(() => trade(b, f, end.at, -1), /退市/);
  assert.throws(() => trade(b, listing(5, 1), end.at - 1, 5));
  const c = settleTown(b, end.at * tickMs),
    exit = c.town!.orders.at(-1)!;
  assert.equal(exit.units, 4);
  assert.equal(exit.exit, "distress");
  assert.equal(exit.fee, 0);
  assert.equal(cash(c) - cash(b), Math.floor((4 * end.price) / 100));
  assert(validAuthor(c));
});
test("IPO 首个时点和短历史不引用旧股 K 线、事件、均线或行情变化", () => {
  const f = listing(1, 1),
    t = f.since;
  const s = barsFor(f, t, 30);
  assert.deepEqual(s.values, [f.base * 100]);
  assert.equal(s.bars.length, 1);
  assert(s.bars[0].averages.every((x) => x === f.base * 100));
  assert.equal(overview(t).ranked.find((r) => r.firm.id === f.id)?.change, 0);
  const b = barsFor(f, t + 99, 30);
  assert.equal(b.values.length, 100);
  assert(b.events.every((e) => e.start >= t && e.firm.id === f.id));
  assert.equal(dividend(f, weekOf(t)), 0);
  for (let p = Math.floor(t / 24); p < t / 24 + 200; p++) {
    const n = news(p);
    assert(board(p * 24).some((x) => x.id === n.firm.id));
  }
});
test("离线跨过完整轮换周期只清算一次，原股不再领息，新股无旧仓，备份不会混淆同名企业", (t) => {
  const f = listing(1, 1),
    next = listing(1, 6),
    end = departure(f);
  const a = trade(initial(), f, f.since, 100);
  assert.equal(nextDeparture(a.town!.orders), end.at);
  const b = settleTown(a, next.since * tickMs);
  const cleared = b.town!.orders.at(-1)!;
  assert.equal(cleared.exit, end.cause);
  assert.equal(cleared.gross, end.price);
  assert.equal(cleared.at, end.at * tickMs);
  assert(b.town!.dividends!.lines.length > 0);
  assert(
    b.town!.dividends!.lines.every(
      (row) => row.company === f.id && monday(row.week) < end.at,
    ),
  );
  assert.equal(nextDeparture(b.town!.orders), Infinity);
  assert.equal(settleTown(b, next.since * tickMs), b);
  assert.equal(settleTown(b, f.since * tickMs), b);
  let step = a;
  for (let w = weekOf(f.since) + 1; w <= weekOf(next.since); w++)
    step = settleTown(step, monday(w) * tickMs);
  assert.deepEqual(step.town, b.town);
  assert.equal(cash(step), cash(b));
  const c = trade(b, next, next.since, 2),
    holdings = portfolio(c.town!.orders).holdings;
  assert.equal(holdings.get(f.id)?.units, 0);
  assert.equal(holdings.get(next.id)?.units, 2);
  assert.equal(
    assets(cash(c), holdings, c.town, next.since).net,
    wealthReport(c, next.since * tickMs).last.net,
  );
  assert(validAuthor(c));
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-listings-"));
  t.after(() => tmp.remove());
  const bytes = packLibrary(tmp.path, c);
  assert.deepEqual(JSON.parse(unpackLibrary(bytes)[0].bytes.toString()), c);
  for (const change of [
    { price: cleared.price + 1 },
    { exit: "transfer" },
    { fee: 1 },
    { units: 1 },
    { company: next.id },
  ]) {
    const bad = structuredClone(c);
    Object.assign(bad.town!.orders[1], change);
    assert(!validAuthor(bad));
  }
});
test("破产清算价可为零，全部持股结清且不伪造账本收入", () => {
  const bankrupt = Array.from({ length: 240 }, (_, i) =>
    listing(i % 8, Math.floor(i / 8)),
  ).find((f) => departure(f).cause === "insolvent")!;
  const { at } = departure(bankrupt),
    a = trade(initial(), bankrupt, at - noticeTicks - 1, 10),
    b = settleTown(a, at * tickMs);
  assert.equal(cash(a), cash(b));
  assert.equal(b.town!.orders.at(-1)?.gross, 0);
  assert.equal(portfolio(b.town!.orders).holdings.get(bankrupt.id)?.units, 0);
  assert(validAuthor(b));
});
test("合约沿时间顺序优先触发止盈止损或强平，幸存仓位按退市价退出", () => {
  const f = listing(5, 0),
    end = departure(f),
    t = end.at - noticeTicks - 1;
  for (const leverage of [2, 100]) {
    const a = open(initial(), f, t, leverage),
      b = settleTown(a, (end.at + 100) * tickMs),
      book = b.town!.contracts!,
      e = book.history[0];
    assert(validAuthor(b));
    assert.equal(book.positions.length, 0);
    assert(e.kind === "exit");
    if (leverage === 2) {
      assert.equal(e.reason, "delisted");
      assert.equal(e.at, end.at * tickMs);
      assert.equal(e.price, end.price);
    } else {
      assert.equal(e.reason, "liquidated");
      assert(e.at < end.at * tickMs);
    }
    assert.equal(
      cash(b) - book.debt,
      cash(initial()) + mark(e.position, e.price).net,
    );
    assert.equal(settleTown(b, (end.at + 1000) * tickMs), b);
    e.price++;
    assert(!validAuthor(b));
  }
});
test("清算写盘失败时持仓和余额不变，重试与重新打开不重复入账", (t) => {
  const f = listing(1, 0),
    end = departure(f),
    a = trade(initial(), f, end.at - 400, 8);
  let saved = a,
    fail = true;
  const store = authorStore(
    () => saved,
    (b) => {
      if (fail) throw Error();
      saved = b;
    },
  );
  t.mock.method(Date, "now", () => end.at * tickMs);
  assert(store.view({ kind: "settle" }).error);
  assert.equal(saved, a);
  fail = false;
  assert(!store.view({ kind: "settle" }).error);
  assert.equal(saved.town!.orders.length, 2);
  assert(validAuthor(saved));
  const reloaded = authorStore(
    () => saved,
    () => assert.fail("重复清算"),
  );
  assert.deepEqual(reloaded.view({ kind: "settle" }).data, saved);
});
