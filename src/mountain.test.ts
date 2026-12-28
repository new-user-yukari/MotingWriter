import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  BTC,
  btcPrice,
  btcRange,
  btcCandles,
  firstCrossing,
  fundingCost,
  fundingSeconds,
  intervals,
  mountainBatch,
  nextFunding,
} from "./mountain";
import {
  mark,
  btcHit,
  contractTerms,
  exitMark,
  trigger,
  type ContractRequest,
  type Contract,
} from "./contracts";
import {
  newAuthor,
  creditWriting,
  validAuthor,
  updateTown,
  settleTown,
  balance,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { revision, portfolio, type TownAction } from "./town";
import { economyFacts, assets, wealthReport, periodReport } from "./wealth";
import { clock } from "./world";
import { packLibrary, unpackLibrary } from "./libraryBackup";
const start = 1810127476,
  spike = 1811408278;
const fresh = () =>
  creditWriting(newAuthor(), [{ date: "2027-5-10", words: 5000000, ms: 0 }]);
const open = {
  type: "open",
  company: BTC,
  margin: 1000,
  leverage: 200,
  direction: "long",
} as const;
const book = (a: Author) => a.town!.contracts!;
function action(a: Author, request: ContractRequest, sec: number): TownAction {
  return {
    kind: "town",
    op: "contract",
    tick: sec,
    revision: revision(a.town),
    request,
  };
}
function move(a: Author, r: ContractRequest, sec = start) {
  const b = updateTown(a, action(a, r, sec), sec * 1000 + 53);
  assert(validAuthor(b));
  return b;
}
function replay(a: Author, sec: number) {
  const b = settleTown(a, sec * 1000);
  assert(validAuthor(b));
  return b;
}
function brute(first: number, last: number) {
  let high = 0,
    low = Infinity;
  for (let t = first; t <= last; t++) {
    const v = btcPrice(t);
    high = Math.max(high, v);
    low = Math.min(low, v);
  }
  return {
    from: first,
    to: last,
    high,
    low,
    open: btcPrice(first),
    close: btcPrice(last),
  };
}
test("逐秒价格可乱序重放，完整分钟、小时和未收盘的七档 K 线与逐秒结果一致", () => {
  assert.equal(btcPrice(start, 5), 6013989);
  assert.equal(btcPrice(start), 6076534);
  for (const sec of [start, 0, -42583, spike]) {
    for (const width of intervals) {
      const bars = btcCandles(sec, width, 2);
      assert.equal(bars.at(-1)!.to, sec);
      for (const b of bars) assert.deepEqual(b, brute(b.from, b.to));
    }
    assert.deepEqual(btcRange(sec, sec + 7291), brute(sec, sec + 7291));
  }
  assert.equal(btcPrice(start, 5), 6013989);
  assert.equal(btcPrice(start), 6076534);
});
test("分段跳过与逐秒搜索的首次命中时间相同，包括不同方向、分钟边界和跨期资金费", () => {
  for (const direction of ["long", "short"] as const)
    for (const leverage of [5, 37, 100, 200]) {
      const sec = nextFunding(start).at - 52;
      const p = book(move(fresh(), { ...open, direction, leverage }, sec))
        .positions[0];
      let expected;
      for (let s = sec + 1; s <= sec + 36000; s++)
        if (trigger(p, btcPrice(s), s)) {
          expected = s;
          break;
        }
      assert.equal(btcHit(p, sec + 1, sec + 36000), expected);
    }
  let visited = 0;
  assert.equal(
    firstCrossing(start, start + 30 * 86400, () => {
      visited++;
      return false;
    }),
    undefined,
  );
  assert(visited < 2000);
});
test("支持整数 1 到 200 倍，交易费独立，不能用股票报价提交或重放旧单", () => {
  const a = fresh();
  for (const leverage of [1, 2, 17, 125, 150, 200]) {
    const b = move(a, { ...open, leverage });
    const p = book(b).positions[0],
      m = mark(p, p.entry);
    assert.equal(p.rules, 6);
    assert.equal(m.fee, Math.ceil((1000 * leverage) / 5000));
    assert.equal(
      m.liquidation,
      p.entry - Math.ceil((p.entry * 4) / (5 * leverage)),
    );
    assert.equal(balance(a).ink - balance(b).ink, 1000 + m.fee);
    assert.throws(() => updateTown(b, action(a, open, start), start * 1000));
    assert.throws(() => move(b, open));
    const c = move(b, { type: "close", company: BTC });
    assert.equal(balance(a).ink - balance(c).ink, 2 * m.fee);
  }
  for (const leverage of [-1, 0, 1.5, 201, NaN])
    assert.throws(() => move(a, { ...open, leverage }));
  assert.throws(() => move(a, { ...open, company: "MT" }));
  assert.throws(() => contractTerms({ ...open, company: "MT" }, 1000));
  assert.throws(
    () => updateTown(a, action(a, open, start), 1000 * (start + 11)),
    /报价/,
  );
  assert.throws(
    () => updateTown(a, action(a, open, spike), 1000 * (spike + 1)),
    /报价/,
  );
  const b = updateTown(a, action(a, open, start), (start + 1) * 1000);
  assert.equal(book(b).positions[0].entry, btcPrice(start + 1));
});
test("多空资金费方向相反，边界开仓不追收，平仓和报告只扣一次", () => {
  const next = nextFunding(start);
  assert.equal(next.bp, 1);
  assert.equal(fundingCost(next.at * 1000, next.at, 100000, true), 0);
  for (const direction of ["long", "short"] as const) {
    const t = next.at - 1,
      base = fresh(),
      a = move(base, { ...open, direction, margin: 10000, leverage: 10 }, t);
    const b = replay(a, t + 1),
      p = book(b).positions[0],
      m = mark(p, btcPrice(t + 1), t + 1);
    assert.equal(m.funding, direction === "long" ? 10 : -10);
    const net = assets(
      balance(b).ink,
      portfolio([]).holdings,
      b.town,
      clock(next.at * 1000).tick,
      next.at,
    ).net;
    assert.equal(wealthReport(b, next.at * 1000).last.net, net);
    const c = move(b, { type: "close", company: BTC }, next.at),
      e = book(c).history[0];
    assert(e.kind === "exit");
    assert.equal(exitMark(e).funding, m.funding);
    assert.equal(balance(c).ink, net);
    assert.equal(
      periodReport(wealthReport(c, next.at * 1000), "累计").profit,
      m.net,
    );
    assert.equal(replay(c, next.at + fundingSeconds), c);
  }
});
test("一秒跳价越过止损并穿仓，按首次强平价记债，回拨、重启和备份不重复", (t) => {
  const a = move(fresh(), { ...open, margin: 100, stop: 5860000 }, spike),
    b = replay(a, spike + 86400),
    e = book(b).history[0];
  assert(e.kind === "exit");
  assert.equal(e.reason, "liquidated");
  assert.equal(e.price, 5829528);
  assert.equal(e.at, (spike + 1) * 1000);
  assert.equal(book(b).debt, exitMark(e).shortfall);
  assert(book(b).debt > 0);
  assert.equal(replay(b, spike - 5), b);
  assert.throws(() => move(b, open, spike + 86400), /欠款/);
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-mountain-"));
  t.after(() => tmp.remove());
  const saved = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, b))[0].bytes.toString(),
  );
  assert.deepEqual(saved, b);
  const store = authorStore(
    () => saved,
    () => assert.fail("重复结算"),
  );
  assert.deepEqual(store.view().data, b);
  e.price++;
  assert(!validAuthor(b));
});
test("止盈止损按真实报价执行，修改与清空后只按当前条件结算", () => {
  const price = btcPrice(start);
  for (const direction of ["long", "short"] as const) {
    const a = move(fresh(), { ...open, leverage: 2, direction });
    const b = move(a, {
      type: "limits",
      company: BTC,
      take: price + (direction === "long" ? 10 : -10),
      stop: price + (direction === "long" ? -10 : 10),
    });
    const c = move(b, { type: "limits", company: BTC });
    const closed = replay(b, start + 900),
      e = book(closed).history[0];
    assert(e.kind === "exit");
    assert(["take", "stop"].includes(e.reason));
    assert.equal(e.price, btcPrice(e.at / 1000));
    assert.equal(book(replay(c, start + 900)).positions.length, 1);
  }
});
test("股票与 BTC 并存，慢行情不按秒重算，安静持仓不逐秒写盘，长离线可分批续算", () => {
  const initial = fresh(),
    tick = clock(start * 1000).tick;
  const stock = updateTown(
    initial,
    action(initial, { ...open, company: "MT.1", leverage: 2 }, tick),
    start * 1000,
  );
  const a = move(stock, { ...open, leverage: 1 });
  assert.equal(book(a).positions.length, 2);
  assert.equal(replay(a, start + 1), a);
  const b = replay(a, start + 3600);
  assert.equal(
    book(b).positions.find((p) => p.company === BTC)?.through,
    start + 3600,
  );
  const c = move(fresh(), { ...open, leverage: 1 });
  const end = start + mountainBatch + 10 * 86400;
  const d = replay(c, end);
  assert.equal(book(d).positions[0].through, start + mountainBatch);
  const finished = replay(d, end);
  assert.equal(book(finished).positions[0].through, end);
  assert.equal(replay(finished, end), finished);
});
test("结算写盘失败时可恢复，陈旧手动平仓不会覆盖已触发的 BTC 退出", (t) => {
  const a = move(fresh(), open, spike);
  let fail = true,
    saved = a;
  const store = authorStore(
    () => a,
    (n) => {
      if (fail) throw Error();
      saved = n;
    },
  );
  t.mock.method(Date, "now", () => (spike + 6) * 1000);
  const pending = action(a, { type: "close", company: BTC }, spike + 6);
  assert(store.view(pending).error);
  assert.equal(saved, a);
  fail = false;
  assert(store.view(pending).error);
  assert.equal(book(saved).positions.length, 0);
  assert.equal(book(saved).history.length, 1);
  assert(validAuthor(saved));
});

test("BTC 手动平仓成就只认已结算的主动平仓，不计开仓和强平", () => {
  const held = move(fresh(), { ...open, leverage: 1 });
  assert.equal(economyFacts(held.town).btcCloses, 0);
  const closed = move(held, { type: "close", company: BTC });
  assert.equal(economyFacts(closed.town).btcCloses, 1);
  assert.equal(economyFacts(closed.town).btcBuys, 0);
  const forced = settleTown(move(fresh(), open, spike), (spike + 1) * 1000);
  assert.equal(economyFacts(forced.town).forced, 1);
  assert.equal(economyFacts(forced.town).btcCloses, 0);
});
