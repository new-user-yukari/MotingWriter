import { rightsId, rightsLot } from "../storage/manuscripts";
import { btcPrice, secondOf, quoteAgeLimit, slippageBp } from "./mountain";
import { draw, dayMs } from "../market/worldV2";
import { TownError } from "../market/contracts";

// All BTC quantities are integer 1/10000 coins. Quoted prices and cost basis
// are hundredths of ink. Only exchanges post whole ink to the author ledger.
export const coinScale = 10000;
export const roundMs = 6 * 3600000;
export const roundOf = (at: number) => Math.floor(at / roundMs);
export const hammer = (round: number) => (round + 1) * roundMs;
export const coinText = (units: number) => (units / coinScale).toFixed(4);
export function parseCoins(value: string) {
  const s = value.trim();
  if (!/^(?:\d+(?:\.\d{0,4})?|\.\d{1,4})$/.test(s)) return NaN;
  const [whole, part = ""] = s.split(".");
  return Number(whole) * coinScale + Number(part.padEnd(4, "0"));
}
export const valueCents = (units: number, sec: number) =>
  Math.round((units * btcPrice(sec)) / coinScale);
const series = ["山色", "潮汐", "花时", "星夜"] as const;
const titles = [
  ["松风晓岚", "千峰暮雪", "赤霞归雁", "金顶云海"],
  ["落日渡口", "潮来无声", "月泊白帆", "浮灯海岸"],
  ["春庭初绽", "枫映寒潭", "紫藤小径", "夜樱满月"],
  ["星河入梦", "北境微光", "流星之丘", "长夜极光"],
];
export const prints = titles.flatMap((names, k) =>
  names.map((name, i) => ({
    id: `view-${k}-${i}`,
    name,
    series: series[k],
    kind: k,
    style: i,
    price: [12, 22, 36, 52][i] + k * 2,
    exclusive: i === 3,
  })),
);
export type Print = (typeof prints)[number];
export function printOf(id: string) {
  const p = prints.find((p) => p.id === id);
  if (!p) throw new TownError("找不到这幅窗景。");
  return p;
}
export function nightOffers(day: number) {
  const pool = prints.filter((p) => !p.exclusive);
  return [0, 1, 2].map(
    (i) => pool.splice(draw("bazaar/v1/" + i, day) % pool.length, 1)[0],
  );
}
export function lotFor(round: number) {
  const pool = prints.filter((p) => p.exclusive);
  return pool[draw("auction/v1", round) % pool.length];
}
export function auctionItem(round: number, id?: string) {
  return id === rightsId(round) ? rightsLot(round) : lotFor(round);
}
export const opening = (p: Pick<Print, "price">) => Math.round(p.price * 0.6);
const collectors = [
  ["青砚", 0, 88],
  ["听潮客", 1, 101],
  ["花枝", 2, 95],
  ["观星人", 3, 108],
  ["山间邮差", 0, 63],
  ["白鹭", 1, 76],
] as const;
// Each buyer submits an independent proxy bid at a deterministic moment.
export function bidders(
  round: number,
  item: Pick<Print, "price" | "id" | "kind">,
  at: number,
  consign = false,
) {
  const key = `auction/v1/${consign ? "resale" : "lot"}/${item.id}/`;
  return collectors
    .map(([name, taste, purse], i) => {
      const salt = key + i;
      const arrives =
        round * roundMs + (draw(salt + "time", round) % (roundMs - 1000));
      const budget = Math.floor(
        (purse * (65 + (draw(salt + "purse", round) % 36))) / 100,
      );
      const preference = taste === item.kind ? 30 : 0;
      const bid = Math.min(
        budget,
        Math.floor(
          (item.price *
            (52 + preference + (draw(salt + "value", round) % 75))) /
            100,
        ),
      );
      return { name, arrives, bid, taste: series[taste] };
    })
    .filter((b) => b.arrives <= at)
    .sort((a, b) => b.bid - a.bid || a.arrives - b.arrives);
}
export type Offer = { round: number; item: string; amount: number; at: number };
export function auctionState(
  round: number,
  at: number,
  offer?: Offer,
  consign = false,
  itemId = offer?.item,
) {
  const item =
      consign && offer ? printOf(offer.item) : auctionItem(round, itemId),
    reserve = consign && offer ? offer.amount : opening(item);
  const bids = bidders(
    round,
    item,
    Math.min(hammer(round) - 1, at),
    consign,
  ).filter((b) => b.bid >= reserve);
  const ranking: { name: string; at: number; amount: number }[] = bids.map(
    (b) => ({ name: b.name, at: b.arrives, amount: b.bid }),
  );
  if (
    !consign &&
    offer &&
    offer.item === item.id &&
    offer.round === round &&
    offer.at <= at
  )
    ranking.push({ name: "我", at: offer.at, amount: offer.amount });
  ranking.sort((a, b) => b.amount - a.amount || a.at - b.at);
  const winner = ranking[0],
    price = winner
      ? Math.min(
          winner.amount,
          Math.max(reserve, (ranking[1]?.amount ?? 0) + 1),
        )
      : reserve;
  return {
    item,
    reserve,
    price,
    winner: winner?.name,
    participants: ranking.map((b) => b.name),
  };
}
export type WalletRequest =
  | { type: "buy" | "sell"; units: number; sec: number }
  | { type: "shop"; item: string; day: number }
  | { type: "bid" | "list"; item: string; round: number; amount: number }
  | { type: "display"; item: string };
type Result = { type: "hammer"; round: number; side: "bid" | "list" };
type Command = WalletRequest | Result;
export type Entry = {
  at: number;
  request: Command;
  units: number;
  ink: number;
  fee: number;
  winner?: string;
  commission?: number;
};
export type Wallet = { version: 1; log: Entry[] };
export type CoinFlow = {
  at: number;
  delta: number;
  basis: number;
  profit: number;
  rights: boolean;
  purchase: number;
  resale: number;
  type: Command["type"];
};
function blank() {
  return {
    units: 0,
    basis: 0,
    realized: 0,
    owned: new Set<string>(),
    rights: new Map<string, { at: number; units: number; cents: number }>(),
    display: "",
    bid: undefined as Offer | undefined,
    list: undefined as Offer | undefined,
    bids: new Set<number>(),
    sales: new Set<number>(),
    bought: new Set<string>(),
    btcBuy: 0,
    btcSell: 0,
    btcFee: 0,
  };
}
export type Purse = ReturnType<typeof blank>;
export const free = (s: Purse) => s.units - (s.bid?.amount ?? 0);
export const nextHammer = (s: Purse) =>
  Math.min(
    s.bid ? hammer(s.bid.round) : Infinity,
    s.list ? hammer(s.list.round) : Infinity,
  );
const integer = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 1000000;
export function spotBill(units: number, buy: boolean, sec: number) {
  if (!integer(units))
    throw new TownError("请输入 0.0001～100 BTC，最多四位小数。");
  const price = btcPrice(sec),
    amount = units * price;
  const ink = buy ? -Math.ceil(amount / 1000000) : Math.floor(amount / 1000000);
  const fee = Math.ceil(amount / 1000000000);
  return { price, ink, fee, net: ink - fee };
}
function apply(
  s: Purse,
  r: Command,
  at: number,
  visit?: (f: CoinFlow) => void,
): Entry {
  if (!Number.isSafeInteger(at) || Math.abs(at) > 8.64e15)
    throw new TownError("记录时间无效。");
  const sec = secondOf(at),
    e: Entry = { at, request: r, units: 0, ink: 0, fee: 0 };
  let rights = false;
  if (r.type !== "hammer" && nextHammer(s) <= at)
    throw new TownError("本场拍卖已结束，请先结算。");
  if (r.type === "buy" || r.type === "sell") {
    const buy = r.type === "buy",
      bill = spotBill(r.units, buy, sec);
    if (
      !Number.isSafeInteger(r.sec) ||
      r.sec > sec ||
      sec - r.sec > quoteAgeLimit ||
      Math.abs(bill.price - btcPrice(r.sec)) * 10000 >
        btcPrice(r.sec) * slippageBp
    )
      throw new TownError("BTC 报价已变化，请重新确认。");
    if (!buy && free(s) < r.units)
      throw new TownError("可用 BTC 不足，竞拍冻结的部分无法卖出。");
    e.units = buy ? r.units : -r.units;
    e.ink = bill.ink;
    e.fee = bill.fee;
    if (buy) s.btcBuy += bill.ink;
    else s.btcSell += bill.ink;
    s.btcFee -= bill.fee;
  } else if (r.type === "shop") {
    if (
      r.day !== Math.floor(at / dayMs) ||
      !nightOffers(r.day).some((x) => x.id === r.item)
    )
      throw new TownError("夜市已换货，请重新选择。");
    const key = r.day + "/" + r.item;
    if (s.owned.has(r.item) || s.bought.has(key))
      throw new TownError("这幅窗景已收藏或今日已购买。");
    e.units = -printOf(r.item).price;
    s.owned.add(r.item);
    s.bought.add(key);
  } else if (r.type === "display") {
    if (
      typeof r.item !== "string" ||
      (r.item && (!s.owned.has(r.item) || s.list?.item === r.item)) ||
      r.item === s.display
    )
      throw new TownError("请选择可展示的藏品。");
    s.display = r.item;
  } else if (r.type === "bid" || r.type === "list") {
    if (roundOf(at) !== r.round)
      throw new TownError("场次已变化，请重新核对。");
    if (!integer(r.amount))
      throw new TownError("请输入 0.0001～100 BTC，最多四位小数。");
    const offer = { round: r.round, item: r.item, amount: r.amount, at };
    if (r.type === "bid") {
      if (
        r.item !== auctionItem(r.round, r.item).id ||
        (s.bid && s.bid.item !== r.item) ||
        s.owned.has(r.item) ||
        s.bids.has(r.round) ||
        (s.bid && s.bid.round !== r.round)
      )
        throw new TownError("本场无法竞拍该拍品，每场只能选择一件。");
      const current = auctionState(r.round, at, s.bid, false, r.item);
      if (
        r.amount <= (s.bid?.amount ?? 0) ||
        r.amount < current.price + (current.winner ? 1 : 0)
      )
        throw new TownError("请提高出价上限。");
      if (r.amount > s.units) throw new TownError("钱包余额不足。");
      s.bid = offer;
    } else {
      if (
        s.list ||
        s.sales.has(r.round) ||
        !s.owned.has(r.item) ||
        s.display === r.item
      )
        throw new TownError("每场可委托一件，请先从书房取下藏品。");
      s.list = offer;
    }
  } else if (r.type === "hammer") {
    if (r.side !== "bid" && r.side !== "list")
      throw new TownError("场次无效。");
    const offer = s[r.side];
    if (
      !offer ||
      offer.round !== r.round ||
      at !== hammer(r.round) ||
      at !== nextHammer(s)
    )
      throw new TownError("拍卖结算记录无效。");
    const sale = r.side === "list",
      result = auctionState(r.round, at, offer, sale);
    e.winner = result.winner ?? "流拍";
    if (!sale) {
      s.bid = undefined;
      s.bids.add(r.round);
      if (result.winner === "我") {
        e.units = -result.price;
        rights = offer.item === rightsId(r.round);
        if (rights)
          s.rights.set(offer.item, {
            at,
            units: result.price,
            cents: valueCents(result.price, sec),
          });
        else s.owned.add(offer.item);
      }
    } else {
      s.list = undefined;
      s.sales.add(r.round);
      if (result.winner) {
        s.owned.delete(offer.item);
        e.commission = Math.ceil(result.price * 0.05);
        e.units = result.price - e.commission;
      }
    }
  } else throw new TownError("无效的钱包操作。");
  if (free(s) + e.units < 0) throw new TownError("可用 BTC 不足。");
  const spent = e.units < 0 ? valueCents(-e.units, sec) : 0,
    received = e.units > 0 ? valueCents(e.units, sec) : 0;
  const basis =
    e.units < 0
      ? -Math.round(s.basis * (-e.units / s.units))
      : e.units > 0
        ? e.ink
          ? (-e.ink + e.fee) * 100
          : received
        : 0;
  const profit =
    e.units < 0 ? (e.ink ? (e.ink - e.fee) * 100 : spent) + basis : 0;
  s.units += e.units;
  s.basis += basis;
  s.realized += profit;
  if (
    !Number.isSafeInteger(s.units) ||
    s.units > 100000000 ||
    !Number.isSafeInteger(s.basis) ||
    s.basis < 0
  )
    throw new TownError("钱包金额超出范围。");
  if (e.units)
    visit?.({
      at,
      delta: e.units,
      basis,
      profit,
      rights,
      purchase: e.ink ? 0 : spent,
      resale: e.ink ? 0 : received,
      type: r.type,
    });
  return e;
}
export function walletState(wallet?: Wallet, visit?: (f: CoinFlow) => void) {
  const s = blank();
  if (wallet === undefined) return s;
  if (wallet?.version !== 1 || !Array.isArray(wallet.log))
    throw new TownError("钱包格式无效。");
  for (const saved of wallet.log) {
    const expected = apply(s, saved.request, saved.at, visit);
    if (
      saved.units !== expected.units ||
      saved.ink !== expected.ink ||
      saved.fee !== expected.fee ||
      saved.winner !== expected.winner ||
      saved.commission !== expected.commission
    )
      throw new TownError("钱包流水与交易记录不符。");
  }
  return s;
}
export function walletMove(
  wallet: Wallet | undefined,
  r: WalletRequest,
  at: number,
  ink: number,
  debt: number,
) {
  if (!["buy", "sell", "shop", "bid", "list", "display"].includes(r?.type))
    throw new TownError("无效的钱包操作。");
  if (debt && ["buy", "shop", "bid"].includes(r.type))
    throw new TownError("请先还清合约欠款。");
  const s = walletState(wallet),
    e = apply(s, r, at);
  if (e.ink - e.fee + ink < 0) throw new TownError("可用墨水不足。");
  return {
    wallet: { version: 1 as const, log: [...(wallet?.log ?? []), e] },
    entry: e,
  };
}
export function settleWallet(
  wallet: Wallet | undefined,
  at: number,
): Wallet | undefined {
  if (!wallet) return;
  const s = walletState(wallet);
  if (nextHammer(s) > at) return wallet;
  const log = [...wallet.log];
  while (nextHammer(s) <= at) {
    const end = nextHammer(s),
      side = s.bid && hammer(s.bid.round) === end ? "bid" : "list";
    const offer = s[side]!;
    log.push(apply(s, { type: "hammer", side, round: offer.round }, end));
  }
  return { version: 1, log };
}
