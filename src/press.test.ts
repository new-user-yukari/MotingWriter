import {
  offer,
  awardBoost,
  ceremony,
  entryFee,
  premiere,
  rightsTotals,
  shareRate,
  type RightsRequest,
} from "./pressRights";
import {
  applicants,
  charges,
  crewAt,
  officeTotals,
  totalBill,
  staffPoints,
  validOffice,
  type TeamRequest,
} from "./pressOffice";
import { settlePress } from "./press";
import { chartRows, ranked, units } from "./pressCharts";
import {
  readerMarket,
  marketSlot,
  marketInterval,
  competition,
  feedback,
  readerDemand,
  reviewPeriod,
  ratingOf,
  reputation,
  houses,
} from "./readerMarket";
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  newAuthor,
  creditWriting,
  updateAuthor,
  balance,
  updateTown,
  settleTown,
  validAuthor,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import {
  dailyIds,
  manuscript,
  postingDay,
  rightsId,
  termsFor,
} from "./manuscripts";
import {
  sales,
  startingPlan,
  periods,
  nextSale,
  production,
  printing,
  pendingRights,
  pressMove,
  type Plan,
  type PressRequest,
} from "./press";
import {
  walletState,
  free,
  lotFor,
  hammer,
  roundOf,
  type WalletRequest,
} from "./wallet";
import { revision, type TownAction } from "./town";
import { dayMs, clock } from "./worldV2";
import { periodReport, wealthReport, assets } from "./wealth";
import { packLibrary, unpackLibrary } from "./libraryBackup";
const at = Date.UTC(2027, 5, 1, 4),
  day = postingDay(at),
  round = roundOf(at),
  end = hammer(round),
  hour = 3600000;
const ids = dailyIds(day),
  id = ids[0],
  right = rightsId(round);
const funds = () =>
  creditWriting(newAuthor(), [{ date: "2027-5-30", words: 200000, ms: 0 }]);
const cmd = (a: Author, request: PressRequest): TownAction => ({
  kind: "town",
  op: "press",
  revision: revision(a.town),
  request,
});
const apply = (a: Author, r: PressRequest, now = at) =>
  updateTown(a, cmd(a, r), now);
const wallet = (a: Author, request: WalletRequest) =>
  updateTown(
    a,
    { kind: "town", op: "wallet", revision: revision(a.town), request },
    at,
  );
const found = (a = funds()) => apply(a, { type: "found", name: "云雀社" });
const sign = (a = found(), key = id, term = 0) =>
  apply(a, { type: "sign", id: key, term });
const publish = (a = sign(), key = id, plan: Plan = startingPlan, now = at) =>
  apply(a, { type: "publish", id: key, plan }, now);
const first = (a: Author) => a.town!.press!.books[0];
const report = (a: Author) => sales(first(a));
const cash = (a: Author) => balance(a).ink;
const move = { type: "reprint", id, copies: 50 } as const;
const bid = { type: "bid", round, item: right, amount: 120 } as const;
const buy = () => wallet(funds(), { type: "buy", units: 150, sec: at / 1000 });
const purse = (a: Author) => walletState(a.town?.wallet);

test("投稿随公共日更换，作者、简介、报价稳定，每天均有签到可负担的发行方案", () => {
  for (let i = 0; i < 365; i++) {
    const daily = dailyIds(day + i).map(manuscript);
    assert.deepEqual(daily, dailyIds(day + i).map(manuscript));
    assert.equal(new Set(daily.map((m) => m.author.name)).size, 3);
    assert.equal(new Set(daily.map((m) => m.genre)).size, 3);
    assert.equal(new Set(daily.map((m) => m.title)).size, 3);
    const m = daily[0];
    assert(production(m, startingPlan).total + termsFor(m)[0].advance <= 20);
  }
  const a = updateAuthor(newAuthor(), { kind: "sign" }, "2027-6-1"),
    b = publish(sign(found(a)));
  assert(validAuthor(b));
  assert(cash(b) >= 0);
  assert.equal(cash(b) + report(b).costs, cash(a));
  assert.equal(nextSale(b.town!.press), at + hour / 4);
});
test("同一账号只创办一次，过期、重复签约、伪造合同及资金不足不扣款", () => {
  const base = funds(),
    a = found(base),
    b = sign(a),
    before = structuredClone(b);
  assert.equal(cash(a), cash(base));
  assert.throws(() => found(a));
  for (const name of ["", "  ", "a\nb", "长".repeat(21)])
    assert.throws(() => apply(base, { type: "found", name }));
  assert.throws(() => sign(a, dailyIds(day - 1)[0]));
  assert.throws(() => sign(b));
  assert.throws(() => sign(a, right));
  assert.throws(() => sign(a, id, 3));
  assert.throws(() => sign(found(newAuthor())), /不足/);
  assert.throws(
    () => updateTown(b, cmd(a, { type: "sign", id: ids[1], term: 1 }), at),
    /更新/,
  );
  assert.throws(
    () =>
      pressMove(
        a.town?.press,
        purse(a),
        { type: "sign", id, term: 1 },
        at,
        100,
        1,
      ),
    /欠款/,
  );
  assert.deepEqual(before, b);
  assert(validAuthor(b));
});
test("制作费按项目计价，不能跳过签约或重复发行，定价、印量、时间与预算均由主进程验证", () => {
  const a = sign(),
    before = structuredClone(a);
  assert.throws(() => publish(found()));
  assert.throws(() => publish(a, right));
  assert.throws(() => publish(publish(a)));
  for (const changes of [
    { editing: -1 },
    { cover: 3 },
    { promo: 1 },
    { copies: 1e9 },
    { digital: 12 },
    { paper: 5 },
    { paper: 24.1 },
    { delay: 2 },
    { digital: NaN },
  ])
    assert.throws(() => publish(a, id, { ...startingPlan, ...changes }));
  assert.deepEqual(before, a);
  const p = {
    ...startingPlan,
    editing: 2,
    cover: 1,
    promo: 40,
    copies: 50,
    delay: 6,
  };
  const b = publish(a, id, p);
  assert.equal(cash(a) - cash(b), 40 + 12 + 40 + printing(manuscript(id), 50));
  assert.equal(settleTown(b, at + 6 * hour), b);
  assert.equal(nextSale(b.town!.press), at + 6.25 * hour);
  assert(validAuthor(b));
});
test("逐期和离线补结收入一致，跨年、回拨、重复进入不能重发，版税按累计销售额计", () => {
  for (const term of [0, 1, 2]) {
    const a = publish(sign(found(), ids[2], term), ids[2]);
    let step = a;
    for (let i = 0; i < periods; i++) {
      const next = nextSale(step.town!.press);
      assert.equal(settleTown(step, next - 1), step);
      step = settleTown(step, next);
      assert.equal(first(step).edition!.through, i + 1);
      assert(validAuthor(step));
      assert.equal(settleTown(step, next), step);
      assert.equal(settleTown(step, at - 10 * dayMs), step);
    }
    const offline = settleTown(a, Date.UTC(2200, 1, 1)),
      totals = report(offline);
    assert.deepEqual(report(step), totals);
    assert.equal(cash(step), cash(offline));
    assert.equal(
      totals.income,
      Math.floor(
        ((totals.paper * 12 + totals.digital * 5) *
          (100 - termsFor(manuscript(ids[2]))[term].royalty)) /
          1000,
      ),
    );
    assert.equal(cash(step) - cash(a), totals.income);
    assert.equal(nextSale(step.town!.press), Infinity);
    assert(validAuthor(offline));
    assert.throws(() => apply(step, { ...move, id: ids[2] }, at + 7 * dayMs));
  }
});
test("0.15.0 缺货错过的订单不会因加印追回，电子版不占库存，加印成本只计一次", () => {
  const k = ids[2],
    a = publish(sign(found(), k), k),
    at2 = at + 3 * dayMs;
  delete first(a).edition!.rules;
  const run = { ...move, id: k };
  assert.throws(() => apply(a, run));
  const b = settleTown(a, at2),
    s = report(b);
  assert(s.missed > 0);
  assert.equal(s.stock, 0);
  const c = apply(b, run, at2),
    after = report(c);
  assert.equal(after.stock, 50);
  assert.deepEqual(after.history, s.history);
  assert.equal(after.income, s.income);
  assert.equal(cash(b) - cash(c), after.reprint);
  assert.throws(() => apply(c, run, at));
  const d = settleTown(c, at + 7 * dayMs),
    e = settleTown(b, at + 7 * dayMs);
  assert.equal(report(e).digital, report(d).digital);
  assert(report(d).paper > s.paper);
  assert(report(d).paper <= 70);
  assert(report(d).missed >= s.missed);
  assert(validAuthor(d));
  const net = periodReport(wealthReport(d, at + 7 * dayMs), "累计");
  assert.equal(net.flow.press, report(d).profit);
  assert.equal(net.profit, 0);
  assert.equal(net.change, cash(d));
});
test("手稿和窗景共用出价冻结，落槌后仅记一份独家版权，成本从 BTC 转入出版收支", () => {
  const a = wallet(buy(), bid);
  assert.equal(free(purse(a)), 30);
  assert.equal(purse(a).rights.size, 0);
  assert.throws(() =>
    wallet(a, { ...bid, item: lotFor(round).id, amount: 130 }),
  );
  assert.throws(() => wallet(buy(), { ...bid, item: rightsId(round + 1) }));
  const won = settleTown(a, end),
    s = purse(won),
    asset = s.rights.get(right)!;
  assert.equal(s.owned.size, 0);
  assert.equal(s.units + asset.units, 150);
  assert.equal(free(s), s.units);
  assert.equal(pendingRights(undefined, s).length, 1);
  assert.equal(settleTown(won, end), won);
  assert.throws(() => wallet(won, { type: "display", item: right }));
  assert.throws(() =>
    wallet(won, { type: "list", round, item: right, amount: 1 }),
  );
  const press = found(won);
  assert.throws(() => publish(press, right));
  const b = publish(press, right, startingPlan, end);
  assert.equal(report(b).advance, 0);
  assert.equal(pendingRights(b.town?.press, s).length, 0);
  assert.equal(purse(b).units, s.units);
  assert.throws(() => publish(b, right, startingPlan, end));
  const time = end + 7 * dayMs,
    c = settleTown(b, time),
    r = wealthReport(c, time),
    f = periodReport(r, "累计").flow;
  assert.equal(report(c).royalty, 0);
  assert.equal(f.collections, 0);
  assert.equal(Math.round(f.press * 100), report(c).profit * 100 - asset.cents);
  assert.equal(
    r.last.net,
    assets(cash(c), new Map(), c.town, clock(time).tick, time / 1000).net,
  );
  assert(validAuthor(c));
  const corrupt = structuredClone(c);
  corrupt.town!.wallet = buy().town!.wallet;
  assert(!validAuthor(corrupt));
});
test("旧版存档仍可读取，全库备份重放印次与收益，损坏的稿件和流水被拒绝", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-press-"));
  t.after(() => tmp.remove());
  const old = buy();
  assert(validAuthor(old));
  assert(!old.town?.press);
  const a = settleTown(
    apply(settleTown(publish(), at + hour), move, at + hour),
    at + dayMs,
  );
  const restored = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, a))[0].bytes.toString(),
  );
  assert.deepEqual(a, restored);
  assert.deepEqual(
    settleTown(restored, at + 7 * dayMs),
    settleTown(a, at + 7 * dayMs),
  );
  const cases: ((x: Author) => void)[] = [
    (x) => x.town!.press!.books.push(first(x)),
    (x) => (first(x).term = 5),
    (x) => (first(x).edition!.through = 100),
    (x) => (first(x).edition!.plan.copies = 100),
    (x) => (first(x).edition!.reprints[0].at = at),
    (x) => (first(x).id = right),
    (x) =>
      Object.values(x.days).find((d) => d.entries.pressPrint)!.entries
        .pressPrint.ink--,
    (x) => delete x.town!.press,
  ];
  for (const change of cases) {
    const b = structuredClone(a);
    change(b);
    assert(!validAuthor(b));
    assert.throws(() => packLibrary(tmp.path, b));
  }
});
test("写盘失败可重试，过期操作被拒时已到期销售先入账，账号互不影响", (t) => {
  let saved = publish(),
    fail = true;
  const request = cmd(saved, move),
    store = authorStore(
      () => saved,
      (a) => {
        if (fail) throw Error();
        saved = a;
      },
    );
  const other = authorStore(
    () => newAuthor(),
    () => assert.fail(),
  );
  t.mock.method(Date, "now", () => at + hour);
  assert(store.view(request).error);
  assert.equal(first(saved).edition!.through, 0);
  fail = false;
  assert.match(store.view(request).error!, /更新/);
  assert.equal(first(saved).edition!.through, 1);
  const before = saved;
  assert.equal(store.view({ kind: "settle" }).data, before);
  assert(!other.view().data!.town);
  assert(!store.view(cmd(saved, move)).error);
  assert(validAuthor(saved));
  assert.equal(first(saved).edition!.reprints.length, 1);
});
test("0.15.0 固定样本逐期对账，旧版排期和已发行书继续原规则，新发行书独立使用规则 2", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-readers-"));
  t.after(() => tmp.remove());
  const old = publish(sign(found(), ids[2], 1), ids[2]);
  delete first(old).edition!.rules;
  const early = settleTown(old, at + dayMs);
  const stats = (x: Author) => {
    const r = report(x);
    return [r.paper, r.digital, r.missed, r.income, r.profit];
  };
  assert.deepEqual(stats(early), [20, 38, 31, 36, -41]);
  const restored = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, early))[0].bytes.toString(),
  );
  assert(validAuthor(restored));
  const signed = apply(
    restored,
    { type: "sign", id: dailyIds(day + 1)[0], term: 0 },
    at + dayMs,
  );
  const mixed = publish(signed, dailyIds(day + 1)[0], startingPlan, at + dayMs);
  assert.equal(mixed.town!.press!.books[1].edition!.rules, 2);
  const end = settleTown(mixed, at + 8 * dayMs);
  assert.deepEqual(stats(end), [20, 102, 119, 64, -13]);
  assert(!report(end).reviews);
  assert(validAuthor(end));
  const invalid = structuredClone(end);
  Object.assign(first(invalid).edition!, { rules: 3 });
  assert(!validAuthor(invalid));
  const scheduled = publish(
    sign(found(), ids[2], 1),
    ids[2],
    { ...startingPlan, delay: 24 },
    at,
  );
  delete first(scheduled).edition!.rules;
  assert(!report(settleTown(scheduled, at + 8 * dayMs)).reviews);
});
test("市场每 6 小时换期，读者、热度和同行可重放，同行不和自己的同一本书竞争", () => {
  const slot = marketSlot(at),
    snapshot = structuredClone(readerMarket(slot));
  assert.equal(marketSlot((slot + 1) * marketInterval - 1), slot);
  assert.equal(marketSlot((slot + 1) * marketInterval), slot + 1);
  assert.equal(snapshot.length, 6);
  assert.equal(
    new Set(snapshot.flatMap((m) => m.rivals.map((r) => r.house))).size,
    houses.length,
  );
  for (const m of snapshot) {
    assert.equal(m.readers.length, 4);
    assert(m.heat >= 48 && m.heat <= 160);
    assert(m.paper > 0 && m.paper < 100);
    for (const r of m.rivals) {
      assert.equal(r.genre, m.genre);
      assert(r.at <= at && r.at > at - 7 * dayMs);
      assert(competition(m, r.id) <= m.pressure);
    }
  }
  assert.notDeepEqual(
    readerMarket(slot + 4).map((m) => m.heat),
    snapshot.map((m) => m.heat),
  );
  for (let i = 1; i <= 220; i++) readerMarket(slot + i);
  assert.deepEqual(readerMarket(slot), snapshot);
});
test("四类读者偏好、定价和装帧影响需求，评分只在售出后产生，口碑有上下限", () => {
  const m = manuscript(ids[1]),
    p = startingPlan,
    f = feedback(),
    base = readerDemand(m, p, at, f);
  assert.equal(base.buzz, 100);
  assert.equal(ratingOf(f), undefined);
  const expensive = readerDemand(m, { ...p, paper: 24, digital: 12 }, at, f),
    cover = readerDemand(m, { ...p, cover: 2 }, at, f);
  assert(expensive.paper < base.paper);
  assert(expensive.digital < base.digital);
  assert(cover.scores[3].value > base.scores[3].value);
  reviewPeriod(f, m, 0, base, 0, 0);
  assert.equal(f.votes, 0);
  reviewPeriod(f, m, 1, base, 100, 100);
  assert.equal(f.votes, 50);
  assert.equal(
    f.byGroup.reduce((a, b) => a + b.points, 0),
    f.points,
  );
  const good = { ...f, points: f.votes * 100 },
    poor = { ...f, points: f.votes * 10 };
  assert.equal(reputation(good), 138);
  assert.equal(reputation(poor), 62);
  assert(
    readerDemand(m, p, at, good).digital > readerDemand(m, p, at, poor).digital,
  );
});
test("新书加印后纸书评价可影响后续电子版需求，已结期次不变，缺货时仍有电子版销量", () => {
  const key = ids[2],
    mid = at + 3 * dayMs,
    finish = at + 7 * dayMs;
  const early = settleTown(publish(sign(found(), key), key), mid),
    r = report(early);
  assert.equal(r.stock, 0);
  const more = apply(early, { ...move, id: key }, mid),
    after = settleTown(more, finish),
    without = settleTown(early, finish);
  const a = report(after),
    b = report(without);
  assert.deepEqual(a.history.slice(0, r.history.length), r.history);
  assert(a.paper > b.paper);
  assert(b.digital > r.digital);
  assert(a.reviews!.votes > b.reviews!.votes);
  assert.equal(
    b.history[r.history.length].market!.buzz,
    reputation(r.reviews!),
  );
  assert.equal(
    a.history[r.history.length].market!.buzz,
    reputation(r.reviews!),
  );
  assert.deepEqual([a.paper, a.digital, b.paper, b.digital], [70, 75, 20, 76]);
  assert.equal(cash(after) - cash(early), a.income - r.income - a.reprint);
  assert(validAuthor(after));
  assert(validAuthor(without));
});
test("畅销榜只计结算时刻在窗口内的销量，回拨不泄露未来，已结束书可留榜，同行不被本社改变", () => {
  const a = publish(sign(found(), ids[2]), ids[2]),
    time = at + 3 * dayMs,
    all = settleTown(a, at + 8 * dayMs),
    press = all.town!.press!,
    book = first(all);
  const none = chartRows(press, at, 7);
  assert(!none.some((x) => x.own));
  const rows = chartRows(press, time, 1),
    own = rows.find((r) => r.own)!;
  const subset = report(all).history.filter(
    (h) => h.at > time - dayMs && h.at <= time,
  );
  assert.equal(
    own.paper,
    subset.reduce((s, h) => s + h.paper, 0),
  );
  assert.equal(
    own.digital,
    subset.reduce((s, h) => s + h.digital, 0),
  );
  assert.equal(own.score, subset.at(-1)!.market!.rating);
  assert.deepEqual(
    rows.filter((r) => !r.own),
    chartRows({ ...press, books: [] }, time, 1),
  );
  for (const format of ["综合", "纸书", "电子版"] as const) {
    const list = ranked(rows, format);
    assert(
      list.every(
        (r, i) =>
          units(r, format) > 0 &&
          (!i || units(list[i - 1], format) >= units(r, format)),
      ),
    );
    assert(ranked(rows, format, 3).every((r) => r.genre === 3));
  }
  assert.equal(
    chartRows(press, at + 8 * dayMs, 7).find((r) => r.own)?.own,
    book,
  );
  assert(!chartRows(press, at + 14 * dayMs, 7).some((r) => r.own));
  assert(validAuthor(all));
});
const candidates = applicants(day),
  members = [0, 2, 4].map((j, dept) => ({ id: candidates[j].id, dept }));
const plan = (repeat = 0): TeamRequest => ({
  type: "team",
  room: 1,
  staff: members,
  day,
  repeat,
});
const office = (a: Author) => a.town!.press!.office!;
const lastShift = (a: Author) => office(a).log.at(-1)!;
const perDay = totalBill(charges(plan()));

test("招聘池每日六人，旧账号免费，过期报价、越权调岗、重复员工和超员均拒绝", () => {
  const a = found(),
    snapshot = structuredClone(a);
  for (let i = day; i < day + 60; i++) {
    const people = applicants(i);
    assert.deepEqual(people, applicants(i));
    assert.equal(new Set(people.map((x) => x.id)).size, 6);
    for (const d of [0, 1, 2])
      assert.equal(people.filter((p) => p.specialty === d).length, 2);
  }
  assert.equal(settleTown(a, at + 500 * dayMs), a);
  assert.equal(cash(a), cash(funds()));
  const outsider = Array.from({ length: 72 }, (_, i) => i).find(
    (i) => !candidates.some((c) => c.id === i),
  )!;
  for (const change of [
    { room: 0 },
    { room: 3 },
    { repeat: 9 },
    { repeat: -1 },
    { staff: [members[0], members[0]] },
    { staff: members.map((x) => ({ ...x, dept: 0 })) },
    { staff: [{ id: outsider, dept: 0 }] },
    { staff: [{ id: candidates[0].id, dept: 4 }] },
    { day: day - 1 },
  ])
    assert.throws(() => apply(a, { ...plan(), ...change }));
  assert.throws(() => apply(found(newAuthor()), plan()), /不足/);
  assert.deepEqual(a, snapshot);
  assert.equal(nextSale(a.town?.press), Infinity);
});
test("工资与租金分别入账，转岗不扣费，增员只收新人工资，搬迁只补租金差额，解聘不退款", () => {
  const a = found(),
    one = apply(a, { ...plan(), staff: [members[0]], room: 0 });
  assert.equal(cash(a) - cash(one), candidates[0].wage);
  assert.equal(lastShift(one).rent, 0);
  const b = apply(one, plan(), at + hour);
  assert.equal(cash(a) - cash(b), perDay);
  assert.equal(lastShift(b).until, at + dayMs);
  const transfer = apply(
    b,
    { ...plan(), staff: [{ ...members[0], dept: 1 }, members[1], members[2]] },
    at + 2 * hour,
  );
  assert.equal(cash(transfer), cash(b));
  assert(validAuthor(transfer));
  const upgrade = apply(transfer, { ...plan(), room: 2 }, at + 3 * hour);
  assert.equal(cash(b) - cash(upgrade), 10);
  const solo = apply(upgrade, { ...plan(), room: 0, staff: [] }, at + 4 * hour);
  assert.equal(nextSale(solo.town?.press), Infinity);
  assert.equal(cash(solo), cash(upgrade));
  assert(validAuthor(solo));
  assert.equal(totalBill(officeTotals(office(solo))), perDay + 10);
  assert.equal(
    periodReport(wealthReport(solo, at + 5 * hour), "累计").flow.press,
    -perDay - 10,
  );
  assert.throws(() => apply(solo, plan(), at), /早于/);
});
test("团队按期自动扣款，单次最多续七期，回拨和重复补结不多扣，暂停后可恢复", () => {
  const a = found(),
    b = apply(a, plan(7));
  assert.equal(nextSale(b.town?.press), at + dayMs);
  assert.equal(settleTown(b, at + dayMs - 1), b);
  const c = settleTown(b, at + dayMs);
  assert.equal(cash(a) - cash(c), 2 * perDay);
  assert.equal(lastShift(c).repeat, 6);
  const d = settleTown(c, Date.UTC(2200, 0, 1));
  assert.equal(lastShift(d).kind, "end");
  assert.equal(cash(a) - cash(d), 8 * perDay);
  assert.equal(office(d).log.length, 9);
  assert(validAuthor(d));
  assert.equal(settleTown(d, at), d);
  assert.equal(settleTown(d, Date.UTC(2200, 0, 1)), d);
  const resumed = apply(d, { ...plan(), day: day + 10 }, at + 10 * dayMs);
  assert.equal(cash(d) - cash(resumed), perDay);
  assert(validAuthor(resumed));
  const cancel = apply(c, { ...plan(), day: day + 1 }, at + dayMs);
  assert.equal(cash(c), cash(cancel));
  assert.equal(lastShift(settleTown(cancel, at + 3 * dayMs)).kind, "end");
});
test("工资不足或合约欠款暂停，后续销售不能回填，离线结算与逐日进入一致", () => {
  const key = ids[2],
    book = publish(sign(apply(found(), plan(3)), key), key, {
      ...startingPlan,
      delay: 24,
    });
  const p = book.town!.press!,
    finish = at + 9 * dayMs;
  const broke = settlePress(p, finish, perDay - 1, 0)!;
  assert.equal(broke.press.office!.log.at(-1)!.kind, "short");
  assert.equal(broke.wages + broke.rent, 0);
  assert(broke.income > perDay);
  const debt = settlePress(p, finish, 999, 1)!;
  assert.equal(debt.press.office!.log.at(-1)!.kind, "debt");
  const paid = settlePress(p, finish, perDay, 0)!;
  assert.equal(paid.press.office!.log[1].kind, "renew");
  let daily = book;
  for (let i = 1; i <= 9; i++) daily = settleTown(daily, at + i * dayMs);
  const offline = settleTown(book, finish);
  assert.deepEqual(offline.town, daily.town);
  assert.equal(cash(offline), cash(daily));
  assert(validAuthor(offline));
  assert(validAuthor(daily));
  assert.equal(
    cash(offline) - cash(funds()),
    report(offline).profit - totalBill(officeTotals(office(offline))),
  );
});
test("旧书保持原合同，团队首印折扣、题材专长和发行加成按确认发行时锁定", () => {
  const solo = publish(),
    staffed = apply(solo, plan());
  assert.equal(first(staffed).edition!.rules, 2);
  const key = ids[2],
    m = manuscript(key),
    p = { ...startingPlan, copies: 200, delay: 24 };
  const a = publish(sign(staffed, key), key, p);
  const book = a.town!.press!.books[1];
  const crew = book.edition!.crew!;
  assert.equal(book.edition!.rules, 3);
  assert.equal(crew.quality, staffPoints(members[0], m.genre));
  assert.equal(crew.discount, 2 * staffPoints(members[1], m.genre));
  assert.equal(crew.reach, 2 * staffPoints(members[2], m.genre));
  assert.equal(
    staffPoints(members[0], candidates[0].genre),
    candidates[0].points[0] + 2,
  );
  assert(sales(book).productionCost < production(m, p).total);
  const stop = apply(a, { ...plan(), staff: [], room: 0 }, at + 1);
  assert(!crewAt(office(stop), at + 2, m.genre));
  const later = at + 9 * dayMs,
    b = settleTown(stop, later),
    c = settleTown(a, later);
  assert.deepEqual(b.town!.press!.books, c.town!.press!.books);
  assert.deepEqual(report(b), report(settleTown(solo, later)));
  assert(validAuthor(b));
  assert(validAuthor(c));
});
test("完整备份校验人事变动、费用与制作时的团队，拒绝篡改与重复续费", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-office-"));
  t.after(() => tmp.remove());
  const a = settleTown(publish(sign(apply(found(), plan(3)))), at + dayMs);
  const restored = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, a))[0].bytes.toString(),
  );
  assert.deepEqual(restored, a);
  assert.deepEqual(
    settleTown(a, at + 10 * dayMs),
    settleTown(restored, at + 10 * dayMs),
  );
  const changes: ((x: Author) => void)[] = [
    (x) => lastShift(x).until++,
    (x) => lastShift(x).rent++,
    (x) => lastShift(x).repeat++,
    (x) => office(x).log.push(lastShift(x)),
    (x) => first(x).edition!.crew!.quality++,
    (x) => (first(x).edition!.crew!.index = 2),
    (x) => (office(x).log[0].staff[0].dept = 4),
    (x) => delete x.town!.press!.office,
    (x) =>
      Object.values(x.days).find((d) => d.entries.pressRent)!.entries.pressRent
        .ink--,
  ];
  for (const change of changes) {
    const bad = structuredClone(a);
    change(bad);
    assert(!validAuthor(bad));
    assert.throws(() => packLibrary(tmp.path, bad));
  }
  assert(validOffice(undefined));
});
test("到期续费写盘失败可重试，旧版本请求不会重复扣工资，另一账号保持独立", (t) => {
  let saved = apply(found(), plan(3)),
    fail = true;
  const before = cash(saved),
    old = cmd(saved, { ...plan(0), day: day + 1 });
  const store = authorStore(
      () => saved,
      (x) => {
        if (fail) throw Error();
        saved = x;
      },
    ),
    other = authorStore(
      () => found(),
      () => assert.fail(),
    );
  t.mock.method(Date, "now", () => at + dayMs);
  assert(store.view(old).error);
  assert.equal(cash(saved), before);
  fail = false;
  assert.match(store.view(old).error!, /更新/);
  assert.equal(cash(saved), before - perDay);
  assert.equal(store.view({ kind: "settle" }).data, saved);
  assert(!other.view().data!.town!.press!.office);
});
const contractAt = at + 21 * dayMs;
const finishedBook = () => settleTown(publish(), contractAt);
const submit = (time: number, key = id): RightsRequest => ({
  type: "rights",
  id: key,
  day: postingDay(time),
  action: "enter",
});
const license = (
  time: number,
  kind: "audio" | "translation" = "audio",
  key = id,
): RightsRequest => ({
  type: "rights",
  id: key,
  day: postingDay(time),
  action: "license",
  kind,
});
const adapt = (
  time: number,
  format: "film" | "series" = "film",
  mode: "joint" | "license" = "joint",
): RightsRequest => ({
  type: "rights",
  id,
  day: postingDay(time),
  action: "adapt",
  format,
  mode,
});

test("版权首报后开放，过期邀约、伪造选项和重复出售均拒绝，旧版本书可继续授权", () => {
  const initial = publish(),
    time = at + hour;
  assert.throws(() => apply(sign(), license(at)), /发行/);
  assert.throws(() => apply(initial, license(at)), /首份/);
  for (const legacy of [true, false]) {
    const b = structuredClone(initial);
    if (legacy) delete first(b).edition!.rules;
    const a = settleTown(b, time),
      old = structuredClone(a),
      quote = offer(first(a), report(a), time, "audio");
    const paid = apply(a, license(time), time);
    assert.equal(cash(paid) - cash(a), quote.fee);
    assert.throws(() => apply(paid, license(time), time), /已经授权/);
    assert.throws(
      () => apply(paid, license(time, "translation"), time + dayMs),
      /更新/,
    );
    assert.throws(() =>
      apply(
        paid,
        { ...license(time), kind: "bogus" } as unknown as RightsRequest,
        time,
      ),
    );
    assert.deepEqual(a, old);
    const done = settleTown(paid, contractAt);
    assert.equal(first(done).rights!.audio!.fee, quote.fee);
    assert(validAuthor(done));
    const both = apply(done, license(contractAt, "translation"), contractAt);
    assert(validAuthor(both));
    assert.equal(
      cash(both) - cash(settleTown(b, contractAt)),
      rightsTotals(first(both).rights).income,
    );
    assert.deepEqual(report(both), report(settleTown(b, contractAt)));
  }
});
test("影视独家合同二选一，固定授权仅签约时收款，合拍在上映时一次结算，回拨不重领", () => {
  const a = finishedBook();
  for (const format of ["film", "series"] as const)
    for (const mode of ["joint", "license"] as const) {
      const b = apply(a, adapt(contractAt, format, mode), contractAt),
        p = first(b).rights!.screen!,
        due = premiere(p);
      assert.equal(due, contractAt + (format === "film" ? 2 : 3) * dayMs);
      assert.equal(nextSale(b.town!.press), due);
      assert.throws(
        () =>
          apply(
            b,
            adapt(contractAt, format === "film" ? "series" : "film"),
            contractAt,
          ),
        /改编权/,
      );
      assert.equal(cash(b) - cash(a), p.fee - p.investment);
      assert.equal(settleTown(b, due - 1), b);
      const c = settleTown(b, due),
        result = first(c).rights!.screen!.result!;
      assert.equal(
        result.share,
        mode === "joint" ? Math.floor((result.gross * shareRate) / 100) : 0,
      );
      assert.equal(cash(c) - cash(b), result.share);
      assert.equal(nextSale(c.town!.press), Infinity);
      assert.equal(settleTown(c, at), c);
      assert.equal(settleTown(c, due + dayMs), c);
      assert(validAuthor(c));
      assert.throws(() => apply(c, submit(contractAt), contractAt), /时间/);
    }
});
test("文学奖每届本社仅一本，每书仅一次，奖金与溢价只在揭晓后生效", () => {
  const two = publish(sign(publish(), ids[1]), ids[1]);
  const a = settleTown(two, contractAt),
    b = apply(a, submit(contractAt), contractAt),
    end = ceremony(contractAt);
  assert.equal(end, Date.UTC(2027, 5, 28));
  assert.equal(ceremony(end), end + 7 * dayMs);
  assert.equal(cash(b), cash(a) - entryFee);
  assert.throws(() => apply(b, submit(contractAt, ids[1]), contractAt), /每届/);
  const locked = apply(b, license(contractAt), contractAt);
  const signed = first(locked).rights!.audio!.fee;
  assert.equal(settleTown(locked, end - 1), locked);
  assert.equal(awardBoost(first(locked).rights, end - 1), 0);
  const won = settleTown(locked, end);
  assert.equal(first(won).rights!.award!.result!.rank, 1);
  assert.equal(cash(won) - cash(locked), 80);
  assert.equal(awardBoost(first(won).rights, end), 30);
  assert.equal(first(won).rights!.audio!.fee, signed);
  assert(
    offer(first(won), report(won), end, "translation").fee >
      offer(first(a), report(a), end, "translation").fee,
  );
  assert.throws(() => apply(won, submit(end), end));
  const next = apply(won, submit(end, ids[1]), end);
  assert(validAuthor(next));
  assert.equal(settleTown(won, end + 50 * dayMs), won);
  assert.equal(settleTown(won, at), won);
});
test("揭晓及上映使用当时的销量与口碑，逐期和跨年离线补结一致，所有版权收支计入全社账本", () => {
  const time = at + hour,
    base = settleTown(publish(), time);
  let a = apply(base, license(time), time);
  a = apply(a, adapt(time, "series"), time);
  a = apply(a, submit(time), time);
  let step = a;
  while (Number.isFinite(nextSale(step.town!.press))) {
    step = settleTown(step, nextSale(step.town!.press));
    assert(validAuthor(step));
  }
  const offline = settleTown(a, Date.UTC(2200, 0, 1));
  assert.deepEqual(step.town, offline.town);
  assert.equal(cash(step), cash(offline));
  const net = report(step).profit + rightsTotals(first(step).rights).net;
  assert.equal(cash(step) - cash(funds()), net);
  assert.equal(
    periodReport(wealthReport(step, at + 9 * dayMs), "累计").flow.press,
    net,
  );
  assert(validAuthor(offline));
});
test("合拍与报名不能透支，合约欠款允许固定授权，自动到账按到期先后参与社务续费", () => {
  const a = finishedBook();
  for (const r of [adapt(contractAt), submit(contractAt)]) {
    assert.throws(
      () => pressMove(a.town!.press, purse(a), r, contractAt, 0, 0),
      /不足/,
    );
    assert.throws(
      () => pressMove(a.town!.press, purse(a), r, contractAt, 1000, 1),
      /欠款/,
    );
  }
  assert(
    pressMove(
      a.town!.press,
      purse(a),
      adapt(contractAt, "film", "license"),
      contractAt,
      0,
      1,
    ).receipt! > 0,
  );
  const b = apply(a, submit(contractAt), contractAt),
    due = ceremony(contractAt);
  for (const offset of [0, 1]) {
    const t = due - dayMs - offset,
      office = apply(b, { ...plan(3), staff: [], day: postingDay(t) }, t);
    const result = settlePress(office.town!.press!, due + 7 * dayMs, 0, 0)!;
    assert.equal(result.prize, 80);
    assert.equal(result.rent, offset ? 0 : 18);
  }
});
test("版权和影视结果随整库备份恢复，拒绝篡改价格、奖金、权利时间和账目", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-rights-"));
  t.after(() => tmp.remove());
  let a = apply(finishedBook(), license(contractAt), contractAt);
  a = apply(a, adapt(contractAt), contractAt);
  a = apply(a, submit(contractAt), contractAt);
  const restored = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, a))[0].bytes.toString(),
  );
  const done = settleTown(a, contractAt + 7 * dayMs);
  assert.deepEqual(settleTown(restored, contractAt + 7 * dayMs), done);
  assert(validAuthor(done));
  const cases: ((x: Author) => void)[] = [
    (x) => first(x).rights!.audio!.fee++,
    (x) => (first(x).rights!.audio!.at = at),
    (x) => first(x).rights!.award!.result!.score++,
    (x) => first(x).rights!.award!.result!.prize++,
    (x) => first(x).rights!.screen!.investment++,
    (x) => first(x).rights!.screen!.result!.share++,
    (x) => delete first(x).rights,
    (x) =>
      Object.values(x.days).find((d) => d.entries.pressEntry)!.entries
        .pressEntry.ink--,
  ];
  for (const edit of cases) {
    const bad = structuredClone(done);
    edit(bad);
    assert(!validAuthor(bad));
    assert.throws(() => packLibrary(tmp.path, bad));
  }
});
test("版权补结写盘失败回滚，重试后余额只增一次，过期操作需重新确认", (t) => {
  let a = apply(finishedBook(), adapt(contractAt), contractAt),
    fail = true;
  const due = contractAt + 2 * dayMs,
    stale = cmd(a, license(due));
  const store = authorStore(
    () => a,
    (x) => {
      if (fail) throw Error();
      a = x;
    },
  );
  t.mock.method(Date, "now", () => due);
  assert(store.view(stale).error);
  assert(!first(a).rights!.screen!.result);
  fail = false;
  assert.match(store.view(stale).error!, /更新/);
  assert(first(a).rights!.screen!.result);
  const before = cash(a);
  assert.equal(store.view({ kind: "settle" }).data, a);
  assert.equal(before, cash(a));
  assert(!first(a).rights!.audio);
  assert(validAuthor(a));
});
