import { draw, wave, dayMs } from "../market/worldV2";
import type { Plan } from "./press";

// Public calendar for editions issued under sales rules 2. Time and genre
// are its only inputs. Never seed it from account activity or today's clock.
export const marketInterval = dayMs / 4;
export const marketSlot = (at: number) => Math.floor(at / marketInterval);
export const genres = ["悬疑", "奇幻", "科幻", "生活", "历史", "武侠"] as const;
export const groups = [
  {
    name: "通勤读者",
    taste: [136, 84, 91, 133, 64, 92],
    paper: 22,
    price: 1.25,
    preference: "偏爱短篇和电子版，对价格敏感",
    voice: ["读起来很顺，几站路就翻完了一章。", "铺垫太长，很难一口气读下去。"],
  },
  {
    name: "设定爱好者",
    taste: [91, 143, 152, 49, 80, 85],
    paper: 41,
    price: 0.75,
    preference: "看重创意和世界设定，偏爱长篇",
    voice: ["设定有新意，细节也能对得上。", "点子很熟悉，后面没能给我惊喜。"],
  },
  {
    name: "深度读者",
    taste: [97, 69, 79, 114, 147, 94],
    paper: 64,
    price: 0.55,
    preference: "重视文笔和编辑质量，偏爱纸书",
    voice: ["行文耐看，有几段值得再读。", "文字有些生涩，校对还可以更仔细。"],
  },
  {
    name: "纸书藏家",
    taste: [82, 101, 82, 84, 113, 138],
    paper: 88,
    price: 0.35,
    preference: "在意封面与装帧，对纸书价格较宽容",
    voice: [
      "封面和内容相衬，值得留在书架上。",
      "装帧比较普通，收藏的吸引力不大。",
    ],
  },
] as const;
export const houses = [
  "谜岸书局",
  "云栖文社",
  "远星出版",
  "四季书房",
  "松简书局",
  "长风文社",
];
const locations = [
  ["雾镇", "孤岛", "雨港", "旧宅", "长街", "灰塔"],
  ["浮城", "龙渊", "月海", "云庭", "星野", "雪国"],
  ["深空", "轨道", "火星", "光年", "星环", "太空城"],
  ["南巷", "小院", "老街", "河畔", "故乡", "花市"],
  ["长安", "汴京", "江左", "玉门关", "洛阳", "边塞"],
  ["千山", "寒江", "云岭", "剑门", "塞北", "沧海"],
];
const endings = [
  "夜谈",
  "遗事",
  "来客",
  "往事",
  "手记",
  "旧梦",
  "回响",
  "之约",
  "风云",
  "纪年",
  "行记",
  "故人",
];
export type Profile = {
  id: string;
  genre: number;
  rating: number;
  tier: number;
  length: number;
  author: {
    craft: number;
    idea: number;
    steady: number;
    fame: number;
    trait: string;
  };
};
// Each house releases one title in every two-day cycle. Slots are staggered
// and three titles launch per day. Older cycles are generated only as needed.
function release(cycle: number, house: number) {
  const id = `rival-${cycle}-${house}`;
  const roll = (key: string, n: number) =>
    draw(`press/rivals/v1/${house}/${key}`, cycle) % n;
  const slot = cycle * 8 + [0, 5, 2, 4, 1, 6][house];
  const genre = roll("specialty", 4) ? house : roll("cross", 6);
  const craft = 50 + roll("craft", 44),
    idea = 49 + roll("idea", 46),
    tier = roll("tier", 3);
  const author = {
    craft,
    idea,
    fame: 20 + tier * 22 + roll("fame", 25),
    steady: 52 + roll("steady", 44),
    trait: ["慢热", "大胆", "细致", "随性"][roll("trait", 4)],
  };
  const plan: Plan = {
    paper: 10 + roll("paper", 9),
    digital: 4 + roll("digital", 5),
    editing: roll("edit", 3),
    cover: roll("cover", 3),
    promo: [0, 10, 40, 100][roll("promo", 4)],
    copies: [50, 100, 200, 400][tier + roll("extra", 2)],
    delay: 0,
  };
  const title =
    locations[genre][(house + roll("place", 6)) % 6] +
    endings[((cycle % 12) + 12) % 12];
  return {
    id,
    title,
    house: houses[house],
    slot,
    at: slot * marketInterval,
    genre,
    author,
    tier,
    rating: Math.round((craft + idea) / 2) + (genre === house ? 4 : -5),
    length: 7 + roll("size", 21),
    plan,
  };
}
export type Rival = ReturnType<typeof release>;
const cycles = new Map<number, Rival[]>();
export function rivalReleases(firstSlot: number, lastSlot: number) {
  const books: Rival[] = [];
  for (let n = Math.floor(firstSlot / 8); n <= Math.floor(lastSlot / 8); n++) {
    let titles = cycles.get(n);
    if (!titles) {
      if (cycles.size >= 48) cycles.clear();
      titles = houses.map((_, h) => release(n, h));
      cycles.set(n, titles);
    }
    for (const b of titles)
      if (b.slot >= firstSlot && b.slot <= lastSlot) books.push(b);
  }
  return books.sort((a, b) => b.slot - a.slot);
}
const clamp = (x: number, min: number, max: number) =>
  Math.max(min, Math.min(max, x));
function marketAt(slot: number) {
  const active = rivalReleases(slot - 27, slot);
  const interest = groups.map(
    (_, i) =>
      100 +
      wave(`press/group/${i}`, slot, 9, 28) +
      wave(`press/visit/${i}`, slot, 3, 13),
  );
  return genres.map((name, genre) => {
    const readers = groups.map((g, i) =>
      Math.round((g.taste[genre] * interest[i]) / 100),
    );
    const total = readers.reduce((a, b) => a + b, 0);
    const heat = clamp(
      Math.round(total / 4) +
        wave(`press/season/${genre}`, slot, 18, 28) +
        wave(`press/news/${genre}`, slot, 5, 16),
      48,
      160,
    );
    const rivals = active.filter((b) => b.genre === genre);
    const weights = rivals.map(
      (b) =>
        (b.tier + 2) * (1 - (slot - b.slot) / 36) +
        (b.plan.promo >= 40 ? 1 : 0),
    );
    const pressure = Math.min(
      36,
      Math.round(weights.reduce((a, b) => a + b, 0) * 1.55),
    );
    const paper = Math.round(
      readers.reduce((n, r, i) => n + r * groups[i].paper, 0) / total,
    );
    return {
      genre,
      name,
      slot,
      heat,
      pressure,
      paper,
      readers,
      total,
      rivals,
      weights,
      lead: readers.indexOf(Math.max(...readers)),
    };
  });
}
export type Market = ReturnType<typeof marketAt>[number];
const frames = new Map<number, ReturnType<typeof marketAt>>();
export function readerMarket(slot: number) {
  let frame = frames.get(slot);
  if (!frame) {
    if (frames.size >= 192) frames.clear();
    frame = marketAt(slot);
    frames.set(slot, frame);
  }
  return frame;
}
export function competition(m: Market, ownId: string) {
  const k = m.rivals.findIndex((b) => b.id === ownId);
  return k < 0
    ? m.pressure
    : Math.min(
        36,
        Math.round(
          m.weights.reduce((sum, w, i) => sum + (k === i ? 0 : w), 0) * 1.55,
        ),
      );
}
export const heatLabel = (heat: number) =>
  heat >= 120
    ? "热门"
    : heat >= 105
      ? "活跃"
      : heat < 80
        ? "冷门"
        : heat < 95
          ? "低迷"
          : "平稳";
export const readerShare = (m: Market, index: number) =>
  Math.round((m.readers[index] / m.total) * 100);
export function feedback() {
  return {
    votes: 0,
    points: 0,
    byGroup: groups.map(() => ({ votes: 0, points: 0 })),
  };
}
export type Feedback = ReturnType<typeof feedback>;
export const ratingOf = (f: { votes: number; points: number }) =>
  f.votes ? Math.round(f.points / f.votes) / 10 : undefined;
// Previous ratings affect only subsequent periods. Smooth a handful of early
// reviews toward neutral so one reader cannot determine the entire run.
export function reputation(f: Feedback) {
  return clamp(
    100 + Math.round(((f.points - 70 * f.votes) * 1.45) / (f.votes + 6)),
    62,
    138,
  );
}
function fit(m: Profile, p: Plan, i: number) {
  const a = m.author;
  switch (i) {
    case 0:
      return 80 - Math.max(0, m.length - 10) * 1.25 + p.editing * 3;
    case 1:
      return a.idea * 0.8 + 10 + Math.min(7, (m.length - 8) / 2);
    case 2:
      return a.craft * 0.79 + 6 + p.editing * 9;
    default:
      return 54 + p.cover * 15 + p.editing * 3;
  }
}
export function readerDemand(m: Profile, p: Plan, at: number, f: Feedback) {
  const market = readerMarket(marketSlot(at))[m.genre];
  const { heat, readers, total } = market;
  const pressure = competition(market, m.id),
    buzz = reputation(f);
  const scores = groups.map((g, i) => {
    const match = fit(m, p, i);
    const price =
      ((p.paper - 12) * g.paper) / 100 +
      (((p.digital - 5) * (100 - g.paper)) / 100) * 1.7;
    const value = match - g.price * price * 1.8;
    return {
      value,
      paper: readers[i] * g.paper * clamp((100 + value - 70) / 100, 0.55, 1.35),
      digital:
        readers[i] *
        (100 - g.paper) *
        clamp((100 + value - 70) / 100, 0.55, 1.35),
    };
  });
  const scale = ((((heat / 100) * (100 - pressure)) / 100) * buzz) / 100;
  const paper = scores.reduce((n, s) => n + s.paper, 0),
    digital = scores.reduce((n, s) => n + s.digital, 0);
  return {
    heat,
    pressure,
    buzz,
    scores,
    paper: (scale * paper) / (total * 53),
    digital: (scale * digital) / (total * 47),
  };
}
// One review per completed batch of roughly four sales. Allocate the reviews
// to the groups buying each format. Unsold paper copies never generate votes.
export function reviewPeriod(
  f: Feedback,
  m: Profile,
  period: number,
  demand: ReturnType<typeof readerDemand>,
  paper: number,
  digital: number,
) {
  const sales = paper + digital;
  if (!sales) return;
  const salt = `press/reviews/${m.id}/${period}/`;
  const n = Math.floor((sales + (draw(salt, 0) % 4)) / 4);
  const totalPaper = demand.scores.reduce((s, x) => s + x.paper, 0),
    totalDigital = demand.scores.reduce((s, x) => s + x.digital, 0);
  const weights = demand.scores.map(
    (s) =>
      (s.paper / totalPaper) * paper + (s.digital / totalDigital) * digital,
  );
  for (let v = 0; v < n; v++) {
    let ticket = ((draw(salt + "group", v) % 10000) * sales) / 10000;
    let i = 0;
    while (i < weights.length - 1 && ticket >= weights[i])
      ticket -= weights[i++];
    const jitter = (draw(salt + "score", v) % 31) - 15;
    const score = clamp(
      Math.round(0.65 * demand.scores[i].value + 0.35 * m.rating + jitter),
      15,
      100,
    );
    f.votes++;
    f.points += score;
    f.byGroup[i].votes++;
    f.byGroup[i].points += score;
  }
}
