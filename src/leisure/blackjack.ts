import { TownError } from "../market/contracts";
import type { AuthorView } from "../author/author";

export const tables = [
  { name: "路边小摊", min: 1, max: 100, chip: 1 },
  { name: "夜航牌馆", min: 100, max: 10000, chip: 100 },
  { name: "贵宾厅", min: 10000, max: 1000000, chip: 10000 },
  { name: "妖怪之山私人牌局", min: 100000, max: Infinity, chip: 100000 },
];
export const plays = {
  hit: "要牌",
  stand: "停牌",
  double: "加倍",
  split: "分牌",
  surrender: "投降",
  insurance: "买保险",
  decline: "不买保险",
};
export type Play = keyof typeof plays;
export type CardRequest =
  | { type: "deal"; table: number; bet: number; budget: number }
  | { type: Play | "leave" };
export type Round = {
  table: number;
  bet: number;
  at: number;
  draws: number[];
  moves: Play[];
};
export type Hand = {
  cards: number[];
  bet: number;
  doubled?: boolean;
  outcome?: string;
  net2?: number;
};
export type Frame = {
  hands: Hand[];
  dealer: number[];
  turn: number;
  phase: "insurance" | "play" | "end";
  insurance2: number;
  stake2: number;
  paid2: number;
  natural: boolean;
  dealerNatural: boolean;
};
export type Record21 = {
  round: Round;
  net2: number;
  balance2: number;
  profit2: number;
};
const emptyStats = () => ({
  rounds: 0,
  wins: 0,
  losses: 0,
  ties: 0,
  best2: 0,
  worst2: 0,
  run: 0,
  winRun: 0,
  lossRun: 0,
  naturals: 0,
  busts: 0,
  splits: 0,
  splitNet2: 0,
  doubles: 0,
  doubleNet2: 0,
  insurance: 0,
  insuranceNet2: 0,
  surrenders: 0,
  five: 0,
  profit2: 0,
  stake2: 0,
  paid2: 0,
});
export type CardRoom = {
  revision: number;
  shoe: number[];
  half: number;
  session?: { budget: number; remaining2: number; table: number };
  active?: Round;
  stats: ReturnType<typeof emptyStats>;
  recent: Record21[];
};
export function emptyCards(): CardRoom {
  return { revision: 0, shoe: [], half: 0, stats: emptyStats(), recent: [] };
}
const decks = 6;
export const shoeSize = 52 * decks;
export const cut = 78;
export const recentLimit = 50;
export const rankNames = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];
export const suits = ["♠", "♥", "♣", "♦"];
export const pip = (id: number) => Math.min(10, (id % 13) + 1);
export function points(cards: number[]) {
  const base = cards.reduce((n, c) => n + pip(c), 0);
  const soft = base <= 11 && cards.some((c) => pip(c) === 1);
  return { value: base + (soft ? 10 : 0), soft };
}
function shuffled(random: () => number) {
  const shoe = Array.from({ length: shoeSize }, (_, i) => i);
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  return shoe;
}
function requireCard(
  ok: unknown,
  message = "当前牌局不支持这个操作。",
): asserts ok {
  if (!ok) throw new TownError(message);
}
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
function validBet(table: number, bet: number) {
  return (
    Number.isInteger(table) &&
    !!tables[table] &&
    Number.isSafeInteger(bet) &&
    bet >= tables[table].min &&
    bet <= tables[table].max &&
    Number.isSafeInteger(bet * 32)
  );
}
export function allowed(f: Frame): Play[] {
  if (f.phase === "end") return [];
  if (f.phase === "insurance") return ["decline", "insurance"];
  const list: Play[] = ["hit", "stand"];
  const h = f.hands[f.turn];
  if (h.cards.length === 2) {
    list.push("double");
    if (f.hands.length < 4 && pip(h.cards[0]) === pip(h.cards[1]))
      list.push("split");
    if (f.hands.length === 1) list.push("surrender");
  }
  return list;
}
export function extra2(f: Frame, move: Play) {
  return move === "insurance"
    ? f.hands[0].bet
    : move === "split" || move === "double"
      ? f.hands[f.turn].bet * 2
      : 0;
}

// Replay only recorded draws. Only the main process can supply additional cards.
// Amounts ending in 2 are half-ink units; hand bets are always whole ink.
export function playRound(
  r: Round,
  steps = r.moves.length,
  shoe?: number[],
): Frame {
  let pos = 0;
  function draw() {
    if (pos === r.draws.length && shoe) {
      requireCard(shoe.length, "牌靴记录异常。");
      r.draws.push(shoe.pop()!);
    }
    requireCard(pos < r.draws.length, "牌局记录不完整。");
    return r.draws[pos++];
  }
  const first = draw(),
    up = draw(),
    second = draw(),
    down = draw();
  const f: Frame = {
    hands: [{ cards: [first, second], bet: r.bet }],
    dealer: [up, down],
    turn: 0,
    phase: pip(up) === 1 ? "insurance" : "play",
    insurance2: 0,
    stake2: r.bet * 2,
    paid2: 0,
    natural: points([first, second]).value === 21,
    dealerNatural: points([up, down]).value === 21,
  };
  function finish(surrender = false) {
    f.phase = "end";
    if (
      !surrender &&
      !f.natural &&
      !f.dealerNatural &&
      f.hands.some((h) => points(h.cards).value <= 21)
    ) {
      while (points(f.dealer).value < 17) f.dealer.push(draw());
    }
    const dealer = points(f.dealer).value;
    f.paid2 = f.dealerNatural ? 3 * f.insurance2 : 0;
    for (const h of f.hands) {
      const score = points(h.cards).value;
      const [label, rate] = surrender
        ? (["投降", 1] as const)
        : f.dealerNatural
          ? f.natural
            ? (["平局", 2] as const)
            : (["庄家天生 21 点", 0] as const)
          : f.natural
            ? (["天生 21 点", 5] as const)
            : score > 21
              ? (["爆牌", 0] as const)
              : dealer > 21 || score > dealer
                ? (["获胜", 4] as const)
                : score === dealer
                  ? (["平局", 2] as const)
                  : (["落败", 0] as const);
      h.outcome = label;
      h.net2 = h.bet * (rate - 2);
      f.paid2 += rate * h.bet;
    }
  }
  function advance() {
    while (f.turn < f.hands.length && points(f.hands[f.turn].cards).value >= 21)
      f.turn++;
    if (f.turn === f.hands.length) finish();
  }
  if (f.phase !== "insurance" && (f.natural || f.dealerNatural)) finish();
  for (const move of r.moves.slice(0, steps)) {
    requireCard(allowed(f).includes(move));
    const hand = f.hands[f.turn];
    f.stake2 += extra2(f, move);
    if (move === "insurance" || move === "decline") {
      if (move === "insurance") f.insurance2 = r.bet;
      f.phase = "play";
      if (f.natural || f.dealerNatural) finish();
    } else if (move === "surrender") finish(true);
    else if (move === "split") {
      const card = hand.cards.pop()!;
      hand.cards.push(draw());
      f.hands.splice(f.turn + 1, 0, { cards: [card, draw()], bet: hand.bet });
      if (pip(card) === 1) f.turn += 2;
      advance();
    } else {
      if (move !== "stand") hand.cards.push(draw());
      if (move === "double") {
        hand.doubled = true;
        hand.bet *= 2;
      }
      if (move !== "hit") f.turn++;
      advance();
    }
  }
  if (steps === r.moves.length)
    requireCard(pos === r.draws.length, "多余的发牌记录。");
  return f;
}
function record(room: CardRoom, r: Round, f: Frame, balance2: number) {
  const s = room.stats,
    net2 = f.paid2 - f.stake2;
  s.rounds++;
  s.stake2 += f.stake2;
  s.paid2 += f.paid2;
  s.profit2 += net2;
  if (net2 > 0) s.wins++;
  else if (net2 < 0) s.losses++;
  else s.ties++;
  s.run =
    net2 > 0 ? Math.max(0, s.run) + 1 : net2 < 0 ? Math.min(0, s.run) - 1 : 0;
  s.winRun = Math.max(s.run, s.winRun);
  s.lossRun = Math.max(-s.run, s.lossRun);
  s.best2 = Math.max(s.best2, net2);
  s.worst2 = Math.min(s.worst2, net2);
  if (f.natural) s.naturals++;
  if (f.insurance2) {
    s.insurance++;
    s.insuranceNet2 += f.dealerNatural ? f.insurance2 * 2 : -f.insurance2;
  }
  if (r.moves.includes("surrender")) s.surrenders++;
  if (f.hands.length > 1) {
    s.splits += f.hands.length - 1;
    s.splitNet2 += f.hands.reduce((n, h) => n + h.net2!, 0);
  }
  for (const hand of f.hands) {
    if (hand.doubled) {
      s.doubles++;
      s.doubleNet2 += hand.net2!;
    }
    if (points(hand.cards).value > 21) s.busts++;
    if (hand.cards.length >= 5 && hand.net2! > 0) s.five++;
  }
  room.recent = [
    { round: r, net2, balance2, profit2: s.profit2 },
    ...room.recent,
  ].slice(0, recentLimit);
  delete room.active;
}
export function cardMove(
  old: CardRoom | undefined,
  request: CardRequest,
  cash: number,
  debt: number,
  at: number,
  random: () => number = Math.random,
) {
  const prior = old ?? emptyCards();
  const room: CardRoom = {
    ...prior,
    stats: { ...prior.stats },
    shoe: prior.shoe.slice(),
    revision: prior.revision + 1,
  };
  requireCard(
    request && natural(cash) && natural(at) && natural(room.revision),
  );
  if (request.type === "leave") {
    requireCard(room.session && !room.active, "请先完成本局。");
    delete room.session;
    return { room, debit: 0, credit: 0 };
  }
  let round: Round, cost2: number;
  if (request.type === "deal") {
    const { table, bet, budget } = request;
    requireCard(
      !prior.active && validBet(table, bet),
      "请核对牌桌、下注金额和当前牌局。",
    );
    if (!prior.session) {
      requireCard(
        natural(budget) && budget >= bet && budget <= cash,
        "带入额度必须覆盖本注，且不超过可用墨水。",
      );
      room.session = { table, budget, remaining2: budget * 2 };
    } else
      requireCard(
        prior.session.table === table && prior.session.budget === budget,
        "请先离桌再调整带入额度或换桌。",
      );
    if (room.shoe.length < cut) room.shoe = shuffled(random);
    cost2 = bet * 2;
    round = { table, bet, at, draws: [], moves: [] };
  } else {
    const current = prior.active;
    requireCard(current && room.session, "没有待继续的牌局。");
    const frame = playRound(current);
    requireCard(allowed(frame).includes(request.type));
    cost2 = extra2(frame, request.type);
    round = {
      ...current,
      draws: current.draws.slice(),
      moves: [...current.moves, request.type],
    };
  }
  const session = room.session!;
  requireCard(!cost2 || !debt, "有合约欠款，不能开始新局或增加下注。");
  requireCard(
    cost2 <= session.remaining2 && cost2 <= cash * 2 + room.half,
    "可用墨水或本桌剩余额度不足。",
  );
  // Reserve stakes before revealing any card. The fractional change remains in the room.
  const debit = Math.ceil((cost2 - room.half) / 2);
  const f = playRound(round, round.moves.length, room.shoe);
  const change = room.half + debit * 2 - cost2 + f.paid2;
  const credit = Math.floor(change / 2);
  room.half = change % 2;
  room.session = {
    ...session,
    remaining2: session.remaining2 - cost2 + f.paid2,
  };
  if (f.phase === "end")
    record(room, round, f, 2 * (cash - debit + credit) + room.half);
  else room.active = round;
  requireCard(
    natural(room.session.remaining2) &&
      natural(2 * (cash - debit + credit) + room.half) &&
      Object.values(room.stats).every(Number.isSafeInteger),
    "超出账本可记录范围。",
  );
  return { room, debit, credit };
}

function legalCards(cards: number[]) {
  return (
    Array.isArray(cards) &&
    cards.length <= shoeSize &&
    cards.every((n) => natural(n) && n < shoeSize) &&
    new Set(cards).size === cards.length
  );
}
function checkedRound(r: Round) {
  requireCard(
    r &&
      validBet(r.table, r.bet) &&
      natural(r.at) &&
      legalCards(r.draws) &&
      Array.isArray(r.moves) &&
      r.moves.length <= 80,
  );
  return playRound(r);
}
export function validCards(
  room: CardRoom | undefined,
  spent: number,
  received: number,
) {
  if (room === undefined) return spent === 0 && received === 0;
  try {
    if (
      !room ||
      !natural(room.revision) ||
      !legalCards(room.shoe) ||
      ![0, 1].includes(room.half) ||
      !natural(spent) ||
      !natural(received)
    )
      return false;
    const s = room.stats,
      t = room.session;
    if (
      t !== undefined &&
      (!t ||
        !natural(t.table) ||
        !tables[t.table] ||
        !natural(t.budget) ||
        t.budget < tables[t.table].min ||
        !natural(t.remaining2))
    )
      return false;
    if (
      !s ||
      !Object.keys(emptyStats()).every((key) => {
        const n = s[key as keyof typeof s];
        return (
          Number.isSafeInteger(n) &&
          ([
            "run",
            "worst2",
            "splitNet2",
            "doubleNet2",
            "insuranceNet2",
            "profit2",
          ].includes(key) ||
            n >= 0)
        );
      })
    )
      return false;
    if (
      s.wins + s.losses + s.ties !== s.rounds ||
      s.rounds > room.revision ||
      s.paid2 - s.stake2 !== s.profit2 ||
      s.best2 < 0 ||
      s.worst2 > 0 ||
      s.winRun > s.wins ||
      s.lossRun > s.losses ||
      s.naturals > s.rounds ||
      s.busts > s.rounds * 4 ||
      s.doubles > s.rounds * 4 ||
      s.splits > s.rounds * 3 ||
      s.insurance > s.rounds ||
      s.surrenders > s.rounds ||
      !Array.isArray(room.recent) ||
      room.recent.length !== Math.min(s.rounds, recentLimit)
    )
      return false;
    let pending = 0;
    if (room.active !== undefined) {
      const frame = checkedRound(room.active);
      if (
        !t ||
        t.table !== room.active.table ||
        frame.phase === "end" ||
        !legalCards([...room.shoe, ...room.active.draws])
      )
        return false;
      pending = frame.stake2;
    }
    if ((received - spent) * 2 + room.half !== s.profit2 - pending)
      return false;
    let profit = s.profit2;
    for (const entry of room.recent) {
      const f = checkedRound(entry.round);
      if (
        f.phase !== "end" ||
        entry.net2 !== f.paid2 - f.stake2 ||
        entry.profit2 !== profit ||
        !natural(entry.balance2)
      )
        return false;
      profit -= entry.net2;
    }
    return s.rounds > recentLimit || profit === 0;
  } catch {
    return false;
  }
}
// Hide the undrawn shoe and the hole card at the renderer boundary only.
export function visibleCards(view: AuthorView): AuthorView {
  const a = view.data,
    town = a?.town,
    room = town?.cards;
  if (!a || !town || !room) return view;
  const active = room.active;
  const cards = {
    ...room,
    shoe: room.shoe.map(() => -1),
    ...(active && {
      active: {
        ...active,
        draws: active.draws.map((id, i) => (i === 3 ? -1 : id)),
      },
    }),
  };
  return { ...view, data: { ...a, town: { ...town, cards } } };
}
