import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BTC,
  btcPrice,
  btcRange,
  btcCandles,
  firstCrossing,
  intervals,
} from "./mountain";
import { flashAt, flashes } from "./mountainEvents";
import { plan, eventSlot } from "./mountainShocks";
import { contractPrice, btcHit, trigger, exitMark } from "./contracts";
import {
  balance,
  newAuthor,
  creditWriting,
  settleTown,
  updateTown,
  validAuthor,
  type Author,
} from "./author";
import { wealthReport } from "./wealth";
import { revision } from "./town";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const start = 1810127476,
  whale = 1810174634,
  spike = 1811408278;
function opened(sec: number, legacy = false) {
  const a = creditWriting(newAuthor(), [
    { date: "2027-5-10", words: 100000, ms: 0 },
  ]);
  const b = updateTown(
    a,
    {
      kind: "town",
      op: "contract",
      tick: sec,
      revision: 0,
      request: {
        type: "open",
        company: BTC,
        margin: 100,
        leverage: 200,
        direction: "long",
      },
    },
    sec * 1000,
  );
  if (legacy) {
    const p = b.town!.contracts!.positions[0];
    p.rules = 5;
    p.entry = btcPrice(sec, 5);
  }
  assert(validAuthor(b));
  return b;
}
const pos = (a: Author) => a.town!.contracts!.positions[0];
const exit = (a: Author) => {
  const e = a.town!.contracts!.history.at(-1);
  assert(e?.kind === "exit");
  return e;
};
test("所有异动按公共时间出现，未发生的时间和结果不进入公开快讯", () => {
  const events = flashes(start, start + 86400 * 30);
  const names = new Set(events.map((e) => e.title));
  for (const title of [
    "巨鲸抛售",
    "巨额买单",
    "短时插针",
    "假突破",
    "突破延续",
    "连环爆仓",
    "极端恐慌",
    "疯狂追涨",
    "流动性枯竭",
  ])
    assert(names.has(title));
  for (const e of events) {
    assert.equal(flashAt(e.start - 1), undefined);
    assert(
      !flashes(e.start - 120, e.start - 1).some((x) => x.start === e.start),
    );
    const live = flashAt(e.start)!;
    assert(live.live);
    assert.equal(live.until, e.start);
    assert.deepEqual(Object.keys(live).sort(), [
      "body",
      "live",
      "start",
      "title",
      "until",
    ]);
    assert.equal(flashAt(e.until + 1), undefined);
  }
});
test("突破先观察，确认时按已成交的报价判断反转，回拨不会泄露结果", () => {
  const events = flashes(start, start + 365 * 86400);
  let count = 0;
  for (const e of events) {
    if (e.title !== "假突破" && e.title !== "突破延续") continue;
    const point = e.start + Math.ceil((e.until - e.start) * 0.75);
    assert.equal(flashAt(point - 1)?.title, "突破观察");
    const side = plan(Math.floor(e.start / eventSlot)).side;
    assert.equal(
      flashAt(point)?.title,
      (btcPrice(point) - btcPrice(e.start - 1)) * side < 0
        ? "假突破"
        : "突破延续",
    );
    assert.equal(flashAt(e.start)?.title, "突破观察");
    count++;
  }
  assert(count > 800);
});
test("异动分钟、整小时与进行中的 K 线逐秒核对，旧版与新版共存", () => {
  const list = flashes(start, start + 86400 * 3);
  for (const e of list) {
    const lo = Math.floor(e.start / 3600) * 3600;
    const hi = Math.floor(e.until / 3600) * 3600 + 3599;
    const prices = Array.from({ length: hi - lo + 1 }, (_, i) =>
      btcPrice(lo + i),
    );
    const range = btcRange(lo, hi);
    assert.equal(range.high, Math.max(...prices));
    assert.equal(range.low, Math.min(...prices));
    for (const width of intervals) {
      const at = e.start + 3,
        c = btcCandles(at, width, 1)[0];
      assert.equal(c.to, at);
      assert.equal(c.close, btcPrice(at));
      if (c.from >= lo) {
        const slice = prices.slice(c.from - lo, at - lo + 1);
        assert.equal(c.low, Math.min(...slice));
        assert.equal(c.high, Math.max(...slice));
      }
    }
  }
  assert.equal(btcCandles(start, 5, 1, 5)[0].close, 6013989);
  assert.equal(btcPrice(spike, 5), 5929597);
  assert.equal(btcPrice(spike + 1, 5), 5881877);
});
test("异动跳价触发强平，旧仓按原始行情继续，多次加载不会重复入账", () => {
  const old = opened(whale - 1, true),
    a = opened(whale - 1);
  assert.equal(btcHit(pos(a), whale, whale + 2 * 86400), whale);
  assert.equal(btcHit(pos(old), whale, whale + 10), undefined);
  const b = settleTown(a, (whale + 86400) * 1000);
  const e = exit(b);
  assert.equal(e.reason, "liquidated");
  assert.equal(e.at, whale * 1000);
  assert.equal(e.price, btcPrice(whale));
  assert.equal(flashAt(whale)?.title, "巨鲸抛售");
  assert.equal(b.town!.contracts!.debt, exitMark(e).shortfall);
  assert(b.town!.contracts!.debt > 0);
  assert(validAuthor(b));
  assert.equal(settleTown(b, whale * 1000), b);
  const held = settleTown(old, (whale + 10) * 1000);
  assert.equal(contractPrice(pos(held), whale), btcPrice(whale, 5));
  const c = updateTown(
    held,
    {
      kind: "town",
      tick: whale + 10,
      revision: revision(held.town),
      op: "contract",
      request: { type: "close", company: BTC },
    },
    (whale + 10) * 1000,
  );
  assert.equal(exit(c).price, btcPrice(whale + 10, 5));
  assert.equal(wealthReport(c, (whale + 10) * 1000).last.net, balance(c).ink);
  assert(validAuthor(c));
});
test("旧版备份中的 BTC 持仓、强平、金额与重载校验仍采用原行情", (t) => {
  const tmp = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "lw-market-events-"),
  );
  t.after(() => tmp.remove());
  const a = opened(spike, true);
  pos(a).stop = 5910000;
  const saved = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, a))[0].bytes.toString(),
  );
  const b = settleTown(saved, (spike + 7200) * 1000),
    e = exit(b);
  assert.equal(e.at, (spike + 1) * 1000);
  assert.equal(e.price, 5881877);
  assert.equal(e.position.rules, 5);
  assert(validAuthor(b));
  const copy = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, b))[0].bytes.toString(),
  );
  assert.deepEqual(copy, b);
  e.position.rules = 6;
  assert(!validAuthor(b));
});
test("跨异动的多空条件单和区间跳过结果严格等于逐秒执行", () => {
  for (const e of flashes(start, start + 2 * 86400))
    for (const direction of ["long", "short"] as const) {
      const from = e.start - 63,
        to = e.until + 600;
      const p = { ...pos(opened(from)), direction, leverage: 50 };
      let exact: number | undefined;
      for (let k = from + 1; k <= to; k++)
        if (trigger(p, btcPrice(k), k)) {
          exact = k;
          break;
        }
      assert.equal(
        firstCrossing(from + 1, to, (q, s) => !!trigger(p, q, s)),
        exact,
      );
    }
});
