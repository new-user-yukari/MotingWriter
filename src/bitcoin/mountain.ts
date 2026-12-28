import { applyPressure, pressure, shockOverlap } from "./mountainShocks";
import { draw, wave } from "../market/worldV2";

// BTC is a fictional ink-denominated instrument. Absolute UTC seconds are the
// only input to the price path. The stock exchange still uses 15-minute ticks.
export const BTC = "BTC";
export const secondOf = (at: number) => Math.floor(at / 1000);
export const fundingSeconds = 8 * 3600;
export const intervals = [5, 15, 60, 300, 900, 3600, 86400] as const;
export const mountainBatch = 90 * 86400;
export const quoteAgeLimit = 10;
export const slippageBp = 15;
export type Candle = {
  from: number;
  to: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

// Differences telescope across funding boundaries. An eight-hour payment made
// at the instant a position opens belongs to the preceding position only.
function fundingIndex(k: number) {
  return wave("ridge/funding", k, 7, 12) + wave("ridge/carry", k, 29, 22);
}
export function nextFunding(sec: number) {
  const k = Math.floor(sec / fundingSeconds) + 1;
  return { at: k * fundingSeconds, bp: fundingIndex(k) - fundingIndex(k - 1) };
}
export function fundingCost(
  at: number,
  sec: number,
  exposure: number,
  long: boolean,
) {
  const start = Math.floor(secondOf(at) / fundingSeconds);
  const end = Math.max(start, Math.floor(sec / fundingSeconds));
  const bp = fundingIndex(end) - fundingIndex(start);
  return Math.trunc((exposure * bp * (long ? 1 : -1)) / 10000) || 0;
}
function anchor(hour: number) {
  const points =
    wave("ridge/year", hour, 24 * 83, 2900) +
    wave("ridge/week", hour, 24 * 6, 1600) +
    wave("ridge/day", hour, 19, 580) +
    wave("ridge/fast", hour, 4, 200) +
    wave("ridge/hour", hour, 1, 56);
  return Math.round(6550000 * Math.exp(points / 10000));
}
// Each hour and minute has two internal extrema. Every child is bounded by
// its parent and touches both extremes at known seconds. Whole blocks can
// therefore be used for charts and trigger searches without approximating.
type Block = {
  open: number;
  high: number;
  low: number;
  close: number;
  first: number;
  last: number;
  a: number;
  b: number;
};
function block(
  n: number,
  open: number,
  close: number,
  high: number,
  low: number,
  key: string,
): Block {
  const bits = draw(key, n),
    up = !!(bits & 1),
    first = 2 + ((bits >>> 1) % 41),
    last = first + 2 + ((bits >>> 9) % (57 - first));
  return {
    open,
    close,
    high,
    low,
    first,
    last,
    a: up ? high : low,
    b: up ? low : high,
  };
}
function sample(b: Block, i: number, noise: number) {
  if (i === 0) return b.open;
  if (i === 59) return b.close;
  if (i === b.first) return b.a;
  if (i === b.last) return b.b;
  const [left, right, start, end] =
    i < b.first
      ? [0, b.first, b.open, b.a]
      : i < b.last
        ? [b.first, b.last, b.a, b.b]
        : [b.last, 59, b.b, b.close];
  const center = start + ((end - start) * (i - left)) / (right - left);
  return Math.round(Math.min(b.high, Math.max(b.low, center + noise)));
}
function cached<T>(limit: number, make: (i: number) => T) {
  const map = new Map<number, T>();
  return (i: number) => {
    const old = map.get(i);
    if (old !== undefined) return old;
    if (map.size >= limit) map.clear();
    const v = make(i);
    map.set(i, v);
    return v;
  };
}
const hourBlock = cached(4096, (h: number) => {
  const open = anchor(h),
    close = anchor(h + 1),
    u = draw("ridge/hour-range", h),
    jump = u % 45 === 0 ? 135 : 0;
  const high =
    Math.max(open, close) +
    Math.round((open * (15 + ((u >>> 7) % 68) + (u & 1 ? jump : 0))) / 10000);
  const low =
    Math.min(open, close) -
    Math.round((open * (15 + ((u >>> 16) % 68) + (u & 1 ? 0 : jump))) / 10000);
  return block(h, open, close, high, low, "ridge/hour-order");
});
const minuteBlock = cached(4096, (m: number) => {
  const h = Math.floor(m / 60),
    i = m - h * 60,
    b = hourBlock(h);
  const edge = (j: number) =>
    sample(
      b,
      j,
      (((draw("ridge/minute", h * 60 + j) % 2001) - 1000) * b.open) / 1100000,
    );
  const open = edge(i),
    close = i === 59 ? b.close : edge(i + 1),
    r = draw("ridge/range", m);
  const high = Math.min(
    b.high,
    Math.max(open, close) + Math.round((open * (2 + (r % 11))) / 10000),
  );
  const low = Math.max(
    b.low,
    Math.min(open, close) -
      Math.round((open * (2 + ((r >>> 13) % 11))) / 10000),
  );
  return block(m, open, close, high, low, "ridge/minute-order");
});
export type PriceRules = 5 | 6;
function originalPrice(sec: number) {
  const m = Math.floor(sec / 60),
    b = minuteBlock(m);
  const noise =
    (((draw("ridge/second", sec) % 2001) - 1000) * b.open) / 3600000;
  return sample(b, sec - m * 60, noise);
}
export function btcPrice(sec: number, rules: PriceRules = 6) {
  const original = originalPrice(sec);
  return rules === 5 ? original : applyPressure(original, pressure(sec));
}
// An extrema pair computed before a shock may miss a forced exit. Only affected
// minutes need a second-by-second scan. Hours combine the actual minute ranges.
function scaled(block: Block, sec: number) {
  const bp = pressure(sec);
  return {
    high: applyPressure(block.high, bp),
    low: applyPressure(block.low, bp),
  };
}
const eventMinute = cached(8192, (m: number) => {
  const from = m * 60;
  if (!shockOverlap(from, from + 59)) return scaled(minuteBlock(m), from);
  let high = 0,
    low = Infinity;
  for (let s = from; s < from + 60; s++) {
    const price = btcPrice(s);
    high = Math.max(high, price);
    low = Math.min(low, price);
  }
  return { high, low };
});
const eventHour = cached(4096, (h: number) => {
  const from = h * 3600;
  if (!shockOverlap(from, from + 3599)) return scaled(hourBlock(h), from);
  let high = 0,
    low = Infinity;
  for (let i = h * 60; i < h * 60 + 60; i++) {
    const b = eventMinute(i);
    high = Math.max(high, b.high);
    low = Math.min(low, b.low);
  }
  return { high, low };
});
function extremes(sec: number, width: 60 | 3600, rules: PriceRules) {
  if (width === 3600) return (rules === 5 ? hourBlock : eventHour)(sec / 3600);
  return (rules === 5 ? minuteBlock : eventMinute)(sec / 60);
}
// Only complete minutes and hours may be summarized. In particular, never
// include the future high or low of a still-forming candle.
export function btcRange(
  from: number,
  to: number,
  rules: PriceRules = 6,
): Candle {
  const open = btcPrice(from, rules),
    close = btcPrice(to, rules);
  let high = open,
    low = open;
  for (let t = from; t <= to;) {
    const width =
      t % 3600 === 0 && t + 3599 <= to
        ? 3600
        : t % 60 === 0 && t + 59 <= to
          ? 60
          : 1;
    if (width === 1) {
      const price = btcPrice(t, rules);
      high = Math.max(high, price);
      low = Math.min(low, price);
    } else {
      const b = extremes(t, width, rules);
      high = Math.max(high, b.high);
      low = Math.min(low, b.low);
    }
    t += width;
  }
  return { from, to, open, close, high, low };
}
export function btcCandles(
  sec: number,
  width: number,
  count = 48,
  rules: PriceRules = 6,
) {
  if (!intervals.some((n) => n === width)) throw Error("无效的行情周期");
  const start = Math.floor(sec / width) * width - (count - 1) * width;
  return Array.from({ length: count }, (_, k) => {
    const from = start + k * width;
    return btcRange(from, Math.min(sec, from + width - 1), rules);
  });
}
export function firstCrossing(
  from: number,
  to: number,
  hit: (price: number, sec: number) => boolean,
  rules: PriceRules = 6,
) {
  // Funding boundaries coincide with whole hours. Within one hour, the same
  // trigger thresholds apply to all prices in a block.
  for (let sec = from; sec <= to;) {
    if (sec % 3600 === 0 && sec + 3599 <= to) {
      const b = extremes(sec, 3600, rules);
      if (!hit(b.high, sec) && !hit(b.low, sec)) {
        sec += 3600;
        continue;
      }
    }
    if (sec % 60 === 0 && sec + 59 <= to) {
      const b = extremes(sec, 60, rules);
      if (!hit(b.high, sec) && !hit(b.low, sec)) {
        sec += 60;
        continue;
      }
    }
    if (hit(btcPrice(sec, rules), sec)) return sec;
    sec++;
  }
}
