// Offline balance sample: equal-sized trades on the same dates under both engines.
import {
  firms,
  marketStart,
  weekOf,
  quote,
  dividend,
  previousQuote,
  previousDividend,
} from "./world";
import { receipt } from "./town";
const days = 365 * 5;
const start = marketStart + 30 * 96;
for (const rules of [2, 3] as const) {
  const price = rules === 2 ? previousQuote : quote,
    pay = rules === 2 ? previousDividend : dividend;
  const stats = new Map<string, number[]>();
  for (const f of firms) {
    const values = new Int32Array((30 + days) * 96 + 1);
    for (let i = 0; i < values.length; i++)
      values[i] = price(f, marketStart + i);
    const weekly = Array.from(
      { length: Math.ceil((days + 365) / 7) + 2 },
      (_, i) => pay(f, weekOf(start) + i),
    );
    for (let day = 0; day < days; day++) {
      const t = start + day * 96,
        idx = t - marketStart,
        b = receipt(f, t, 100, "buy", rules),
        cost = b.gross + b.fee;
      let less = 0;
      for (let k = idx - 2880; k <= idx; k++)
        less += values[k] < b.price ? 1 : values[k] === b.price ? 0.5 : 0;
      for (const h of [1, 7, 30, 90, 365]) {
        const end = t + h * 96,
          s = receipt(f, end, 100, "sell", rules);
        let paid = 0;
        for (let w = weekOf(t) + 1; w <= weekOf(end); w++)
          paid += weekly[w - weekOf(start)];
        const net = (s.gross - s.fee + paid - cost) / cost;
        for (const label of [
          String(h),
          ...(less / 2881 < 0.1 ? [h + " low"] : []),
        ]) {
          if (!stats.has(label)) stats.set(label, []);
          stats.get(label)!.push(net);
        }
      }
    }
  }
  console.log(
    "rules",
    rules,
    "holding days | N | wins (%) | mean (%) | median (%)",
  );
  for (const [key, rows] of stats) {
    rows.sort((a, b) => a - b);
    const middle = Math.floor(rows.length / 2);
    const median =
      rows.length % 2 ? rows[middle] : (rows[middle] + rows[middle - 1]) / 2;
    console.log(
      key,
      rows.length,
      ((100 * rows.filter((r) => r > 0).length) / rows.length).toFixed(2),
      ((rows.reduce((a, b) => a + b, 0) * 100) / rows.length).toFixed(2),
      (100 * median).toFixed(2),
    );
  }
}
