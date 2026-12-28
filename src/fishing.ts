import {
  baits,
  rods,
  waters,
  equip,
  validTackle,
  defaultSetup,
  freshTackle,
  reject,
  type Tackle,
  type Setup,
  type Water,
  type Bait,
  type Equip,
  type Extras,
} from "./tackle";
export { FishingError } from "./tackle";
// Local fishing rules. Only the account store chooses a bite time and catch.
export const castCost = 10,
  biteWindow = rods.bamboo.window,
  perfectWindow = rods.bamboo.perfect;
export const grades = [
  { name: "杂物", chance: 150, min: 0, max: 1, color: "#766b63" },
  { name: "普通", chance: 500, min: 2, max: 5, color: "#4f725e" },
  { name: "优秀", chance: 230, min: 6, max: 12, color: "#197e74" },
  { name: "稀有", chance: 90, min: 15, max: 30, color: "#346cb3" },
  { name: "史诗", chance: 28, min: 40, max: 100, color: "#8d56b0" },
  { name: "传说", chance: 2, min: 200, max: 500, color: "#aa6219" },
] as const;
type Shape =
  | "shoe"
  | "can"
  | "twig"
  | "fish"
  | "long"
  | "round"
  | "koi"
  | "squid"
  | "jelly"
  | "whale";
function species(
  id: string,
  name: string,
  grade: number,
  low: number,
  high: number,
  shape: Shape,
  body: string,
  fin: string,
  story: string,
  home: Water = "lake",
) {
  return { id, name, grade, low, high, shape, body, fin, story, home };
}
export const catalog = [
  species(
    "boot",
    "旧皮靴",
    0,
    240,
    890,
    "shoe",
    "#8b654a",
    "#523a31",
    "鞋带还在。另一只也许正在湖底等你。",
  ),
  species(
    "tin",
    "空罐头",
    0,
    30,
    95,
    "can",
    "#bd6851",
    "#748e87",
    "敲一敲，还能听见昨夜的雨声。",
  ),
  species(
    "branch",
    "枯树枝",
    0,
    70,
    340,
    "twig",
    "#92663b",
    "#75a44a",
    "枝梢冒了新芽，带回去插进花瓶吧。",
  ),
  species(
    "crucian",
    "鲫鱼",
    1,
    90,
    780,
    "round",
    "#75968b",
    "#47645a",
    "爱在岸边的水草间偷吃碎米。",
  ),
  species(
    "grass",
    "草鱼",
    1,
    450,
    5500,
    "long",
    "#6e9c76",
    "#537453",
    "刚吃完午饭，嘴角还挂着半片叶子。",
  ),
  species(
    "carp",
    "鲤鱼",
    1,
    320,
    4200,
    "fish",
    "#cc954c",
    "#ae542f",
    "阳光一照，满身都是碎金。",
  ),
  species(
    "silver",
    "白条",
    1,
    25,
    150,
    "long",
    "#88b6c9",
    "#527a95",
    "一群白条游过，像一行飞快的小字。",
  ),
  species(
    "perch",
    "河鲈",
    1,
    160,
    1400,
    "fish",
    "#82a25a",
    "#d27039",
    "背上画着几笔深色的竖线。",
  ),
  species(
    "pigeon",
    "咕咕鱼",
    1,
    90,
    690,
    "round",
    "#a6a0b6",
    "#70658c",
    "昨天就说今天会咬钩。",
  ),
  species(
    "outline",
    "大纲鱼",
    1,
    55,
    510,
    "long",
    "#92a2b0",
    "#57647b",
    "骨架十分完整，肉还要慢慢补。",
  ),
  species(
    "eel",
    "鳗鱼",
    2,
    280,
    3500,
    "long",
    "#4c909c",
    "#4e677c",
    "悄悄溜进鱼篓，又差点溜出去。",
  ),
  species(
    "bream",
    "青鳊",
    2,
    400,
    2300,
    "round",
    "#589e9a",
    "#1f777b",
    "背鳍的颜色和雨后的湖面一模一样。",
  ),
  species(
    "trout",
    "虹鳟",
    2,
    370,
    3800,
    "fish",
    "#78b4ac",
    "#e17b70",
    "身侧有一道没有散去的晚霞。",
  ),
  species(
    "hook",
    "伏笔鱼",
    2,
    270,
    2600,
    "fish",
    "#7186bc",
    "#454f95",
    "三个月前放下的鱼饵，今天终于有了动静。",
  ),
  species(
    "end",
    "太监鱼",
    2,
    65,
    1100,
    "round",
    "#d2a268",
    "#845236",
    "故事讲到一半，尾巴还没写出来。",
  ),
  species(
    "koi",
    "锦鲤",
    3,
    510,
    6700,
    "koi",
    "#f0d6ab",
    "#db5833",
    "它把好运藏在了第三片红斑里。",
  ),
  species(
    "gold",
    "金龙鱼",
    3,
    1300,
    8500,
    "long",
    "#eab444",
    "#d37738",
    "两缕长须拂过水面，漾起一圈金光。",
  ),
  species(
    "muse",
    "灵感鱼",
    3,
    150,
    1800,
    "fish",
    "#57b9ba",
    "#645fbc",
    "越想抓住它，它就跑得越快。",
  ),
  species(
    "ink",
    "墨水乌贼",
    3,
    410,
    3600,
    "squid",
    "#7778ae",
    "#343e70",
    "受到惊吓时，会喷出一整章的墨水。",
  ),
  species(
    "moon",
    "月光水母",
    4,
    60,
    950,
    "jelly",
    "#99afe6",
    "#7467be",
    "每次呼吸，月亮就离水面近一点。",
  ),
  species(
    "cloud",
    "云海锦鲤",
    4,
    2200,
    11500,
    "koi",
    "#afdedc",
    "#7766bf",
    "只在倒映着云彩的水里游动。",
  ),
  species(
    "star",
    "星河鲸",
    4,
    12000,
    89000,
    "whale",
    "#737ace",
    "#424c95",
    "抖一抖尾鳍，星星便落了满湖。",
  ),
  species(
    "deep",
    "深渊之主",
    5,
    32000,
    152000,
    "squid",
    "#604582",
    "#d39147",
    "当你凝视鱼篓，鱼篓也在凝视你。",
  ),
  species(
    "world",
    "世界之鱼",
    5,
    56000,
    320000,
    "whale",
    "#299a96",
    "#d69940",
    "据说第一本故事就写在它的背上。",
  ),
  species(
    "loach",
    "花斑泥鳅",
    1,
    12,
    145,
    "long",
    "#bb934e",
    "#705334",
    "只要脚步声一响，就钻进圆石底下。",
    "creek",
  ),
  species(
    "minnow",
    "桃花鱼",
    1,
    35,
    300,
    "fish",
    "#e3a997",
    "#ad4f52",
    "桃花落进水里，它就多了一块胭脂色。",
    "creek",
  ),
  species(
    "jade",
    "竹叶青鳞",
    2,
    180,
    1550,
    "long",
    "#97c77e",
    "#28664c",
    "逆流而上时，看起来像片倒着漂的竹叶。",
    "creek",
  ),
  species(
    "quill",
    "白羽鱼",
    3,
    270,
    2100,
    "koi",
    "#e8eed7",
    "#549495",
    "传说它的尾羽能写出不会褪色的字。",
    "creek",
  ),
  species(
    "firefly",
    "萤火鳉",
    4,
    10,
    90,
    "round",
    "#d6e273",
    "#388664",
    "溪水里的小灯，到了白天也不肯灭。",
    "creek",
  ),
  species(
    "bambooKing",
    "千竹龙鲤",
    5,
    3300,
    18000,
    "koi",
    "#98d6a3",
    "#bc8437",
    "每过一百年，它的龙须上就多出一节竹纹。",
    "creek",
  ),
  species(
    "sardine",
    "银沙丁",
    1,
    50,
    390,
    "long",
    "#94c4dc",
    "#355a96",
    "游过灯塔时，银鳞会跟着灯光闪烁。",
    "bay",
  ),
  species(
    "clown",
    "小丑鱼",
    1,
    22,
    240,
    "round",
    "#f2a251",
    "#bc472a",
    "它总在珊瑚背后悄悄排练开场白。",
    "bay",
  ),
  species(
    "blue",
    "青花鲭",
    2,
    340,
    2700,
    "fish",
    "#61a8b4",
    "#304978",
    "身上的波纹记录着昨夜的潮汐。",
    "bay",
  ),
  species(
    "lantern",
    "灯笼乌贼",
    3,
    410,
    5200,
    "squid",
    "#ffab8b",
    "#ae5974",
    "路过漆黑的海沟时，它就点一盏灯。",
    "bay",
  ),
  species(
    "aurora",
    "极光水母",
    4,
    85,
    1600,
    "jelly",
    "#8debdb",
    "#9a75d2",
    "裙摆里藏着一小片北方的天空。",
    "bay",
  ),
  species(
    "tide",
    "潮汐巨鲸",
    5,
    68000,
    365000,
    "whale",
    "#6686c9",
    "#e9a975",
    "月亮升起，整片海湾随它的呼吸涨落。",
    "bay",
  ),
];
export type Species = (typeof catalog)[number];
export const byId = new Map(catalog.map((f) => [f.id, f]));
const shared = {
  creek: ["silver", "trout", "muse"],
  bay: ["pigeon", "hook", "ink"],
};
export function inhabits(f: Species, water: Water) {
  return (
    f.home === water ||
    f.grade === 0 ||
    (water !== "lake" && shared[water].includes(f.id))
  );
}
const pools = new Map(
  (Object.keys(waters) as Water[]).map((w) => [
    w,
    grades.map((_, i) =>
      catalog.filter((f) => f.grade === i && inhabits(f, w)),
    ),
  ]),
);
const odds = {
  plain: grades.map((g) => g.chance),
  rice: [30, 620, 230, 90, 28, 2],
  glow: [150, 410, 230, 168, 38, 4],
};
export const chances = (bait: Bait) => odds[bait === "atlas" ? "plain" : bait];
export const gearFor = (f: Fishing): Setup => f.gear ?? defaultSetup;
export const costFor = (f: Fishing) => castCost + baits[gearFor(f).bait].cost;
export type Catch = {
  id: number;
  species: string;
  grams: number;
  at: number;
  star: boolean;
  water?: Water;
  priorBest?: number;
};
export type CatchRecord = { first: number; best: number; count: number };
export type Cast = { start: number; bite: number };
export type Fishing = {
  revision: number;
  gear?: Tackle;
  precision?: number;
  misses?: number;
  bestMisses?: number;
  visited?: Water[];
  casts: number;
  bag: Catch[];
  records: Record<string, CatchRecord>;
  active?: Cast;
  result?: "early" | "late" | "caught" | "perfect";
};
export type FishMove =
  | Equip
  | { op: "cast" }
  | { op: "reel" }
  | { op: "expire" }
  | { op: "star"; id: number }
  | { op: "sell"; ids: readonly number[] };
export type FishAction = { kind: "fish"; revision: number } & FishMove;
export function emptyFishing(): Fishing {
  return { revision: 0, casts: 0, bag: [], records: {} };
}
export const weight = (g: number) =>
  g < 1000 ? `${g} 克` : `${(g / 1000).toFixed(3).replace(/\.?0+$/, "")} 千克`;
export function recordComparison(item: Catch, best: number) {
  const last = item.priorBest;
  if (last === undefined) return "同种纪录 " + weight(best);
  if (last === 0) return "初次钓获 · 图鉴已点亮";
  if (last === item.grams) return "追平纪录 " + weight(last);
  if (last < item.grams)
    return (
      "刷新纪录 · 原纪录 " +
      weight(last) +
      "，重了 " +
      weight(item.grams - last)
    );
  return "距当时纪录 " + weight(last) + " 还差 " + weight(last - item.grams);
}
export function price(c: Catch) {
  const f = byId.get(c.species)!;
  const { min, max } = grades[f.grade];
  return min + Math.round(((max - min) * (c.grams - f.low)) / (f.high - f.low));
}
export function drawCatch(
  id: number,
  at: number,
  perfect: boolean,
  random: () => number,
  setup: Setup = defaultSetup,
  records: Record<string, CatchRecord> = {},
): Catch {
  let roll = Math.floor(random() * 1000);
  const tier = chances(setup.bait).findIndex((n) => (roll -= n) < 0);
  let pool = pools.get(setup.water)![tier];
  if (setup.bait === "atlas") {
    const newSpecies = pool.filter((f) => !records[f.id]);
    if (newSpecies.length) pool = newSpecies;
  }
  const f = pool[Math.floor(random() * pool.length)];
  const size = random();
  const factor = perfect && tier > 0 ? 0.16 + size * 0.84 : size;
  return {
    id,
    species: f.id,
    water: setup.water,
    at,
    grams: f.low + Math.round((f.high - f.low) * factor),
    star: false,
  };
}
export function visitedWaters(state: Fishing): Water[] {
  return state.visited ?? (Object.keys(state.records).length ? ["lake"] : []);
}
export function fishMove(
  old: Fishing,
  action: FishAction,
  ink: number,
  now: number,
  random: () => number = Math.random,
) {
  if (action.revision !== old.revision) reject("鱼篓已经变化，请核对后再试。");
  const next = { ...old, revision: old.revision + 1 };
  let amount = 0;
  const setup = gearFor(old),
    rod = rods[setup.rod];
  if (action.op === "equip") {
    if (old.active) reject("请先收竿，再更换钓场或装备。");
    const { gear, cost } = equip(old.gear ?? freshTackle(), action, ink);
    if (
      gear.water !== setup.water &&
      (old.result === "early" || old.result === "late")
    )
      delete next.result;
    next.gear = gear;
    amount = -cost;
  } else if (action.op === "cast") {
    if (old.active) reject("鱼线已经入水。");
    if (ink < costFor(old)) reject("墨水不足，请改用素饵或前往作者中心。");
    if (old.gear) {
      const uses = { ...old.gear.uses };
      uses[setup.bait] = (uses[setup.bait] ?? 0) + 1;
      next.gear = { ...old.gear, uses };
    }
    next.casts++;
    next.active = {
      start: now,
      bite: now + rod.wait + Math.floor(random() * rod.spread),
    };
    delete next.result;
    amount = -costFor(old);
  } else if (action.op === "reel" || action.op === "expire") {
    const cast = old.active;
    if (!cast) reject("这一竿已经结束。");
    const elapsed = now - cast.bite;
    if (action.op === "expire" && elapsed < rod.window) reject("尚未超时。");
    delete next.active;
    if (elapsed < 0 || elapsed >= rod.window) {
      next.result = elapsed < 0 ? "early" : "late";
      next.misses = (old.misses ?? 0) + 1;
      next.bestMisses = Math.max(next.misses, old.bestMisses ?? 0);
    } else {
      const perfect = elapsed < rod.perfect;
      if (perfect) next.precision = (old.precision ?? 0) + 1;
      next.misses = 0;
      next.visited = [...new Set([...visitedWaters(old), setup.water])];
      const landed = drawCatch(
        old.casts,
        now,
        perfect,
        random,
        setup,
        old.records,
      );
      const record = old.records[landed.species];
      landed.priorBest = record?.best ?? 0;
      next.bag = [landed, ...old.bag];
      next.records = {
        ...old.records,
        [landed.species]: {
          count: (record?.count ?? 0) + 1,
          best: Math.max(record?.best ?? 0, landed.grams),
          first: record?.first ?? now,
        },
      };
      next.result = perfect ? "perfect" : "caught";
    }
  } else if (action.op === "star") {
    if (!old.bag.some((c) => c.id === action.id)) reject("找不到这件渔获。");
    next.bag = old.bag.map((c) =>
      c.id === action.id ? { ...c, star: !c.star } : c,
    );
  } else if (action.op === "sell") {
    if (!Array.isArray(action.ids) || !action.ids.length)
      reject("请选择要出售的渔获。");
    const ids = new Set(action.ids);
    const sold = old.bag.filter((c) => ids.has(c.id));
    if (sold.length !== action.ids.length) reject("鱼篓已经变化，请重新选择。");
    if (sold.some((c) => c.star)) reject("收藏的渔获受到保护，请先取消收藏。");
    amount = sold.reduce((sum, c) => sum + price(c), 0);
    next.bag = old.bag.filter((c) => !ids.has(c.id));
    if (ids.has(old.casts)) delete next.result;
  } else reject("无法识别钓鱼操作。");
  return { next, amount };
}
const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
function validWeight(id: string, grams: number) {
  const f = byId.get(id);
  return !!f && integer(grams) && grams >= f.low && grams <= f.high;
}
export function fishingFacts(f?: Fishing) {
  const records = Object.entries(f?.records ?? {});
  const count = (match: (s: Species) => boolean) =>
    records.reduce((n, [id, r]) => n + (match(byId.get(id)!) ? r.count : 0), 0);
  return {
    catches: count(() => true),
    found: records.length,
    fishStars: f?.bag.filter((c) => c.star).length ?? 0,
    perfectReels: f?.precision ?? 0,
    locations: f ? visitedWaters(f).length : 0,
    epicFish: count((s) => s.grade >= 4),
    legendFish: count((s) => s.grade === 5),
    bootCount: count((s) => s.id === "boot"),
    emptyStreak: f?.bestMisses ?? 0,
    penFish: records.filter(([id]) =>
      ["pigeon", "outline", "hook", "end", "muse", "ink"].includes(id),
    ).length,
  };
}
export function validFishing(
  f: Fishing | undefined,
  spent: number,
  extras: Extras = { fishWater: 0, fishBait: 0, fishRod: 0 },
) {
  if (f === undefined)
    return spent === 0 && !Object.values(extras).some(Boolean);
  if (
    !f ||
    !integer(f.casts) ||
    !integer(f.revision) ||
    f.revision < f.casts ||
    spent !== f.casts * castCost ||
    !Array.isArray(f.bag) ||
    !f.records ||
    typeof f.records !== "object" ||
    Array.isArray(f.records)
  )
    return false;
  if (
    f.active !== undefined &&
    (!f.active ||
      !integer(f.active.start) ||
      !integer(f.active.bite) ||
      f.active.bite < f.active.start ||
      f.active.bite - f.active.start > 6000 ||
      f.result !== undefined ||
      !f.casts)
  )
    return false;
  if (
    f.result !== undefined &&
    !["early", "late", "caught", "perfect"].includes(f.result)
  )
    return false;
  const gear = f.gear === undefined ? freshTackle() : f.gear;
  if (!validTackle(gear, extras, f.casts)) return false;
  if (
    f.visited !== undefined &&
    (!Array.isArray(f.visited) ||
      new Set(f.visited).size !== f.visited.length ||
      f.visited.some((w) => !gear.waters.includes(w)))
  )
    return false;
  for (const n of [f.precision, f.bestMisses, f.misses])
    if (n !== undefined && (!integer(n) || n > f.casts)) return false;
  if ((f.misses ?? 0) > (f.bestMisses ?? 0)) return false;
  let total = 0;
  for (const [id, r] of Object.entries(f.records)) {
    if (
      !r ||
      !validWeight(id, r.best) ||
      !integer(r.count) ||
      r.count === 0 ||
      !integer(r.first)
    )
      return false;
    if (!gear.waters.some((w) => inhabits(byId.get(id)!, w))) return false;
    total += r.count;
  }
  if (
    total > f.casts - (f.active ? 1 : 0) ||
    total < (f.precision ?? 0) ||
    total < visitedWaters(f).length
  )
    return false;
  const seen = new Set<number>(),
    counts = new Map<string, number>();
  for (const c of f.bag) {
    if (
      !c ||
      !integer(c.id) ||
      !c.id ||
      c.id > f.casts ||
      seen.has(c.id) ||
      !integer(c.at) ||
      typeof c.star !== "boolean" ||
      !validWeight(c.species, c.grams)
    )
      return false;
    const water = c.water === undefined ? "lake" : c.water;
    if (!gear.waters.includes(water) || !inhabits(byId.get(c.species)!, water))
      return false;
    const r = f.records[c.species],
      n = (counts.get(c.species) ?? 0) + 1;
    if (!r || c.grams > r.best || n > r.count) return false;
    if (
      c.priorBest !== undefined &&
      c.priorBest !== 0 &&
      (!validWeight(c.species, c.priorBest) || c.priorBest > r.best)
    )
      return false;
    seen.add(c.id);
    counts.set(c.species, n);
  }
  return (
    seen.has(f.casts) === (f.result === "caught" || f.result === "perfect")
  );
}
