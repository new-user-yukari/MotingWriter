import {
  accounts as previousDay,
  clamp,
  clock,
  draw,
  financials as previousReport,
  monday,
  news as previousNews,
  operations,
  quote as previousQuote,
  report,
  wave,
  weekOf,
  dividend as previousDividend,
  type Firm,
} from "./worldV2";
export {
  clock,
  dayMs,
  eventMs,
  tickMs,
  weekOf,
  monday,
  firms,
  legacyQuote,
  dailyOffers,
  weather,
  weatherNames,
  type Firm,
} from "./worldV2";
export { previousQuote, previousDividend };

// The same transition instant on every computer. Never use the local install date.
export const marketStart = clock(Date.UTC(2026, 11, 25, 7, 30)).tick;
const firstDay = Math.floor(marketStart / 96);
export function news(period: number) {
  const n = previousNews(period);
  return period * 24 < marketStart
    ? n
    : { ...n, impact: Math.round(n.impact * 0.32) };
}
export function effect(period: number, tick: number) {
  const age = tick - period * 24;
  return age < 0 || age >= 96
    ? 0
    : Math.round((news(period).impact * (96 - age)) / 96);
}
export function impactAt(f: Firm, tick: number) {
  const last = Math.floor(tick / 24);
  let total = 0;
  for (let p = last; p > last - 4; p--)
    if (news(p).firm.id === f.id) total += effect(p, tick);
  return total;
}

// Independent multi-week swings, with occasional liquidity shocks and slower recoveries.
function climate(t: number) {
  const elapsed = (t - marketStart) / 96;
  const block = Math.floor(elapsed / 130),
    start = block * 130 + 15 + (draw("shockStart", block) % 75);
  const age = elapsed - start;
  const shock =
    draw("stress", block) % 3 === 0 && age >= 0 && age < 30
      ? -Math.round(
          (850 + (draw("stressSize", block) % 1200)) *
            Math.min(age / 4, (30 - age) / 26),
        )
      : 0;
  return (
    Math.round(
      (wave("economy", t, 96 * 103, 1300) + wave("cycle", t, 96 * 34, 650)) *
        clamp(elapsed / 50, 0, 1),
    ) + shock
  );
}

// Each change persists until a later event revises the same part of the business.
const drivers = [
  ["新产线投入使用", "产线受损，供给收缩"],
  ["签下长期订单", "失去主要分销渠道"],
  ["工艺改进，成本下降", "原料供应受限，成本抬升"],
];
const blockDays = 56;
function revision(f: Firm, block: number) {
  const day =
    firstDay +
    block * blockDays +
    1 +
    (draw(f.id + "/when", block) % blockDays);
  const shift =
    (draw(f.id + "/rating", block) % 2 ? 1 : -1) *
    (350 + (draw(f.id + "/size", block) % 950));
  return { day, shift };
}
export function business(f: Firm, day: number) {
  let block = Math.floor((day - firstDay - 1) / blockDays);
  if (block >= 0 && revision(f, block).day > day) block--;
  let strength = 0;
  const events = [];
  for (let k = block; k >= 0 && k > block - drivers.length; k--) {
    const r = revision(f, k),
      old = k < drivers.length ? 0 : revision(f, k - drivers.length).shift;
    const delta = r.shift - old;
    strength += r.shift;
    if (delta)
      events.push({
        day: r.day,
        headline: drivers[k % drivers.length][delta > 0 ? 0 : 1],
        delta,
      });
  }
  return { strength, events };
}
const accountsCache = new Map<string, ReturnType<typeof previousDay>>();
function accounts(f: Firm, day: number) {
  if (day <= firstDay) return previousDay(f, day);
  const key = f.id + "/" + day,
    known = accountsCache.get(key);
  if (known) return known;
  const base = previousDay(f, day),
    health = business(f, day).strength,
    market = climate(day * 96);
  const pressure = wave(f.id + "/cost", day, 36, 900 + f.risk * 145);
  const sales = clamp(10000 + health + Math.round(market * 0.6), 3500, 16000);
  const volume = clamp(
    Math.round((base.volume * sales) / 10000),
    1,
    operations[f.id][1] === "%" ? 100 : Infinity,
  );
  const revenue = Math.round((base.revenue * sales) / 10000);
  const margin = clamp(
    Math.round(
      (base.profit * 10000) / base.revenue -
        500 +
        health * 0.47 +
        market * 0.26 +
        pressure,
    ),
    -4500,
    4500,
  );
  const result = {
    ...base,
    volume,
    revenue,
    profit: Math.round((revenue * margin) / 10000),
  };
  if (accountsCache.size >= 8192) accountsCache.clear();
  accountsCache.set(key, result);
  return result;
}
const reports = new Map<string, ReturnType<typeof previousReport>>();
export function financials(f: Firm, day: number) {
  if (day <= firstDay) return previousReport(f, day);
  const key = f.id + "/" + day,
    known = reports.get(key);
  if (known) return known;
  const r = report(f, day, accounts),
    strength = business(f, day).strength;
  const debt = clamp(
    r.debt + Math.round((1100 - r.margin) * 0.8 - strength * 0.42),
    500,
    9500,
  );
  const impact = clamp(
    Math.round(
      strength +
        r.growth * 0.09 +
        (r.margin - 1000) * 0.44 +
        (4300 - debt) * 0.24 +
        r.industry * 0.12,
    ),
    -7500,
    8000,
  );
  const data = {
    ...r,
    debt,
    impact,
    reference: Math.round((f.base * (10000 + impact)) / 100),
  };
  if (reports.size >= 4096) reports.clear();
  reports.set(key, data);
  return data;
}

const payouts = new Map<string, ReturnType<typeof policy>>();
function policy(f: Firm, week: number) {
  const day = monday(week) / 96,
    r = financials(f, day);
  let profit = 0;
  for (let i = 1; i <= 7; i++) profit += accounts(f, day - i).profit;
  const [rate, reason] =
    profit <= 0
      ? ([0, "上周未盈利"] as const)
      : r.profit <= 0
        ? ([0, "近 30 天未盈利"] as const)
        : r.debt >= 6500
          ? ([0, "高负债停派"] as const)
          : r.debt >= 5000
            ? ([8, "优先还债"] as const)
            : r.growth >= 1500
              ? ([12, "留存扩张"] as const)
              : ([20, "常规分配"] as const);
  const perShare = Math.floor((Math.max(0, profit) * rate) / 40000);
  return { rate, profit, perShare, reason };
}
export function payoutPolicy(f: Firm, week: number) {
  if (monday(week) <= marketStart)
    return {
      rate: 100,
      profit: undefined,
      perShare: previousDividend(f, week),
      reason: "旧版分配",
    };
  const key = f.id + "/" + week,
    known = payouts.get(key);
  if (known) return known;
  const result = policy(f, week);
  if (payouts.size >= 4096) payouts.clear();
  payouts.set(key, result);
  return result;
}
export const dividend = (f: Firm, week: number) =>
  payoutPolicy(f, week).perShare;

// Random access to a continuous, multi-scale price path. Every midpoint has one
// fixed innovation. No fixed three-day reset, no scan from the beginning of time.
function path(f: Firm, t: number) {
  const x = t - marketStart + (draw(f.id + "/offset", 0) % 65536);
  const baseline = wave(f.id + "/anchor", x, 65536, 1600);
  let sum = 0;
  const key = f.id + "/path/";
  for (let h = 1; h <= 32768; h *= 2) {
    const n = Math.floor(x / (2 * h)),
      u = x - 2 * h * n;
    const rand = draw(key + h, n);
    const noise =
      (rand & 1023) + ((rand >>> 10) & 1023) + ((rand >>> 20) & 1023) - 1534.5;
    sum += (noise * Math.min(u, 2 * h - u)) / Math.sqrt(2 * h);
  }
  return baseline + Math.round((sum * (7 + f.risk * 3.5)) / 512);
}
const anchors = new Map<
  string,
  { price: number; path: number; shock: number }
>();
function initial(f: Firm) {
  let value = anchors.get(f.id);
  if (value === undefined) {
    value = {
      price: previousQuote(f, marketStart),
      path: path(f, marketStart),
      shock: impactAt(f, marketStart),
    };
    anchors.set(f.id, value);
  }
  return value;
}
// Cash leaves the company at the distribution tick. Allow twelve weeks for its
// operating cash balance to rebuild, without snapping back on the following quote.
const adjustments = new Map<string, number>();
function priorDistributions(f: Firm, week: number) {
  const key = f.id + "/" + week,
    known = adjustments.get(key);
  if (known !== undefined) return known;
  let total = 0;
  for (let i = 1; i <= 12 && monday(week - i) > marketStart; i++)
    total += dividend(f, week - i) * (13 - i);
  const amount = Math.round(total / 13);
  if (adjustments.size >= 2048) adjustments.clear();
  adjustments.set(key, amount);
  return amount;
}
export function priceBeforePayout(f: Firm, tick: number) {
  if (tick <= marketStart) return previousQuote(f, tick);
  const day = Math.floor(tick / 96),
    week = weekOf(tick);
  const origin = initial(f),
    age = tick - marketStart;
  const value = financials(f, day).impact * Math.min(1, age / (96 * 30));
  const event = impactAt(f, tick) - origin.shock * Math.max(0, 1 - age / 96);
  const points =
    path(f, tick) -
    origin.path * Math.max(0, 1 - age / (96 * 180)) +
    climate(tick) +
    value +
    event;
  const gross = Math.round(
    origin.price * Math.exp(clamp(points, -21000, 21000) / 10000),
  );
  return Math.max(200, gross - priorDistributions(f, week));
}
export function quote(f: Firm, tick: number) {
  if (tick <= marketStart) return previousQuote(f, tick);
  const week = weekOf(tick);
  const paid = monday(week) > marketStart ? dividend(f, week) : 0;
  return Math.max(200, priceBeforePayout(f, tick) - paid);
}
