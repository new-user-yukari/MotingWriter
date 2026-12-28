import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  dayMs,
  firms,
  quote,
  legacyQuote,
  monday,
  weekOf,
  dividend,
  financials,
  tickMs,
  news,
  effect,
  impactAt,
} from "./world";
import {
  barsFor,
  overview,
  riskStats,
  eventsFor,
  marketIndex,
  marketTime,
  townTime,
  markerGroups,
} from "./market";
import {
  balance,
  newAuthor,
  settleDividends,
  validAuthor,
  updateTown,
  creditWriting,
  type Author,
} from "./author";
import { portfolio, revision, receipt, type Order } from "./town";
import { authorStore } from "./authorStore";
import { localDay } from "./counts";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
const tick = 1997916,
  week = weekOf(tick),
  boundary = monday(week);
const fresh = () =>
  creditWriting(newAuthor(), [{ date: "2026-1-1", words: 500000, ms: 0 }]);
function order(a: Author, time: number, units: number, id = "MT") {
  return updateTown(
    a,
    {
      kind: "town",
      op: "trade",
      revision: revision(a.town),
      company: id,
      units: Math.abs(units),
      side: units > 0 ? "buy" : "sell",
      tick: time,
    },
    time * tickMs,
  );
}
function useZone(zone: string) {
  const original = process.env.TZ;
  process.env.TZ = zone;
  return () => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  };
}
test("凌晨成交与本机账本同日，分时和 K 线仍按公共时间分段", (t) => {
  t.after(useZone("Asia/Shanghai"));
  const at = Date.UTC(2026, 11, 24, 18, 13);
  const { tick, day } = clock(at);
  const a = fresh();
  const bought = updateTown(
    a,
    {
      kind: "town",
      op: "trade",
      revision: revision(a.town),
      company: "MT",
      units: 1,
      side: "buy",
      tick,
    },
    at,
  );
  const trade = bought.town!.orders[0];
  assert.equal(trade.at, at);
  assert.equal(townTime(trade.at, "full"), "2026-12-25 02:13");
  assert.equal(bought.days["2026-12-25"].entries.stockBuy.ink, -trade.gross);
  assert.equal(marketTime(trade.tick), "12-25 02:00");
  assert.equal(
    marketTime(barsFor(firms[0], tick, 7).bars.at(-1)!.from),
    "12-25 00:00",
  );
  assert.equal(townTime((day + 1) * dayMs), "12-25 08:00");
  assert.equal(
    townTime(monday(weekOf(tick) + 1) * tickMs, "weekday"),
    "2026-12-28 08:00（周一）",
  );
  assert.equal(
    townTime(Date.UTC(2026, 11, 31, 16), "full"),
    "2027-01-01 00:00",
  );
});
test("相同结算时刻按当地星期、夏令时和非整点时差显示", (t) => {
  t.after(useZone("America/Los_Angeles"));
  const winter = Date.UTC(2026, 11, 28);
  const summer = Date.UTC(2026, 6, 6);
  const shared = clock(winter);
  assert.equal(townTime(winter, "weekday"), "2026-12-27 16:00（周日）");
  assert.equal(townTime(summer, "weekday"), "2026-07-05 17:00（周日）");
  process.env.TZ = "Asia/Kathmandu";
  assert.equal(marketTime(shared.tick), "12-28 05:45");
  assert.deepEqual(clock(winter), shared);
  process.env.TZ = "UTC";
  assert.equal(townTime(winter, "weekday"), "2026-12-28 00:00（周一）");
  assert.equal(monday(weekOf(shared.tick)) * tickMs, winter);
});
test("分时与 K 线覆盖所有报价，首尾不越界，开高低收对应实际区间", () => {
  for (const days of [1, 7, 30])
    for (const t of [tick, tick + 1, tick + 93]) {
      const s = barsFor(firms[7], t, days);
      assert.equal(s.values.length, 96 * days + 1);
      assert.equal(s.bars[0].from, s.first);
      assert.equal(s.bars.at(-1)!.to, t);
      let k = 0;
      for (const b of s.bars) {
        const data = s.values.slice(b.from - s.first, b.to - s.first + 1);
        k += data.length;
        assert.deepEqual(
          [b.open, b.high, b.low, b.close],
          [data[0], Math.max(...data), Math.min(...data), data.at(-1)],
        );
      }
      assert.equal(k, s.values.length);
      for (const [j, n] of [5, 10, 20].entries())
        assert.equal(
          s.bars.at(-1)!.averages[j],
          s.bars.slice(-n).reduce((sum, b) => sum + b.close, 0) / n,
        );
    }
});
test("第一根均线也用历史收盘价预热，不读取未来报价", () => {
  const series = barsFor(firms[0], tick, 1),
    b = series.bars[0];
  let sum = b.close;
  for (let i = 0; i < 19; i++)
    sum += quote(firms[0], Math.floor(b.from / 4) * 4 - 1 - 4 * i);
  assert.equal(b.averages[2], sum / 20);
  assert.equal(series.bars.at(-1)?.close, quote(firms[0], tick));
});
test("波动率、回撤和价格分位处理持平、回升及重复价格", () => {
  assert.deepEqual(riskStats([10, 10, 10]), {
    drawdown: 0,
    volatility: 0,
    percentile: 50,
  });
  const m = riskStats([100, 200, 100, 150]);
  assert.equal(m.drawdown, 50);
  assert.equal(m.percentile, 62.5);
  assert(m.volatility > 0);
});
test("综合指数按基础价等权归一，涨跌榜顺序、平盘和总数一致", () => {
  const m = overview(tick);
  assert.equal(m.values.length, 97);
  assert.equal(m.index, marketIndex(tick));
  assert.equal(
    m.index,
    Math.round(m.ranked.reduce((n, x) => n + x.price / x.firm.base, 0) * 125) /
      100,
  );
  assert.equal(m.up.length + m.flat.length + m.down.length, 8);
  assert(
    m.up.every(
      (r, i) => r.change > 0 && (!i || r.change <= m.up[i - 1].change),
    ),
  );
  assert(
    m.down.every(
      (r, i) => r.change < 0 && (!i || r.change >= m.down[i - 1].change),
    ),
  );
});
test("新闻直接影响在 24 小时内衰减，可以叠加，未结束的事件不泄露结果", () => {
  const p = Math.floor(tick / 24),
    e = news(p),
    start = p * 24;
  assert.equal(effect(p, start - 1), 0);
  assert.equal(effect(p, start), e.impact);
  assert.equal(effect(p, start + 48), Math.round(e.impact / 2));
  assert.equal(effect(p, start + 96), 0);
  const current = eventsFor(e.firm, start - 96, start + 1);
  assert.equal(current[0].change, undefined);
  assert.equal(
    current.reduce((n, r) => n + r.remaining, 0),
    impactAt(e.firm, start + 1),
  );
  assert.equal(
    eventsFor(e.firm, start, start + 96).find((r) => r.period === p)!.change,
    (quote(e.firm, start + 95) / quote(e.firm, start - 1) - 1) * 100,
  );
});
test("企业专属数据、行业景气和利润进入报价，分红由上一周经营决定", () => {
  for (const f of firms) {
    const day = Math.floor(tick / 96),
      r = financials(f, day);
    assert(r.revenue > 0 && r.debt > 0 && r.debt < 10000);
    assert.equal(r.metrics.length, f.id === "GG" ? 3 : 2);
    assert.equal(r.reference, Math.round((f.base * (10000 + r.impact)) / 100));
    const n = news(Math.floor(tick / 24));
    const approximate =
      legacyQuote(f, tick) +
      (f.base *
        (r.impact + impactAt(f, tick) - (n.firm.id === f.id ? n.impact : 0))) /
        100;
    assert(Math.abs(quote(f, tick) - approximate) <= 1);
    assert(dividend(f, week) >= 0);
    assert.notEqual(r.revenue, financials(f, day - 1).revenue);
  }
});
test("旧版交易按原价校验，新旧订单能混合持有、部分卖出及备份恢复", (t) => {
  const a = fresh(),
    at = tick * tickMs,
    old = { ...receipt(firms[0], tick, 35, "buy", 1), at };
  assert.equal(old.price, 1848);
  a.town = { orders: [old], deals: [] };
  a.days[localDay(new Date(at))] = {
    words: 0,
    ms: 0,
    entries: {
      stockBuy: { ink: -old.gross, xp: 0, label: "买入" },
      stockFee: { ink: -old.fee, xp: 0, label: "手续费" },
    },
  };
  assert(validAuthor(a));
  const next = settleDividends(
    order(a, tick + 2, -5),
    monday(week + 3) * tickMs,
  );
  assert(validAuthor(next));
  assert.equal(next.town!.orders[1].rules, 2);
  assert.equal(portfolio(next.town!.orders).holdings.get("MT")!.units, 30);
  const dir = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-money-"));
  t.after(() => dir.remove());
  const saved = JSON.parse(
    unpackLibrary(packLibrary(dir.path, next))[0].bytes.toString(),
  );
  assert.deepEqual(saved, next);
  assert.equal(settleDividends(saved, monday(week + 3) * tickMs), saved);
  const bad = structuredClone(next);
  bad.town!.orders[0].rules = 2;
  assert(!validAuthor(bad));
});
test("每周一 UTC 00:00 按此前持股数结算，当刻新买入只参加下一期", () => {
  assert.equal(new Date(boundary * tickMs).getUTCDay(), 1);
  assert.equal(weekOf(boundary - 1), week - 1);
  assert.equal(weekOf(boundary), week);
  let a = order(order(fresh(), boundary - 2, 30), boundary - 1, -10);
  a = order(a, boundary, 6);
  a = order(a, boundary, -20);
  const b = settleDividends(a, (boundary + 672) * tickMs);
  assert.deepEqual(
    b.town!.dividends!.lines.map((r) => r.units),
    [20, 6],
  );
  assert(validAuthor(b));
  const sold = order(order(fresh(), boundary - 8, 4), boundary - 1, -4);
  assert.deepEqual(
    settleDividends(sold, boundary * tickMs).town!.dividends!.lines,
    [],
  );
});
test("离线多周与逐周结算等价，跨企业余量累计，回拨不重复入账", () => {
  // Keep the original 80-week sample entirely before the first listings rotate.
  const boundary = monday(week - 82);
  const a = order(order(fresh(), boundary - 2, 1), boundary - 1, 2, "GG");
  let weekly = a;
  for (let i = 0; i < 80; i++)
    weekly = settleDividends(weekly, (boundary + i * 672) * tickMs);
  const late = settleDividends(a, (boundary + 79 * 672) * tickMs);
  assert.deepEqual(weekly.town, late.town);
  assert.deepEqual(balance(late), balance(weekly));
  assert(validAuthor(weekly) && validAuthor(late));
  const d = late.town!.dividends!;
  assert.equal(d.lines.length, 160);
  assert.equal(
    d.lines.reduce((s, r) => s + r.units * r.perShare, 0),
    100 * d.credited + d.remainder,
  );
  assert.equal(balance(late).xp, balance(a).xp);
  assert.equal(balance(late).ink - balance(a).ink, d.credited);
  assert.equal(settleDividends(late, boundary * tickMs), late);
  const rewound = order(late, boundary - 1, -1);
  const next = settleDividends(rewound, (boundary + 80 * 672) * tickMs);
  assert(validAuthor(next));
  assert.equal(next.town!.dividends!.lines.length, 161);
});
test("分红余量、股数、重复支付、账目损坏会被拒绝", () => {
  const b = settleDividends(
    order(fresh(), boundary - 1, 200),
    boundary * tickMs,
  );
  const copy = () => structuredClone(b);
  const bad = copy();
  bad.town!.dividends!.lines[0].units = 201;
  assert(!validAuthor(bad));
  const dup = copy();
  dup.town!.dividends!.lines.push(dup.town!.dividends!.lines[0]);
  assert(!validAuthor(dup));
  const cents = copy();
  cents.town!.dividends!.remainder++;
  assert(!validAuthor(cents));
  const missing = copy();
  delete missing.town!.dividends;
  assert(!validAuthor(missing));
});
test("保存失败不会先发放分红，恢复写入后只结算一次", () => {
  const t = Math.floor(Date.now() / tickMs),
    purchase = monday(weekOf(t)) - 1;
  let a = order(fresh(), purchase, 200),
    fails = true;
  const before = structuredClone(a);
  const store = authorStore(
    () => a,
    (n) => {
      if (fails) throw Error();
      a = n;
    },
  );
  assert(store.view({ kind: "settle" }).error);
  assert.deepEqual(a, before);
  fails = false;
  assert(!store.view({ kind: "settle" }).error);
  assert(validAuthor(a));
  const saved = structuredClone(a);
  store.view({ kind: "settle" });
  assert.deepEqual(a, saved);
});
test("买卖标记按图表周期合并，排除其他企业和区间外订单", () => {
  let a = order(fresh(), tick, 2);
  a = order(a, tick + 1, -1);
  a = order(a, tick + 2, 1, "QY");
  const list = a.town!.orders;
  assert.equal(
    markerGroups(list, firms[0], tick - 96, tick + 1, 4).get(24)?.length,
    2,
  );
  assert.equal(markerGroups(list, firms[0], tick, tick, 1).get(0)?.length, 1);
  assert.equal(markerGroups(list, firms[0], tick + 2, tick + 50, 1).size, 0);
});
