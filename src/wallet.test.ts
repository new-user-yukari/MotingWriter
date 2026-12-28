import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import {
  walletState,
  free,
  coinText,
  parseCoins,
  spotBill,
  opening,
  roundOf,
  hammer,
  roundMs,
  auctionState,
  bidders,
  nightOffers,
  lotFor,
  valueCents,
  prints,
  type WalletRequest,
} from "./wallet";
import {
  grantAchievements,
  updateAuthor,
  newAuthor,
  creditWriting,
  updateTown,
  settleTown,
  balance,
  validAuthor,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { revision, portfolio, type TownAction } from "./town";
import { clock, dayMs } from "./world";
import { secondOf, btcPrice } from "./mountain";
import { earned, emptyShelfFacts } from "./achievements";
import { economyFacts, wealthReport, assets, periodReport } from "./wealth";
import { packLibrary, unpackLibrary } from "./libraryBackup";
const at = Date.UTC(2027, 5, 1, 4),
  sec = secondOf(at),
  day = clock(at).day,
  round = roundOf(at),
  end = hammer(round),
  lot = lotFor(round),
  print = nightOffers(day)[0];
const fresh = () =>
  creditWriting(newAuthor(), [{ date: "2027-5-30", words: 2500000, ms: 0 }]);
const cash = (a: Author) => balance(a).ink;
const purse = (a: Author) => walletState(a.town?.wallet);
const cmd = (a: Author, request: WalletRequest): TownAction => ({
  kind: "town",
  op: "wallet",
  request,
  revision: revision(a.town),
});
function apply(a: Author, request: WalletRequest, time = at) {
  const b = updateTown(a, cmd(a, request), time);
  assert(validAuthor(b));
  return b;
}
const buy = (units = 200) => apply(fresh(), { type: "buy", sec, units });
const collect = (a: Author) => apply(a, { type: "shop", day, item: print.id });
const bid = { type: "bid", amount: 120, round, item: lot.id } as const;
const list = { type: "list", amount: 5, round, item: print.id } as const;
function check(a: Author, t: number) {
  const net = assets(
    cash(a),
    portfolio(a.town?.orders ?? []).holdings,
    a.town,
    clock(t).tick,
    secondOf(t),
  ).net;
  const report = wealthReport(a, t);
  assert.equal(net, report.last.net);
  const p = periodReport(report, "累计");
  assert.equal(
    Math.round((p.profit + p.flow.collections + p.flow.writing) * 100),
    Math.round(net * 100),
  );
}
test("钱包数量仅接受四位以内小数，双边费与平均成本可追溯，空仓不残留零头", () => {
  for (const n of [1, 15, 30, 800, 999999, 1000000])
    assert.equal(parseCoins(coinText(n)), n);
  for (const s of ["1e3", "0.00001", "-1", "x", "Infinity", ".", ""])
    assert(Number.isNaN(parseCoins(s)));
  const a = fresh(),
    b = buy(),
    r = spotBill(200, true, sec);
  assert.equal(cash(b) - cash(a), r.net);
  assert.equal(r.fee, 1);
  assert.equal(purse(b).basis, -r.net * 100);
  check(b, at);
  const c = apply(b, { type: "sell", sec, units: 13 });
  assert.equal(purse(c).units, 187);
  check(c, at);
  const d = apply(
    c,
    { type: "sell", sec: sec + 86400, units: 187 },
    at + dayMs,
  );
  assert.equal(purse(d).units, 0);
  assert.equal(purse(d).basis, 0);
  assert.equal(purse(d).realized, (cash(d) - cash(a)) * 100);
  check(d, at + dayMs);
  assert.equal(purse(a).units, 0);
  assert.equal(a.town, undefined);
});
test("拒绝无效数量、余额不足、过期报价、跳价和旧请求，成交按确认时的秒价", () => {
  const a = fresh();
  for (const n of [0, 1.1, NaN, 1000001, Number.MAX_SAFE_INTEGER])
    assert.throws(() => buy(n));
  const request = { type: "buy", sec, units: 400 } as const;
  assert.throws(() => apply(newAuthor(), request), /不足/);
  assert.throws(() => apply(a, request, at + 11000), /报价/);
  assert.throws(() => apply(a, request, at - 1), /报价/);
  assert.throws(
    () => apply(a, { ...request, sec: 1810174633 }, 1810174634000),
    /报价/,
  );
  const b = apply(a, request, at + 1000);
  assert.equal(cash(b) - cash(a), spotBill(400, true, sec + 1).net);
  assert.throws(() => updateTown(b, cmd(a, request), at), /变化/);
  assert.throws(() => apply(b, { type: "sell", sec, units: 401 }));
});
test("夜市每天三幅，珍藏不混入普通货架，价格与汇率无关，已展示藏品不能委托", () => {
  const ids = new Set<string>();
  for (let d = day; d < day + 100; d++) {
    const offers = nightOffers(d);
    assert.equal(new Set(offers).size, 3);
    for (const p of offers) {
      ids.add(p.id);
      assert(!p.exclusive);
    }
  }
  assert.equal(ids.size, 12);
  assert.equal(prints.length, 16);
  assert(lot.exclusive);
  const a = collect(buy());
  assert.equal(purse(a).units, 200 - print.price);
  assert.throws(() => collect(a));
  assert.throws(() => apply(a, { type: "shop", day, item: lot.id }));
  assert.throws(() => apply(a, { type: "shop", day: day + 1, item: print.id }));
  const b = apply(a, { type: "display", item: print.id });
  assert.equal(purse(b).display, print.id);
  assert.throws(() => apply(b, list));
  const c = apply(apply(b, { type: "display", item: "" }), list);
  assert.throws(() => apply(c, { type: "display", item: print.id }));
  check(c, at);
});
test("竞拍冻结上限，分次提价只冻结差额，落槌按次高价加一档成交，回拨不重复", () => {
  const a = buy(150),
    b = apply(a, { ...bid, amount: 90 }),
    c = apply(b, bid);
  assert.equal(free(purse(b)), 60);
  assert.equal(free(purse(c)), 30);
  check(c, at);
  assert.throws(() => apply(c, { type: "sell", units: 31, sec }));
  assert.throws(() =>
    apply(c, { type: "shop", day, item: nightOffers(day)[2].id }),
  );
  assert.throws(() => apply(c, { ...bid, amount: 90 }));
  assert.throws(() => apply(a, { ...bid, round: round + 1 }));
  const competitors = bidders(round, lot, end - 1);
  const d = settleTown(c, end);
  assert(validAuthor(d));
  assert.equal(purse(d).units, 150 - competitors[0].bid - 1);
  assert(purse(d).owned.has(lot.id));
  assert.equal(purse(d).bid, undefined);
  assert.equal(settleTown(d, end + roundMs), d);
  assert.equal(settleTown(d, at), d);
  assert.throws(() => apply(d, bid));
  check(d, end);
});
test("落败全额解冻，委托流拍保留藏品，禁止同场重复委托", () => {
  const start = round * roundMs;
  const a = apply(buy(), { ...bid, amount: opening(lot) }, start);
  const b = settleTown(a, end + 20000);
  assert.equal(purse(b).units, 200);
  assert.equal(free(purse(b)), 200);
  assert(!purse(b).owned.has(lot.id));
  const c = apply(collect(buy()), { ...list, amount: 1000 }),
    d = settleTown(c, end);
  assert(purse(d).owned.has(print.id));
  assert.equal(purse(c).units, purse(d).units);
  assert.equal(d.town!.wallet!.log.at(-1)?.winner, "流拍");
  assert.throws(() => apply(d, list));
});
test("竞拍和委托同时落槌，成交按 BTC 收取佣金，跨日净资产与钱包一致", () => {
  const a = apply(apply(collect(buy()), list), bid),
    s = purse(a);
  const b = settleTown(a, end + dayMs * 4),
    w = purse(b);
  const sale = auctionState(round, end, s.list, true),
    paid = auctionState(round, end, s.bid);
  assert.equal(
    w.units,
    s.units + sale.price - Math.ceil(sale.price / 20) - paid.price,
  );
  assert(!w.owned.has(print.id));
  assert(w.owned.has(lot.id));
  assert(validAuthor(b));
  assert.equal(cash(a), cash(b));
  check(b, end + dayMs * 4);
  const report = wealthReport(b, end + dayMs * 4);
  assert.equal(
    periodReport(report, "累计").flow.collections,
    (-valueCents(print.price, sec) -
      valueCents(paid.price, end / 1000) +
      valueCents(sale.price - Math.ceil(sale.price / 20), end / 1000)) /
      100,
  );
});
test("包含冻结资金的整库备份可恢复，错误价格、数量、佣金和重复落槌不能写入", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-wallet-"));
  t.after(() => tmp.remove());
  const a = apply(apply(collect(buy()), list), bid);
  const restored = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, a))[0].bytes.toString(),
  );
  assert.deepEqual(a, restored);
  const b = settleTown(restored, end);
  assert.deepEqual(b, settleTown(a, end));
  for (const patch of [
    (x: Author) => x.town!.wallet!.log[0].units++,
    (x: Author) => x.town!.wallet!.log[0].ink++,
    (x: Author) => (x.town!.wallet!.log.at(-1)!.commission = 50),
    (x: Author) => x.town!.wallet!.log.push(x.town!.wallet!.log.at(-1)!),
    (x: Author) => {
      delete x.town!.wallet;
    },
  ]) {
    const bad = structuredClone(b);
    patch(bad);
    assert(!validAuthor(bad));
    assert.throws(() => packLibrary(tmp.path, bad));
  }
});
test("落槌写盘失败原钱包保持冻结，重试只结算一次，另一账号不受影响", (t) => {
  let saved = apply(buy(), bid),
    fail = true;
  const other = authorStore(
    () => fresh(),
    () => assert.fail(),
  );
  const st = authorStore(
    () => saved,
    (a) => {
      if (fail) throw Error();
      saved = a;
    },
  );
  t.mock.method(Date, "now", () => end);
  assert(st.view({ kind: "settle" }).error);
  assert.equal(purse(saved).bid?.amount, 120);
  fail = false;
  assert(!st.view({ kind: "settle" }).error);
  assert.equal(purse(saved).bid, undefined);
  assert.equal(st.view({ kind: "settle" }).data, saved);
  assert.equal(purse(other.view().data!).units, 0);
});
test("BTC 现货和永续互不占用，欠款时允许卖出，剩余现货不能绕过破产清算", () => {
  const spike = 1811408278;
  let a = apply(fresh(), { type: "buy", sec: spike, units: 100 }, spike * 1000);
  a = updateTown(
    a,
    {
      kind: "town",
      op: "contract",
      request: {
        type: "open",
        margin: 100,
        company: "BTC",
        leverage: 200,
        direction: "long",
      },
      tick: spike,
      revision: revision(a.town),
    },
    spike * 1000,
  );
  const b = settleTown(a, (spike + 1) * 1000);
  assert(b.town!.contracts!.debt > 0);
  assert.equal(purse(b).units, 100);
  assert.throws(
    () =>
      apply(b, { type: "buy", sec: spike + 1, units: 1 }, (spike + 1) * 1000),
    /欠款/,
  );
  assert.throws(
    () =>
      updateTown(
        b,
        {
          kind: "town",
          op: "contract",
          tick: clock((spike + 1) * 1000).tick,
          revision: revision(b.town),
          request: { type: "bankrupt", amount: 0 },
        },
        (spike + 1) * 1000,
      ),
    /现货/,
  );
  const c = apply(
    b,
    { type: "sell", sec: spike + 1, units: 100 },
    (spike + 1) * 1000,
  );
  assert.equal(purse(c).units, 0);
  assert(validAuthor(c));
});

test("BTC 现货成就按历史净收益补发一次，买入和持仓不算盈利，卖币不触发股票成就", () => {
  const held = buy(200);
  assert.equal(economyFacts(held.town).btcWins, 0);
  const loss = apply(held, { type: "sell", sec, units: 200 });
  assert.equal(economyFacts(loss.town).btcWins, 0);
  const soldAt = Array.from(
    { length: 365 },
    (_, i) => sec + 86400 * (i + 1),
  ).find((s) => spotBill(200, false, s).net + spotBill(200, true, sec).net > 0);
  assert(soldAt);
  const old = apply(
    held,
    { type: "sell", sec: soldAt, units: 200 },
    soldAt * 1000,
  );
  const granted = grantAchievements(
    old,
    emptyShelfFacts,
    "2027-6-1",
    "economy",
  );
  assert.equal(cash(granted) - cash(old), 20);
  assert(earned(granted).has("economyBtcBuy"));
  assert(earned(granted).has("economyBtcWin"));
  assert(!earned(granted).has("economySale"));
  assert.equal(
    grantAchievements(granted, emptyShelfFacts, "2027-6-2", "economy"),
    granted,
  );
  assert(
    validAuthor(
      updateAuthor(granted, { kind: "title", value: "economyBtcWin" }),
    ),
  );
});
test("BTC 夜市成就按不同窗景累计，竞价、落败和展示均不会提前领奖", () => {
  const a = buy(500);
  const first = collect(a),
    displayed = apply(first, { type: "display", item: print.id });
  assert.equal(economyFacts(displayed.town).btcPrints, 1);
  const all = nightOffers(day).reduce(
    (b, offer) => apply(b, { type: "shop", item: offer.id, day }),
    a,
  );
  assert.equal(economyFacts(all.town).btcPrints, 3);
  assert(earned(grantAchievements(all)).has("economyBtcPrints"));
  const pending = apply(a, bid);
  assert.equal(economyFacts(pending.town).btcLots, 0);
  assert.equal(economyFacts(settleTown(pending, end).town).btcLots, 1);
  const lost = settleTown(
    apply(a, { ...bid, amount: opening(lot) }, round * roundMs),
    end,
  );
  assert.equal(economyFacts(lost.town).btcLots, 0);
});
test("BTC 成交即时解锁，写入失败后重试不会重复奖励，切换账号互不影响", (t) => {
  t.mock.method(Date, "now", () => at);
  let saved = fresh(),
    fail = true;
  const store = authorStore(
    () => saved,
    (a) => {
      if (fail) throw Error();
      saved = a;
    },
  );
  const order = cmd(saved, { type: "buy", units: 200, sec });
  assert(store.view(order).error);
  assert(!earned(saved).has("economyBtcBuy"));
  fail = false;
  assert.deepEqual(store.view(order).unlocked, ["economyBtcBuy"]);
  const after = cash(saved);
  assert(store.view(order).error);
  assert.equal(cash(saved), after);
  assert(!earned(fresh()).has("economyBtcBuy"));
  assert(!store.view(cmd(saved, { type: "buy", units: 2, sec })).unlocked);
});
