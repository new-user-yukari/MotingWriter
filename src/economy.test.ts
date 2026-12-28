import { test } from "node:test";
import assert from "node:assert/strict";
import {
  marketStart,
  quote,
  previousQuote,
  previousDividend,
  monday,
  weekOf,
  tickMs,
  firms,
  financials,
  dividend,
  payoutPolicy,
  priceBeforePayout,
  business,
  news,
  impactAt,
} from "./world";
import {
  balance,
  newAuthor,
  creditWriting,
  settleTown,
  updateTown,
  validAuthor,
  type Author,
} from "./author";
import { portfolio, receipt, revision } from "./town";
import { contractPrice, mark } from "./contracts";
import { assets, wealthReport } from "./wealth";
import { localDay } from "./counts";
import { barsFor } from "./market";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const start = marketStart,
  week = weekOf(start),
  mt = firms[0];
const funded = () =>
  creditWriting(newAuthor(), [{ date: "2026-12-1", words: 2000000, ms: 0 }]);
function buy(a: Author, t: number) {
  return updateTown(
    a,
    {
      kind: "town",
      op: "trade",
      side: "buy",
      company: "MT",
      tick: t,
      units: 100,
      revision: revision(a.town),
    },
    t * tickMs,
  );
}
function open(a: Author, t: number) {
  return updateTown(
    a,
    {
      kind: "town",
      op: "contract",
      tick: t,
      revision: revision(a.town),
      request: {
        type: "open",
        margin: 200,
        company: "MT",
        direction: "long",
        leverage: 2,
      },
    },
    t * tickMs,
  );
}
test("新市场从公共边界的旧报价接续，旧曲线不变，新报价可乱序重复读取", () => {
  assert.equal(
    new Date(start * tickMs).toISOString(),
    "2026-12-25T07:30:00.000Z",
  );
  for (const f of firms) {
    for (const t of [start - 19200, start - 1, start])
      assert.equal(quote(f, t), previousQuote(f, t));
    assert(Math.abs(quote(f, start + 1) / quote(f, start) - 1) < 0.01);
    const s = barsFor(f, start + 48, 1);
    assert.equal(s.values[48], previousQuote(f, start));
    assert.equal(s.values.at(-1), quote(f, start + 48));
  }
  const sample = firms.map((f) => quote(f, start + 90 * 96));
  assert.deepEqual(sample, [1341, 2368, 4287, 2421, 2473, 4880, 10889, 1176]);
  for (let i = 0; i < 5000; i++) quote(firms[i % 8], start + 96 * i);
  assert.deepEqual(
    firms.map((f) => quote(f, start + 90 * 96)),
    sample,
  );
});
test("分红按经营和负债分档，每期除息一次，派息不能在下一个报价点回滚", () => {
  const seen = new Set<string>();
  for (const f of firms)
    for (let w = week + 1; w <= week + 156; w++) {
      const t = monday(w),
        r = financials(f, t / 96),
        p = payoutPolicy(f, w);
      assert(p.profit !== undefined);
      seen.add(p.reason);
      if (p.profit <= 0 || r.profit <= 0 || r.debt >= 6500)
        assert.equal(p.perShare, 0);
      else
        assert.equal(p.rate, r.debt >= 5000 ? 8 : r.growth >= 1500 ? 12 : 20);
      assert.equal(
        p.perShare,
        Math.floor((Math.max(0, p.profit) * p.rate) / 40000),
      );
      for (const k of [t, t + 1, t + 671])
        assert.equal(
          quote(f, k),
          Math.max(200, priceBeforePayout(f, k) - p.perShare),
        );
    }
  assert.deepEqual(
    seen,
    new Set([
      "常规分配",
      "上周未盈利",
      "近 30 天未盈利",
      "高负债停派",
      "优先还债",
      "留存扩张",
    ]),
  );
});
test("企业经营变化只在生效后出现，持续到同一经营条件再次变化，短期新闻独立衰减", () => {
  const first = Math.floor(start / 96);
  for (const f of firms) {
    assert.deepEqual(business(f, first).events, []);
    const change = business(f, first + 56).events[0];
    assert.equal(business(f, change.day - 1).strength, 0);
    assert.equal(business(f, change.day).strength, change.delta);
    assert(business(f, first + 112).events.some((x) => x.day === change.day));
    assert(business(f, first + 224).events.every((x) => x.day !== change.day));
    assert.equal(business(f, first + 112).events.length, 2);
  }
  const t = Math.ceil((start + 96) / 24) * 24;
  for (const f of firms) {
    let impact = 0;
    for (let i = 0; i < 4; i++) {
      const n = news(t / 24 - i);
      if (n.firm.id === f.id) impact += Math.round((n.impact * (4 - i)) / 4);
    }
    assert.equal(impactAt(f, t), impact);
  }
});
test("旧版未来成交与已结分红保留，混合新单后备份重载、离线补发和回拨一致", (t) => {
  const a = funded(),
    time = start + 24,
    at = time * tickMs;
  const old = { ...receipt(mt, time, 100, "buy", 2), rules: 2 as const, at };
  assert.notEqual(old.price, quote(mt, time));
  const perShare = previousDividend(mt, week + 1);
  assert.notEqual(perShare, dividend(mt, week + 1));
  a.town = {
    orders: [old],
    deals: [],
    dividends: {
      through: week + 1,
      credited: perShare,
      remainder: 0,
      lines: [
        { week: week + 1, company: "MT", units: 100, orders: 1, perShare },
      ],
    },
  };
  a.days[localDay(new Date(at))] = {
    words: 0,
    ms: 0,
    entries: {
      stockBuy: { ink: -old.gross, xp: 0, label: "买入" },
      stockFee: { ink: -old.fee, xp: 0, label: "手续费" },
      stockDividend: { ink: perShare, xp: 0, label: "现金分红" },
    },
  };
  assert(validAuthor(a));
  const b = buy(a, monday(week + 1) + 2);
  assert.equal(b.town!.orders[1].rules, 4);
  const c = settleTown(b, monday(week + 10) * tickMs);
  assert(validAuthor(c));
  assert.equal(c.town!.dividends!.lines[1].rules, 4);
  assert.deepEqual(c.town!.dividends!.lines[0], a.town!.dividends!.lines[0]);
  assert.equal(settleTown(c, at), c);
  let d = b;
  for (let w = week + 2; w <= week + 10; w++)
    d = settleTown(d, monday(w) * tickMs);
  assert.deepEqual(c.town, d.town);
  assert.deepEqual(balance(c), balance(d));
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-market-"));
  t.after(() => tmp.remove());
  const copy = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, c))[0].bytes.toString(),
  );
  assert.deepEqual(copy, c);
  copy.town!.dividends!.lines[0].rules = 3;
  assert(!validAuthor(copy));
  const bad = structuredClone(c);
  bad.town!.orders[0].rules = 3;
  assert(!validAuthor(bad));
});
test("旧合约的估值、手动平仓、历史净值共用旧报价，新合约使用新报价", () => {
  const old = open(funded(), start),
    current = structuredClone(old);
  delete old.town!.contracts!.positions[0].rules;
  for (const a of [old, current]) {
    const tick = start + 24,
      at = tick * tickMs,
      b = settleTown(a, at),
      p = b.town!.contracts!.positions[0];
    assert(validAuthor(b));
    const price = (a === old ? previousQuote : quote)(mt, tick);
    assert.equal(contractPrice(p, tick), price);
    const net = balance(b).ink + mark(p, price).equity;
    assert.equal(
      assets(balance(b).ink, portfolio([]).holdings, b.town, tick).net,
      net,
    );
    assert.equal(wealthReport(b, at).last.net, net);
    const c = updateTown(
      b,
      {
        kind: "town",
        op: "contract",
        revision: revision(b.town),
        tick,
        request: { type: "close", company: "MT" },
      },
      at,
    );
    assert(validAuthor(c));
    assert.equal(balance(c).ink, net);
    const e = c.town!.contracts!.history[0];
    assert(e.kind === "exit");
    assert.equal(e.price, price);
  }
});
test("旧版模拟日期的强平仍使用原报价，不被新行情改写", () => {
  const t = 2003499;
  const a = updateTown(
    funded(),
    {
      kind: "town",
      op: "contract",
      revision: 0,
      tick: t,
      request: {
        type: "open",
        company: "XH",
        direction: "long",
        margin: 700,
        leverage: 100,
      },
    },
    t * tickMs,
  );
  const p = a.town!.contracts!.positions[0];
  delete p.rules;
  p.entry = 7161;
  p.stop = 7120;
  assert(validAuthor(a));
  const b = settleTown(a, (t + 10) * tickMs),
    e = b.town!.contracts!.history[0];
  assert(e.kind === "exit");
  assert.equal(e.reason, "liquidated");
  assert.equal(e.price, 7010);
  assert.equal(e.at, (t + 1) * tickMs);
  assert.equal(b.town!.contracts!.debt, 847);
  assert(validAuthor(b));
  e.position.rules = 3;
  assert(!validAuthor(b));
});
