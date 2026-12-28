import {
  feedback,
  readerDemand,
  reviewPeriod,
  ratingOf,
  type Profile,
  type Rival,
} from "./readerMarket";
import {
  changeTeam,
  crewAt,
  nextBill,
  officeTotals,
  renewTeam,
  totalBill,
  validCrew,
  validOffice,
  type Bill,
  type Crew,
  type Office,
  type TeamRequest,
} from "./pressOffice";
import {
  emptyRightsLedger,
  nextRights,
  rightsLabels,
  rightsLedger,
  rightsRevision,
  settleRights,
  tradeRights,
  validRights,
  type Rights,
  type RightsRequest,
} from "./pressRights";
import {
  serialTitleId,
  validOriginal,
  titleManuscript,
  type Original,
  type Serial,
} from "./serials";
import { TownError } from "../market/contracts";
import { draw, dayMs } from "../market/worldV2";
import {
  dailyIds,
  manuscript,
  postingDay,
  termsFor,
  type Manuscript,
} from "../storage/manuscripts";
import type { Purse } from "../bitcoin/wallet";

// Prices per copy in tenths of ink. Whole-ink proceeds are rounded once on
// cumulative sales, so catching up offline and settling every period agree.
export type Plan = {
  editing: number;
  cover: number;
  copies: number;
  paper: number;
  digital: number;
  promo: number;
  delay: number;
};
export const startingPlan: Plan = {
  editing: 0,
  cover: 0,
  copies: 20,
  paper: 12,
  digital: 5,
  promo: 0,
  delay: 0,
};
export const printRuns = [20, 50, 100, 200, 400, 800];
export const editingFees = [3, 14, 40],
  coverFees = [2, 12, 35],
  campaigns = [0, 10, 40, 100];
export const schedules = [0, 6, 24];
const hour = 3600000;
export const periods = 29;
type Edition = {
  // Absence identifies v0.15.0 releases, including already scheduled books.
  rules?: 2 | 3;
  crew?: Crew;
  at: number;
  plan: Plan;
  through: number;
  reprints: { at: number; copies: number }[];
};
export type Title = {
  id: string;
  signed: number;
  term: number;
  edition?: Edition;
  rights?: Rights;
  original?: Original;
};
export type Press = {
  version: 1;
  name: string;
  created: number;
  books: Title[];
  office?: Office;
};
export type PressRequest =
  | RightsRequest
  | TeamRequest
  | { type: "found"; name: string }
  | { type: "sign"; id: string; term: number }
  | { type: "publish"; id: string; plan: Plan }
  | { type: "reprint"; id: string; copies: number };
export const pressLabels = {
  ...rightsLabels,
  pressAdvance: "出版社 · 签约预付",
  pressPrint: "出版社 · 制作发行",
  pressReprint: "出版社 · 加印",
  pressSales: "出版社 · 销售分成",
  pressWages: "出版社 · 员工工资",
  pressRent: "出版社 · 办公租金",
};
type PressKey = keyof typeof pressLabels;
export const pressLedger = () => ({
  ...emptyRightsLedger(),
  pressAdvance: 0,
  pressPrint: 0,
  pressReprint: 0,
  pressSales: 0,
  pressWages: 0,
  pressRent: 0,
});
export const pressRevision = (p?: Press) =>
  p
    ? p.books.reduce(
        (n, b) =>
          n +
          1 +
          rightsRevision(b.rights) +
          (b.edition ? 1 + b.edition.through + b.edition.reprints.length : 0),
        1 + (p.office?.log.length ?? 0),
      )
    : 0;
function timestamp(n: number) {
  return Number.isSafeInteger(n) && Math.abs(n) <= 8.64e15 - 9 * dayMs;
}
export function validImprint(s: string) {
  return (
    typeof s === "string" &&
    !!s &&
    s.trim() === s &&
    s.length <= 20 &&
    !/[\u0000-\u001f\u007f]/.test(s)
  );
}
function contract(m: Manuscript, term: number) {
  const c = termsFor(m)[term];
  if (!Number.isInteger(term) || !c)
    throw new TownError("请选择有效的签约条件。");
  return c;
}
export function printing(m: Pick<Manuscript, "length">, copies: number) {
  if (!printRuns.includes(copies)) throw new TownError("请重新选择印量。");
  return Math.ceil(
    (copies * (m.length <= 10 ? 30 : m.length <= 18 ? 40 : 50)) / 100,
  );
}
export const firstRun = (
  m: Pick<Manuscript, "length">,
  copies: number,
  crew?: Crew,
) => Math.ceil((printing(m, copies) * (100 - (crew?.discount ?? 0))) / 100);
export function production(
  m: Pick<Manuscript, "length">,
  p: Plan,
  crew?: Crew,
) {
  if (
    !p ||
    Array.isArray(p) ||
    Object.keys(p).some((k) => !Object.hasOwn(startingPlan, k)) ||
    !Number.isInteger(p.editing) ||
    editingFees[p.editing] === undefined ||
    !Number.isInteger(p.cover) ||
    coverFees[p.cover] === undefined ||
    !campaigns.includes(p.promo) ||
    !schedules.includes(p.delay) ||
    !Number.isInteger(p.paper) ||
    p.paper < 6 ||
    p.paper > 24 ||
    !Number.isInteger(p.digital) ||
    p.digital < 2 ||
    p.digital > 12 ||
    p.digital >= p.paper
  )
    throw new TownError("制作或定价方案无效，请重新选择。");
  const print = firstRun(m, p.copies, crew),
    editing = editingFees[p.editing],
    cover = coverFees[p.cover];
  return { print, editing, cover, total: print + editing + cover + p.promo };
}
export const launch = (e: Edition) => e.at + e.plan.delay * hour;
// An opening report after 15 minutes, then four per day for one week.
export const dueAt = (e: Edition, index = e.through) =>
  index >= periods
    ? Infinity
    : launch(e) + (index ? index * 6 * hour : hour / 4);
function throughAt(e: Edition, at: number) {
  return at < dueAt(e, 0)
    ? 0
    : Math.min(periods, 1 + Math.floor((at - launch(e)) / (6 * hour)));
}
export function nextSale(press?: Press) {
  let next = nextBill(press?.office);
  for (const b of press?.books ?? [])
    if (b.edition)
      next = Math.min(next, dueAt(b.edition), nextRights(b.rights));
  return next;
}
function audience(m: Profile, e: Edition) {
  const a = m.author,
    p = e.plan;
  // The manuscript's hidden reception is fixed even if launch is delayed.
  const surprise =
    (((draw("press/reception/" + m.id, 1) % 141) - 70) * (133 - a.steady)) /
    100;
  const appeal = Math.max(
    15,
    m.rating + surprise + (a.trait === "细致" ? 3 : 0),
  );
  // A readership may be smaller than the initial review suggests. This
  // factor is shared by both formats and never rerolled by reprinting.
  const reception = (55 + (draw("press/readers/" + m.id, 1) % 81)) / 100;
  const reach =
    (([38, 73, 142, 470][m.tier] * (65 + a.fame)) / 110) * reception;
  const quality =
    (appeal / 80) * (1 + (p.editing * (110 - a.craft)) / 330 + p.cover * 0.102);
  const focus = (draw("press/format/" + m.id, 1) % 41) - 20;
  const total = reach * quality + Math.sqrt(p.promo) * 5 * quality;
  return {
    paper:
      (((total * (100 + focus)) / 100) * 144) / (72 + (p.paper * p.paper) / 2),
    digital:
      (((total * (100 - focus)) / 100) * 50) / (25 + p.digital * p.digital),
  };
}
export function sales(book: Title) {
  const m = titleManuscript(book);
  return performanceOf(m, contract(m, book.term), book.edition);
}
export function rivalSales(rival: Rival, at: number) {
  const e: Edition = {
    rules: 2,
    at: rival.at,
    plan: rival.plan,
    through: 0,
    reprints: [],
  };
  e.through = throughAt(e, at);
  return performanceOf(rival, { advance: 0, royalty: 0 }, e);
}
function performanceOf(
  m: Profile,
  c: { advance: number; royalty: number },
  e?: Edition,
) {
  const reviews = e?.rules === 2 || e?.rules === 3 ? feedback() : undefined;
  const crew = e?.rules === 3 ? e.crew : undefined;
  if (crew) m = { ...m, rating: Math.min(100, m.rating + crew.quality) };
  let paper = 0,
    digital = 0,
    missed = 0,
    printed = 0,
    reprint = 0,
    productionCost = 0;
  const history: {
    at: number;
    paper: number;
    digital: number;
    missed: number;
    market?: {
      heat: number;
      pressure: number;
      buzz: number;
      votes: number;
      rating?: number;
    };
  }[] = [];
  if (e) {
    productionCost = production(m, e.plan, crew).total;
    const base = audience(m, e);
    if (crew) {
      base.paper *= 1 + crew.reach / 100;
      base.digital *= 1 + crew.reach / 100;
    }
    printed = e.plan.copies;
    let k = 0;
    // Reprints are only offered to periods *after* payment. Missed orders expire.
    for (let i = 0; i <= e.through; i++) {
      const at = dueAt(e, i);
      while (k < e.reprints.length && e.reprints[k].at < at) {
        const run = e.reprints[k++];
        printed += run.copies;
        reprint += printing(m, run.copies);
      }
      if (i === e.through) break;
      const wave =
        (draw("press/sales/" + m.id, Math.floor(at / (6 * hour))) % 71) + 65;
      const weight = i === 0 ? 12 : i <= 4 ? 6 : i <= 12 ? 4 : 2;
      const tail =
        m.author.trait === "慢热"
          ? i <= 4
            ? 0.65
            : 1.2
          : m.author.trait === "大胆"
            ? i <= 4
              ? 1.3
              : 0.85
            : 1;
      const expected = (n: number, channel: string) =>
        Math.floor(
          (n * weight * wave * tail) / 10000 +
            (draw(`press/${channel}/${m.id}`, i) % 1000) / 1000,
        );
      const factors = reviews
        ? readerDemand(m, e.plan, at, reviews)
        : undefined;
      const demand = expected(base.paper * (factors?.paper ?? 1), "paper"),
        sold = Math.min(printed - paper, demand),
        downloads = expected(base.digital * (factors?.digital ?? 1), "digital");
      if (reviews && factors)
        reviewPeriod(reviews, m, i, factors, sold, downloads);
      history.push({
        at,
        paper: sold,
        digital: downloads,
        missed: demand - sold,
        ...(factors && reviews
          ? {
              market: {
                heat: factors.heat,
                pressure: factors.pressure,
                buzz: factors.buzz,
                votes: reviews.votes,
                rating: ratingOf(reviews),
              },
            }
          : {}),
      });
      paper += sold;
      digital += downloads;
      missed += demand - sold;
    }
  }
  const grossTenths = e ? paper * e.plan.paper + digital * e.plan.digital : 0;
  const income = Math.floor((grossTenths * (100 - c.royalty)) / 1000);
  const costs = c.advance + productionCost + reprint;
  return {
    paper,
    digital,
    missed,
    stock: printed - paper,
    printed,
    history,
    gross: grossTenths / 10,
    royalty: (grossTenths * c.royalty) / 1000,
    income,
    costs,
    reprint,
    productionCost,
    advance: c.advance,
    profit: income - costs,
    reviews,
  };
}
// Resolve sales up to each deadline before checking that day's payroll.
// Later sales cannot retroactively fund a missed renewal. Authorization is
// capped at seven renewals, even if the clock jumps by years.
export function settlePress(
  p: Press,
  at: number,
  ink: number,
  debt: number,
  subscriptions: (at: number) => number = () => 0,
) {
  if (nextSale(p) > at) return;
  let press = p,
    income = 0,
    share = 0,
    prize = 0,
    wages = 0,
    rent = 0;
  while (true) {
    const deadline = nextBill(press.office);
    const sold = settleBooks(press, Math.min(deadline, at));
    press = sold.press;
    income += sold.income;
    share += sold.share;
    prize += sold.prize;
    if (!press.office || deadline > at) break;
    const { office, line } = renewTeam(
      press.office,
      ink + income + share + prize - wages - rent + subscriptions(deadline),
      debt,
    );
    press = { ...press, office };
    wages += line.wages;
    rent += line.rent;
  }
  return { press, income, wages, rent, share, prize };
}
function settleBooks(p: Press, at: number) {
  let income = 0,
    share = 0,
    prize = 0;
  const books = p.books.map((b) => {
    const e = b.edition;
    if (!e || at < Math.min(dueAt(e), nextRights(b.rights))) return b;
    const next =
      at >= dueAt(e)
        ? { ...b, edition: { ...e, through: throughAt(e, at) } }
        : b;
    const stats = sales(next);
    if (next !== b) income += stats.income - sales(b).income;
    if (at < nextRights(b.rights)) return next;
    const settled = settleRights(next, stats, at);
    share += settled.share;
    prize += settled.prize;
    return { ...next, rights: settled.rights };
  });
  return { press: { ...p, books }, income, share, prize };
}
export function pendingRights(p: Press | undefined, purse: Purse): Title[] {
  const used = new Set(p?.books.map((b) => b.id));
  return [...purse.rights]
    .filter(([id]) => !used.has(id))
    .map(([id, r]) => ({ id, signed: r.at, term: 0 }));
}
export function pressMove(
  p: Press | undefined,
  purse: Purse,
  r: PressRequest,
  at: number,
  ink: number,
  debt: number,
): {
  press: Press;
  key?: PressKey;
  cost: number;
  receipt?: number;
  bill?: Bill;
} {
  if (!timestamp(at)) throw new TownError("请检查本机时间。");
  if (r?.type === "found") {
    if (p || !validImprint(r.name))
      throw new TownError("出版社已存在或名称无效。");
    return {
      press: { version: 1, name: r.name, created: at, books: [] },
      cost: 0,
    };
  }
  if (!p) throw new TownError("请先创办出版社。");
  if (r?.type === "team") {
    const { office, line } = changeTeam(p.office, r, at, ink, debt);
    return { press: { ...p, office }, cost: totalBill(line), bill: line };
  }
  if (r?.type === "rights") {
    const book = p.books.find((b) => b.id === r.id);
    if (!book?.edition) throw new TownError("请先确认发行。");
    const { rights, key, amount } = tradeRights(
      p.books,
      book,
      sales(book),
      r,
      at,
      ink,
      debt,
    );
    return {
      press: {
        ...p,
        books: p.books.map((b) => (b === book ? { ...b, rights } : b)),
      },
      key,
      cost: Math.max(0, -amount),
      receipt: Math.max(0, amount),
    };
  }
  if (!r || !["sign", "publish", "reprint"].includes(r.type))
    throw new TownError("无效的出版操作。");
  if (debt) throw new TownError("请先还清合约欠款。");
  const existing = p.books.find((b) => b.id === r.id),
    m = existing ? titleManuscript(existing) : manuscript(r.id);
  const current = p;
  function commit(book: Title, key: PressKey, cost: number) {
    if (cost > ink) throw new TownError("可用墨水不足，未扣款。");
    const books = existing
      ? current.books.map((b) => (b === existing ? book : b))
      : [...current.books, book];
    return { press: { ...current, books }, key, cost };
  }
  if (r.type === "sign") {
    if (existing || !dailyIds(postingDay(at)).includes(r.id))
      throw new TownError("该稿件已签约或已撤回。");
    return commit(
      { id: m.id, signed: at, term: r.term },
      "pressAdvance",
      contract(m, r.term).advance,
    );
  }
  if (r.type === "publish") {
    const b = existing ?? pendingRights(p, purse).find((x) => x.id === m.id);
    if (!b || b.edition || at < b.signed)
      throw new TownError("请核对此稿的签约时间、版权和发行状态。");
    const plan = r.plan,
      crew = crewAt(p.office, at, m.genre),
      cost = production(m, plan, crew).total;
    return commit(
      {
        ...b,
        edition: {
          ...(crew ? { rules: 3 as const, crew } : { rules: 2 as const }),
          at,
          plan: { ...plan },
          through: 0,
          reprints: [],
        },
      },
      "pressPrint",
      cost,
    );
  }
  if (r.type === "reprint" && existing?.edition) {
    const e = existing.edition;
    if (
      !e.through ||
      e.through >= periods ||
      e.through !== throughAt(e, at) ||
      at < (e.reprints.at(-1)?.at ?? e.at) ||
      sales(existing).printed + r.copies > 5000
    )
      throw new TownError(
        "当前无法加印，请核对销售期和累计印量（最多 5000 册）。",
      );
    return commit(
      {
        ...existing,
        edition: { ...e, reprints: [...e.reprints, { at, copies: r.copies }] },
      },
      "pressReprint",
      printing(m, r.copies),
    );
  }
  throw new TownError("无效的出版操作。");
}
export function validPress(
  p: Press | undefined,
  purse: Purse,
  ledger: ReturnType<typeof pressLedger>,
  series?: Serial[],
) {
  const rounds = new Set<number>();
  const expected = pressLedger(),
    ids = new Set<string>();
  if (p !== undefined) {
    if (
      p?.version !== 1 ||
      !validImprint(p.name) ||
      !timestamp(p.created) ||
      !Array.isArray(p.books)
    )
      return false;
    if (!validOffice(p.office)) return false;
    const costs = officeTotals(p.office);
    expected.pressWages = -costs.wages;
    expected.pressRent = -costs.rent;
    for (const b of p.books) {
      const m = titleManuscript(b),
        e = b.edition;
      if (ids.has(b.id) || !timestamp(b.signed)) return false;
      ids.add(b.id);
      if (
        b.original !== undefined
          ? !b.original ||
            b.id !== serialTitleId(b.original.book) ||
            b.term !== 0 ||
            !validOriginal(b.original, b.signed, series)
          : m.rights
            ? !e || purse.rights.get(m.id)?.at !== b.signed
            : !dailyIds(postingDay(b.signed)).includes(m.id)
      )
        return false;
      if (e !== undefined) {
        if (
          (e.rules !== undefined && e.rules !== 2 && e.rules !== 3) ||
          (e.rules === 3
            ? !e.crew || !validCrew(p.office, e.at, m.genre, e.crew)
            : e.crew !== undefined) ||
          !timestamp(e.at) ||
          e.at < b.signed ||
          !Number.isInteger(e.through) ||
          e.through < 0 ||
          e.through > periods ||
          !Array.isArray(e.reprints) ||
          e.reprints.length > 250
        )
          return false;
        production(m, e.plan, e.crew);
        let last = e.at,
          printed = e.plan.copies;
        for (const run of e.reprints) {
          if (
            !timestamp(run.at) ||
            run.at < last ||
            run.at < dueAt(e, 0) ||
            run.at >= dueAt(e) ||
            run.at >= dueAt(e, periods - 1) ||
            !printRuns.includes(run.copies) ||
            (printed += run.copies) > 5000
          )
            return false;
          last = run.at;
        }
      }
      const s = sales(b);
      if (!validRights(b, s, rounds)) return false;
      const rights = rightsLedger(b.rights);
      for (const key of Object.keys(rights) as (keyof typeof rights)[])
        expected[key] += rights[key];
      expected.pressAdvance -= s.advance;
      expected.pressPrint -= s.productionCost;
      expected.pressReprint -= s.reprint;
      expected.pressSales += s.income;
    }
  }
  return (Object.keys(expected) as PressKey[]).every(
    (k) => ledger[k] === expected[k],
  );
}
