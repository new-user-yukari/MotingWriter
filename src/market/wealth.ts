import type { Author } from "../author/author";
import { valueCents, walletState } from "../bitcoin/wallet";
import { portfolio, type Town, type Position } from "./town";
import { BTC, secondOf } from "../bitcoin/mountain";
import {
  contractFirm,
  contractPrice,
  exitMark,
  mark,
  type Contract,
} from "./contracts";
import { clock, quote } from "./listings";
import { dayDate } from "../editor/writingStats";

// Only a sale or a closed position is a completed trade. Use the exact cost
// allocation used by the spot portfolio, including partial sales and fees.
type Trade = {
  company: string;
  at: number;
  kind: "spot" | "long" | "short" | "btc";
  net: number;
  forced: boolean;
};
function tradesOf(town?: Town) {
  const trades: Trade[] = [];
  portfolio(town?.orders ?? [], (o, net) =>
    trades.push({
      company: o.company,
      at: o.at,
      kind: "spot",
      net,
      forced: false,
    }),
  );
  let debt = 0,
    peakDebt = 0,
    repaid = 0,
    forgiven = 0,
    bankruptcies = 0,
    comeback = 0;
  for (const e of town?.contracts?.history ?? []) {
    if (e.kind === "exit") {
      const p = e.position,
        result = exitMark(e);
      if (bankruptcies && result.net > 0) comeback = 1;
      debt += result.shortfall;
      peakDebt = Math.max(peakDebt, debt);
      trades.push({
        company: p.company,
        at: e.at,
        kind: p.direction,
        net: result.net,
        forced: e.reason === "liquidated",
      });
    } else {
      debt -= e.amount + e.forgiven;
      if (e.kind === "repay") repaid += e.amount;
      forgiven += e.forgiven;
      if (e.kind === "bankrupt") bankruptcies++;
    }
  }
  return { trades, peakDebt, repaid, forgiven, bankruptcies, comeback };
}
export function economyFacts(town?: Town) {
  const { trades, repaid, comeback } = tradesOf(town);
  const sales = trades.filter((t) => t.kind === "spot"),
    closed = trades.filter((t) => t.kind !== "spot");
  // Reuse settled wallet records. Spending BTC and selling collectibles must
  // never count as profitable spot sales or as stock trades.
  const wallet = town?.wallet;
  let btcWins = 0;
  if (wallet?.log.some((e) => e.request.type === "sell"))
    walletState(wallet, (entry) => {
      if (entry.type === "sell" && entry.profit > 0) btcWins++;
    });
  const prints = new Set<string>();
  let btcBuys = 0,
    btcLots = 0;
  for (const { request, units } of wallet?.log ?? []) {
    if (request.type === "buy") btcBuys++;
    if (request.type === "shop") prints.add(request.item);
    if (request.type === "hammer" && request.side === "bid" && units < 0)
      btcLots++;
  }
  return {
    btcBuys,
    btcWins,
    btcPrints: prints.size,
    btcLots,
    btcCloses:
      town?.contracts?.history.filter(
        (e) =>
          e.kind === "exit" &&
          e.position.company === BTC &&
          e.reason === "manual",
      ).length ?? 0,
    cardGames: town?.cards?.stats.rounds ?? 0,
    cardNaturals: town?.cards?.stats.naturals ?? 0,
    cardFive: town?.cards?.stats.five ?? 0,
    cardTies: town?.cards?.stats.ties ?? 0,
    sales: sales.length,
    soldFirms: new Set(sales.map((t) => contractFirm(t.company).name)).size,
    dividends: town?.dividends?.credited ?? 0,
    wins: trades.filter((t) => t.net > 0).length,
    bestTrade: trades.reduce((best, t) => Math.max(best, t.net), 0),
    closes: closed.length,
    winningSides: new Set(closed.filter((t) => t.net > 0).map((t) => t.kind))
      .size,
    repaid,
    gain: Math.max(
      0,
      trades.reduce((n, t) => n + t.net, 0) + (town?.dividends?.credited ?? 0),
    ),
    brokeEven: trades.filter((t) => t.net === 0).length,
    forced: closed.filter((t) => t.forced).length,
    comeback,
  };
}
export function assets(
  ink: number,
  holdings: Map<string, Position>,
  town: Town | undefined,
  tick: number,
  second = tick * 900,
) {
  const book = town?.contracts;
  const spot =
    [...holdings].reduce(
      (total, [id, h]) =>
        total + (h.units ? quote(contractFirm(id), tick) * h.units : 0),
      0,
    ) / 100;
  const equity = (book?.positions ?? []).reduce((total, p) => {
    const time = p.company === BTC ? second : tick;
    return total + mark(p, contractPrice(p, time), time).equity;
  }, 0);
  const debt = book?.debt ?? 0;
  const coins = walletState(town?.wallet).units;
  const btc = coins ? valueCents(coins, second) / 100 : 0;
  return {
    ink,
    spot,
    btc,
    equity,
    debt,
    net: Math.round((ink + spot + btc + equity - debt) * 100) / 100,
  };
}
const flows = () => ({
  writing: 0,
  sign: 0,
  badges: 0,
  fishing: 0,
  dividends: 0,
  spot: 0,
  contracts: 0,
  btc: 0,
  collections: 0,
  press: 0,
  serial: 0,
  cards: 0,
  other: 0,
  spending: 0,
  forgiven: 0,
});
type Flows = ReturnType<typeof flows>;
type Day = {
  units: Map<string, number>;
  coinUnits: number;
  coinBasis: number;
  cost: number;
  opens: Contract[];
  closes: Contract[];
  flow: Flows;
  trades: Trade[];
};
function blankDay(): Day {
  return {
    units: new Map(),
    coinUnits: 0,
    coinBasis: 0,
    cost: 0,
    opens: [],
    closes: [],
    flow: flows(),
    trades: [],
  };
}
function addLedger(flow: Flows, k: string, v: number) {
  // Trading principal and debt repayments are transfers. A loss is already in net P&L.
  if (k === "stockDividend") flow.dividends += v;
  else if (
    k.startsWith("btc") ||
    k.startsWith("stock") ||
    k.startsWith("contract")
  )
    return;
  else if (k === "cardStake" || k === "cardReturn") flow.cards += v;
  else if (k === "serialIncome") flow.serial += v;
  else if (k.startsWith("press")) flow.press += v;
  else if (k === "townRebate") flow.spending -= v;
  else if (v < 0) flow.spending -= v;
  else if (k === "sign" || k === "month") flow.sign += v;
  else if (k.startsWith("badge:")) flow.badges += v;
  else if (k === "fishSale") flow.fishing += v;
  else if (k === "goal" || k.startsWith("words") || k.startsWith("time"))
    flow.writing += v;
  else flow.other += v;
}
function midnight(d: Date, offset = 0) {
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset);
}
export const reportRanges = ["今日", "本周", "本月", "累计"] as const;
export type Range = (typeof reportRanges)[number];
export type Point = {
  day: number;
  net: number;
  floating: number;
  flow: Flows;
  trades: Trade[];
};
export function wealthReport(a: Author, now: number) {
  const date = new Date(now),
    today = midnight(date),
    tick = clock(now).tick;
  const since = {
    今日: today,
    本周: midnight(date, -((date.getDay() + 6) % 7)),
    本月: +new Date(date.getFullYear(), date.getMonth(), 1),
    累计: -Infinity,
  };
  const changes = new Map<number, Day>();
  let rolledBack = false;
  const row = (at: number) => {
    if (at > now + 999) rolledBack = true;
    const day = Math.min(today, midnight(new Date(at)));
    let d = changes.get(day);
    if (!d) {
      d = blankDay();
      changes.set(day, d);
    }
    return d;
  };
  for (const [key, d] of Object.entries(a.days)) {
    const { flow } = row(midnight(dayDate(key)));
    for (const [k, e] of Object.entries(d.entries)) addLedger(flow, k, e.ink);
  }
  const { trades, peakDebt, bankruptcies, repaid, forgiven } = tradesOf(a.town);
  // Preserve append order for sales after a clock rollback, even across midnight.
  let previous = -Infinity;
  const spotDates: number[] = [];
  for (const o of a.town?.orders ?? []) {
    if (o.at < previous) rolledBack = true;
    previous = Math.max(previous, o.at);
    if (o.side === "sell") spotDates.push(previous);
    const d = row(previous),
      buy = o.side === "buy";
    d.units.set(
      o.company,
      (d.units.get(o.company) ?? 0) + (buy ? o.units : -o.units),
    );
    d.cost += buy ? o.gross + o.fee : o.fee - o.gross;
  }
  let sale = 0;
  for (const tr of trades) {
    const d = row(tr.kind === "spot" ? spotDates[sale++] : tr.at);
    d.trades.push(tr);
    if (tr.kind === "spot") {
      d.flow.spot += tr.net;
      d.cost += tr.net;
    } else d.flow.contracts += tr.net;
  }
  for (const e of a.town?.contracts?.history ?? []) {
    if (e.kind === "exit") {
      if (e.position.at > e.at) rolledBack = true;
      row(Math.min(e.at, e.position.at)).opens.push(e.position);
      row(e.at).closes.push(e.position);
    } else if (e.forgiven) row(e.at).flow.forgiven += e.forgiven;
  }
  for (const p of a.town?.contracts?.positions ?? []) row(p.at).opens.push(p);
  let coinDate = -Infinity;
  walletState(a.town?.wallet, (entry) => {
    if (entry.at < coinDate) rolledBack = true;
    coinDate = Math.max(coinDate, entry.at);
    const d = row(coinDate);
    d.coinUnits += entry.delta;
    d.coinBasis += entry.basis;
    d.flow.btc += entry.profit / 100;
    if (entry.rights) d.flow.press -= entry.purchase / 100;
    else d.flow.collections += (entry.resale - entry.purchase) / 100;
    if (entry.type === "sell")
      d.trades.push({
        company: BTC,
        at: entry.at,
        kind: "btc",
        net: entry.profit / 100,
        forced: false,
      });
  });
  let first = today;
  for (const day of changes.keys()) first = Math.min(first, day);
  const days = new Set(changes.keys());
  // Calendar jumps can span millennia. Keep all transaction dates and daily marks
  // for the most recent ten years, without allocating a row per skipped century.
  const limit = midnight(date, -3650);
  for (
    let day = Math.max(first, limit);
    day <= today;
    day = midnight(new Date(day), 1)
  )
    days.add(day);
  const points: Point[] = [],
    held = new Map<string, number>(),
    open = new Set<Contract>();
  let coins = 0,
    coinBasis = 0;
  let basis = 0,
    earned = 0,
    peak = -Infinity;
  for (const day of [...days].sort((a, b) => a - b)) {
    const d = changes.get(day) ?? blankDay(),
      f = d.flow;
    for (const [id, n] of d.units) {
      const next = (held.get(id) ?? 0) + n;
      if (next) held.set(id, next);
      else held.delete(id);
    }
    basis += d.cost;
    for (const p of d.opens) open.add(p);
    for (const p of d.closes) open.delete(p);
    const t = day === today ? tick : clock(midnight(new Date(day), 1) - 1).tick;
    coins += d.coinUnits;
    coinBasis += d.coinBasis;
    const sec = secondOf(day === today ? now : midnight(new Date(day), 1) - 1);
    let cents = (coins ? valueCents(coins, sec) : 0) - coinBasis - basis * 100;
    for (const [id, n] of held) cents += n * quote(contractFirm(id), t);
    for (const p of open) {
      const time =
        p.company === BTC
          ? secondOf(day === today ? now : midnight(new Date(day), 1) - 1)
          : t;
      cents += 100 * mark(p, contractPrice(p, time), time).net;
    }
    earned +=
      f.writing +
      f.sign +
      f.badges +
      f.fishing +
      f.press +
      f.cards +
      f.serial +
      f.other -
      f.spending +
      f.forgiven +
      f.dividends +
      f.spot +
      f.contracts +
      f.btc +
      f.collections;
    const net = (Math.round(earned * 100) + cents) / 100;
    peak = Math.max(net, peak);
    points.push({ day, net, floating: cents / 100, flow: f, trades: d.trades });
  }
  const last = points.at(-1)!;
  return {
    points,
    last,
    peak,
    peakDebt,
    forced: trades.filter((t) => t.forced).length,
    bankruptcies,
    repaid,
    forgiven,
    rolledBack,
    sparse: first < limit,
    since,
  };
}
export type WealthReport = ReturnType<typeof wealthReport>;
export function periodReport(report: WealthReport, range: Range) {
  const start = report.since[range],
    i = report.points.findIndex((p) => p.day >= start);
  const prior = report.points[i - 1];
  const rows = report.points.slice(i),
    flow = flows();
  let wins = 0,
    count = 0,
    best: Trade | undefined,
    worst: Trade | undefined,
    forced = 0,
    drawdown = 0,
    high = prior?.net ?? 0;
  for (const p of rows) {
    for (const k of Object.keys(flow) as (keyof Flows)[]) flow[k] += p.flow[k];
    high = Math.max(high, p.net);
    if (high > 0) drawdown = Math.max(drawdown, ((high - p.net) / high) * 100);
    for (const tr of p.trades) {
      count++;
      if (tr.forced) forced++;
      if (tr.net > 0) {
        wins++;
        if (!best || tr.net > best.net) best = tr;
      }
      if (tr.net < 0 && (!worst || tr.net < worst.net)) worst = tr;
    }
  }
  flow.btc = Math.round(flow.btc * 100) / 100;
  flow.press = Math.round(flow.press * 100) / 100;
  flow.collections = Math.round(flow.collections * 100) / 100;
  const realized = flow.spot + flow.contracts + flow.dividends + flow.btc;
  const floating =
    Math.round((report.last.floating - (prior?.floating ?? 0)) * 100) / 100;
  return {
    rows,
    flow,
    wins,
    count,
    best,
    worst,
    forced,
    drawdown,
    realized,
    floating,
    profit: realized + floating,
    change: Math.round((report.last.net - (prior?.net ?? 0)) * 100) / 100,
  };
}
