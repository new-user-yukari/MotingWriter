export type Water = "lake" | "creek" | "bay";
export type Rod = "bamboo" | "willow" | "swift" | "moon";
export type Bait = "plain" | "rice" | "glow" | "atlas";
export type Setup = { water: Water; rod: Rod; bait: Bait };
export type Tackle = Setup & {
  waters: Water[];
  rods: Rod[];
  uses: Partial<Record<Bait, number>>;
};
export type Equip = {
  op: "equip";
  slot: keyof Setup;
  value: string;
  buy?: boolean;
};
export const waters = {
  lake: { name: "墨汀湖", cost: 0, tip: "落日松林，原有 24 种渔获全部保留。" },
  creek: {
    name: "竹影溪",
    cost: 80,
    tip: "竹林溪涧，栖息着 6 种溪流独有的生物。",
  },
  bay: {
    name: "月汐湾",
    cost: 160,
    tip: "月夜灯塔，栖息着 6 种近海独有的生物。",
  },
} as const;
export const rods = {
  bamboo: {
    name: "老竹竿",
    cost: 0,
    tip: "收竿 2.5 秒，精准 0.8 秒。",
    window: 2500,
    perfect: 800,
    wait: 2200,
    spread: 3200,
    color: "#e6b665",
  },
  willow: {
    name: "垂柳竿",
    cost: 80,
    tip: "收竿延长到 4 秒，适合慢慢等漂。",
    window: 4000,
    perfect: 800,
    wait: 2200,
    spread: 3200,
    color: "#a8d56e",
  },
  swift: {
    name: "飞燕竿",
    cost: 140,
    tip: "等待缩短到 1.3～3.5 秒。",
    window: 2500,
    perfect: 800,
    wait: 1300,
    spread: 2200,
    color: "#ef7252",
  },
  moon: {
    name: "望月竿",
    cost: 200,
    tip: "精准时段延长到 1.5 秒。",
    window: 2500,
    perfect: 1500,
    wait: 2200,
    spread: 3200,
    color: "#c5ccff",
  },
} as const;
export const baits = {
  plain: { name: "素饵", cost: 0, tip: "免费使用，保持基础概率。" },
  rice: {
    name: "香米饵",
    cost: 2,
    tip: "杂物从 15% 降到 3%，普通渔获相应增加。",
  },
  glow: { name: "流萤饵", cost: 4, tip: "稀有及以上从 12% 提升至 21%。" },
  atlas: {
    name: "寻踪饵",
    cost: 3,
    tip: "先抽品质，优先钓到同品质中尚未点亮的种类。",
  },
} as const;
export const options = { water: waters, rod: rods, bait: baits };
export const defaultSetup: Setup = {
  water: "lake",
  rod: "bamboo",
  bait: "plain",
};
export function freshTackle(): Tackle {
  return { ...defaultSetup, waters: ["lake"], rods: ["bamboo"], uses: {} };
}
export class FishingError extends Error {}
export function reject(message: string): never {
  throw new FishingError(message);
}
export function equip(old: Tackle, action: Equip, ink: number) {
  const { slot, value, buy } = action;
  if (
    typeof slot !== "string" ||
    (buy !== undefined && typeof buy !== "boolean") ||
    !Object.hasOwn(options, slot) ||
    typeof value !== "string" ||
    !Object.hasOwn(options[slot], value)
  )
    reject("钓场或装备无效。");
  const item = (options[slot] as Record<string, { cost: number }>)[value];
  const owned =
    slot === "bait" ||
    (slot === "water" ? old.waters : old.rods).some((id) => id === value);
  if (!owned && !buy) reject("请先解锁这项装备或钓场。");
  if (owned && buy) reject("这项选择无需再次购买。");
  const cost = owned ? 0 : item.cost;
  if (cost > ink) reject("墨水不足，无法解锁。");
  const gear = { ...old, [slot]: value };
  if (!owned && slot === "rod") gear.rods = [...old.rods, value as Rod];
  if (!owned && slot === "water") gear.waters = [...old.waters, value as Water];
  return { gear, cost };
}
export type Extras = { fishRod: number; fishWater: number; fishBait: number };
export function validTackle(t: Tackle, totals: Extras, casts: number) {
  if (
    !t ||
    !Array.isArray(t.rods) ||
    !Array.isArray(t.waters) ||
    !t.uses ||
    typeof t.uses !== "object" ||
    Array.isArray(t.uses)
  )
    return false;
  if (
    !t.rods.includes("bamboo") ||
    !t.waters.includes("lake") ||
    !t.rods.includes(t.rod) ||
    !t.waters.includes(t.water) ||
    typeof t.bait !== "string" ||
    !Object.hasOwn(baits, t.bait)
  )
    return false;
  if (
    t.rods.some((id) => typeof id !== "string" || !Object.hasOwn(rods, id)) ||
    t.waters.some(
      (id) => typeof id !== "string" || !Object.hasOwn(waters, id),
    ) ||
    new Set(t.rods).size !== t.rods.length ||
    new Set(t.waters).size !== t.waters.length
  )
    return false;
  let spent = 0,
    used = 0;
  for (const [id, n] of Object.entries(t.uses)) {
    if (!Object.hasOwn(baits, id) || !Number.isSafeInteger(n) || n < 0)
      return false;
    spent += n * baits[id as Bait].cost;
    used += n;
  }
  return (
    used <= casts &&
    spent === totals.fishBait &&
    t.rods.reduce((v, id) => v + rods[id].cost, 0) === totals.fishRod &&
    t.waters.reduce((v, id) => v + waters[id].cost, 0) === totals.fishWater
  );
}
