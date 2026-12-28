// Historical market and shared public constants. Old receipts and positions use these exact prices.
// All shared decisions are pure functions of an absolute UTC time slot and a stable key.
// Keep the first ruleset fixed so older orders can be audited independently of play time.
export const tickMs = 15 * 60 * 1000,
  dayMs = 96 * tickMs,
  eventMs = 24 * tickMs;
export const clock = (now: number) => ({
  tick: Math.floor(now / tickMs),
  day: Math.floor(now / dayMs),
  period: Math.floor(now / eventMs),
});
export function draw(key: string, n: number) {
  let x = 2166136261;
  const s = `LW.moting.1|${key}|${n}`;
  for (let i = 0; i < s.length; i++)
    x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export const firms = [
  {
    id: "MT",
    name: "墨汀渔业",
    trade: "淡水养殖",
    base: 20,
    risk: 1,
    up: "春苗试养成功，渔场扩大供货",
    down: "湖区连日暴雨，养殖网箱受损",
  },
  {
    id: "QZ",
    name: "青竹工坊",
    trade: "鱼竿与渔具",
    base: 35,
    risk: 2,
    up: "新款竹竿获得垂钓大赛订单",
    down: "竹材运输延误，工坊推迟交付",
  },
  {
    id: "YX",
    name: "月汐航运",
    trade: "远洋航运",
    base: 50,
    risk: 3,
    up: "新航线首航，货轮满载而归",
    down: "海雾封港，商船在湾外等候",
  },
  {
    id: "QY",
    name: "千页书局",
    trade: "图书出版",
    base: 30,
    risk: 1,
    up: "小镇文学节开幕，获奖小说加印",
    down: "纸张涨价，首印规模缩减",
  },
  {
    id: "SM",
    name: "松木家具",
    trade: "书房家具",
    base: 40,
    risk: 1,
    up: "图书馆扩建，签下整批书柜订单",
    down: "原木供应紧张，生产成本上升",
  },
  {
    id: "XH",
    name: "星海研究所",
    trade: "幻想生物研究",
    base: 80,
    risk: 4,
    up: "深海科考队带回发光生物样本",
    down: "观测浮标失联，科考经费超支",
  },
  {
    id: "BY",
    name: "八云商会",
    trade: "综合贸易",
    base: 100,
    risk: 2,
    up: "跨镇商路重开，集市客流回升",
    down: "仓库积压，商会宣布清仓",
  },
  {
    id: "GG",
    name: "咕咕传媒",
    trade: "连载小说",
    base: 15,
    risk: 4,
    up: "失踪半年的作者一口气更新十章",
    down: "十二位作者同时宣布休假取材",
  },
] as const;
export type Firm = (typeof firms)[number];
export function news(period: number) {
  const firm = firms[draw("news", period) % firms.length];
  const sign = draw("direction", period) % 2 ? 1 : -1;
  return {
    period,
    firm,
    headline: sign > 0 ? firm.up : firm.down,
    impact: sign * (120 + firm.risk * 85 + (draw("shock", period) % 200)),
  };
}
export function wave(
  key: string,
  tick: number,
  width: number,
  amplitude: number,
) {
  const segment = Math.floor(tick / width),
    offset = tick - segment * width;
  const at = (index: number) =>
    (draw(key, index) % (2 * amplitude + 1)) - amplitude;
  return Math.round(
    (at(segment) * (width - offset) + at(segment + 1) * offset) / width,
  );
}
// Integer hundredths of an ink unit. No account state, trade volume or mutable RNG.
function marketPoints(f: Firm, tick: number) {
  return (
    10000 +
    wave("town", tick, 96 * 9, 1100) +
    wave(f.id + "cycle", tick, 96 * 3, 850 * f.risk) +
    wave(f.id + "swing", tick, 20, 315 * f.risk) +
    wave(f.id + "pulse", tick, 3, 90 * f.risk) +
    wave(f.id + "tick", tick, 1, 35 * f.risk)
  );
}
export function legacyQuote(f: Firm, tick: number) {
  const event = news(Math.floor(tick / 24));
  const points =
    marketPoints(f, tick) + (event.firm.id === f.id ? event.impact : 0);
  return Math.max(200, Math.round((f.base * points) / 100));
}
export function dailyOffers(day: number) {
  const decor = [
    "linen",
    "blue",
    "cherry",
    "walnut",
    "birch",
    "smoke",
    "wine",
    "lilac",
    "lagoon",
    "indigo",
    "coral",
    "nebula",
  ];
  const gear = ["willow", "swift", "moon", "creek", "bay"];
  function pick(list: string[], k: string) {
    return list.splice(draw(k, day) % list.length, 1)[0];
  }
  return [pick(decor, "home1"), pick(decor, "home2"), pick(gear, "tackle")].map(
    (id, i) => ({ id, rate: 6 + (draw("deal" + i, day) % 3) }),
  );
}
export const weatherNames = ["晴朗", "多云", "细雨", "薄雾", "晚风"] as const;
export function weather(hour: number) {
  return weatherNames[draw("weather", hour) % weatherNames.length];
}
// One set of offline public rules. Historical v1 trades always use the original algorithm.
export const operations = {
  MT: ["日均出鱼量", "吨", 62, "养殖成本", "%", 68, "养殖"],
  QZ: ["日均订单", "笔", 1250, "竹材成本", "%", 47, "制造"],
  YX: ["运营航线", "条", 41, "燃油成本", "%", 39, "航运"],
  QY: ["日均销量", "册", 5210, "畅销书", "部", 28, "出版"],
  SM: ["在手订单", "份", 773, "木材成本", "%", 54, "制造"],
  XH: ["研究进度", "%", 65, "本期成果", "项", 12, "研究"],
  BY: ["日均客流", "人", 13000, "周转天数", "天", 35, "商贸"],
  GG: ["付费读者", "人", 24800, "作者断更率", "%", 24, "出版"],
} as const;
export const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
// A day is complete by the time its figures are used. Only that day's news feeds the books.
function operationsDay(f: Firm, day: number) {
  const [, , base, , , expense, sector] = operations[f.id];
  const industry = wave("sector/" + sector, day, 12, 1800);
  let events = 0;
  for (let k = 0; k < 4; k++) {
    const n = news(day * 4 + k);
    if (n.firm.id === f.id) events += n.impact;
  }
  const demand =
    10000 + industry + wave("sales/" + f.id, day, 6, 600 * f.risk) + events * 2;
  const efficiency = wave("ops/" + f.id, day, 9, 1000 + 500 * f.risk) + events;
  const volume = clamp(
    Math.round((base * demand) / 10000),
    1,
    operations[f.id][1] === "%" ? 100 : Infinity,
  );
  const positive = f.id === "QY" || f.id === "XH";
  const costs = Math.max(
    1,
    Math.round((expense * (10000 + (positive ? 1 : -1) * efficiency)) / 10000),
  );
  const margin =
    1500 +
    Math.round(
      (volume / base - 1) * 1800 +
        (positive ? 1 : -1) * (costs / expense - 1) * 4600,
    );
  const revenue = Math.round((f.base * 235 * volume) / base);
  return {
    revenue,
    profit: Math.round((revenue * margin) / 10000),
    volume,
    costs,
    industry,
  };
}
const dailyCache = new Map<string, ReturnType<typeof operationsDay>>();
export function accounts(f: Firm, day: number) {
  const key = f.id + "/" + day;
  const old = dailyCache.get(key);
  if (old) return old;
  if (dailyCache.size > 8192) dailyCache.clear();
  const data = operationsDay(f, day);
  dailyCache.set(key, data);
  return data;
}
export function report(f: Firm, day: number, read = accounts) {
  const [name, unit, , label, suffix, , sector] = operations[f.id];
  let revenue = 0,
    profit = 0,
    prior = 0;
  for (let i = 1; i <= 30; i++) {
    const d = read(f, day - i);
    revenue += d.revenue;
    profit += d.profit;
    prior += read(f, day - i - 30).revenue;
  }
  const last = read(f, day - 1),
    growth = Math.round((10000 * (revenue - prior)) / prior),
    margin = Math.round((profit * 10000) / revenue);
  const debt = clamp(
    3300 +
      f.risk * 360 +
      wave("leverage/" + f.id, day, 20, 1500) -
      Math.round((margin - 1500) / 3),
    500,
    9000,
  );
  const impact = clamp(
    Math.round(
      growth * 0.23 +
        (margin - 1500) * 0.62 +
        (4000 - debt) * 0.21 +
        last.industry * 0.22,
    ),
    -2800,
    2800,
  );
  const metrics: { label: string; value: number; unit: string }[] = [
    {
      label: name,
      value: Math.min(last.volume, unit === "%" ? 100 : Infinity),
      unit,
    },
    {
      label,
      value: Math.min(last.costs, suffix === "%" ? 100 : Infinity),
      unit: suffix,
    },
  ];
  if (f.id === "GG")
    metrics.push({
      label: "签约作者",
      value: Math.round(last.volume / 28),
      unit: "人",
    });
  return {
    revenue,
    profit,
    growth,
    margin,
    debt,
    impact,
    sector,
    metrics,
    industry: last.industry,
    reference: Math.round((f.base * (10000 + impact)) / 100),
  };
}
const reports = new Map<string, ReturnType<typeof report>>();
export function financials(f: Firm, day: number) {
  const key = f.id + "/" + day;
  const old = reports.get(key);
  if (old) return old;
  if (reports.size > 2048) reports.clear();
  const data = report(f, day);
  reports.set(key, data);
  return data;
}
export function effect(period: number, tick: number) {
  const n = news(period),
    elapsed = tick - period * 24;
  return elapsed < 0 || elapsed >= 96
    ? 0
    : Math.round((n.impact * (96 - elapsed)) / 96);
}
export function impactAt(f: Firm, tick: number) {
  let sum = 0;
  const start = Math.floor(tick / 24);
  for (let i = 0; i < 4; i++) {
    const p = start - i;
    if (news(p).firm.id === f.id) sum += effect(p, tick);
  }
  return sum;
}
export function quote(f: Firm, tick: number) {
  const impact =
    financials(f, Math.floor(tick / 96)).impact + impactAt(f, tick);
  return Math.max(
    200,
    Math.round((f.base * (marketPoints(f, tick) + impact)) / 100),
  );
}
export const weekOf = (tick: number) => Math.floor((tick - 384) / 672);
export const monday = (week: number) => week * 672 + 384;
// Dividend per share in hundredths of ink, from the seven completed days before Monday.
export function dividend(f: Firm, week: number) {
  const day = monday(week) / 96;
  let profit = 0;
  for (let i = 1; i <= 7; i++) profit += accounts(f, day - i).profit;
  return Math.max(0, Math.floor(profit / 400));
}
