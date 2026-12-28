import {
  marketStart,
  previousDividend,
  dividend as oldDividend,
  monday,
  weekOf,
} from "./world";
import { board, dividend, resolveFirm, isActive } from "./listings";
import type { Town } from "./town";
export type Distribution = {
  rules?: 3 | 4;
  week: number;
  company: string;
  units: number;
  perShare: number;
  orders: number;
};
export type Dividends = {
  through: number;
  remainder: number;
  credited: number;
  lines: Distribution[];
};
// A payment belongs to the Monday just reached. Consume orders in append order:
// a clock rollback never moves a later sale in front of an earlier purchase.
export function distribute(t: Town, tick: number): Dividends | undefined {
  const prev = t.dividends,
    end = weekOf(tick);
  if (!t.orders.length) return prev;
  const first = (prev?.through ?? weekOf(t.orders[0].tick)) + 1;
  if (first > end) return prev;
  const quantities = new Map<string, number>();
  let index = 0,
    total = prev?.remainder ?? 0;
  const lines = [...(prev?.lines ?? [])];
  // Avoid a long UI stall for extreme calendar jumps. Another refresh continues from the cursor.
  const through = Math.min(end, first + 519);
  for (let week = first; week <= through; week++) {
    while (index < t.orders.length && t.orders[index].tick < monday(week)) {
      const o = t.orders[index++];
      quantities.set(
        o.company,
        (quantities.get(o.company) ?? 0) +
          (o.side === "buy" ? o.units : -o.units),
      );
    }
    for (const f of board(monday(week))) {
      const units = quantities.get(f.id) ?? 0;
      if (!units) continue;
      const perShare = dividend(f, week);
      lines.push({
        ...(monday(week) > marketStart ? { rules: 4 as const } : {}),
        week,
        company: f.id,
        units,
        perShare,
        orders: index,
      });
      total += units * perShare;
    }
  }
  return {
    through,
    remainder: total % 100,
    credited: (prev?.credited ?? 0) + Math.floor(total / 100),
    lines,
  };
}
export function validDistributions(t: Town, credited: number) {
  const d = t.dividends;
  if (d === undefined) return credited === 0;
  if (
    !d ||
    !Number.isSafeInteger(d.through) ||
    Math.abs(d.through) > 15000000 ||
    !Array.isArray(d.lines) ||
    !t.orders.length ||
    d.through <= weekOf(t.orders[0].tick) ||
    d.credited !== credited
  )
    return false;
  const positions = new Map<string, number>(),
    seen = new Set<string>();
  let index = 0,
    week = -Infinity,
    total = 0;
  for (const row of d.lines) {
    const f = resolveFirm(row.company),
      key = row.week + "/" + row.company;
    if (
      !f ||
      !Number.isSafeInteger(row.week) ||
      row.week > d.through ||
      row.week < week ||
      !Number.isSafeInteger(row.orders) ||
      row.orders < index ||
      row.orders > t.orders.length ||
      !Number.isSafeInteger(row.units) ||
      row.units < 1 ||
      seen.has(key)
    )
      return false;
    while (index < row.orders) {
      const o = t.orders[index++];
      if (o.tick >= monday(row.week)) return false;
      positions.set(
        o.company,
        (positions.get(o.company) ?? 0) +
          (o.side === "buy" ? o.units : -o.units),
      );
    }
    if (
      row.units !== positions.get(f.id) ||
      (row.rules === 4
        ? !isActive(f, monday(row.week)) ||
          row.perShare !== dividend(f, row.week)
        : !!f.serial ||
          (row.rules !== undefined && row.rules !== 3) ||
          row.perShare !==
            (row.rules === 3 ? oldDividend : previousDividend)(
              f.lane,
              row.week,
            ))
    )
      return false;
    seen.add(key);
    week = row.week;
    total += row.units * row.perShare;
  }
  return (
    Number.isSafeInteger(total) &&
    total % 100 === d.remainder &&
    Math.floor(total / 100) === d.credited
  );
}
