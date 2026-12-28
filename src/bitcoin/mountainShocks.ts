import { draw } from "../market/worldV2";

// Each slot contains one public event. Start, shape and residual pressure depend
// only on the slot, never on account balances, orders or which chart is open.
export const eventSlot = 7200;
const kinds = [
  "whale",
  "buy",
  "cascade",
  "break",
  "break",
  "panic",
  "rush",
  "wick",
  "thin",
] as const;
type Kind = (typeof kinds)[number];
export type Shock = {
  slot: number;
  start: number;
  end: number;
  kind: Kind;
  side: number;
  before: number;
  after: number;
  amplitude: number;
  turn: number;
};
const plans = new Map<number, Shock>();
function residual(slot: number) {
  return (draw("summit/close", slot) % 241) - 120;
}
export function plan(slot: number): Shock {
  const old = plans.get(slot);
  if (old) return old;
  const kind = kinds[draw("summit/kind", slot) % kinds.length];
  const length =
    kind === "wick"
      ? 24 + (draw("summit/width", slot) % 42)
      : 90 + (draw("summit/width", slot) % 271);
  const start =
    slot * eventSlot +
    60 +
    (draw("summit/start", slot) % (eventSlot - length - 120));
  const before = residual(slot - 1),
    after = residual(slot);
  const side =
    kind === "whale" || kind === "panic"
      ? -1
      : kind === "buy" || kind === "rush"
        ? 1
        : draw("summit/side", slot) % 2
          ? 1
          : -1;
  const size = draw("summit/scale", slot);
  const amplitude =
    kind === "panic" || kind === "rush"
      ? 260 + (size % 320)
      : kind === "cascade"
        ? 180 + (size % 255)
        : kind === "thin"
          ? 65 + (size % 105)
          : 85 + (size % 180);
  const turn = 0.28 + (draw("summit/turn", slot) % 29) / 100;
  const result = {
    slot,
    start,
    end: start + length - 1,
    kind,
    side,
    before,
    after,
    amplitude,
    turn,
  };
  if (plans.size >= 4096) plans.clear();
  plans.set(slot, result);
  return result;
}
function lerp(x: number, a: number, b: number) {
  return a + x * (b - a);
}
function segment(x: number, turn: number, peak: number, end: number) {
  return x <= turn
    ? lerp(x / turn, 0, peak)
    : lerp((x - turn) / (1 - turn), peak, end);
}
// Persistent offsets change only during the shock. Between events a positive
// constant factor preserves every high/low in the original price hierarchy.
export function pressure(sec: number) {
  const e = plan(Math.floor(sec / eventSlot));
  if (sec < e.start) return e.before;
  if (sec >= e.end) return e.after;
  const n = sec - e.start,
    x = n / (e.end - e.start),
    a = e.side * e.amplitude,
    d = e.after - e.before;
  const jitter = ((draw("summit/micro", sec) % 2001) - 1000) / 1000;
  const noise = jitter * e.amplitude * 0.065 * (1 - x);
  let step: number;
  switch (e.kind) {
    case "whale":
    case "buy":
      // A block order consumes successive layers of liquidity in a few seconds.
      step =
        x < 0.06
          ? a * (0.45 + (0.55 * x) / 0.06)
          : lerp(Math.sqrt((x - 0.06) / 0.94), a, d);
      break;
    case "cascade": {
      const stairs = [0.08, 0.23, 0.51, 0.78, 1];
      step =
        x < e.turn
          ? a * stairs[Math.floor((5 * x) / e.turn)]
          : lerp((x - e.turn) / (1 - e.turn), a, d);
      break;
    }
    case "break": {
      // Some attempts hold and some reverse. The tape names a failed breakout
      // only after a reversal has actually occurred.
      const retrace =
        draw("summit/follow", e.slot) % 3 !== 0 ? -a * 0.67 : a * 0.8;
      step =
        x < 0.75
          ? segment(x / 0.75, e.turn, a, retrace)
          : lerp((x - 0.75) * 4, retrace, d);
      break;
    }
    case "panic":
    case "rush": {
      const peak = e.turn + 0.24;
      step =
        x < peak
          ? a * Math.pow(x / peak, 1.4)
          : lerp((x - peak) / (1 - peak), a, d);
      step += a * 0.12 * Math.sin(x * 32) * (1 - x);
      break;
    }
    case "wick": {
      const spike = Math.max(0, 1 - Math.abs(x - e.turn) * 9);
      step = d * x + a * spike * spike;
      break;
    }
    case "thin": {
      const gap =
        ((draw("summit/gap", Math.floor(sec / 4)) % 2001) - 1000) / 1000;
      step = d * x + a * gap * (1 - x) * 0.82;
      break;
    }
  }
  return e.before + Math.round(step + noise);
}
export function shockOverlap(from: number, to: number) {
  const e = plan(Math.floor(from / eventSlot));
  return (
    Math.floor(to / eventSlot) !== e.slot || (from <= e.end && to >= e.start)
  );
}
export function applyPressure(price: number, bp: number) {
  return Math.round((price * (10000 + bp)) / 10000);
}
