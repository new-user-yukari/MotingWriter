import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  creditWriting,
  newAuthor,
  updateAuthor,
  updateTown,
  validAuthor,
  settleTown,
  grantAchievements,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { earned, emptyShelfFacts } from "./achievements";
import {
  assets,
  periodReport,
  wealthReport,
  economyFacts,
  reportRanges,
} from "./wealth";
import { portfolio, revision } from "./town";
import { tickMs, clock, quote, firms } from "./world";
import { type ContractRequest } from "./contracts";
import { localDay } from "./counts";
const tick = 1997916,
  at = tick * tickMs;
const funded = (words = 500000) =>
  creditWriting(newAuthor(), [{ date: "2026-12-22", words, ms: 0 }]);
const spot = (a: Author, n: number, time = at) =>
  updateTown(
    a,
    {
      kind: "town",
      op: "trade",
      company: "MT",
      side: n > 0 ? "buy" : "sell",
      units: Math.abs(n),
      tick: clock(time).tick,
      revision: revision(a.town),
    },
    time,
  );
const move = (a: Author, request: ContractRequest, time = at) =>
  updateTown(
    a,
    {
      kind: "town",
      op: "contract",
      request,
      tick: clock(time).tick,
      revision: revision(a.town),
    },
    time,
  );
const open = {
  type: "open",
  company: "XH",
  leverage: 100,
  margin: 240,
  direction: "long",
} as const;
function audit(a: Author, time: number) {
  assert(validAuthor(a));
  const before = structuredClone(a);
  const report = wealthReport(a, time);
  const live = assets(
    balance(a).ink,
    portfolio(a.town?.orders ?? []).holdings,
    a.town,
    clock(time).tick,
  );
  assert.equal(Math.round(live.net * 100), Math.round(report.last.net * 100));
  for (const range of reportRanges) {
    const p = periodReport(report, range),
      f = p.flow;
    const sum =
      f.writing +
      f.sign +
      f.badges +
      f.fishing +
      f.other -
      f.spending +
      f.forgiven +
      p.profit;
    assert.equal(Math.round(sum * 100), Math.round(p.change * 100));
  }
  assert.deepEqual(a, before);
  return report;
}
test("空账本、单日写作与签到独立于投资收益", () => {
  const empty = audit(newAuthor(), at);
  assert.equal(empty.points.length, 1);
  assert.equal(empty.peak, 0);
  const a = updateAuthor(funded(), { kind: "sign" }, localDay(new Date(at)));
  const p = periodReport(audit(a, at), "累计");
  assert.equal(p.flow.sign, 20);
  assert(p.flow.writing > 0);
  assert.equal(p.profit, 0);
  assert.equal(p.count, 0);
  assert.equal(p.best, undefined);
  assert.equal(p.worst, undefined);
});
test("本机跨月和周一切分，夏令时切换保留每个自然日", (t) => {
  const tz = process.env.TZ;
  t.after(() => {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });
  process.env.TZ = "America/Los_Angeles";
  let a = newAuthor();
  for (const date of ["2026-2-28", "2026-3-8", "2026-3-9", "2026-3-10"])
    a = updateAuthor(a, { kind: "sign" }, date);
  const r = audit(a, +new Date(2026, 2, 10, 0, 5));
  assert.equal(r.points.length, 11);
  assert.deepEqual(
    reportRanges.map((k) => periodReport(r, k).flow.sign),
    [50, 70, 90, 110],
  );
  assert.equal(r.points.at(-2)!.day - r.points.at(-3)!.day, 23 * 3600000);
});
test("现货分批卖出沿用平均成本，买卖本金不算收益，持仓按当日最后报价还原", () => {
  const a = spot(spot(funded(), 17), 11, at + tickMs),
    b = spot(a, -9, at + 2 * tickMs);
  const nextDay = at + 96 * tickMs;
  const r = audit(b, nextDay),
    p = periodReport(r, "累计");
  const hold = portfolio(b.town!.orders).holdings.get("MT")!;
  assert.equal(p.count, 1);
  assert.equal(p.realized, hold.profit);
  assert.equal(p.worst?.net, hold.profit);
  const yesterday = r.points.at(-2)!;
  const end = clock(r.last.day - 1).tick;
  assert.equal(
    Math.round(yesterday.floating * 100),
    quote(firms[0], end) * hold.units - hold.cost * 100,
  );
  assert.equal(periodReport(r, "今日").realized, 0);
  const c = spot(b, -19, nextDay);
  const final = periodReport(audit(c, nextDay), "累计");
  assert.equal(final.count, 2);
  assert.equal(final.floating, 0);
  assert.equal(final.profit, balance(c).ink - balance(funded()).ink);
});
test("离线补发股息只按实际到账日计一次，未收取的零头不计入", () => {
  const time = at + 7 * 96 * 12 * tickMs;
  const a = settleTown(spot(funded(), 250), time);
  const report = audit(a, time);
  const paid = a.town!.dividends!.credited;
  assert(paid > 0);
  assert.equal(periodReport(report, "今日").realized, paid);
  assert.equal(periodReport(report, "累计").flow.dividends, paid);
  assert.equal(periodReport(report, "累计").count, 0);
});
test("合约双边费用只算一次，强平、还款与破产减免分开统计，净值允许负数", () => {
  const a = move(funded(10000), open);
  assert.equal(periodReport(audit(a, at), "累计").floating, -48);
  const time = at + tickMs,
    b = settleTown(a, time),
    report = audit(b, time);
  const p = periodReport(report, "累计");
  assert.equal(p.forced, 1);
  assert.equal(p.realized, p.worst!.net);
  assert.equal(p.floating, 0);
  assert(report.last.net < 0);
  assert(p.drawdown > 100);
  const c = move(b, { type: "repay", amount: 10 }, time);
  assert.equal(audit(c, time).last.net, report.last.net);
  const d = move(c, { type: "bankrupt", amount: balance(c).ink }, time);
  const done = audit(d, time);
  assert.equal(done.peakDebt, b.town!.contracts!.debt);
  assert.equal(done.bankruptcies, 1);
  assert.equal(done.last.net, 0);
  assert.equal(done.forgiven, -report.last.net);
  assert.equal(periodReport(done, "累计").profit, p.profit);
});
test("现货与合约共用交易胜率，持平与分红均不会虚增盈利次数", () => {
  let a = move(spot(funded(), 12), {
    ...open,
    direction: "short",
    leverage: 20,
  });
  const time = at + tickMs;
  a = move(settleTown(a, time), { type: "close", company: "XH" }, time);
  a = spot(a, -12, time);
  const period = periodReport(audit(a, time), "累计");
  assert.equal(period.wins, 1);
  assert.equal(period.count, 2);
  assert.equal(period.best?.kind, "short");
  assert.equal(period.worst?.kind, "spot");
  assert.equal(period.profit, period.best!.net + period.worst!.net);
});
test("时间回拨保留成交顺序和余额，极端时间跳跃限制曲线规模", () => {
  const a = spot(spot(funded(), 7), -3, at - 96 * tickMs);
  assert(audit(a, at - 96 * tickMs).rolledBack);
  const old = creditWriting(newAuthor(), [
    { date: "1900-1-1", words: 1000, ms: 0 },
  ]);
  const report = audit(old, at);
  assert(report.sparse);
  assert(report.points.length < 3660);
});
test("经济成就按旧订单补发一次，首次卖出即通知，失败时没有提前入账", (t) => {
  const a = grantAchievements(
    spot(funded(), 100),
    emptyShelfFacts,
    "2026-12-22",
  );
  t.mock.method(Date, "now", () => at);
  let saved = a,
    fail = true;
  const store = authorStore(
    () => saved,
    (b) => {
      if (fail) throw Error();
      saved = b;
    },
  );
  const sell = {
    kind: "town",
    op: "trade",
    company: "MT",
    units: 1,
    side: "sell",
    revision: revision(a.town),
    tick,
  } as const;
  assert(store.view(sell).error);
  assert(!earned(saved).has("economySale"));
  fail = false;
  assert(store.view(sell).unlocked?.includes("economySale"));
  assert(earned(saved).has("economySale"));
  const old = spot(a, -1);
  assert.equal(economyFacts(old.town).sales, 1);
  assert(earned(grantAchievements(old)).has("economySale"));
  assert.equal(grantAchievements(saved), saved);
  assert(validAuthor(saved));
});
test("破产扣款不算主动还款，离线平仓奖励在旧请求被拒后仍只发一次", (t) => {
  const a = move(funded(10000), open);
  const time = at + tickMs;
  t.mock.method(Date, "now", () => time);
  let saved = a;
  const store = authorStore(
    () => saved,
    (b) => {
      saved = b;
    },
  );
  const obsolete = {
    kind: "town",
    op: "contract",
    request: { type: "close", company: "XH" },
    tick: tick + 1,
    revision: revision(a.town),
  } as const;
  assert(store.view(obsolete).error);
  assert(earned(saved).has("economyCall"));
  const cash = balance(saved).ink;
  assert(store.view(obsolete).error);
  assert.equal(balance(saved).ink, cash);
  const cleared = move(saved, { type: "bankrupt", amount: cash }, time);
  assert.equal(economyFacts(cleared.town).repaid, 0);
  assert(!earned(grantAchievements(cleared)).has("economyRepay"));
  assert(
    validAuthor(updateAuthor(cleared, { kind: "title", value: "economyCall" })),
  );
});
