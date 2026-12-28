import { validLayout, type Layout } from "./roomLayout";
import type { Author } from "../author/author";
import type { Book } from "../library/shelf";
import { badges, earned, finishedTag, uniqueWorks } from "../author/achievements";
import { byId, type Catch } from "./fishing";

export const capacity = 6,
  trophyLimit = 3;
export const decorSlots = {
  wall: "墙纸",
  wood: "家具",
  floor: "地板",
  curtain: "窗帘",
  rug: "地毯",
  tank: "水景",
};
type Slot = keyof typeof decorSlots;
type Finish = {
  id: string;
  slot: Slot;
  name: string;
  cost: number;
  colors: [string, string, string];
};
export const finishes: Finish[] = [
  {
    id: "sage",
    slot: "wall",
    name: "鼠尾草",
    cost: 0,
    colors: ["#c3c598", "#909c74", "#647653"],
  },
  {
    id: "linen",
    slot: "wall",
    name: "杏仁奶油",
    cost: 45,
    colors: ["#ffdfb4", "#e1ad82", "#a87158"],
  },
  {
    id: "blue",
    slot: "wall",
    name: "青黛织锦",
    cost: 75,
    colors: ["#809da5", "#536a80", "#34475f"],
  },
  {
    id: "oak",
    slot: "wood",
    name: "暖橡木",
    cost: 0,
    colors: ["#dc9f59", "#a56037", "#573124"],
  },
  {
    id: "cherry",
    slot: "wood",
    name: "樱桃木",
    cost: 120,
    colors: ["#dc8966", "#98483a", "#492031"],
  },
  {
    id: "walnut",
    slot: "wood",
    name: "黑胡桃木",
    cost: 160,
    colors: ["#aa8061", "#66483e", "#33232c"],
  },
  {
    id: "honey",
    slot: "floor",
    name: "蜂蜜松木",
    cost: 0,
    colors: ["#dba460", "#bc7748", "#895033"],
  },
  {
    id: "birch",
    slot: "floor",
    name: "白桦木",
    cost: 70,
    colors: ["#f5d8a3", "#d9b78d", "#af875d"],
  },
  {
    id: "smoke",
    slot: "floor",
    name: "烟熏栗木",
    cost: 90,
    colors: ["#a57553", "#734f40", "#4b3434"],
  },
  {
    id: "pine",
    slot: "curtain",
    name: "松针绿",
    cost: 0,
    colors: ["#98b28a", "#557e68", "#2c5247"],
  },
  {
    id: "wine",
    slot: "curtain",
    name: "红茶绒",
    cost: 50,
    colors: ["#e89e78", "#ae5345", "#693443"],
  },
  {
    id: "lilac",
    slot: "curtain",
    name: "暮色紫",
    cost: 60,
    colors: ["#cfb4da", "#8976ac", "#554775"],
  },
  {
    id: "rust",
    slot: "rug",
    name: "暖陶花毯",
    cost: 0,
    colors: ["#ffe3a0", "#c66041", "#7e382b"],
  },
  {
    id: "lagoon",
    slot: "rug",
    name: "海盐菱纹",
    cost: 55,
    colors: ["#d8ecce", "#368d86", "#1b5156"],
  },
  {
    id: "indigo",
    slot: "rug",
    name: "星夜蓝毯",
    cost: 85,
    colors: ["#f0d59f", "#536699", "#283864"],
  },
  {
    id: "reef",
    slot: "tank",
    name: "碧波水草",
    cost: 0,
    colors: ["#99f2de", "#4badb0", "#205b6e"],
  },
  {
    id: "coral",
    slot: "tank",
    name: "珊瑚浅海",
    cost: 65,
    colors: ["#ade5fc", "#488dc9", "#3d4b91"],
  },
  {
    id: "nebula",
    slot: "tank",
    name: "星云深海",
    cost: 100,
    colors: ["#a6d1fc", "#7467bb", "#363770"],
  },
];
export const finishMap = new Map(finishes.map((f) => [f.id, f]));
export const times = {
  auto: "跟随本机",
  day: "白天",
  dusk: "黄昏",
  night: "夜晚",
};
export const skies = { clear: "晴天", rain: "下雨", snow: "飘雪" };
export type Room = {
  revision: number;
  layout?: Layout;
  owned: string[];
  decor: Record<Slot, string>;
  time: keyof typeof times;
  sky: keyof typeof skies;
  lamp: boolean;
  fish: number[];
  trophies?: string[];
};
export function newRoom(): Room {
  return {
    revision: 0,
    owned: [],
    decor: {
      wall: "sage",
      wood: "oak",
      floor: "honey",
      curtain: "pine",
      rug: "rust",
      tank: "reef",
    },
    time: "auto",
    sky: "clear",
    lamp: true,
    fish: [],
  };
}
export type RoomMove =
  | { op: "layout"; value: Layout }
  | { op: "finish"; id: string; buy?: boolean }
  | { op: "time"; value: Room["time"] }
  | { op: "sky"; value: Room["sky"] }
  | { op: "lamp" }
  | { op: "fish"; id: number }
  | { op: "trophy"; id: string }
  | { op: "autoTrophies" };
export type RoomAction = { kind: "room"; revision: number } & RoomMove;
export function lighting(time: Room["time"], hour: number) {
  return time !== "auto"
    ? time
    : hour >= 6 && hour < 17
      ? "day"
      : hour >= 17 && hour < 19
        ? "dusk"
        : "night";
}
export function eligible(c: Catch) {
  return c.star && (byId.get(c.species)?.grade ?? 0) > 0;
}
export function displayBooks(books: Book[]) {
  return uniqueWorks(books).filter(
    (b) =>
      finishedTag(b) &&
      b.chapters.some((c) => c.text.trim() || c.rough?.text.trim()),
  );
}
export function displayTrophies(a: Author) {
  if (a.room?.trophies) return a.room.trophies;
  const found = earned(a);
  return badges
    .filter((b) => found.has(b.id))
    .slice(0, trophyLimit)
    .map((b) => b.id);
}
export function hasFinish(room: Room, f: Finish) {
  return !f.cost || room.owned.includes(f.id);
}
const unique = (v: unknown) => Array.isArray(v) && v.length === new Set(v).size;
export function validRoom(a: Author, spent: number) {
  const room = a.room;
  if (room === undefined) return spent === 0;
  if (
    !room ||
    (room.layout !== undefined && !validLayout(room.layout)) ||
    !Number.isSafeInteger(room.revision) ||
    room.revision < 0 ||
    typeof room.lamp !== "boolean" ||
    typeof room.time !== "string" ||
    !Object.hasOwn(times, room.time) ||
    typeof room.sky !== "string" ||
    !Object.hasOwn(skies, room.sky) ||
    !unique(room.owned) ||
    !unique(room.fish) ||
    room.fish.length > capacity ||
    !room.decor ||
    typeof room.decor !== "object" ||
    Array.isArray(room.decor)
  )
    return false;
  if (
    !room.owned.every((id) => !!finishMap.get(id)?.cost) ||
    room.owned.reduce((sum, id) => sum + finishMap.get(id)!.cost, 0) !== spent
  )
    return false;
  for (const key of Object.keys(decorSlots) as Slot[]) {
    const f = finishMap.get(room.decor[key]);
    if (!f || f.slot !== key || !hasFinish(room, f)) return false;
  }
  if (
    !room.fish.every((id) =>
      a.fishing?.bag.some((c) => c.id === id && eligible(c)),
    )
  )
    return false;
  if (room.trophies !== undefined) {
    const found = earned(a);
    if (
      !unique(room.trophies) ||
      room.trophies.length > trophyLimit ||
      !room.trophies.every(
        (id) => found.has(id) && badges.some((b) => b.id === id),
      )
    )
      return false;
  }
  return true;
}
export class RoomError extends Error {}
function toggle<T>(items: T[], id: T, max: number, warning: string) {
  if (items.includes(id)) return items.filter((item) => item !== id);
  if (items.length >= max) throw new RoomError(warning);
  return [...items, id];
}
export function changeRoom(a: Author, m: RoomAction, ink: number) {
  const old = a.room ?? newRoom();
  if (old.revision !== m.revision)
    throw new RoomError("书房已更新，请重新选择。");
  const room = { ...old, revision: old.revision + 1 };
  let purchase: Finish | undefined;
  switch (m.op) {
    case "layout":
      if (!validLayout(m.value))
        throw new RoomError("家具位置超出可摆放范围。");
      room.layout = m.value;
      break;
    case "time":
      if (typeof m.value !== "string" || !Object.hasOwn(times, m.value))
        throw new RoomError("请选择有效的时段。");
      room.time = m.value;
      break;
    case "sky":
      if (typeof m.value !== "string" || !Object.hasOwn(skies, m.value))
        throw new RoomError("请选择有效的天气。");
      room.sky = m.value;
      break;
    case "lamp":
      room.lamp = !old.lamp;
      break;
    case "finish": {
      const f = finishMap.get(m.id);
      if (!f) throw new RoomError("找不到这款装饰。");
      if (hasFinish(old, f)) {
        if (m.buy) throw new RoomError("已拥有这款装饰，无需再次购买。");
      } else {
        if (m.buy !== true) throw new RoomError("请先购买这款装饰。");
        if (ink < f.cost) throw new RoomError("墨水不足，无法购买。");
        room.owned = [...old.owned, f.id];
        purchase = f;
      }
      room.decor = { ...old.decor, [f.slot]: f.id };
      break;
    }
    case "fish": {
      if (!a.fishing?.bag.some((c) => c.id === m.id && eligible(c)))
        throw new RoomError("请先在鱼篓中收藏这条鱼。");
      room.fish = toggle(
        old.fish,
        m.id,
        capacity,
        "水族箱已满，请先移出一条鱼。",
      );
      break;
    }
    case "trophy": {
      if (!earned(a).has(m.id) || !badges.some((b) => b.id === m.id))
        throw new RoomError("尚未解锁这项成就。");
      room.trophies = toggle(
        displayTrophies(a),
        m.id,
        trophyLimit,
        "奖杯架已满，请先取下一枚。",
      );
      break;
    }
    case "autoTrophies":
      delete room.trophies;
      break;
    default:
      throw new RoomError("无法识别书房操作。");
  }
  return { room, purchase };
}
