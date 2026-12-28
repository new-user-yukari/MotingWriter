import { economyFacts } from "../market/wealth";
import { fishingFacts } from "../leisure/fishing";
import type { Author } from "./author";
import type { Book } from "../library/shelf";
import { localDay } from "../editor/counts";
import { dayDate, summarize } from "../editor/writingStats";

// Only these aggregate counts go to the account store. Never send manuscript text.
export const emptyShelfFacts = {
  drafts: 0,
  finals: 0,
  finished: 0,
  ongoing: 0,
  people: 0,
  places: 0,
  ideas: 0,
  volumes: 0,
  paired: 0,
  ensemble: 0,
  wide: 0,
  paidOff: 0,
  loose: 0,
  lines: 0,
  cut: 0,
  zero: 0,
};
export type ShelfFacts = typeof emptyShelfFacts;
export function validFacts(facts: ShelfFacts) {
  return (
    !!facts &&
    Object.keys(emptyShelfFacts).every((k) => {
      const value = facts[k as keyof ShelfFacts];
      return Number.isSafeInteger(value) && value >= 0;
    })
  );
}
export function finishedTag(book: Book) {
  return book.tags?.some((t) =>
    ["完结", "已完结", "完本", "已完本"].includes(t.trim()),
  );
}
export function uniqueWorks(books: Book[]) {
  const works = new Map<string, Book>();
  for (const b of books) {
    if (b.broken) continue;
    const key = b.workOrigin || b.id,
      prev = works.get(key);
    // A reimported LW contains a copy of the calendar and chapter IDs.
    if (
      !prev ||
      b.id === key ||
      (prev.id !== key && (b.lastWrittenAt ?? 0) > (prev.lastWrittenAt ?? 0))
    )
      works.set(key, b);
  }
  return [...works.values()];
}
export function shelfFacts(books: Book[], today: string): ShelfFacts {
  const result = { ...emptyShelfFacts };
  const daily = new Map<string, { net: number; ms: number; books: number }>();
  for (const book of uniqueWorks(books)) {
    const finals = new Set<string>();
    const volumes = new Set<string>();
    let written = false,
      paired = 0;
    for (const [i, c] of book.chapters.entries()) {
      const body = !!c.text.trim(),
        rough = !!c.rough?.text.trim();
      if (!body && !rough) continue;
      if (c.volume) volumes.add(c.volume);
      if (body && rough) paired++;
      written = true;
      if (
        c.stage === "初稿完成" ||
        c.stage === "修订中" ||
        c.stage === "已定稿"
      )
        result.drafts++;
      if (c.stage === "已定稿") finals.add(c.id || `#${i}`);
    }
    result.volumes = Math.max(result.volumes, volumes.size);
    result.paired = Math.max(result.paired, paired);
    for (const [date, d] of Object.entries(book.writing?.days ?? {})) {
      for (const id of d.finalized ?? []) finals.add(id);
      const stats = summarize([d], "both");
      if (!stats.days) continue;
      const row = daily.get(date) ?? { net: 0, ms: 0, books: 0 };
      if (stats.net >= 1000 && stats.ms > 0) row.books++;
      row.net += stats.net;
      row.ms += stats.ms;
      daily.set(date, row);
    }
    result.finals += finals.size;
    if (written) {
      if (finishedTag(book)) result.finished++;
      else if (!book.archived) result.ongoing++;
    }
    function cards(kind: "people" | "world" | "ideas") {
      const entries = book.collections?.[kind];
      if (!Array.isArray(entries)) return 0;
      return new Set(
        entries
          .filter(
            (p) =>
              p?.id &&
              typeof p.title === "string" &&
              p.title.trim() &&
              (kind === "people" ||
                (typeof p.content === "string" && p.content.trim())),
          )
          .map((p) => p.id),
      ).size;
    }
    const people = cards("people"),
      places = cards("world"),
      ideas = cards("ideas");
    result.people = Math.max(result.people, people);
    result.places = Math.max(result.places, places);
    result.ideas = Math.max(result.ideas, ideas);
    if (people >= 10 && places >= 10 && ideas >= 10) result.ensemble = 1;
    const plot = book.plot;
    if (Array.isArray(plot?.lines))
      result.lines = Math.max(
        result.lines,
        plot.lines.filter((l) => l?.done).length,
      );
    if (!Array.isArray(plot?.events)) continue;
    const recovered = new Set(
      plot.events
        .filter((e) => e?.kind === "回收" && e.parent)
        .map((e) => e.parent),
    );
    for (const e of plot.events) {
      if (e?.kind !== "埋设" || e.dropped) continue;
      if (recovered.has(e.id)) result.paidOff++;
      else result.loose++;
    }
  }
  const now = +dayDate(today);
  for (const [date, d] of daily) {
    if (+dayDate(date) > now) continue;
    result.wide = Math.max(result.wide, d.books);
    result.cut = Math.max(result.cut, -d.net);
    // A net zero at noon may be temporary. Wait for the local day to close.
    if (date !== today && d.net === 0 && d.ms > 3600000) result.zero = 1;
  }
  return result;
}
function activity(a: Author, today: string) {
  const facts = {
    words: 0,
    best: 0,
    hours: 0,
    goals: 0,
    writeStreak: 0,
    signStreak: 0,
    signs: 0,
    month: 0,
    night: 0,
    returning: 0,
    steady: 0,
    strong: 0,
    monthWords: 0,
    monthDays: 0,
    writeDays: 0,
    goalStreak: 0,
    exact: 0,
    ends: 0,
  };
  const dates = Object.keys(a.days).sort((a, b) => +dayDate(a) - +dayDate(b));
  const months = new Map<
    string,
    { signs: number; days: number; words: number }
  >();
  const cutoff = +dayDate(today);
  let lastGoal = -Infinity,
    consecutive = 0;
  let signed = 0,
    written = 0,
    lastSign = -Infinity,
    lastWrite = -Infinity,
    ms = 0;
  for (const date of dates) {
    const d = a.days[date],
      dt = dayDate(date);
    const serial =
      Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000;
    const key = [dt.getFullYear(), dt.getMonth()].join("-");
    const totals = months.get(key) ?? { signs: 0, days: 0, words: 0 };
    months.set(key, totals);
    totals.words += d.words;
    facts.monthWords = Math.max(facts.monthWords, totals.words);
    if (d.words >= 1000) facts.steady++;
    if (d.words >= 5000) facts.strong++;
    if (+dt < cutoff && d.words === 1000) facts.exact++;
    if (
      d.words >= 1000 &&
      dt.getDate() ===
        new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()
    )
      facts.ends++;
    facts.words += d.words;
    facts.best = Math.max(facts.best, d.words);
    ms += d.ms;
    if (d.night) facts.night = 1;
    if (d.entries.goal) {
      facts.goals++;
      consecutive = serial === lastGoal + 1 ? consecutive + 1 : 1;
      lastGoal = serial;
      facts.goalStreak = Math.max(facts.goalStreak, consecutive);
    }
    if (d.entries.sign) {
      facts.signs++;
      signed = lastSign === serial - 1 ? signed + 1 : 1;
      lastSign = serial;
      facts.signStreak = Math.max(facts.signStreak, signed);
      totals.signs++;
      facts.month = Math.max(facts.month, totals.signs);
    }
    if (d.words || d.ms) {
      totals.days++;
      facts.writeDays++;
      facts.monthDays = Math.max(facts.monthDays, totals.days);
      if (Number.isFinite(lastWrite) && serial - lastWrite > 30)
        facts.returning = 1;
      written = lastWrite === serial - 1 ? written + 1 : 1;
      lastWrite = serial;
      facts.writeStreak = Math.max(facts.writeStreak, written);
    }
  }
  facts.hours = Math.floor(ms / 3600000);
  return facts;
}
export type Category = "码字" | "坚持" | "作品" | "钓鱼" | "经济" | "隐藏";
export type Badge = {
  id: string;
  category: Category;
  name: string;
  description: string;
  metric: keyof (ShelfFacts &
    ReturnType<typeof activity> &
    ReturnType<typeof fishingFacts> &
    ReturnType<typeof economyFacts>);
  target: number;
  ink: number;
  title?: string;
};
// Stable ids double as keys in the daily ledger. A grant and its title are one entry.
export const badges: Badge[] = [
  {
    id: "first",
    category: "码字",
    name: "梦开始的地方",
    description: "累计手动码字 1,000 字",
    metric: "words",
    target: 1000,
    ink: 20,
    title: "提笔人",
  },
  {
    id: "ten",
    category: "码字",
    name: "万字户",
    description: "累计手动码字 1 万字",
    metric: "words",
    target: 10000,
    ink: 50,
  },
  {
    id: "hundred",
    category: "码字",
    name: "十万大山",
    description: "累计手动码字 10 万字",
    metric: "words",
    target: 100000,
    ink: 150,
    title: "翻山客",
  },
  {
    id: "million",
    category: "码字",
    name: "百万巨著",
    description: "累计手动码字 100 万字",
    metric: "words",
    target: 1000000,
    ink: 500,
    title: "百万字作家",
  },
  {
    id: "sprint",
    category: "码字",
    name: "日更万字",
    description: "单日手动码字 1 万字",
    metric: "best",
    target: 10000,
    ink: 100,
    title: "日万选手",
  },
  {
    id: "hours",
    category: "码字",
    name: "伏案百时",
    description: "累计有效写作 100 小时",
    metric: "hours",
    target: 100,
    ink: 150,
  },
  {
    id: "novella",
    category: "码字",
    name: "初具规模",
    description: "累计手动码字 5 万字",
    metric: "words",
    target: 50000,
    ink: 80,
  },
  {
    id: "epic",
    category: "码字",
    name: "长篇在握",
    description: "累计手动码字 50 万字",
    metric: "words",
    target: 500000,
    ink: 250,
    title: "长篇作家",
  },
  {
    id: "trilogy",
    category: "码字",
    name: "笔下三百万",
    description: "累计手动码字 300 万字",
    metric: "words",
    target: 3000000,
    ink: 800,
    title: "长卷执笔人",
  },
  {
    id: "dailyK",
    category: "码字",
    name: "十日练笔",
    description: "累计 10 天手动码字达到 1,000 字",
    metric: "steady",
    target: 10,
    ink: 50,
  },
  {
    id: "dailyFive",
    category: "码字",
    name: "手感正好",
    description: "累计 5 天手动码字达到 5,000 字",
    metric: "strong",
    target: 5,
    ink: 75,
  },
  {
    id: "monthly",
    category: "码字",
    name: "一月成书",
    description: "单个自然月手动码字达到 10 万字",
    metric: "monthWords",
    target: 100000,
    ink: 150,
    title: "月下赶稿人",
  },
  {
    id: "week",
    category: "坚持",
    name: "一周之约",
    description: "连续签到 7 天",
    metric: "signStreak",
    target: 7,
    ink: 30,
  },
  {
    id: "month",
    category: "坚持",
    name: "月历上的印章",
    description: "一个自然月内累计签到 28 天",
    metric: "month",
    target: 28,
    ink: 80,
    title: "守约人",
  },
  {
    id: "visits",
    category: "坚持",
    name: "百日相逢",
    description: "累计签到 100 天",
    metric: "signs",
    target: 100,
    ink: 120,
  },
  {
    id: "streak",
    category: "坚持",
    name: "笔耕不辍",
    description: "连续 7 天手打或有效修订",
    metric: "writeStreak",
    target: 7,
    ink: 50,
    title: "常青笔",
  },
  {
    id: "goals",
    category: "坚持",
    name: "积少成多",
    description: "累计 30 天完成每日目标",
    metric: "goals",
    target: 30,
    ink: 100,
  },
  {
    id: "flow",
    category: "坚持",
    name: "笔不停歇",
    description: "连续 30 天手打或有效修订",
    metric: "writeStreak",
    target: 30,
    ink: 180,
    title: "长跑选手",
  },
  {
    id: "days",
    category: "坚持",
    name: "百日手记",
    description: "累计 100 天手打或有效修订",
    metric: "writeDays",
    target: 100,
    ink: 160,
  },
  {
    id: "seasons",
    category: "坚持",
    name: "四季如约",
    description: "累计签到 365 天",
    metric: "signs",
    target: 365,
    ink: 365,
    title: "四季常客",
  },
  {
    id: "visiting",
    category: "坚持",
    name: "风雨无阻",
    description: "连续签到 30 天",
    metric: "signStreak",
    target: 30,
    ink: 100,
  },
  {
    id: "weeklyGoals",
    category: "坚持",
    name: "说到做到",
    description: "连续 7 天完成每日码字目标",
    metric: "goalStreak",
    target: 7,
    ink: 80,
    title: "践诺者",
  },
  {
    id: "calendar",
    category: "坚持",
    name: "常来常写",
    description: "单个自然月内写作 20 天",
    metric: "monthDays",
    target: 20,
    ink: 75,
  },
  {
    id: "draft",
    category: "作品",
    name: "初露锋芒",
    description: "有内容的章节达到初稿完成、修订中或已定稿",
    metric: "drafts",
    target: 1,
    ink: 15,
  },
  {
    id: "final",
    category: "作品",
    name: "精雕细琢",
    description: "首次定稿一章",
    metric: "finals",
    target: 1,
    ink: 20,
  },
  {
    id: "polish",
    category: "作品",
    name: "千锤百炼",
    description: "累计定稿 100 个不同章节",
    metric: "finals",
    target: 100,
    ink: 150,
    title: "文字匠人",
  },
  {
    id: "book",
    category: "作品",
    name: "有始有终",
    description: "给有内容的作品添加「已完结」或「完本」标签",
    metric: "finished",
    target: 1,
    ink: 200,
    title: "落笔成书",
  },
  {
    id: "payoff",
    category: "作品",
    name: "首尾呼应",
    description: "在剧情管理中回收 10 条不同伏笔",
    metric: "paidOff",
    target: 10,
    ink: 80,
    title: "织网人",
  },
  {
    id: "lines",
    category: "作品",
    name: "殊途同归",
    description: "在同一本书中完结 3 条剧情线",
    metric: "lines",
    target: 3,
    ink: 60,
  },
  {
    id: "cast",
    category: "作品",
    name: "群星登场",
    description: "在一本书中建立 20 张具名人物卡",
    metric: "people",
    target: 20,
    ink: 60,
    title: "选角导演",
  },
  {
    id: "atlas",
    category: "作品",
    name: "世界成形",
    description: "在一本书中写下 25 条有标题和内容的世界观设定",
    metric: "places",
    target: 25,
    ink: 80,
    title: "世界绘图师",
  },
  {
    id: "notes",
    category: "作品",
    name: "灵感手册",
    description: "在一本书中收集 20 条有标题和内容的随笔",
    metric: "ideas",
    target: 20,
    ink: 60,
  },
  {
    id: "threeBooks",
    category: "作品",
    name: "著作等身",
    description: "给 3 本有内容的作品标记完结",
    metric: "finished",
    target: 3,
    ink: 250,
    title: "著书人",
  },
  {
    id: "volumes",
    category: "作品",
    name: "分卷成册",
    description: "同一作品有 3 卷写入了正文或粗稿",
    metric: "volumes",
    target: 3,
    ink: 70,
  },
  {
    id: "both",
    category: "作品",
    name: "从草稿到正文",
    description: "一本书中有 10 章同时写了粗稿和正文",
    metric: "paired",
    target: 10,
    ink: 80,
  },
  {
    id: "resolved",
    category: "作品",
    name: "环环相扣",
    description: "在剧情管理中累计回收 50 条不同伏笔",
    metric: "paidOff",
    target: 50,
    ink: 180,
    title: "伏线大师",
  },
  {
    id: "cuts",
    category: "隐藏",
    name: "删稿狂魔",
    description: "书架单日净增低于 −3,000 字",
    metric: "cut",
    target: 3001,
    ink: 50,
    title: "删稿狂魔",
  },
  {
    id: "zero",
    category: "隐藏",
    name: "今天也是零进度",
    description: "已结束的一天里写作超过 1 小时，书架净增恰好为 0",
    metric: "zero",
    target: 1,
    ink: 40,
  },
  {
    id: "owl",
    category: "隐藏",
    name: "夜猫子",
    description: "凌晨 2 点至 3 点之间手动码字",
    metric: "night",
    target: 1,
    ink: 30,
    title: "夜猫子",
  },
  {
    id: "back",
    category: "隐藏",
    name: "鸽王归来",
    description: "停笔整整 30 天或更久后恢复写作",
    metric: "returning",
    target: 1,
    ink: 50,
    title: "鸽王归来",
  },
  {
    id: "starts",
    category: "隐藏",
    name: "开坑一时爽",
    description: "同时拥有 10 本有内容、未完结且未归档的作品",
    metric: "ongoing",
    target: 10,
    ink: 40,
  },
  {
    id: "hooks",
    category: "隐藏",
    name: "挖坑不填",
    description: "同时有 50 条未回收且未废弃的伏笔",
    metric: "loose",
    target: 50,
    ink: 50,
    title: "挖坑大师",
  },
  {
    id: "crowd",
    category: "隐藏",
    name: "人口大爆炸",
    description: "一本书里有 100 张具名人物卡",
    metric: "people",
    target: 100,
    ink: 80,
    title: "群像执笔人",
  },
  {
    id: "exact",
    category: "隐藏",
    name: "分毫不差",
    description: "有 3 个已结束的写作日，手动码字恰好 1,000 字",
    metric: "exact",
    target: 3,
    ink: 60,
    title: "字数裁判",
  },
  {
    id: "ends",
    category: "隐藏",
    name: "压轴登场",
    description: "在 3 个自然月的最后一天分别手动码字达到 1,000 字",
    metric: "ends",
    target: 3,
    ink: 75,
  },
  {
    id: "perfect",
    category: "隐藏",
    name: "一格不落",
    description: "同一个自然月签到 31 天",
    metric: "month",
    target: 31,
    ink: 100,
  },
  {
    id: "ensemble",
    category: "隐藏",
    name: "幕后筹备组",
    description: "同一作品的人物、世界观和随笔各有 10 条有效资料",
    metric: "ensemble",
    target: 1,
    ink: 60,
  },
  {
    id: "wide",
    category: "隐藏",
    name: "三线并进",
    description: "同一天有 3 本不同作品记录了写作时长且各净增至少 1,000 字",
    metric: "wide",
    target: 3,
    ink: 120,
    title: "分身有术",
  },
  {
    id: "angleFirst",
    category: "钓鱼",
    name: "愿者上钩",
    description: "首次成功收竿",
    metric: "catches",
    target: 1,
    ink: 10,
  },
  {
    id: "angleHundred",
    category: "钓鱼",
    name: "满载而归",
    description: "累计钓获 100 件渔获",
    metric: "catches",
    target: 100,
    ink: 60,
    title: "湖畔常客",
  },
  {
    id: "angleAtlas",
    category: "钓鱼",
    name: "水边手记",
    description: "点亮 12 种渔获",
    metric: "found",
    target: 12,
    ink: 40,
  },
  {
    id: "angleAll",
    category: "钓鱼",
    name: "水产大亨",
    description: "点亮全部 36 种渔获",
    metric: "found",
    target: 36,
    ink: 300,
    title: "水产大亨",
  },
  {
    id: "angleStar",
    category: "钓鱼",
    name: "私人水族馆",
    description: "同时收藏 10 件渔获",
    metric: "fishStars",
    target: 10,
    ink: 30,
  },
  {
    id: "anglePerfect",
    category: "钓鱼",
    name: "眼疾手快",
    description: "累计精准收竿 30 次",
    metric: "perfectReels",
    target: 30,
    ink: 60,
    title: "快手渔翁",
  },
  {
    id: "angleTravel",
    category: "钓鱼",
    name: "游钓三地",
    description: "在三处钓场各成功收竿一次",
    metric: "locations",
    target: 3,
    ink: 60,
    title: "逐水客",
  },
  {
    id: "angleEpic",
    category: "钓鱼",
    name: "异彩纷呈",
    description: "累计钓获 5 件史诗或传说渔获",
    metric: "epicFish",
    target: 5,
    ink: 80,
  },
  {
    id: "angleLegend",
    category: "钓鱼",
    name: "深渊凝视",
    description: "首次钓获传说渔获",
    metric: "legendFish",
    target: 1,
    ink: 100,
    title: "深海猎手",
  },
  {
    id: "angleBoot",
    category: "隐藏",
    name: "钓鱼佬永不空军",
    description: "钓到一只旧皮靴",
    metric: "bootCount",
    target: 1,
    ink: 10,
  },
  {
    id: "angleEmpty",
    category: "隐藏",
    name: "空军一号",
    description: "连续 5 次空竿",
    metric: "emptyStreak",
    target: 5,
    ink: 20,
  },
  {
    id: "angleStory",
    category: "隐藏",
    name: "故事已经上钩",
    description: "集齐咕咕鱼、大纲鱼、伏笔鱼、太监鱼、灵感鱼和墨水乌贼",
    metric: "penFish",
    target: 6,
    ink: 80,
    title: "墨海钓客",
  },
  {
    id: "economySale",
    name: "初入市场",
    description: "首次卖出股票现货",
    category: "经济",
    metric: "sales",
    target: 1,
    ink: 10,
  },
  {
    id: "economySpread",
    name: "走遍墨汀",
    description: "累计卖出过 8 家不同企业的股票",
    category: "经济",
    metric: "soldFirms",
    target: 8,
    ink: 80,
    title: "小镇行家",
  },
  {
    id: "economyYield",
    name: "坐收股息",
    description: "累计收到 100 墨水现金分红",
    category: "经济",
    metric: "dividends",
    target: 100,
    ink: 50,
    title: "收息人",
  },
  {
    id: "economyWins",
    name: "落袋为安",
    description: "累计 20 笔盈利的卖出或平仓",
    category: "经济",
    metric: "wins",
    target: 20,
    ink: 50,
  },
  {
    id: "economyBest",
    name: "一笔丰收",
    description: "单笔交易净赚 500 墨水",
    category: "经济",
    metric: "bestTrade",
    target: 500,
    ink: 50,
  },
  {
    id: "economyClosed",
    name: "合约簿",
    description: "累计平仓 10 笔合约",
    category: "经济",
    metric: "closes",
    target: 10,
    ink: 30,
  },
  {
    id: "economySides",
    name: "涨跌皆宜",
    description: "做多与做空各有一笔盈利平仓",
    category: "经济",
    metric: "winningSides",
    target: 2,
    ink: 40,
    title: "双向舵手",
  },
  {
    id: "economyRepay",
    name: "有借有还",
    description: "累计主动偿还 100 墨水欠款",
    category: "经济",
    metric: "repaid",
    target: 100,
    ink: 20,
  },
  {
    id: "economyGains",
    name: "小镇金库",
    description: "累计已实现投资净收益达到 1000 墨水（含分红）",
    category: "经济",
    metric: "gain",
    target: 1000,
    ink: 100,
    title: "金库掌柜",
  },
  {
    id: "economyBtcBuy",
    name: "山下第一笔",
    description: "首次买入 BTC 现货",
    category: "经济",
    metric: "btcBuys",
    target: 1,
    ink: 5,
  },
  {
    id: "economyBtcWin",
    name: "山风有信",
    description: "卖出 BTC 现货，首次在扣除买卖手续费后盈利",
    category: "经济",
    metric: "btcWins",
    target: 1,
    ink: 15,
    title: "山风信使",
  },
  {
    id: "economyBtcClose",
    name: "收帆靠岸",
    description: "首次手动平仓一笔 BTC 永续合约",
    category: "经济",
    metric: "btcCloses",
    target: 1,
    ink: 10,
  },
  {
    id: "economyBtcPrints",
    name: "一窗三景",
    description: "在夜市用 BTC 买过 3 幅不同的窗景",
    category: "经济",
    metric: "btcPrints",
    target: 3,
    ink: 20,
    title: "窗景收藏家",
  },
  {
    id: "economyBtcLot",
    name: "落槌有声",
    description: "首次在妖怪之山拍卖行用 BTC 成功拍得一件拍品",
    category: "隐藏",
    metric: "btcLots",
    target: 1,
    ink: 10,
  },
  {
    id: "economyCards",
    name: "夜航初客",
    description: "在夜航牌馆完成一局",
    category: "经济",
    metric: "cardGames",
    target: 1,
    ink: 2,
  },
  {
    id: "economyNatural",
    name: "天生一对",
    description: "拿到一次起手 21 点",
    category: "经济",
    metric: "cardNaturals",
    target: 1,
    ink: 5,
    title: "夜航客",
  },
  {
    id: "economyFive",
    name: "五盏渔灯",
    description: "一手持有至少五张牌并取胜",
    category: "隐藏",
    metric: "cardFive",
    target: 1,
    ink: 10,
    title: "灯下客",
  },
  {
    id: "economyTie",
    name: "各退一步",
    description: "在夜航牌馆有一局净盈亏恰好为零",
    category: "隐藏",
    metric: "cardTies",
    target: 1,
    ink: 3,
  },
  {
    id: "economyEven",
    name: "不多不少",
    description: "一笔交易扣除手续费后恰好持平",
    category: "隐藏",
    metric: "brokeEven",
    target: 1,
    ink: 10,
  },
  {
    id: "economyCall",
    name: "被请下船",
    description: "首次触发合约强平",
    category: "隐藏",
    metric: "forced",
    target: 1,
    ink: 10,
    title: "落水股东",
  },
  {
    id: "economyReturn",
    name: "东山再起",
    description: "破产后再次通过合约平仓盈利",
    category: "隐藏",
    metric: "comeback",
    target: 1,
    ink: 60,
    title: "归来的船长",
  },
];
export const badgeKey = (id: string) => `badge:${id}`;
export function earned(a: Author) {
  const found = new Map<string, string>();
  for (const [date, d] of Object.entries(a.days))
    for (const key of Object.keys(d.entries))
      if (key.startsWith("badge:")) found.set(key.slice(6), date);
  return found;
}
export function canWear(a: Author, id: string) {
  return badges.some((b) => b.id === id && b.title) && earned(a).has(id);
}
export function achievements(a: Author, shelf: ShelfFacts, today = localDay()) {
  const metrics = {
      ...shelf,
      ...activity(a, today),
      ...fishingFacts(a.fishing),
      ...economyFacts(a.town),
    },
    dates = earned(a);
  return badges.map((b) => ({
    ...b,
    date: dates.get(b.id),
    progress: Math.min(b.target, metrics[b.metric]),
  }));
}
