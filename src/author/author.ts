import {
  achievements,
  canWear,
  badgeKey,
  validFacts,
  emptyShelfFacts,
  type ShelfFacts,
} from "./achievements";
import {
  emptyFishing,
  fishMove,
  validFishing,
  castCost,
  type Fishing,
  type FishAction,
} from "../leisure/fishing";
import {
  changeRoom,
  RoomError,
  validRoom,
  type Room,
  type RoomAction,
} from "../leisure/room";
import {
  TownError,
  goods,
  exitsDue,
  owned,
  revision,
  portfolio,
  trade,
  validTown,
  type Town,
  type TownAction,
} from "../market/town";
import {
  btcRules,
  contractLabels,
  contractMove,
  settleBook,
  behind,
  type ContractMoney,
  type ContractBook,
} from "../market/contracts";
import {
  postChapter,
  originalOf,
  serialTitleId,
  lastReading,
  nextReading,
  settleSerials,
  serialReport,
  type SerialSource,
} from "../publishing/serials";
import { cardMove } from "../leisure/blackjack";
import { pressLabels, pressMove, settlePress } from "../publishing/press";
import { settleWallet, walletMove, walletState } from "../bitcoin/wallet";
import { distribute } from "../market/dividends";
import { clock } from "../market/world";
import { BTC, btcPrice, quoteAgeLimit, secondOf, slippageBp } from "../bitcoin/mountain";
import { localDay } from "../editor/counts";
import { dayDate, monthDates } from "../editor/writingStats";
export const titles = [
  [1, "初执笔者"],
  [5, "文字学徒"],
  [10, "故事编织者"],
  [20, "职业码字人"],
  [30, "世界构筑者"],
  [50, "命运执笔人"],
  [80, "万象记录者"],
  [100, "造物主"],
] as const;
export const wordSteps = [
  [1000, 10, 50],
  [3000, 20, 100],
  [5000, 30, 150],
  [10000, 50, 300],
] as const;
export const timeSteps = [
  [30, 10, 50],
  [60, 20, 100],
  [120, 30, 150],
] as const;
export const signSteps = [
  [3, 30],
  [7, 50],
  [14, 100],
  [21, 150],
  [28, 300],
] as const;
export const minute = 60000,
  signInk = 20;
export const goalReward = { ink: 30, xp: 100 };
export const baseWords = { unit: 100, ink: 2, xp: 10 };
export const baseTime = { unit: 10 * minute, ink: 5, xp: 20 };
type Reward = { unread?: boolean; label: string; ink: number; xp: number };
type AuthorDay = {
  night?: boolean;
  words: number;
  ms: number;
  entries: Record<string, Reward>;
};
export type Author = {
  version: 1;
  fishing?: Fishing;
  room?: Room;
  town?: Town;
  goal: number;
  title: number | string;
  carryWords: number;
  carryMs: number;
  days: Record<string, AuthorDay>;
};
export type AuthorAction =
  | { kind: "settle" }
  | TownAction
  | RoomAction
  | FishAction
  | { kind: "review"; facts: ShelfFacts }
  | { kind: "seen" }
  | { kind: "sign" }
  | { kind: "goal"; value: number }
  | { kind: "title"; value: number | string };
export type WritingCredit = {
  night?: boolean;
  date: string;
  words: number;
  ms: number;
};
export type AuthorView = { data?: Author; error?: string; unlocked?: string[] };
export function newAuthor(): Author {
  return {
    version: 1,
    goal: 3000,
    title: 0,
    carryWords: 0,
    carryMs: 0,
    days: {},
  };
}
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
const dayKey = (key: string) =>
  typeof key === "string" &&
  /^\d{4}-\d{1,2}-\d{1,2}$/.test(key) &&
  localDay(dayDate(key)) === key;
const record = (v: unknown) =>
  !!v && typeof v === "object" && !Array.isArray(v);
export const validGoal = (n: number) => natural(n) && n > 0 && n <= 999999;
export function validAuthor(a: Author) {
  if (!(
    a?.version === 1 &&
    validGoal(a.goal) &&
    natural(a.carryWords) &&
    a.carryWords < baseWords.unit &&
    natural(a.carryMs) &&
    a.carryMs < baseTime.unit &&
    record(a.days) &&
    Object.entries(a.days).every(
      ([date, d]) =>
        dayKey(date) &&
        natural(d?.words) &&
        (d.night === undefined || typeof d.night === "boolean") &&
        natural(d.ms) &&
        record(d.entries) &&
        Object.entries(d.entries).every(
          ([key, e]) =>
            typeof e?.label === "string" &&
            (e.unread === undefined || typeof e.unread === "boolean") &&
            (key === "fishCast"
              ? natural(-e.ink) &&
                e.ink < 0 &&
                e.ink % castCost === 0 &&
                e.xp === 0
              : [
                    "fishWater",
                    "fishBait",
                    "fishRod",
                    "roomDecor",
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
                    "stockBuy",
                    "stockFee",
                    "contractMargin",
                    "contractFee",
                    "contractRepay",
                  ].includes(key)
                ? natural(-e.ink) && e.ink < 0 && e.xp === 0
                : natural(e.ink)) &&
            (key !== "fishSale" || (a.fishing !== undefined && e.xp === 0)) &&
            natural(e.xp),
        ),
    )
  ))
    return false;
  const { ink, xp } = balance(a);
  const expenditure = (key: string) =>
    Object.values(a.days).reduce(
      (total, d) => total - (d.entries[key]?.ink ?? 0),
      0,
    );
  const spent = expenditure("fishCast");
  return (
    natural(xp) &&
    natural(ink) &&
    validFishing(a.fishing, spent, {
      fishWater: expenditure("fishWater"),
      fishRod: expenditure("fishRod"),
      fishBait: expenditure("fishBait"),
    }) &&
    validRoom(a, expenditure("roomDecor")) &&
    validTown(a) &&
    validTitle(a, a.title, xp)
  );
}
function validTitle(a: Author, value: number | string, xp = balance(a).xp) {
  return typeof value === "string"
    ? canWear(a, value)
    : value === 0 ||
        titles.some(([lv]) => lv === value && lv <= rank(xp).level);
}
export function balance(a: Author, date?: string) {
  let ink = 0,
    xp = 0;
  for (const d of date ? [a.days[date]] : Object.values(a.days)) {
    if (!d) continue;
    for (const e of Object.values(d.entries)) {
      ink += e.ink;
      xp += e.xp;
    }
  }
  return { ink, xp };
}
export function rank(xp: number) {
  let level = 1,
    need = 300,
    progress = xp;
  while (progress >= need && level < 100) {
    progress -= need;
    need += 100;
    level++;
  }
  return {
    level,
    need,
    progress,
    name: titles.findLast(([lv]) => lv <= level)![1],
  };
}
export function checkIns(a: Author, date: string) {
  const today = dayDate(date);
  const signed = (d: Date) => !!a.days[localDay(d)]?.entries.sign;
  const month = monthDates(today).filter(signed).length;
  const cursor = new Date(today);
  if (!signed(cursor)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (signed(cursor)) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { month, streak, done: signed(today) };
}
// Dated ledger with one entry per reward type per day. Never recalculate old awards.
function editDay(a: Author, date: string) {
  const old = a.days[date];
  const day: AuthorDay = {
    ...(old?.night ? { night: true } : {}),
    words: old?.words ?? 0,
    ms: old?.ms ?? 0,
    entries: { ...old?.entries },
  };
  a.days[date] = day;
  return day;
}
function checkGoal(day: AuthorDay, goal: number) {
  if (day.words >= goal)
    day.entries.goal ??= { label: `每日目标 · ${goal} 字`, ...goalReward };
}
// The reward itself proves unlock, so a retry cannot grant the same badge twice.
export function grantAchievements(
  a: Author,
  facts: ShelfFacts = emptyShelfFacts,
  date = localDay(),
  scope: "all" | "economy" = "all",
): Author {
  if (!validFacts(facts)) throw Error("无效的书架数据");
  const grants = achievements(a, facts, date).filter(
    (b) =>
      !b.date &&
      b.progress >= b.target &&
      (scope === "all" || b.id.startsWith("economy")),
  );
  if (!grants.length) return a;
  const next = { ...a, days: { ...a.days } };
  const day = editDay(next, date);
  for (const b of grants)
    day.entries[badgeKey(b.id)] = {
      label: "成就 · " + b.name,
      ink: b.ink,
      xp: 0,
      unread: true,
    };
  return next;
}
export function unreadBadges(a?: Author) {
  const result: string[] = [];
  if (a)
    for (const d of Object.values(a.days))
      for (const [k, entry] of Object.entries(d.entries))
        if (k.startsWith("badge:") && entry.unread) result.push(k.slice(6));
  return result;
}
// A rod charge or sale and its fishing state are committed by the same atomic file write.
export function updateFishing(
  a: Author,
  action: FishAction,
  now = Date.now(),
  random: () => number = Math.random,
): Author {
  if (action.op === "star" && a.room?.fish.includes(action.id))
    throw new RoomError("请先在我的书房中将这条鱼移出水族箱，再取消收藏。");
  const { next, amount } = fishMove(
    a.fishing ?? emptyFishing(),
    action,
    balance(a).ink,
    now,
    random,
  );
  const result = { ...a, fishing: next, days: { ...a.days } };
  const date = localDay(new Date(now));
  function post(key: string, name: string, value: number) {
    const entries = editDay(result, date).entries;
    entries[key] = {
      ink: (entries[key]?.ink ?? 0) + value,
      xp: 0,
      label: "钓鱼 · " + name,
    };
  }
  if (action.op === "cast") {
    post("fishCast", "抛竿", -castCost);
    if (amount < -castCost) post("fishBait", "鱼饵", amount + castCost);
  } else if (action.op === "sell") post("fishSale", "出售渔获", amount);
  else if (action.op === "equip" && amount < 0) {
    if (action.slot === "water") post("fishWater", "解锁钓场", amount);
    else post("fishRod", "购买鱼竿", amount);
  }
  return result;
}
export function settleDividends(a: Author, at = Date.now()): Author {
  const town = a.town;
  if (!town) return a;
  const dividends = distribute(town, clock(at).tick);
  if (!dividends || dividends === town.dividends) return a;
  const next = { ...a, days: { ...a.days }, town: { ...town, dividends } };
  const gain = dividends.credited - (town.dividends?.credited ?? 0);
  if (gain > 0) {
    const entries = editDay(next, localDay(new Date(at))).entries;
    entries.stockDividend = {
      label: "小镇 · 现金分红",
      ink: (entries.stockDividend?.ink ?? 0) + gain,
      xp: 0,
    };
  }
  return next;
}
function applyContracts(
  a: Author,
  change: { book: ContractBook; money: ContractMoney },
  at: number,
): Author {
  const { book, money } = change;
  const town = a.town ?? { orders: [], deals: [] };
  const next = {
    ...a,
    town: { ...town, contracts: book },
    days: { ...a.days },
  };
  const keys = (Object.keys(money) as (keyof ContractMoney)[]).filter(
    (k) => money[k],
  );
  if (keys.length) {
    const entries = editDay(next, localDay(new Date(at))).entries;
    for (const k of keys)
      entries[k] = {
        ink: (entries[k]?.ink ?? 0) + money[k],
        label: contractLabels[k],
        xp: 0,
      };
  }
  return next;
}
export function settleTown(a: Author, at = Date.now()): Author {
  const wallet = settleWallet(a.town?.wallet, at);
  if (wallet && a.town && wallet !== a.town.wallet)
    a = { ...a, town: { ...a.town, wallet } };
  const due = a.town?.orders.length
    ? exitsDue(a.town.orders, clock(at).tick)
    : [];
  if (due.length && a.town) {
    a = {
      ...a,
      days: { ...a.days },
      town: { ...a.town, orders: [...a.town.orders, ...due] },
    };
    const amount = due.reduce((s, o) => s + o.gross, 0);
    if (amount) {
      const entries = editDay(a, localDay(new Date(at))).entries;
      entries.stockExit = {
        label: "小镇 · 退市清算",
        ink: (entries.stockExit?.ink ?? 0) + amount,
        xp: 0,
      };
    }
  }
  const next = settleDividends(a, at);
  const book = next.town?.contracts;
  const change = book && settleBook(book, clock(at).tick, secondOf(at));
  const current = change ? applyContracts(next, change, at) : next;
  if (!current.town) return current;
  const list = current.town.serials;
  const serials =
    list && nextReading(list) <= at ? settleSerials(list, at) : undefined;
  const settled =
    current.town.press &&
    settlePress(
      current.town.press,
      at,
      balance(current).ink,
      current.town.contracts?.debt ?? 0,
      (deadline) =>
        serials && list ? settleSerials(list, deadline).income : 0,
    );
  if (!settled && !serials) return current;
  const result = {
    ...current,
    days: { ...current.days },
    town: {
      ...current.town,
      ...(settled ? { press: settled.press } : {}),
      ...(serials ? { serials: serials.series } : {}),
    },
  };
  if (serials?.income) postSerial(result, at, serials.income);
  if (!settled) return result;
  for (const [key, amount] of [
    ["pressSales", settled.income],
    ["pressScreen", settled.share],
    ["pressPrize", settled.prize],
    ["pressWages", -settled.wages],
    ["pressRent", -settled.rent],
  ] as const) {
    if (!amount) continue;
    const entries = editDay(result, localDay(new Date(at))).entries;
    entries[key] = {
      label: pressLabels[key],
      ink: (entries[key]?.ink ?? 0) + amount,
      xp: 0,
    };
  }
  return result;
}
function postSerial(a: Author, at: number, amount: number) {
  const entries = editDay(a, localDay(new Date(at))).entries;
  entries.serialIncome = {
    label: "连载 · 章节订阅",
    ink: (entries.serialIncome?.ink ?? 0) + amount,
    xp: 0,
  };
}
export function updateTown(
  a: Author,
  action: TownAction,
  at = Date.now(),
  source?: SerialSource,
): Author {
  if (revision(a.town) !== action.revision)
    throw new TownError(
      action.op === "press" || action.op === "serial"
        ? "账目已更新，请核对金额后再试。"
        : "持仓或商品已经变化，请核对后再试。",
    );
  const town = a.town ?? { orders: [], deals: [] };
  const ink = balance(a).ink;
  const tick = clock(at).tick;
  if (behind(town.contracts, tick, secondOf(at)))
    throw new TownError("正在补结离线行情，请稍后再试。");
  if (action.op === "serial") {
    const r = action.request,
      list = town.serials ?? [],
      series = list.find((s) => s.book === r?.book);
    if (r?.type === "post") {
      const sent = town.press?.books.find(
        (b) => b.id === serialTitleId(r.book),
      );
      if (sent && at < sent.signed)
        throw new TownError("当前时间早于本书的送交记录。");
      const updated = postChapter(series, r, at, source);
      const serials = series
        ? list.map((s) => (s === series ? updated : s))
        : [...list, updated];
      const earnings =
        serialReport(updated).income -
        (series ? serialReport(series).income : 0);
      const result = { ...a, town: { ...town, serials }, days: { ...a.days } };
      if (earnings) postSerial(result, at, earnings);
      return result;
    }
    if (
      r?.type !== "submit" ||
      !series ||
      !Number.isSafeInteger(at) ||
      at < lastReading(series) ||
      at > 8.64e15 - 9 * 86400000
    )
      throw new TownError("请核对连载作品与时间。");
    const press = town.press;
    if (!press) throw new TownError("请先创办出版社。");
    const id = serialTitleId(series.book);
    if (press.books.some((b) => b.id === id))
      throw new TownError("本书已交给出版社。");
    const entry = { id, original: originalOf(series, at), signed: at, term: 0 };
    return {
      ...a,
      town: { ...town, press: { ...press, books: [...press.books, entry] } },
    };
  }
  if (action.op === "contract") {
    if ("company" in action.request && action.request.company === BTC) {
      const now = secondOf(at),
        shown = action.tick;
      const feed = btcRules(
        action.request.type === "open"
          ? undefined
          : town.contracts?.positions.find((p) => p.company === BTC),
      );
      if (
        !Number.isSafeInteger(shown) ||
        shown > now ||
        now - shown > quoteAgeLimit ||
        Math.abs(btcPrice(now, feed) - btcPrice(shown, feed)) * 10000 >
          btcPrice(shown, feed) * slippageBp
      )
        throw new TownError("BTC 报价已变化，请重新确认。");
    } else if (action.tick !== tick)
      throw new TownError("行情已刷新，请重新核对合约价格。");
    if (action.request.type === "bankrupt" && town.cards?.active)
      throw new TownError("请先完成夜航牌馆的牌局。");
    const hasShares =
      action.request.type === "bankrupt" &&
      ([...portfolio(town.orders).holdings.values()].some((h) => h.units > 0) ||
        walletState(town.wallet).units > 0 ||
        !!walletState(town.wallet).list);
    return applyContracts(
      a,
      contractMove(town.contracts, action.request, ink, hasShares, at),
      at,
    );
  }
  const date = localDay(new Date(at));
  const next = { ...a, days: { ...a.days } };
  const entries = editDay(next, date).entries;
  function post(key: string, label: string, value: number) {
    entries[key] = { ink: (entries[key]?.ink ?? 0) + value, label, xp: 0 };
  }
  if (action.op === "cards") {
    const { room, debit, credit } = cardMove(
      town.cards,
      action.request,
      ink,
      town.contracts?.debt ?? 0,
      at,
    );
    if (debit) post("cardStake", "夜航牌馆 · 下注", -debit);
    if (credit) post("cardReturn", "夜航牌馆 · 返还与派彩", credit);
    if (
      !Number.isSafeInteger(entries.cardStake?.ink ?? 0) ||
      !Number.isSafeInteger(entries.cardReturn?.ink ?? 0)
    )
      throw new TownError("本日账目已达上限。");
    return { ...(debit || credit ? next : a), town: { ...town, cards: room } };
  }
  if (action.op === "press") {
    const {
      press,
      key,
      cost,
      receipt = 0,
      bill,
    } = pressMove(
      town.press,
      walletState(town.wallet),
      action.request,
      at,
      ink,
      town.contracts?.debt ?? 0,
    );
    if (key) post(key, pressLabels[key], receipt - cost);
    if (bill?.wages) post("pressWages", pressLabels.pressWages, -bill.wages);
    if (bill?.rent) post("pressRent", pressLabels.pressRent, -bill.rent);
    return { ...(cost || receipt ? next : a), town: { ...town, press } };
  }
  if (action.op === "wallet") {
    const { wallet, entry } = walletMove(
      town.wallet,
      action.request,
      at,
      ink,
      town.contracts?.debt ?? 0,
    );
    if (entry.ink < 0) post("btcBuy", "妖怪之山 · 买入 BTC", entry.ink);
    if (entry.ink > 0) post("btcSell", "妖怪之山 · 卖出 BTC", entry.ink);
    if (entry.fee) post("btcFee", "妖怪之山 · 现货手续费", -entry.fee);
    return { ...(entry.ink ? next : a), town: { ...town, wallet } };
  }
  if (action.op === "trade") {
    if (action.side === "buy" && town.contracts?.debt)
      throw new TownError("请先还清合约欠款，仍可卖出现货。");
    const order = trade(town, action, ink, at);
    if (order.side === "buy") post("stockBuy", "小镇 · 买入股票", -order.gross);
    else post("stockSell", "小镇 · 卖出股票", order.gross);
    post("stockFee", "小镇 · 交易手续费", -order.fee);
    return { ...next, town: { ...town, orders: [...town.orders, order] } };
  }
  if (action.op !== "shop" || action.day !== clock(at).day)
    throw new TownError("商店已经刷新，请重新选择。");
  const deal = goods(action.day).find((v) => v.id === action.id);
  if (!deal || owned(a, deal) || town.deals.some((d) => d.id === deal.id))
    throw new TownError("商品不在今日特惠中或已经拥有。");
  if (deal.price > ink) throw new TownError("墨水不足，未购买。");
  // Book the public rebate on the same copy as the original full-price unlock.
  const rebate = deal.cost - deal.price;
  post("townRebate", "小镇 · 今日特惠返还", rebate);
  const applied =
    deal.slot === "decor"
      ? updateAuthor(
          next,
          {
            kind: "room",
            revision: a.room?.revision ?? 0,
            op: "finish",
            id: deal.id,
            buy: true,
          },
          date,
        )
      : updateFishing(
          next,
          {
            kind: "fish",
            revision: a.fishing?.revision ?? 0,
            op: "equip",
            slot: deal.slot,
            value: deal.id,
            buy: true,
          },
          at,
        );
  return {
    ...applied,
    town: {
      ...town,
      deals: [...town.deals, { day: action.day, id: deal.id, rebate }],
    },
  };
}
export function updateAuthor(
  a: Author,
  action: AuthorAction,
  date = localDay(),
): Author {
  if (action.kind === "settle") return settleTown(a);
  if (action.kind === "town") {
    const now = Date.now();
    return updateTown(settleTown(a, now), action, now);
  }
  if (action.kind === "fish") return updateFishing(a, action);
  if (action.kind === "review")
    return grantAchievements(settleTown(a), action.facts, date);
  const next = { ...a, days: { ...a.days } };
  if (action.kind === "room") {
    const { room, purchase } = changeRoom(a, action, balance(a).ink);
    if (purchase) {
      const entries = editDay(next, date).entries;
      entries.roomDecor = {
        label: "书房 · 购买装饰",
        ink: (entries.roomDecor?.ink ?? 0) - purchase.cost,
        xp: 0,
      };
    }
    return { ...next, room };
  }
  if (action.kind === "seen") {
    let changed = false;
    for (const [key, d] of Object.entries(a.days)) {
      for (const [k, entry] of Object.entries(d.entries))
        if (k.startsWith("badge:") && entry.unread) {
          if (next.days[key] === d) editDay(next, key);
          next.days[key].entries[k] = { ...entry, unread: false };
          changed = true;
        }
    }
    return changed ? next : a;
  }
  if (action.kind === "sign") {
    const { done, month } = checkIns(a, date);
    if (done) return a;
    const d = editDay(next, date);
    d.entries.sign = { label: "每日签到", ink: signInk, xp: 0 };
    for (const [n, ink] of signSteps)
      if (month + 1 === n)
        d.entries.month = { label: `本月签到 ${n} 天`, ink, xp: 0 };
  } else if (action.kind === "goal" && validGoal(action.value)) {
    next.goal = action.value;
    if (a.days[date]) checkGoal(editDay(next, date), next.goal);
  } else if (action.kind === "title" && validTitle(a, action.value)) {
    next.title = action.value;
  } else throw Error("无效的目标或称号");
  return next;
}
export function creditWriting(a: Author, batch: WritingCredit[]): Author {
  if (!Array.isArray(batch)) throw Error("无效的码字记录");
  const next = { ...a, days: { ...a.days } };
  for (const { date, words, ms, night } of batch) {
    if (
      !dayKey(date) ||
      !natural(words) ||
      !natural(ms) ||
      words > 1e9 ||
      ms > 48 * 60 * minute
    )
      throw Error("无效的码字记录");
    if (!words && !ms) continue;
    const day = editDay(next, date);
    if (words && night === true) day.night = true;
    day.words += words;
    day.ms += ms;
    function base(
      key: string,
      label: string,
      total: number,
      rule: typeof baseWords,
    ) {
      const units = Math.floor(total / rule.unit);
      if (units) {
        const reward = (day.entries[key] ??= { label, ink: 0, xp: 0 });
        day.entries[key] = {
          label,
          ink: reward.ink + units * rule.ink,
          xp: reward.xp + units * rule.xp,
        };
      }
      return total % rule.unit;
    }
    next.carryWords = base(
      "words",
      "手动码字",
      next.carryWords + words,
      baseWords,
    );
    next.carryMs = base("time", "有效写作", next.carryMs + ms, baseTime);
    for (const [n, ink, xp] of wordSteps)
      if (day.words >= n)
        day.entries[`words${n}`] ??= { label: `当日码字 ${n} 字`, ink, xp };
    for (const [n, ink, xp] of timeSteps)
      if (day.ms >= n * minute)
        day.entries[`time${n}`] ??= { label: `有效写作 ${n} 分钟`, ink, xp };
    checkGoal(day, next.goal);
  }
  return next;
}
