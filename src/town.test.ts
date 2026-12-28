import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  dayMs,
  tickMs,
  eventMs,
  quote,
  legacyQuote,
  news,
  firms,
  dailyOffers,
} from "./world";
import { owned, goods, portfolio, receipt, revision, type Side } from "./town";
import {
  validAuthor,
  updateTown,
  updateAuthor,
  creditWriting,
  newAuthor,
  balance,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const now = Date.UTC(2026, 11, 24, 15),
  { tick, day } = clock(now);
function funded() {
  return creditWriting(newAuthor(), [
    { date: "2025-1-1", words: 400000, ms: 0 },
  ]);
}
function transact(
  a: Author,
  side: Side,
  units: number,
  t = now,
  company = "MT",
) {
  return updateTown(
    a,
    {
      kind: "town",
      op: "trade",
      company,
      side,
      units,
      revision: revision(a.town),
      tick: clock(t).tick,
    },
    t,
  );
}
function buy(a: Author, id: string, d = day) {
  return updateTown(
    a,
    { kind: "town", op: "shop", id, day: d, revision: revision(a.town) },
    d * dayMs + 1,
  );
}
test("公共世界按 UTC 时间片生成，固定样本、跨时区、回拨和跨日", () => {
  assert.deepEqual(clock(Date.parse("2026-12-24T07:00:00-08:00")), clock(now));
  assert.deepEqual(
    firms.map((f) => legacyQuote(f, tick)),
    [1848, 3443, 4409, 2813, 3644, 9349, 10441, 1350],
  );
  assert.equal(clock(now - 1).tick, tick - 1);
  assert.equal(clock(day * dayMs - 1).day, day - 1);
  assert.equal(clock(10 * eventMs - 1).period, 9);
  assert.deepEqual(dailyOffers(day), [
    { id: "smoke", rate: 6 },
    { id: "coral", rate: 7 },
    { id: "swift", rate: 8 },
  ]);
  assert.equal(news(clock(now).period).firm.id, "QY");
  for (let i = 0; i < 365; i++) {
    const offers = goods(day + i);
    assert.equal(new Set(offers.map((o) => o.id)).size, 3);
    assert(offers.every((o) => o.price < o.cost && o.price > 0));
  }
});
test("独立账号、时钟回拨与大额交易不会影响任意时点行情", () => {
  const old = funded(),
    a = transact(old, "buy", 320),
    b = transact(old, "buy", 1);
  assert.equal(a.town?.orders[0].price, b.town?.orders[0].price);
  const sold = transact(a, "sell", 320, now - dayMs);
  assert(validAuthor(sold));
  assert.equal(quote(firms[0], tick), b.town?.orders[0].price);
  assert.equal(balance(b).xp, balance(old).xp);
  assert.equal(old.town, undefined);
});
test("现货手续费、分批买卖成本、清仓后的已实现收益和现金一致", () => {
  const old = funded();
  let a = transact(transact(old, "buy", 15), "buy", 4, now + dayMs);
  assert.equal(receipt(firms[0], tick, 1, "buy").fee, 1);
  assert.equal(receipt(firms[0], tick, 100, "buy").fee, 4);
  a = transact(a, "sell", 10, now + dayMs * 2);
  assert.equal(portfolio(a.town!.orders).holdings.get("MT")?.units, 9);
  a = transact(a, "sell", 9, now + dayMs * 4);
  const p = portfolio(a.town!.orders),
    h = p.holdings.get("MT")!;
  assert.equal(h.cost, 0);
  assert.equal(h.units, 0);
  assert.equal(h.profit, balance(a).ink - balance(old).ink);
  assert.equal(p.sold - p.bought - p.fees, h.profit);
  assert(validAuthor(a));
});
test("余额不足、超卖、非法股数、伪造公司、过期价格和重放均拒绝", () => {
  const a = funded();
  for (const units of [-1, 0, NaN, 1.5, 10000])
    assert.throws(() => transact(a, "buy", units));
  assert.throws(() => transact(a, "buy", 1, now, "XXX"));
  assert.throws(() => transact(newAuthor(), "buy", 1));
  assert.throws(() => transact(a, "sell", 1));
  const order = {
    kind: "town",
    op: "trade",
    company: "GG",
    tick,
    side: "buy",
    units: 1,
    revision: 0,
  } as const;
  assert.throws(() => updateTown(a, order, now + tickMs));
  const b = updateTown(a, order, now);
  assert.throws(() => updateTown(b, order, now));
  assert.throws(() => transact(b, "sell", 2, now, "GG"));
  assert.equal(b.town?.orders.length, 1);
});
test("每日特惠仅扣折后价，原装备与家具同步，全部 17 款不能反复购买", () => {
  let a = funded(),
    ink = balance(a).ink;
  for (let d = day; d < day + 100; d++)
    for (const item of goods(d)) {
      if (owned(a, item)) continue;
      const b = buy(a, item.id, d);
      assert(owned(b, item));
      ink -= item.price;
      assert.equal(balance(b).ink, ink);
      assert(validAuthor(b));
      assert.throws(() => buy(b, item.id, d));
      a = b;
    }
  assert.equal(a.town?.deals.length, 17);
  assert.throws(() => buy(newAuthor(), "smoke"));
  assert.throws(() => buy(funded(), "other"));
  assert.throws(() =>
    updateTown(
      funded(),
      { kind: "town", op: "shop", id: "smoke", day, revision: 0 },
      now + dayMs,
    ),
  );
});
test("特惠可用余额刚好够支付时能成交，原价渠道不会再解锁，活动竿不能替换", () => {
  let a = updateAuthor(newAuthor(), { kind: "sign" }, "2025-1-1");
  a = creditWriting(a, [{ date: "2025-1-1", words: 700, ms: 0 }]);
  a = updateAuthor(a, { kind: "sign" }, "2025-1-2");
  assert.equal(balance(a).ink, 54);
  const b = buy(a, "smoke");
  assert.equal(balance(b).ink, 0);
  assert.throws(() =>
    updateAuthor(b, {
      kind: "room",
      op: "finish",
      buy: true,
      id: "smoke",
      revision: 1,
    }),
  );
  const cast = updateAuthor(funded(), {
    kind: "fish",
    op: "cast",
    revision: 0,
  });
  assert.throws(() => buy(cast, "swift"));
  assert.equal(cast.town, undefined);
});
test("完整备份携带持仓与特惠记录，损坏订单、缺少收入或伪造折扣拒绝导入", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-town-"));
  t.after(() => tmp.remove());
  const a = transact(buy(funded(), "swift"), "buy", 2);
  assert(validAuthor(a));
  const bytes = packLibrary(tmp.path, a);
  assert.deepEqual(JSON.parse(unpackLibrary(bytes)[0].bytes.toString()), a);
  const broken = structuredClone(a);
  broken.town!.orders[0].price++;
  assert(!validAuthor(broken));
  assert.throws(() => packLibrary(tmp.path, broken));
  const bad = structuredClone(a);
  bad.town!.deals[0].rebate++;
  assert(!validAuthor(bad));
  assert(!validAuthor({ ...a, town: undefined }));
});
test("交易写盘失败不改变持仓，也不会丢失原余额", () => {
  const old = funded();
  const store = authorStore(
    () => old,
    () => {
      throw Error("full");
    },
  );
  const result = store.view({
    kind: "town",
    op: "trade",
    revision: 0,
    company: "MT",
    side: "buy",
    units: 1,
    tick: clock(Date.now()).tick,
  });
  assert(result.error);
  assert.deepEqual(store.view().data, old);
});
