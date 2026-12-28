// Each industry has one seat. A listing id identifies one admission, not the seat
// and not the company name. Old ids remain resolvable after a later IPO.
import {
  firms,
  marketStart,
  monday,
  weekOf,
  quote as underlying,
  business as industryChanges,
  financials as industryReport,
  payoutPolicy as industryPolicy,
  news as industryNews,
  impactAt as industryImpact,
  type Firm as Industry,
} from "./world";
import { draw, wave } from "./worldV2";
export {
  clock,
  tickMs,
  dayMs,
  eventMs,
  weekOf,
  monday,
  weather,
  effect,
  marketStart,
  previousDividend,
} from "./world";
export type Firm = {
  id: string;
  name: string;
  trade: string;
  base: number;
  risk: number;
};
const pool = [
  ["澄湖水产", "长汀渔场", "青荷鱼苗", "镜湾养殖"],
  ["鸣溪渔具", "山岚钓具", "双桨工坊", "飞羽精工"],
  ["万帆海运", "归港物流", "星桥航运", "临潮船务"],
  ["拾光书局", "云笺出版", "青砚图书", "南风书社"],
  ["榆木家居", "森屿木业", "杉谷工坊", "栖枝家具"],
  ["观澜生物", "白鲸实验室", "远星生科", "潮生研究院"],
  ["松风百货", "虹桥商贸", "白塔连锁", "日升商行"],
  ["长夜文学", "新芽阅读", "纸船连载", "墨迹传媒"],
];
export const companies = firms.map((f, i) => [f.name, ...pool[i]]);
export const firstSeason = weekOf(marketStart);
const reviews = [12, 2, 6, 4, 8, 11, 3, 10],
  period = 16;
export const noticeTicks = 3 * 96;
const startReview = (seat: number, n: number) =>
  monday(firstSeason + reviews[seat] + n * period) + 96;
// The fifth replacement in each cycle has a fixed review window. This bounds
// lookback to five issues even after extreme jumps in the system clock.
function fixedExit(seat: number, n: number) {
  return (
    startReview(seat, n) + (draw("round/" + seat, n) % 9) * 672 + noticeTicks
  );
}
export const exitNames = {
  insolvent: "破产清算",
  distress: "强制退市",
  bid: "企业收购",
  private: "私有化",
  transfer: "转板上市",
} as const;
export type Cause = keyof typeof exitNames;
export type Listing = Firm & {
  lane: Industry;
  seat: number;
  serial: number;
  since: number;
  anchor: number;
};
const catalog = new Map<string, Listing>();
export function listing(seat: number, serial: number): Listing {
  const lane = firms[seat];
  if (!lane || !Number.isSafeInteger(serial) || serial < 0 || serial > 1000000)
    throw Error("无效的上市编号");
  const id = serial === 0 ? lane.id : `${lane.id}.${serial}`;
  const known = catalog.get(id);
  if (known) return known;
  const since = !serial
    ? -Infinity
    : serial % 5 === 0
      ? fixedExit(seat, serial - 1)
      : departure(listing(seat, serial - 1)).at;
  const base =
    serial === 0
      ? lane.base
      : Math.max(
          5,
          Math.round(
            (lane.base * (85 + (draw("issue/" + lane.id, serial) % 31))) / 100,
          ),
        );
  const f = {
    lane,
    seat,
    serial,
    since,
    id,
    name: companies[seat][serial % 5],
    trade: lane.trade,
    risk: lane.risk,
    base,
    anchor: serial ? underlying(lane, since) : lane.base * 100,
  };
  if (catalog.size > 4096) catalog.clear();
  catalog.set(id, f);
  return f;
}
export function resolveFirm(id: string): Listing | undefined {
  if (typeof id !== "string") return;
  const hit = catalog.get(id);
  if (hit) return hit;
  const m = /^([A-Z]{2})(?:\.([1-9]\d{0,5}))?$/.exec(id);
  if (!m) return;
  const seat = firms.findIndex((f) => f.id === m[1]);
  if (seat >= 0) return listing(seat, Number(m[2] ?? 0));
}
export function issue(f: Firm): Listing {
  return resolveFirm(f.id)!;
}
export function label(f: Firm) {
  const l = issue(f);
  return (
    l.name + (l.serial >= 5 ? ` · 第${1 + Math.floor(l.serial / 5)}期` : "")
  );
}
export function comparable(f: Firm, tick: number) {
  return Math.max(issue(f).since, tick - 96);
}
function markPrice(l: Listing, t: number) {
  if (!l.serial) return underlying(l.lane, t);
  if (t <= l.since) return l.base * 100;
  const age = t - l.since;
  const change =
    wave("company/" + l.id, age, 96 * 27, 1350) * Math.min(1, age / (96 * 10));
  // Use the industry's change in value, then deduct this listing's own cash dividend.
  const week = weekOf(t),
    paid = monday(week) > l.since;
  const sector =
    underlying(l.lane, t) + (paid ? industryPolicy(l.lane, week).perShare : 0);
  const price = Math.round(
    ((sector * l.base * 100) / l.anchor) * (1 + change / 10000),
  );
  return Math.max(200, price - (paid ? dividend(l, week) : 0));
}
export function financials(f: Firm, day: number) {
  const l = issue(f),
    r = industryReport(l.lane, day);
  if (!l.serial) return r;
  const size = (l.base * 100) / l.anchor;
  return {
    ...r,
    revenue: Math.round(r.revenue * size),
    profit: Math.round(r.profit * size),
    reference: Math.round(r.reference * size),
  };
}
export function business(f: Firm, day: number) {
  const l = issue(f),
    b = industryChanges(l.lane, day);
  return { ...b, events: b.events.filter((e) => e.day * 96 >= l.since) };
}
export function payoutPolicy(f: Firm, week: number) {
  const l = issue(f),
    p = industryPolicy(l.lane, week);
  if (!l.serial) return p;
  if (monday(week) <= l.since)
    return {
      ...p,
      rate: 0,
      perShare: 0,
      profit: undefined,
      reason: "上市后尚未结算",
    };
  const profit = Math.round(((p.profit ?? 0) * l.base * 100) / l.anchor);
  return {
    ...p,
    profit,
    perShare: Math.floor((Math.max(0, profit) * p.rate) / 40000),
  };
}
export const dividend = (f: Firm, w: number) => payoutPolicy(f, w).perShare;
function warning(l: Listing, t: number) {
  const r = financials(l, Math.floor(t / 96));
  return (
    markPrice(l, t) <= l.base * 70 ||
    r.debt >= 6500 ||
    (r.debt >= 5000 && r.profit < 0)
  );
}
type ExitPlan = { at: number; cause: Cause; price: number };
const exits = new Map<string, ExitPlan>();
export function departure(l: Listing): ExitPlan {
  const cached = exits.get(l.id);
  if (cached) return cached;
  const fixed = l.serial % 5 === 4;
  let review = fixed
    ? fixedExit(l.seat, l.serial) - noticeTicks
    : startReview(l.seat, l.serial);
  for (let step = 0; ; step++, review += 672) {
    const r = financials(l, Math.floor(review / 96));
    const ratio = markPrice(l, review) / l.base;
    const weak = warning(l, review) && warning(l, review - 672);
    const dice = draw("review/" + l.id, step);
    let cause: Cause;
    if (weak && (ratio < 35 || (r.debt >= 8100 && r.profit < 0)))
      cause = "insolvent";
    else if (weak && (ratio < 60 || r.profit < 0 || dice % 3 === 0))
      cause = "distress";
    else if (ratio > 155 && dice % 3 !== 0) cause = "bid";
    else if (fixed || step === 8 || dice % 6 === 0)
      cause = ratio > 120 ? "bid" : dice % 2 ? "private" : "transfer";
    else continue;
    const at = review + noticeTicks;
    const last = markPrice(l, at - 1);
    const factor =
      cause === "insolvent"
        ? 0
        : cause === "distress"
          ? 65 + (draw("recover", at + l.seat) % 26)
          : cause === "bid"
            ? 103 + (draw("premium", at + l.seat) % 10)
            : 100;
    const result = { at, cause, price: Math.round((last * factor) / 100) };
    if (exits.size > 4096) exits.clear();
    exits.set(l.id, result);
    return result;
  }
}
export function listedAt(seat: number, tick: number) {
  const cycle = Math.max(
    0,
    Math.floor((tick - startReview(seat, 0)) / (period * 672)),
  );
  const candidate = listing(seat, cycle);
  return tick >= departure(candidate).at ? listing(seat, cycle + 1) : candidate;
}
export const board = (tick: number) =>
  firms.map((_, seat) => listedAt(seat, tick));
export function isActive(l: Listing, tick: number) {
  return tick >= l.since && tick < departure(l).at;
}
export function stage(l: Listing, tick: number) {
  if (tick < l.since) return "待上市";
  const exit = departure(l);
  if (tick >= exit.at) return "已退市";
  if (tick >= exit.at - noticeTicks) return "整理期";
  if (tick < l.since + 96 * 3) return "新股";
  if (tick >= marketStart && warning(l, Math.floor(tick / 96) * 96))
    return "ST";
  return "正常";
}
export function canOpen(l: Listing, tick: number) {
  return tick >= l.since && tick < departure(l).at - noticeTicks;
}
export function quote(f: Firm, tick: number) {
  const l = issue(f),
    end = departure(l);
  return tick >= end.at ? end.price : markPrice(l, tick);
}
export function news(period: number) {
  const event = industryNews(period),
    seat = firms.indexOf(event.firm);
  return { ...event, firm: listedAt(seat, period * 24) };
}
export function impactAt(f: Firm, tick: number) {
  const l = issue(f);
  if (!l.serial) return industryImpact(l.lane, tick);
  const last = Math.floor(tick / 24);
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const e = news(last - i);
    if (e.firm.id === l.id) total += Math.round((e.impact * (4 - i)) / 4);
  }
  return total;
}
