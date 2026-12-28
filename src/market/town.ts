import {
  serialRevision,
  validSerials,
  type Serial,
  type SerialRequest,
} from "../publishing/serials";
import {
  pressLedger,
  pressRevision,
  validPress,
  type Press,
  type PressRequest,
} from "../publishing/press";
import { validCards, type CardRoom, type CardRequest } from "../leisure/blackjack";
import { walletState, type Wallet, type WalletRequest } from "../bitcoin/wallet";
import { validDistributions, type Dividends } from "./dividends";
import type { Author } from "../author/author";
import {
  clock,
  dayMs,
  dailyOffers,
  quote as oldQuote,
  legacyQuote,
  previousQuote,
  marketStart,
} from "./world";
import {
  resolveFirm,
  canOpen,
  isActive,
  issue,
  departure,
  quote,
  tickMs,
  type Firm,
  type Cause,
  type Listing,
} from "./listings";
import { finishMap, decorSlots } from "../leisure/room";
import { rods, waters, type Water, type Rod } from "../leisure/tackle";
import {
  TownError,
  emptyMoney,
  validContracts,
  type ContractBook,
  type ContractRequest,
} from "./contracts";
export { TownError };
export type Side = "buy" | "sell";
export type Order = {
  rules?: 2 | 3 | 4;
  exit?: Cause;
  tick: number;
  at: number;
  company: string;
  side: Side;
  units: number;
  price: number;
  gross: number;
  fee: number;
};
export type Town = {
  cards?: CardRoom;
  serials?: Serial[];
  press?: Press;
  wallet?: Wallet;
  dividends?: Dividends;
  contracts?: ContractBook;
  orders: Order[];
  deals: { day: number; id: string; rebate: number }[];
};
export type TownAction = { kind: "town"; revision: number } & (
  | { op: "trade"; company: string; units: number; side: Side; tick: number }
  | { op: "contract"; tick: number; request: ContractRequest }
  | { op: "cards"; request: CardRequest }
  | { op: "serial"; request: SerialRequest }
  | { op: "press"; request: PressRequest }
  | { op: "wallet"; request: WalletRequest }
  | { op: "shop"; id: string; day: number }
);
export const revision = (t?: Town) =>
  t
    ? (t.cards?.revision ?? 0) +
      t.orders.length +
      t.deals.length +
      serialRevision(t.serials) +
      pressRevision(t.press) +
      (t.contracts?.revision ?? 0) +
      (t.wallet?.log.length ?? 0)
    : 0;
export function goods(day: number) {
  return dailyOffers(day).map(({ id, rate }) => {
    const decor = finishMap.get(id),
      rod = Object.hasOwn(rods, id) ? rods[id as Rod] : undefined;
    const item = decor ?? rod ?? waters[id as Water];
    return {
      id,
      rate,
      price: Math.round((item.cost * rate) / 10),
      cost: item.cost,
      name: item.name,
      category: decor ? decorSlots[decor.slot] : rod ? "鱼竿" : "钓场",
      slot: decor
        ? ("decor" as const)
        : rod
          ? ("rod" as const)
          : ("water" as const),
      colors: decor?.colors,
    };
  });
}
export type Product = ReturnType<typeof goods>[number];
export function owned(a: Author, item: Product) {
  if (item.slot === "decor") return a.room?.owned.includes(item.id) ?? false;
  const gear = a.fishing?.gear;
  return (
    !!gear &&
    (item.slot === "rod"
      ? gear.rods.includes(item.id as Rod)
      : gear.waters.includes(item.id as Water))
  );
}
export function receipt(
  firm: Firm,
  tick: number,
  units: number,
  side: Side,
  rules: 1 | 2 | 3 | 4 = 4,
) {
  if (
    !Number.isInteger(units) ||
    units < 1 ||
    units > 9999 ||
    !["buy", "sell"].includes(side)
  )
    throw new TownError("请输入 1 到 9999 的整数股数。");
  const f = issue(firm);
  const price =
      rules === 4
        ? quote(f, tick)
        : rules === 1
          ? legacyQuote(f.lane, tick)
          : rules === 2
            ? previousQuote(f.lane, tick)
            : oldQuote(f.lane, tick),
    amount = price * units;
  const gross =
    side === "buy" ? Math.ceil(amount / 100) : Math.floor(amount / 100);
  const fee = Math.max(1, Math.ceil(amount / 50000));
  return { company: firm.id, side, tick, units, price, gross, fee };
}
export type Position = { units: number; cost: number; profit: number };
export function portfolio(
  orders: Order[],
  onSale?: (order: Order, profit: number) => void,
) {
  const holdings = new Map<string, Position>();
  let bought = 0,
    sold = 0,
    fees = 0;
  for (const o of orders) {
    const p = holdings.get(o.company) ?? { units: 0, cost: 0, profit: 0 };
    if (o.side === "buy") {
      p.units += o.units;
      p.cost += o.gross + o.fee;
      bought += o.gross;
    } else {
      if (o.exit && o.units !== p.units)
        throw new TownError("退市清算股数不符。");
      if (o.units > p.units) throw new TownError("持股不足，无法卖出。");
      const basis =
        o.units === p.units ? p.cost : Math.round((p.cost * o.units) / p.units);
      p.units -= o.units;
      p.cost -= basis;
      const profit = o.gross - o.fee - basis;
      p.profit += profit;
      onSale?.(o, profit);
      sold += o.gross;
    }
    fees += o.fee;
    holdings.set(o.company, p);
  }
  return { holdings, bought, sold, fees };
}
function liquidate(f: Listing, units: number): Order {
  const end = departure(f);
  return {
    company: f.id,
    rules: 4,
    exit: end.cause,
    tick: end.at,
    at: end.at * tickMs,
    price: end.price,
    units,
    side: "sell",
    gross: Math.floor((end.price * units) / 100),
    fee: 0,
  };
}
export function exitsDue(orders: Order[], tick: number) {
  const due: Order[] = [];
  for (const [id, p] of portfolio(orders).holdings) {
    if (!p.units) continue;
    const f = resolveFirm(id)!;
    if (tick >= departure(f).at) due.push(liquidate(f, p.units));
  }
  return due.sort((a, b) => a.at - b.at);
}
export function nextDeparture(orders: Order[]) {
  let tick = Infinity;
  for (const [id, p] of portfolio(orders).holdings)
    if (p.units) tick = Math.min(tick, departure(resolveFirm(id)!).at);
  return tick;
}
export function trade(
  town: Town,
  action: Extract<TownAction, { op: "trade" }>,
  ink: number,
  at: number,
) {
  const tick = clock(at).tick,
    firm = resolveFirm(action.company);
  if (!firm || action.tick !== tick)
    throw new TownError("行情已刷新，请重新核对价格。");
  if (!isActive(firm, tick)) throw new TownError("该期股票已退市或尚未上市。");
  if (action.side === "buy" && !canOpen(firm, tick))
    throw new TownError("退市整理期只能卖出。");
  const order: Order = {
    ...receipt(firm, tick, action.units, action.side),
    at,
    rules: tick > marketStart ? 4 : 2,
  };
  if (order.side === "buy" && order.gross + order.fee > ink)
    throw new TownError("可用墨水不足，未成交。");
  if (
    order.side === "sell" &&
    (portfolio(town.orders).holdings.get(firm.id)?.units ?? 0) < order.units
  )
    throw new TownError("持股不足，无法卖出。");
  return order;
}
export function validTown(a: Author) {
  const ledger = {
    ...emptyMoney(),
    ...pressLedger(),
    cardStake: 0,
    cardReturn: 0,
    serialIncome: 0,
    btcBuy: 0,
    btcSell: 0,
    btcFee: 0,
    stockBuy: 0,
    stockSell: 0,
    stockExit: 0,
    stockFee: 0,
    townRebate: 0,
    stockDividend: 0,
  };
  for (const d of Object.values(a.days))
    for (const k of Object.keys(ledger) as (keyof typeof ledger)[]) {
      const e = d.entries[k];
      if (e) {
        if (
          e.xp ||
          !e.ink ||
          [
            "cardStake",
            "pressInvest",
            "pressEntry",
            "pressWages",
            "pressRent",
            "pressAdvance",
            "pressPrint",
            "pressReprint",
            "btcBuy",
            "btcFee",
            "stockFee",
            "stockBuy",
            "contractMargin",
            "contractFee",
            "contractRepay",
          ].includes(k) !==
            e.ink < 0
        )
          return false;
        ledger[k] += e.ink;
      }
    }
  const t = a.town;
  if (t === undefined) return Object.values(ledger).every((v) => v === 0);
  if (
    !t ||
    !Array.isArray(t.orders) ||
    !Array.isArray(t.deals) ||
    t.deals.length > 17
  )
    return false;
  try {
    let savings = 0;
    const ids = new Set<string>();
    for (const d of t.deals) {
      if (
        !Number.isSafeInteger(d.day) ||
        Math.abs(d.day) > 8.64e15 / dayMs ||
        ids.has(d.id)
      )
        return false;
      const item = goods(d.day).find((x) => x.id === d.id);
      if (!item || !owned(a, item) || d.rebate !== item.cost - item.price)
        return false;
      ids.add(d.id);
      savings += d.rebate;
    }
    for (const o of t.orders) {
      const f = resolveFirm(o.company);
      if (
        !f ||
        !Number.isSafeInteger(o.at) ||
        Math.abs(o.at) > 8.64e15 ||
        clock(o.at).tick !== o.tick
      )
        return false;
      if (o.exit !== undefined) {
        if (o.rules !== 4 || !Number.isSafeInteger(o.units) || o.units < 1)
          return false;
        const r = liquidate(f, o.units);
        if (
          o.side !== "sell" ||
          o.exit !== r.exit ||
          o.at !== r.at ||
          o.price !== r.price ||
          o.gross !== r.gross ||
          o.fee !== 0
        )
          return false;
        continue;
      }
      if (o.rules === 4) {
        if (!isActive(f, o.tick) || (o.side === "buy" && !canOpen(f, o.tick)))
          return false;
      } else if (
        f.serial ||
        (o.rules !== undefined && o.rules !== 2 && o.rules !== 3)
      )
        return false;
      const r = receipt(f, o.tick, o.units, o.side, o.rules ?? 1);
      if (o.price !== r.price || o.gross !== r.gross || o.fee !== r.fee)
        return false;
    }
    const purse = walletState(t.wallet);
    const p = portfolio(t.orders);
    return (
      validCards(t.cards, -ledger.cardStake, ledger.cardReturn) &&
      validSerials(t.serials, ledger.serialIncome) &&
      validPress(t.press, purse, ledger, t.serials) &&
      ledger.btcBuy === purse.btcBuy &&
      ledger.btcFee === purse.btcFee &&
      ledger.btcSell === purse.btcSell &&
      p.fees === -ledger.stockFee &&
      p.bought === -ledger.stockBuy &&
      p.sold === ledger.stockSell + ledger.stockExit &&
      t.orders.reduce((sum, o) => sum + (o.exit ? o.gross : 0), 0) ===
        ledger.stockExit &&
      validDistributions(t, ledger.stockDividend) &&
      validContracts(t.contracts, ledger) &&
      savings === ledger.townRebate
    );
  } catch {
    return false;
  }
}
