import { useState } from "react";
import {
  Award,
  Bitcoin,
  Gavel,
  GalleryHorizontal,
  Sailboat,
  Banknote,
  Store,
  Coins,
  TrendingUp,
  ChartNoAxesCombined,
  FileCheck2,
  ArrowLeftRight,
  Wallet,
  Landmark,
  Equal,
  LifeBuoy,
  Sunrise,
  Fish,
  FishSymbol,
  Anchor,
  Waves,
  ShipWheel,
  Shell,
  Compass,
  Sparkles,
  Star,
  Wind,
  BookHeart,
  Feather,
  LibraryBig,
  Mountain,
  ScrollText,
  Zap,
  Hourglass,
  CalendarDays,
  Stamp,
  CalendarCheck,
  Flame,
  Target,
  PenLine,
  CheckCheck,
  Gem,
  BookOpen,
  Waypoints,
  Network,
  Scissors,
  Scale,
  Moon,
  Bird,
  Layers,
  Shovel,
  Users,
  LockKeyhole,
  Notebook,
  BookText,
  Library,
  PenTool,
  Rocket,
  CalendarRange,
  FlameKindling,
  Sun,
  Leaf,
  Footprints,
  ListChecks,
  CalendarHeart,
  Theater,
  Map,
  Lightbulb,
  BookCopy,
  BookMarked,
  Columns2,
  GitMerge,
  Ruler,
  CalendarClock,
  Medal,
  Shapes,
  Split,
  Trophy,
  Check,
  type LucideIcon,
} from "lucide-react";
import type { Author } from "./author";
import { achievements, type ShelfFacts } from "./achievements";
import "./badges.css";
export const symbols: Record<string, LucideIcon> = {
  first: Feather,
  ten: LibraryBig,
  hundred: Mountain,
  million: ScrollText,
  sprint: Zap,
  hours: Hourglass,
  week: CalendarDays,
  month: Stamp,
  visits: CalendarCheck,
  streak: Flame,
  goals: Target,
  draft: PenLine,
  final: CheckCheck,
  polish: Gem,
  book: BookOpen,
  payoff: Waypoints,
  lines: Network,
  cuts: Scissors,
  zero: Scale,
  owl: Moon,
  back: Bird,
  starts: Layers,
  hooks: Shovel,
  crowd: Users,
  novella: Notebook,
  epic: BookText,
  trilogy: Library,
  dailyK: PenTool,
  dailyFive: Rocket,
  monthly: CalendarRange,
  flow: FlameKindling,
  days: Sun,
  seasons: Leaf,
  visiting: Footprints,
  weeklyGoals: ListChecks,
  calendar: CalendarHeart,
  cast: Theater,
  atlas: Map,
  notes: Lightbulb,
  threeBooks: BookCopy,
  volumes: BookMarked,
  both: Columns2,
  resolved: GitMerge,
  exact: Ruler,
  ends: CalendarClock,
  perfect: Medal,
  ensemble: Shapes,
  wide: Split,
  angleFirst: Fish,
  angleHundred: FishSymbol,
  angleAtlas: Shell,
  angleAll: ShipWheel,
  angleStar: Star,
  anglePerfect: Anchor,
  angleTravel: Compass,
  angleEpic: Sparkles,
  angleLegend: Waves,
  angleBoot: Footprints,
  angleEmpty: Wind,
  angleStory: BookHeart,
  economyBtcBuy: Bitcoin,
  economyBtcWin: TrendingUp,
  economyBtcClose: Sailboat,
  economyBtcPrints: GalleryHorizontal,
  economyBtcLot: Gavel,
  economyCards: Coins,
  economyNatural: Trophy,
  economyFive: Sunrise,
  economyTie: Equal,
  economySale: Banknote,
  economySpread: Store,
  economyYield: Coins,
  economyWins: TrendingUp,
  economyBest: ChartNoAxesCombined,
  economyClosed: FileCheck2,
  economySides: ArrowLeftRight,
  economyRepay: Wallet,
  economyGains: Landmark,
  economyEven: Equal,
  economyCall: LifeBuoy,
  economyReturn: Sunrise,
};
const format = (n: number) => n.toLocaleString("zh-CN");
export function BadgeGallery({
  data,
  facts,
  recent,
  wear,
}: {
  data: Author;
  facts: ShelfFacts;
  recent: string[];
  wear: (id: number | string) => void;
}) {
  const [category, filter] = useState("全部"),
    [status, select] = useState("所有状态");
  const all = achievements(data, facts),
    owned = all.filter((b) => b.date);
  const visible = all.filter(
    (b) =>
      (category === "全部" || b.category === category) &&
      (status === "所有状态" || (status === "已解锁" ? !!b.date : !b.date)),
  );
  const score = (id: string, done: boolean) =>
    recent.includes(id) ? 2 : done ? 1 : 0;
  visible.sort((a, b) => score(b.id, !!b.date) - score(a.id, !!a.date));
  return (
    <div className="badgeGallery">
      <div className="badgeHead">
        <h3>
          <Trophy />
          已解锁 {owned.length} / {all.length}
        </h3>
        <progress
          max={all.length}
          value={owned.length}
          aria-label="成就收集进度"
        />
        <span>
          称号 {owned.filter((b) => b.title).length} /{" "}
          {all.filter((b) => b.title).length}
        </span>
        <details>
          <summary>解锁说明</summary>
          <div>
            成就奖励自动到账，每个账号每项只发一次。日期按首次入账日显示。手打、计时与签到沿用作者记录，旧书可补认定稿、作品资料与日历记录，包含已归档作品。同源
            MTW
            副本优先统计原书。完结标签支持「完结」「已完结」「完本」「已完本」。
          </div>
        </details>
      </div>
      <div className="badgeFilter">
        {["全部", "码字", "坚持", "作品", "钓鱼", "经济", "隐藏"].map((k) => (
          <button
            key={k}
            aria-pressed={k === category}
            onClick={() => filter(k)}
          >
            {k}
          </button>
        ))}
        <select
          aria-label="成就状态"
          value={status}
          onChange={(e) => select(e.target.value)}
        >
          {["所有状态", "已解锁", "未解锁"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="badgeGrid">
        {visible.map((b) => {
          if (b.category === "隐藏" && !b.date) {
            return (
              <div
                className="badgeCard"
                key={b.id}
                data-earned="false"
                data-secret="true"
                aria-label="未解锁的隐藏成就"
              >
                <div className="badgeMark">
                  <LockKeyhole aria-hidden="true" />
                </div>
                <strong>？？？</strong>
              </div>
            );
          }
          const Icon = symbols[b.id] ?? Award,
            active = data.title === b.id;
          return (
            <div className="badgeCard" key={b.id} data-earned={!!b.date}>
              <div className="badgeTop">
                <div className="badgeMark">
                  <Icon />
                </div>
                <div>
                  <strong>{b.name}</strong>
                  <small>
                    {b.date ? `${b.date} 解锁` : b.category + " · 未解锁"}
                  </small>
                </div>
                {recent.includes(b.id) && <em>新</em>}
              </div>
              <p>{b.description}</p>
              {!b.date && (
                <div className="badgeProgress">
                  <progress
                    max={b.target}
                    value={b.progress}
                    aria-label={b.name + "进度"}
                  />
                  <small>
                    {format(b.progress)} / {format(b.target)}
                  </small>
                </div>
              )}
              <div className="badgeFoot">
                <span>
                  {b.date && <Check />}+{b.ink} 墨水
                </span>
                {b.title &&
                  (b.date ? (
                    <button
                      aria-pressed={active}
                      onClick={() => wear(active ? 0 : b.id)}
                      title={
                        active
                          ? "切换回自动等级称号"
                          : "佩戴「" + b.title + "」"
                      }
                    >
                      {active ? "已佩戴" : "佩戴"} · {b.title}
                    </button>
                  ) : (
                    <small>称号 · {b.title}</small>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
      {!visible.length && (
        <div className="hubPanel badgeEmpty">
          {status === "未解锁"
            ? "这组已全部解锁。"
            : "暂时还没有符合条件的成就。"}
          <button
            onClick={() => {
              filter("全部");
              select("所有状态");
            }}
          >
            查看全部
          </button>
        </div>
      )}
    </div>
  );
}
