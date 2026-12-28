import {
  BTC,
  btcPrice,
  firstCrossing,
  fundingCost,
  mountainBatch,
  secondOf,
} from "../bitcoin/mountain";
import {
  clock,
  dayMs,
  firms,
  quote as oldQuote,
  previousQuote,
  tickMs,
} from "./world";
import {
  resolveFirm,
  canOpen,
  isActive,
  departure,
  quote,
  type Listing,
} from "./listings";

export class TownError extends Error {}
export const leverages = [2, 5, 10, 20, 50, 100];
export const bankruptcyMs = 7 * dayMs;
export const marginLimit = 100000;
// A long absence is processed in bounded batches, never by skipping intervening quotes.
export const batchTicks = 14 * 96;
export type Direction = "long" | "short";
export type Limits = { take?: number; stop?: number };
export type Terms = {
  company: string;
  direction: Direction;
  margin: number;
  leverage: number;
};
export type Contract = Terms &
  Limits & {
    at: number;
    entry: number;
    rules?: 3 | 4 | 5 | 6;
    through: number;
    limitsAt: number;
  };
export const reasons = {
  manual: "手动平仓",
  take: "止盈",
  stop: "止损",
  liquidated: "强平",
  delisted: "退市结算",
} as const;
type Exit = {
  kind: "exit";
  position: Contract;
  reason: keyof typeof reasons;
  price: number;
  at: number;
};
type Payment = {
  kind: "repay" | "bankrupt";
  at: number;
  amount: number;
  forgiven: number;
};
export type ContractBook = {
  version: 1;
  revision: number;
  positions: Contract[];
  history: (Exit | Payment)[];
  debt: number;
  blockedUntil: number;
};
export type ContractRequest =
  | ({ type: "open" } & Terms & Limits)
  | ({ type: "limits"; company: string } & Limits)
  | { type: "close"; company: string }
  | { type: "repay" | "bankrupt"; amount: number };
export const contractLabels = {
  contractMargin: "合约 · 交纳保证金",
  contractFee: "合约 · 开仓手续费",
  contractReturn: "合约 · 平仓到账（已扣平仓费）",
  contractRepay: "合约 · 偿还欠款",
};
export type ContractMoney = Record<keyof typeof contractLabels, number>;
export const emptyMoney = (): ContractMoney => ({
  contractMargin: 0,
  contractFee: 0,
  contractReturn: 0,
  contractRepay: 0,
});
export const emptyBook = (): ContractBook => ({
  version: 1,
  revision: 0,
  positions: [],
  history: [],
  debt: 0,
  blockedUntil: 0,
});
export function contractFirm(company: string): Listing {
  const f = resolveFirm(company);
  if (!f) throw new TownError("找不到合约企业。");
  return f;
}
// Positions without a version were opened on the 0.14.2/3 feed.
export const btcRules = (p?: Contract) => (p?.rules === 5 ? 5 : 6);
export function contractPrice(p: Contract, tick: number) {
  if (p.company === BTC) return btcPrice(tick, btcRules(p));
  const f = contractFirm(p.company);
  return p.rules === 4
    ? quote(f, tick)
    : (p.rules === 3 ? oldQuote : previousQuote)(f.lane, tick);
}
export function contractTerms(t: Terms, entry: number, funding = 0) {
  if (!Number.isInteger(t.margin) || t.margin < 10 || t.margin > marginLimit)
    throw new TownError("保证金须为 10～100000 的整数。");
  if (
    (t.company === BTC
      ? !Number.isInteger(t.leverage) || t.leverage < 1 || t.leverage > 200
      : !leverages.includes(t.leverage)) ||
    (t.direction !== "long" && t.direction !== "short")
  )
    throw new TownError("请选择有效方向和杠杆。");
  const exposure = t.margin * t.leverage;
  // The first cent at or beyond an 80% loss on the deposited margin.
  const distance = Math.ceil(
    (entry * (4 * t.margin - 5 * funding)) / (5 * exposure),
  );
  return {
    exposure,
    fee: Math.ceil(exposure / (t.company === BTC ? 5000 : 1000)),
    liquidation: entry + (t.direction === "long" ? -distance : distance),
  };
}
function carry(p: Contract, time: number) {
  return p.company === BTC
    ? fundingCost(p.at, time, p.margin * p.leverage, p.direction === "long")
    : 0;
}
export function mark(p: Contract, price: number, time = p.through) {
  const funding = carry(p, time);
  const { exposure, fee, liquidation } = contractTerms(p, p.entry, funding);
  const change = p.direction === "long" ? price - p.entry : p.entry - price;
  const pnl = Math.floor((exposure * change) / p.entry);
  const equity = p.margin + pnl - fee - funding;
  return {
    exposure,
    fee,
    liquidation,
    pnl,
    equity,
    funding,
    net: pnl - 2 * fee - funding,
    payout: Math.max(0, equity),
    shortfall: Math.max(0, -equity),
  };
}
export function checkLimits(
  direction: Direction,
  price: number,
  liquidation: number,
  limits: Limits,
) {
  const sign = direction === "long" ? 1 : -1;
  const { stop, take } = limits;
  for (const n of [take, stop])
    if (n !== undefined && (!Number.isSafeInteger(n) || n < 1 || n > 1e8))
      throw new TownError("触发价须为正数，最多两位小数。");
  if (take !== undefined && sign * (take - price) <= 0)
    throw new TownError(
      sign === 1 ? "做多止盈价须高于现价。" : "做空止盈价须低于现价。",
    );
  if (
    stop !== undefined &&
    (sign * (stop - price) >= 0 || sign * (stop - liquidation) <= 0)
  )
    throw new TownError("止损价须严格位于现价与强平价之间。");
}
export function trigger(
  p: Contract,
  price: number,
  time = p.through,
): Exit["reason"] | undefined {
  const { liquidation } = contractTerms(p, p.entry, carry(p, time));
  const long = p.direction === "long";
  if (long ? price <= liquidation : price >= liquidation) return "liquidated";
  if (p.stop !== undefined && (long ? price <= p.stop : price >= p.stop))
    return "stop";
  if (p.take !== undefined && (long ? price >= p.take : price <= p.take))
    return "take";
}
function limitsOf(r: Limits): Limits {
  return {
    ...(r.stop !== undefined ? { stop: r.stop } : {}),
    ...(r.take !== undefined ? { take: r.take } : {}),
  };
}
export function exitMark(exit: Exit) {
  return mark(
    exit.position,
    exit.price,
    exit.position.company === BTC ? secondOf(exit.at) : exit.position.through,
  );
}
function close(book: ContractBook, exit: Exit, money: ContractMoney) {
  const result = exitMark(exit);
  money.contractReturn += result.payout;
  book.debt += result.shortfall;
  book.history.push(exit);
  book.revision++;
}
export const behind = (
  book: ContractBook | undefined,
  tick: number,
  second = (tick * tickMs) / 1000,
) =>
  book?.positions.some((p) =>
    p.company === BTC ? second - p.through >= 3600 : p.through < tick,
  ) ?? false;
export function btcHit(p: Contract, from: number, to: number) {
  return firstCrossing(from, to, (q, s) => !!trigger(p, q, s), btcRules(p));
}
export function settleBook(
  old: ContractBook,
  tick: number,
  second = (tick * tickMs) / 1000,
) {
  if (
    !old.positions.some((p) => p.through < (p.company === BTC ? second : tick))
  )
    return;
  const money = emptyMoney(),
    exits: Exit[] = [];
  const positions: Contract[] = [];
  for (const p of old.positions) {
    if (p.company === BTC) {
      const end = Math.min(second, p.through + mountainBatch);
      const hit = btcHit(p, p.through + 1, end);
      if (hit !== undefined) {
        const price = contractPrice(p, hit);
        exits.push({
          kind: "exit",
          position: { ...p, through: hit },
          reason: trigger(p, price, hit)!,
          price,
          at: hit * 1000,
        });
      } else
        positions.push(end - p.through >= 3600 ? { ...p, through: end } : p);
      continue;
    }
    const deadline = departure(contractFirm(p.company));
    const end = Math.min(tick, p.through + batchTicks);
    let hit = false;
    for (let t = p.through + 1; t <= end; t++) {
      const expired = t >= deadline.at;
      const price = expired ? deadline.price : contractPrice(p, t),
        reason = expired ? "delisted" : trigger(p, price);
      if (reason) {
        exits.push({
          kind: "exit",
          position: { ...p, through: t },
          reason,
          price,
          at: t * tickMs,
        });
        hit = true;
        break;
      }
    }
    if (!hit) positions.push(end > p.through ? { ...p, through: end } : p);
  }
  if (!exits.length && positions.every((p, i) => p === old.positions[i]))
    return;
  const book = {
    ...old,
    positions,
    history: exits.length ? [...old.history] : old.history,
  };
  for (const exit of exits.sort((a, b) => a.at - b.at))
    close(book, exit, money);
  return { book, money };
}
export function contractMove(
  old: ContractBook | undefined,
  r: ContractRequest,
  ink: number,
  hasShares: boolean,
  at: number,
) {
  const base = old ?? emptyBook();
  const digital = "company" in r && r.company === BTC;
  const tick = digital ? secondOf(at) : clock(at).tick;
  if (behind(base, clock(at).tick, secondOf(at)))
    throw new TownError("正在补结离线行情，请稍后再试。");
  const book = {
      ...base,
      positions: [...base.positions],
      history: [...base.history],
    },
    money = emptyMoney();
  if (r.type === "open") {
    if (book.debt) throw new TownError("请先还清合约欠款。");
    if (book.blockedUntil > at)
      throw new TownError("破产保护期内暂时无法开仓。");
    if (book.positions.some((p) => p.company === r.company))
      throw new TownError("这家企业已有持仓，请先平仓。");
    const f = digital ? undefined : contractFirm(r.company);
    if (f && !canOpen(f, tick))
      throw new TownError("未上市、已退市或整理期的企业无法开仓。");
    if (
      !digital &&
      book.positions.filter((p) => p.company !== BTC).length >= firms.length
    )
      throw new TownError("持仓已满，请先平仓。");
    const entry = f ? quote(f, tick) : btcPrice(tick);
    const { fee, liquidation } = contractTerms(r, entry);
    checkLimits(r.direction, entry, liquidation, r);
    if (ink < r.margin + fee)
      throw new TownError("可用墨水不足以支付保证金和手续费。");
    book.positions.push({
      company: r.company,
      direction: r.direction,
      leverage: r.leverage,
      margin: r.margin,
      entry,
      rules: digital ? 6 : 4,
      at,
      through: tick,
      limitsAt: tick,
      ...limitsOf(r),
    });
    money.contractMargin = -r.margin;
    money.contractFee = -fee;
  } else if (r.type === "close" || r.type === "limits") {
    const index = book.positions.findIndex((p) => p.company === r.company);
    if (index < 0) throw new TownError("持仓已结算，请查看记录。");
    const p = book.positions[index],
      price = contractPrice(p, tick);
    if (!digital && !isActive(contractFirm(p.company), tick))
      throw new TownError("该期合约不在交易时段。");
    if (r.type === "close") {
      book.positions.splice(index, 1);
      close(
        book,
        {
          kind: "exit",
          position: digital ? { ...p, through: Math.max(tick, p.through) } : p,
          at,
          price,
          reason: "manual",
        },
        money,
      );
      return { book, money };
    }
    if (trigger(p, price, tick) === "liquidated")
      throw new TownError("当前价格已超过强平线。");
    checkLimits(p.direction, price, mark(p, price, tick).liquidation, r);
    const { stop, take, ...rest } = p;
    book.positions[index] = {
      ...rest,
      through: tick,
      limitsAt: tick,
      ...limitsOf(r),
    };
  } else if (r.type === "repay" || r.type === "bankrupt") {
    const bankruptcy = r.type === "bankrupt";
    if (!book.debt) throw new TownError("当前没有欠款。");
    if (
      !Number.isSafeInteger(r.amount) ||
      r.amount < 0 ||
      r.amount > ink ||
      r.amount > book.debt
    )
      throw new TownError("还款金额超出可用墨水或欠款。");
    if (bankruptcy) {
      if (book.positions.length || hasShares)
        throw new TownError("请先平掉所有合约并卖出现货，等待委托结束。");
      if (ink >= book.debt || r.amount !== ink)
        throw new TownError("余额已变化或足够还清欠款，请重新核对。");
      book.blockedUntil = at + bankruptcyMs;
    } else if (!r.amount) throw new TownError("请输入正整数还款金额。");
    const forgiven = bankruptcy ? book.debt - r.amount : 0;
    book.history.push({ kind: r.type, at, amount: r.amount, forgiven });
    book.debt -= r.amount + forgiven;
    money.contractRepay = -r.amount;
  } else throw new TownError("无效的合约操作。");
  book.revision++;
  return { book, money };
}
// Check stored terms, prices and ink totals without replaying years of quotes at login.
export function validContracts(
  book: ContractBook | undefined,
  ledger: ContractMoney,
) {
  const totals = emptyMoney();
  if (book === undefined)
    return (Object.keys(totals) as (keyof ContractMoney)[]).every(
      (key) => ledger[key] === 0,
    );
  if (
    !book ||
    book.version !== 1 ||
    !Number.isSafeInteger(book.revision) ||
    !Array.isArray(book.positions) ||
    !Array.isArray(book.history) ||
    book.positions.length > firms.length + 1 ||
    book.positions.filter((p) => p?.company !== BTC).length > firms.length
  )
    return false;
  const validMs = (n: number) =>
    Number.isSafeInteger(n) && Math.abs(n) <= 8.64e15;
  const validTick = (n: number) =>
    Number.isSafeInteger(n) && validMs(n * tickMs);
  function audit(p: Contract) {
    const digital = p.company === BTC;
    if (
      (digital
        ? p.rules !== 5 && p.rules !== 6
        : p.rules === 4
          ? !canOpen(contractFirm(p.company), clock(p.at).tick)
          : contractFirm(p.company).serial !== 0 ||
            (p.rules !== undefined && p.rules !== 3)) ||
      !validMs(p.at) ||
      !(digital
        ? validMs(p.through * 1000) && Number.isSafeInteger(p.through)
        : validTick(p.through)) ||
      !(digital
        ? validMs(p.limitsAt * 1000) && Number.isSafeInteger(p.limitsAt)
        : validTick(p.limitsAt)) ||
      p.limitsAt > p.through ||
      contractPrice(p, digital ? secondOf(p.at) : clock(p.at).tick) !== p.entry
    )
      return false;
    const { fee, liquidation } = contractTerms(
      p,
      p.entry,
      carry(p, p.limitsAt),
    );
    checkLimits(p.direction, contractPrice(p, p.limitsAt), liquidation, p);
    totals.contractMargin -= p.margin;
    totals.contractFee -= fee;
    return true;
  }
  let debt = 0,
    blockedUntil = 0,
    moves = book.positions.length;
  const seen = new Set<string>();
  for (const p of book.positions) {
    if (
      !audit(p) ||
      seen.has(p.company) ||
      (p.rules === 4 && !isActive(contractFirm(p.company), p.through)) ||
      trigger(p, contractPrice(p, p.through))
    )
      return false;
    seen.add(p.company);
  }
  for (const e of book.history) {
    if (!validMs(e.at)) return false;
    if (e.kind === "exit") {
      const p = e.position,
        digital = p.company === BTC,
        t = digital ? secondOf(e.at) : clock(e.at).tick;
      if (!audit(p)) return false;
      if (digital && e.reason === "delisted") return false;
      if (e.reason === "delisted") {
        const end = departure(contractFirm(p.company));
        if (
          t < end.at ||
          (p.rules === 4 && t !== end.at) ||
          e.price !== end.price ||
          p.through !== t ||
          e.at !== t * tickMs ||
          t <= p.limitsAt
        )
          return false;
      } else if (
        e.price !== contractPrice(p, t) ||
        (p.rules === 4 && !isActive(contractFirm(p.company), t))
      )
        return false;
      else if (
        e.reason === "manual"
          ? t > p.through || (t === p.through && !!trigger(p, e.price))
          : e.at !== t * (digital ? 1000 : tickMs) ||
            p.through !== t ||
            t <= p.limitsAt ||
            !e.reason ||
            trigger(p, e.price) !== e.reason
      )
        return false;
      const m = exitMark(e);
      totals.contractReturn += m.payout;
      debt += m.shortfall;
      moves += 2;
    } else {
      if (!Number.isSafeInteger(e.amount) || e.amount < 0 || e.amount > debt)
        return false;
      if (e.kind === "bankrupt") {
        if (e.amount === debt || e.forgiven !== debt - e.amount) return false;
        blockedUntil = e.at + bankruptcyMs;
      } else if (e.kind !== "repay" || e.forgiven !== 0 || e.amount === 0)
        return false;
      debt -= e.amount + e.forgiven;
      totals.contractRepay -= e.amount;
      moves++;
    }
  }
  return (
    moves <= book.revision &&
    Number.isSafeInteger(debt) &&
    debt === book.debt &&
    blockedUntil === book.blockedUntil &&
    (Object.keys(totals) as (keyof ContractMoney)[]).every(
      (k) => Number.isSafeInteger(totals[k]) && totals[k] === ledger[k],
    )
  );
}
