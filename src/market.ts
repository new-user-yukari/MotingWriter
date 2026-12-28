import {
  quote,
  news,
  effect,
  board,
  comparable,
  issue,
  tickMs,
  type Firm,
} from "./listings";
import type { Order } from "./town";
export const priceText = (n: number) => (n / 100).toFixed(2);
export const signText = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2) + "%";
// Format the instant itself so historical and upcoming times use their own DST offsets.
const two = (n: number) => String(n).padStart(2, "0");
export function townTime(
  ms: number,
  format: "short" | "full" | "weekday" = "short",
) {
  const d = new Date(ms);
  const year = format === "short" ? "" : d.getFullYear() + "-";
  const day = two(d.getMonth() + 1) + "-" + two(d.getDate());
  const time = two(d.getHours()) + ":" + two(d.getMinutes());
  const weekday =
    format === "weekday" ? "（周" + "日一二三四五六"[d.getDay()] + "）" : "";
  return year + day + " " + time + weekday;
}
export const marketTime = (tick: number) => townTime(tick * tickMs);
export function riskStats(values: number[]) {
  let peak = values[0],
    drawdown = 0,
    less = 0,
    equal = 0,
    change = 0,
    squares = 0;
  const last = values[values.length - 1];
  for (const [i, v] of values.entries()) {
    peak = Math.max(peak, v);
    drawdown = Math.max(drawdown, (peak - v) / peak);
    if (v < last) less++;
    else if (v === last) equal++;
    if (i) {
      const delta = v / values[i - 1] - 1;
      change += delta;
      squares += delta * delta;
    }
  }
  const count = Math.max(1, values.length - 1);
  return {
    drawdown: 100 * drawdown,
    volatility:
      100 * Math.sqrt(Math.max(0, squares / count - (change / count) ** 2)),
    percentile: (100 * (less + equal / 2)) / values.length,
  };
}
export function marketIndex(tick: number) {
  const firms = board(tick);
  return (
    Math.round(
      (firms.reduce((s, f) => s + quote(f, tick) / (f.base * 100), 0) *
        100000) /
        firms.length,
    ) / 100
  );
}
export function overview(tick: number) {
  const ranked = board(tick)
    .map((f) => {
      const last = quote(f, tick),
        before = quote(f, comparable(f, tick));
      return { firm: f, price: last, change: (last / before - 1) * 100 };
    })
    .sort((a, b) => b.change - a.change);
  const values = Array.from({ length: 97 }, (_, i) =>
    marketIndex(tick - 96 + i),
  );
  return {
    ranked,
    values,
    index: values[96],
    change: (values[96] / values[0] - 1) * 100,
    up: ranked.filter((r) => r.change > 0),
    down: ranked.filter((r) => r.change < 0).reverse(),
    flat: ranked.filter((r) => !r.change),
  };
}
export function eventsFor(firm: Firm, first: number, tick: number) {
  const events = [];
  for (let p = Math.floor(tick / 24); p >= Math.ceil(first / 24); p--) {
    const event = news(p);
    if (event.firm.id !== firm.id) continue;
    const start = p * 24,
      end = start + 96;
    events.push({
      ...event,
      start,
      end,
      remaining: effect(p, tick),
      change:
        tick >= end
          ? (quote(firm, end - 1) / quote(firm, start - 1) - 1) * 100
          : undefined,
    });
  }
  return events;
}
export const lengths = [5, 10, 20] as const;
export function barsFor(f: Firm, tick: number, days: number) {
  const span = days === 1 ? 4 : days === 7 ? 16 : 96,
    first = Math.max(issue(f).since, tick - days * 96);
  const values = Array.from({ length: tick - first + 1 }, (_, i) =>
    quote(f, first + i),
  );
  const bars = [];
  const closes: number[] = [];
  const aligned = Math.floor(first / span) * span;
  for (
    let start = aligned - (lengths[2] - 1) * span;
    start < aligned;
    start += span
  )
    if (start + span - 1 >= issue(f).since)
      closes.push(quote(f, start + span - 1));
  for (let start = aligned; start <= tick; start += span) {
    const from = Math.max(start, first),
      to = Math.min(start + span - 1, tick);
    const range = values.slice(from - first, to - first + 1);
    const close = range.at(-1)!;
    closes.push(close);
    const averages = lengths.map(
      (k) =>
        closes.slice(-k).reduce((s, v) => s + v, 0) /
        Math.min(k, closes.length),
    );
    bars.push({
      from,
      to,
      open: range[0],
      close,
      high: Math.max(...range),
      low: Math.min(...range),
      averages,
    });
  }
  return {
    first,
    span,
    bars,
    values,
    stats: riskStats(values),
    high: Math.max(...values),
    low: Math.min(...values),
    events: eventsFor(f, first, tick),
  };
}
export function markerGroups(
  orders: Order[],
  firm: Firm,
  from: number,
  tick: number,
  span: number,
) {
  const groups = new Map<number, Order[]>();
  for (const o of orders) {
    if (o.company !== firm.id || o.tick < from || o.tick > tick) continue;
    const k = Math.floor(o.tick / span) - Math.floor(from / span);
    const list = groups.get(k) ?? [];
    list.push(o);
    groups.set(k, list);
  }
  return groups;
}
export function trendPath(values: number[], width: number, height: number) {
  const low = Math.min(...values),
    range = Math.max(0.01, Math.max(...values) - low);
  return values
    .map(
      (v, i) =>
        `${i ? "L" : "M"}${((i * width) / Math.max(1, values.length - 1)).toFixed(2)} ${(height - ((v - low) * height) / range).toFixed(2)}`,
    )
    .join(" ");
}
