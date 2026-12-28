import { createContext, useContext, useState, useEffect, useRef } from "react";
import {
  Droplet,
  Fish,
  BookOpen,
  Package,
  Star,
  Check,
  HelpCircle,
  ChevronRight,
  ChevronLeft,
  LockKeyhole,
  Waves,
  Goal,
  Sun,
  Moon,
  Leaf,
  SlidersHorizontal,
  HandCoins,
} from "lucide-react";
import { TacklePanel } from "./TacklePanel";
import { rods, baits, waters, type Setup, type Water } from "./tackle";
import { balance, type AuthorView } from "../author/author";
import {
  emptyFishing,
  recordComparison,
  price,
  weight,
  byId,
  catalog,
  grades,
  castCost,
  gearFor,
  costFor,
  inhabits,
  chances,
  type FishMove,
  type Fishing,
  type Catch,
} from "./fishing";
import { Lake, CatchArt } from "./FishingArt";
import "./fishing.css";
const number = (n: number) => n.toLocaleString("zh-CN");
const caughtAt = (time: number) =>
  new Date(time).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const tabs = ["垂钓", "鱼篓", "渔获图鉴", "钓场与装备"] as const;
type Move = (action: FishMove) => void;
function Guide({ state }: { state: Fishing }) {
  const setup = gearFor(state);
  const { window: biteWindow, perfect: perfectWindow } = rods[setup.rod];
  return (
    <details className="fishingGuide">
      <summary>
        <HelpCircle />
        玩法说明
      </summary>
      <div>
        <b>看漂收竿</b>
        <p>
          点击按钮或按空格抛竿，当前每竿消耗 {costFor(state)}{" "}
          墨水。等鱼漂下沉、出现感叹号后，在 {biteWindow / 1000} 秒内收竿。前{" "}
          {perfectWindow / 1000} 秒精准收竿，更容易钓到大鱼。
        </p>
        <p>
          提前收竿或超时会空竿。离开钓场、切换账号或关闭软件时计时继续，抛竿费用不退还。
        </p>
        <b>{baits[setup.bait].name} · 收竿成功后的品质概率</b>
        <div className="gradeOdds">
          {grades.map((g, i) => (
            <span key={g.name} style={{ color: g.color }}>
              {g.name} {chances(setup.bait)[i] / 10}%
            </span>
          ))}
        </div>
        <p>
          同品质内随机抽取，寻踪饵优先抽未点亮的种类。重量越大售价越高。标星收藏可防止误售，出售后图鉴记录保留。
        </p>
      </div>
    </details>
  );
}
function Quality({ tier }: { tier: number }) {
  const grade = grades[tier];
  return (
    <span className="fishGrade" style={{ color: grade.color }}>
      {grade.name}
    </span>
  );
}
const TankIds = createContext<readonly number[]>([]);
function CatchButtons({ item, move }: { item: Catch; move: Move }) {
  const displayed = useContext(TankIds).includes(item.id);
  return (
    <div className="fishActions">
      <button
        className="fishStar"
        aria-pressed={item.star}
        disabled={displayed}
        title={
          displayed
            ? "请先在我的书房中移出水族箱"
            : item.star
              ? "取消收藏"
              : "收藏并保护"
        }
        onClick={() => move({ op: "star", id: item.id })}
      >
        <Star />
        {displayed ? "水族箱中" : item.star ? "已收藏" : "收藏"}
      </button>
      <button
        className="fishSell"
        disabled={item.star}
        title={item.star ? "取消收藏后可以出售" : "出售这件渔获"}
        onClick={() => move({ op: "sell", ids: [item.id] })}
      >
        <HandCoins />
        出售 · {price(item)} 墨水
      </button>
    </div>
  );
}
function CatchBanner({
  item,
  state,
  move,
}: {
  item: Catch;
  state: Fishing;
  move: Move;
}) {
  const f = byId.get(item.species)!,
    r = state.records[item.species];
  return (
    <div className="caughtBanner" role="status">
      <CatchArt fish={f} />
      <div className="caughtDetails">
        <div>
          <strong>{f.name}</strong>
          <Quality tier={f.grade} />
          <b>{weight(item.grams)}</b>
        </div>
        <span>
          {recordComparison(item, r.best)}
          {"。"}
          {f.story}
        </span>
      </div>
      <CatchButtons item={item} move={move} />
    </div>
  );
}
function LakePanel({
  state,
  ink,
  move,
  author,
  configure,
  error,
}: {
  state: Fishing;
  ink: number;
  move: Move;
  author: () => void;
  configure: (slot: keyof Setup) => void;
  error?: string;
}) {
  const [previousCast] = useState(() => state.casts - Number(!!state.active));
  const [time, setTime] = useState(Date.now),
    button = useRef<HTMLButtonElement>(null),
    last = useRef(0);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);
  const active = state.active;
  const setup = gearFor(state),
    biteWindow = rods[setup.rod].window,
    cost = costFor(state);
  const Location =
    setup.water === "lake" ? Sun : setup.water === "creek" ? Leaf : Moon;
  const now = time;
  const elapsed = active ? now - active.bite : 0;
  const expired = !!active && elapsed >= biteWindow;
  const latest = state.bag[0];
  const item =
    latest?.id === state.casts && (latest.water ?? "lake") === setup.water
      ? latest
      : undefined;
  const phase = active
    ? elapsed < 0
      ? "wait"
      : "bite"
    : item || state.result === "early" || state.result === "late"
      ? "landed"
      : "idle";
  const recent = useRef(move);
  recent.current = move;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setTime(t);
      if (t >= active.bite + biteWindow) {
        clearInterval(timer);
        last.current = t;
        recent.current({ op: "expire" });
      }
    }, 50);
    return () => clearInterval(timer);
  }, [active?.start, active?.bite, biteWindow]);
  const disabled = !active && ink < cost;
  function perform() {
    const t = Date.now();
    if (disabled || t - last.current < 480) return;
    last.current = t;
    setTime(t);
    move(active ? { op: "reel" } : { op: "cast" });
  }
  useEffect(() => {
    function space(e: KeyboardEvent) {
      if (
        e.code !== "Space" ||
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest(
          'input,select,textarea,summary,[contenteditable="true"],button:not(.castBtn)',
        )
      )
        return;
      e.preventDefault();
      if (!e.repeat) perform();
    }
    window.addEventListener("keydown", space);
    return () => window.removeEventListener("keydown", space);
  });
  const stats = Object.values(state.records),
    total = stats.reduce((sum, r) => sum + r.count, 0);
  let title = "水面平静，适合垂钓",
    tip = baits[setup.bait].cost
      ? "抛竿 10 墨水，另含鱼饵 " + baits[setup.bait].cost + " 墨水。"
      : "每竿 10 墨水，等浮漂下沉再收竿。";
  if (active) {
    if (expired) {
      title = "鱼儿已经游走";
      tip = error ? "点击收竿重试保存。" : "正在收回鱼线…";
    } else if (phase === "bite") {
      title = "咬钩了，快收竿！";
      tip = `还剩 ${((biteWindow - elapsed) / 1000).toFixed(1)} 秒`;
    } else {
      title = "等待鱼儿咬钩…";
      tip = "看到感叹号再收竿，提前收竿会空竿。";
    }
  } else if (state.result === "early") {
    title = "收早了，鱼还没咬钩";
    tip = "等浮漂下沉，出现感叹号时再收竿。";
  } else if (state.result === "late") {
    title = "晚了一步，鱼儿溜走了";
    tip = `咬钩后有 ${biteWindow / 1000} 秒可以收竿。`;
  } else if (item) {
    title = state.result === "perfect" ? "精准收竿！" : "顺利收竿！";
    tip =
      byId.get(item.species)!.name + " · " + weight(item.grams) + "，已入篓。";
  }
  return (
    <>
      <div className="lakeCard" data-phase={phase}>
        <div className="lakeWindow">
          <Lake phase={phase} setup={setup} />
          {item && item.id > previousCast && Date.now() - item.at < 1600 && (
            <div className="fishJump" aria-hidden="true">
              <CatchArt fish={byId.get(item.species)!} />
            </div>
          )}
          <button
            className="lakeLocation"
            disabled={!!active}
            onClick={() => configure("water")}
            title="切换钓场"
          >
            <Location />
            {waters[setup.water].name}
            <ChevronRight />
          </button>
          <button
            className="lakeLocation gearShortcut"
            disabled={!!active}
            onClick={() => configure("rod")}
            title="选择鱼竿和鱼饵"
          >
            <SlidersHorizontal />
            {rods[setup.rod].name} · {baits[setup.bait].name}
          </button>
          {phase === "bite" && !expired && (
            <div className="biteMeter">
              <div style={{ width: `${100 * (1 - elapsed / biteWindow)}%` }} />
            </div>
          )}
        </div>
        <div className="lakeControls">
          <div className="lineStatus">
            <strong role="status">{title}</strong>
            <small>{tip}</small>
          </div>
          <button
            ref={button}
            className="castBtn"
            disabled={disabled}
            onClick={perform}
          >
            <Fish />
            {active ? "收竿" : `抛竿 · ${cost} 墨水`}
          </button>
          <span className="castKeys">
            <kbd>空格</kbd> {active ? "收竿" : "抛竿"}
          </span>
        </div>
      </div>
      {item && !active && <CatchBanner {...{ item, state, move }} />}
      {disabled && (
        <div className="fishingEmptyInk">
          {ink >= castCost ? (
            <button onClick={() => configure("bait")}>
              墨水不够支付饵费，换回素饵 <ChevronRight />
            </button>
          ) : (
            "墨水不足，签到或写作可以获得更多墨水。"
          )}
          <button onClick={author}>
            前往作者中心 <ChevronRight />
          </button>
        </div>
      )}
      <div className="fishTotals">
        <span>
          <Goal />
          累计抛竿 <b>{state.casts}</b> 次
        </span>
        <span>
          <Fish />
          钓获 <b>{total}</b> 件
        </span>
        <span>
          <BookOpen />
          图鉴{" "}
          <b>
            {stats.length} / {catalog.length}
          </b>
        </span>
        <span>
          <Star />
          收藏 <b>{state.bag.filter((c) => c.star).length}</b> 件
        </span>
      </div>
    </>
  );
}
function Inventory({
  state,
  move,
  book,
  go,
}: {
  state: Fishing;
  move: Move;
  book: boolean;
  go: () => void;
}) {
  const [filter, select] = useState("全部"),
    [grade, tier] = useState(-1),
    [water, place] = useState<Water | "">(""),
    [page, flip] = useState(0);
  const bag = state.bag.filter(
    (c) =>
      (!water || (c.water ?? "lake") === water) &&
      (grade < 0 || byId.get(c.species)?.grade === grade) &&
      (filter === "全部" || (filter === "已收藏" ? c.star : !c.star)),
  );
  const collection = catalog.filter(
    (f) =>
      (!water || inhabits(f, water)) &&
      (grade < 0 || f.grade === grade) &&
      (filter === "全部" ||
        (filter === "已点亮" ? !!state.records[f.id] : !state.records[f.id])),
  );
  const eligible = bag.filter((c) => !c.star),
    sum = eligible.reduce((n, c) => n + price(c), 0);
  const pages = Math.ceil(bag.length / 12),
    at = Math.max(0, Math.min(page, pages - 1));
  return (
    <>
      <div className="fishFilters">
        <div>
          {(book
            ? ["全部", "已点亮", "未发现"]
            : ["全部", "已收藏", "未收藏"]
          ).map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => {
                select(k);
                flip(0);
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <select
          aria-label="钓场筛选"
          value={water}
          onChange={(e) => {
            place(e.target.value as Water | "");
            flip(0);
          }}
        >
          <option value="">全部钓场</option>
          {Object.entries(waters).map(([k, w]) => (
            <option key={k} value={k}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          aria-label="品质筛选"
          value={grade}
          onChange={(e) => {
            tier(Number(e.target.value));
            flip(0);
          }}
        >
          <option value={-1}>全部品质</option>
          {grades.map((g, i) => (
            <option key={i} value={i}>
              {g.name}
            </option>
          ))}
        </select>
        {!book && (
          <button
            className="sellBatch"
            disabled={!eligible.length}
            onClick={() => move({ op: "sell", ids: eligible.map((c) => c.id) })}
          >
            出售未收藏 · {eligible.length} 件 / {sum} 墨水
          </button>
        )}
      </div>
      <p className="hubHint">
        {book
          ? "首次钓获会点亮图鉴。卖出后仍保留钓获次数和最重纪录。"
          : "标星可以保护渔获。批量出售包含当前筛选下所有页的未收藏渔获。"}
      </p>
      <div className="fishGrid">
        {book
          ? collection.map((f) => {
              const r = state.records[f.id];
              return (
                <div className="fishTile" key={f.id} data-locked={!r}>
                  <div className="tileArt">
                    {r ? <CatchArt fish={f} /> : <LockKeyhole />}
                    <Quality tier={f.grade} />
                  </div>
                  {r ? (
                    <>
                      <h3>
                        {f.name}
                        <small>钓获 {r.count} 次</small>
                      </h3>
                      <p>{f.story}</p>
                      <div className="fishRecord">
                        <b>最重 {weight(r.best)}</b>
                        <small>首次 {caughtAt(r.first)}</small>
                      </div>
                    </>
                  ) : (
                    <h3>
                      尚未发现
                      <small>
                        {(Object.keys(waters) as Water[])
                          .filter((w) => inhabits(f, w))
                          .map((w) => waters[w].name)
                          .join(" · ")}
                      </small>
                    </h3>
                  )}
                </div>
              );
            })
          : bag.slice(at * 12, at * 12 + 12).map((item) => {
              const f = byId.get(item.species)!;
              return (
                <div className="fishTile" key={item.id}>
                  <div className="tileArt">
                    <CatchArt fish={f} />
                    <Quality tier={f.grade} />
                    {item.star && <Star />}
                  </div>
                  <h3>
                    {f.name}
                    <small>{weight(item.grams)}</small>
                  </h3>
                  <p>
                    {waters[item.water ?? "lake"].name} · {caughtAt(item.at)}
                    <br />
                    同种最重 {weight(state.records[item.species].best)} ·{" "}
                    {item.grams === state.records[item.species].best
                      ? "纪录保持者"
                      : "相差 " +
                        weight(state.records[item.species].best - item.grams)}
                  </p>
                  <CatchButtons {...{ item, move }} />
                </div>
              );
            })}
      </div>
      {!(book ? collection : bag).length && (
        <div className="fishNone">
          <Waves />
          {!book && !state.bag.length ? "鱼篓还是空的" : "当前筛选下没有渔获"}
          <button onClick={go}>
            去湖畔钓鱼 <ChevronRight />
          </button>
        </div>
      )}
      {!book && pages > 1 && (
        <div className="ledgerPages">
          <button
            aria-label="上一页"
            disabled={!at}
            onClick={() => flip(at - 1)}
          >
            <ChevronLeft />
          </button>
          {at + 1} / {pages}
          <button
            aria-label="下一页"
            disabled={at + 1 === pages}
            onClick={() => flip(at + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
export function FishingPage({
  view,
  show,
  author,
}: {
  view: AuthorView;
  show: (v: AuthorView) => void;
  author: () => void;
}) {
  const [tab, switchTo] = useState<(typeof tabs)[number]>("垂钓"),
    [notice, tell] = useState("");
  const [initial, choose] = useState<keyof Setup>("water");
  function configure(slot: keyof Setup) {
    choose(slot);
    switchTo("钓场与装备");
    tell("");
  }
  function go() {
    switchTo("垂钓");
    tell("");
  }
  const state = view.data?.fishing ?? emptyFishing();
  const ink = view.data ? balance(view.data).ink : 0;
  function move(action: FishMove) {
    let message = "";
    if (action.op === "sell") {
      const ids = new Set(action.ids),
        sold = state.bag.filter((c) => ids.has(c.id));
      const sum = sold.reduce((n, c) => n + price(c), 0);
      const target =
        sold.length === 1
          ? `「${byId.get(sold[0].species)!.name}」`
          : `这 ${sold.length} 件渔获`;
      if (
        !window.confirm(
          `出售${target}，获得 ${sum} 墨水？\n出售后无法取回，图鉴记录将保留。`,
        )
      )
        return;
      message = `已出售 ${sold.length} 件渔获，获得 ${sum} 墨水。`;
    }
    const result = window.desk.author({
      kind: "fish",
      revision: state.revision,
      ...action,
    });
    show(result);
    tell(result.error ? "" : message);
  }
  const icons = [Waves, Package, BookOpen, SlidersHorizontal];
  return (
    <TankIds.Provider value={view.data?.room?.fish ?? []}>
      <div className="fishingPage">
        <div className="hubTitle">
          <h1 data-help="fishing">休闲钓鱼</h1>
          <Guide state={state} />
          <button className="inkLink" title="查看作者中心" onClick={author}>
            <Droplet />
            {number(ink)} 墨水
            <ChevronRight />
          </button>
        </div>
        <div className="lakeTabs">
          {tabs.map((k, i) => {
            const Icon = icons[i];
            return (
              <button
                key={k}
                data-fish-tab={i}
                aria-pressed={k === tab}
                disabled={!!state.active && i !== 0}
                onClick={() => {
                  switchTo(k);
                  tell("");
                }}
              >
                <Icon />
                {k}
                {i === 1 && <small>{state.bag.length}</small>}
                {i === 2 && (
                  <small>
                    {Object.keys(state.records).length}/{catalog.length}
                  </small>
                )}
              </button>
            );
          })}
        </div>
        {view.error && (
          <div role="alert" className="hubWarning">
            {view.error}
          </div>
        )}
        {notice && (
          <div role="status" className="hubNotice">
            <Check />
            {notice}
          </div>
        )}
        {view.data &&
          (tab === "垂钓" ? (
            <LakePanel
              {...{ state, ink, move, author, configure, error: view.error }}
            />
          ) : tab === "钓场与装备" ? (
            <TacklePanel {...{ state, ink, move, initial, go }} />
          ) : (
            <Inventory
              key={tab}
              state={state}
              move={move}
              book={tab === "渔获图鉴"}
              go={go}
            />
          ))}
      </div>
    </TankIds.Provider>
  );
}
