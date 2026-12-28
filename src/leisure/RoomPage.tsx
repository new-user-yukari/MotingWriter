import { HelpTip } from "../tutorial/HelpTip";
import { walletState } from "../bitcoin/wallet";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  Droplet,
  ChevronRight,
  ChevronLeft,
  Armchair,
  Sun,
  Moon,
  CloudRain,
  Clock3,
  Sunset,
  Snowflake,
  LampDesk,
  BookOpen,
  Trophy,
  Fish,
  Palette,
  Check,
  Plus,
  Minus,
  X,
  Maximize2,
  ArrowRight,
  RotateCcw,
  Award,
} from "lucide-react";
import { balance, type AuthorView } from "../author/author";
import { badges, earned } from "../author/achievements";
import { symbols } from "../author/BadgeGallery";
import { byId, weight, grades } from "./fishing";
import { CatchArt } from "./FishingArt";
import { FurnitureTools } from "./FurnitureTools";
import { displacement, type Layout } from "./roomLayout";
import { Move as MoveIcon } from "lucide-react";
import { RoomArt, Aquarium } from "./RoomArt";
import {
  newRoom,
  decorSlots,
  finishes,
  finishMap,
  hasFinish,
  eligible,
  capacity,
  trophyLimit,
  displayTrophies,
  displayBooks,
  times,
  skies,
  type Room,
  type RoomMove,
} from "./room";
import type { Book } from "../library/shelf";
import type { ShelfPage } from "../library/shelfModel";
import "./room.css";
const panels = {
  tank: { name: "水族箱", icon: Fish },
  books: { name: "完结书柜", icon: BookOpen },
  awards: { name: "奖杯架", icon: Trophy },
  shop: { name: "布置书房", icon: Palette },
};
type Panel = keyof typeof panels;
const panelIds = Object.keys(panels) as Panel[],
  slots = Object.keys(decorSlots) as (keyof typeof decorSlots)[];
type Move = (m: RoomMove) => boolean;
function RoomControls({ room, move }: { room: Room; move: Move }) {
  const Time = { auto: Clock3, day: Sun, dusk: Sunset, night: Moon }[room.time],
    Weather = { clear: Sun, rain: CloudRain, snow: Snowflake }[room.sky];
  return (
    <div className="studyControls">
      <label>
        <Time />
        <select
          aria-label="书房时段"
          value={room.time}
          onChange={(e) =>
            move({ op: "time", value: e.target.value as Room["time"] })
          }
        >
          {Object.entries(times).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        <Weather />
        <select
          aria-label="窗外天气"
          value={room.sky}
          onChange={(e) =>
            move({ op: "sky", value: e.target.value as Room["sky"] })
          }
        >
          {Object.entries(skies).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <button
        className="studyLamp"
        aria-pressed={room.lamp}
        title={room.lamp ? "关闭台灯" : "打开台灯"}
        onClick={() => move({ op: "lamp" })}
      >
        <LampDesk />
        台灯
      </button>
    </div>
  );
}
export function RoomPage({
  view,
  show,
  books,
  navigate,
  open,
}: {
  view: AuthorView;
  show: (view: AuthorView) => void;
  books: Book[];
  navigate: (p: ShelfPage) => void;
  open: (b: Book) => void;
}) {
  const [layout, rearrange] = useState<Layout>();
  const [panel, choose] = useState<Panel>(),
    [slot, changeSlot] = useState<(typeof slots)[number]>("wall"),
    [preview, tryId] = useState(""),
    [hour, tick] = useState(() => new Date().getHours()),
    [page, flip] = useState(0),
    [zoom, enlarge] = useState(false),
    [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    drawer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panel && drawer.current) {
      const bounds = drawer.current.getBoundingClientRect();
      if (bounds.top > innerHeight * 0.5)
        drawer.current.scrollIntoView({ block: "nearest" });
    }
  }, [panel]);
  useEffect(() => {
    const timer = window.setInterval(() => tick(new Date().getHours()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (zoom) dialog.current?.showModal();
  }, [zoom]);
  const completed = useMemo(() => displayBooks(books), [books]);
  const data = view.data;
  const art = useMemo(
    () => walletState(data?.town?.wallet).display,
    [data?.town?.wallet],
  );
  if (!data)
    return (
      <div className="hubWarning" role="alert">
        {view.error || "正在读取书房…"}
      </div>
    );
  const room = data.room ?? newRoom(),
    ink = balance(data).ink,
    decor = finishMap.get(preview);
  const shown = decor
    ? { ...room, decor: { ...room.decor, [decor.slot]: decor.id } }
    : room;
  const trophies = displayTrophies(data),
    owned = earned(data),
    awards = badges.filter((b) => owned.has(b.id));
  const catches = (data.fishing?.bag ?? []).filter(eligible),
    fish = room.fish.map((id) => catches.find((c) => c.id === id)!);
  const info = {
    tank: `${fish.length} / ${capacity}`,
    books: `${completed.length} 本`,
    awards: `${trophies.length} / ${trophyLimit}`,
    shop: `${room.owned.length + slots.length} / ${finishes.length}`,
  };
  const count = Math.ceil(completed.length / 5),
    offset = Math.min(page, Math.max(0, count - 1));
  const match = (name: string) =>
    name.toLowerCase().includes(query.trim().toLowerCase());
  function move(action: RoomMove) {
    const result = window.desk.author({
      kind: "room",
      revision: room.revision,
      ...action,
    });
    show(result);
    return !result.error;
  }
  function select(next?: Panel) {
    choose(next);
    tryId("");
    search("");
  }
  function apply() {
    if (!decor) return;
    const buy = !hasFinish(room, decor);
    if (
      buy &&
      !window.confirm(
        `花费 ${decor.cost} 墨水购买「${decor.name}」并立即使用？\n购买后剩余 ${ink - decor.cost} 墨水，今后可随时免费换回。`,
      )
    )
      return;
    if (move({ op: "finish", id: decor.id, buy })) tryId("");
  }
  const empty =
    panel === "tank"
      ? catches.length === 0
      : panel === "books"
        ? completed.length === 0
        : awards.length === 0;
  const area =
    panel === "tank"
      ? "收藏的鱼"
      : panel === "books"
        ? "完结作品"
        : "已解锁成就";
  const switcher = (
    <div className="studyToolbar">
      {panelIds.map((k) => {
        const { name, icon: Icon } = panels[k];
        return (
          <button
            key={k}
            data-room-panel={k}
            aria-pressed={panel === k}
            onClick={() => select(panel === k ? undefined : k)}
          >
            <Icon />
            <span>{name}</span>
            <small>{info[k]}</small>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="roomPage">
      <div className="hubTitle">
        <h1>
          我的书房
          <HelpTip topic="room" />
        </h1>
        {layout ? (
          <div className="studyControls">
            <button onClick={() => rearrange({})}>
              <RotateCcw />
              恢复默认
            </button>
            <button onClick={() => rearrange(undefined)}>取消</button>
            <button
              className="primary saveLayout"
              onClick={() => {
                if (move({ op: "layout", value: layout })) rearrange(undefined);
              }}
            >
              保存布局
            </button>
          </div>
        ) : (
          <>
            <RoomControls {...{ room, move }} />
            <button
              className="startLayout"
              onClick={() => {
                select();
                rearrange(room.layout ?? {});
              }}
            >
              <MoveIcon />
              调整布局
            </button>
          </>
        )}
        <button
          className="roomInk"
          title="前往作者中心"
          onClick={() => navigate("author")}
        >
          <Droplet />
          {ink.toLocaleString("zh-CN")} 墨水
          <ChevronRight />
        </button>
      </div>
      {view.error && (
        <div className="hubWarning" role="alert">
          {view.error}
        </div>
      )}
      <div
        className="studyLayout"
        data-editing={!!panel}
        data-paused={zoom || !!layout}
      >
        <div className="studyLeft">
          <div className="studyFrame">
            <RoomArt
              art={art}
              room={layout ? { ...shown, layout } : shown}
              hour={hour}
              books={completed.slice(offset * 5, offset * 5 + 5)}
              trophies={trophies}
              fish={fish}
            />
            {layout ? (
              <FurnitureTools layout={layout} change={rearrange} />
            ) : (
              <>
                {(["books", "awards", "tank"] as const).map((k) => (
                  <div
                    key={k}
                    className="roomOffset"
                    style={displacement(room.layout, k)}
                  >
                    <button
                      className={"studyHotspot studyHot-" + k}
                      title={panels[k].name}
                      aria-label={"查看" + panels[k].name}
                      onClick={() => select(k)}
                    />
                  </div>
                ))}
                <div
                  className="roomOffset"
                  style={displacement(room.layout, "desk")}
                >
                  <button
                    className="studyHotspot studyHot-lamp"
                    aria-label="开关书桌台灯"
                    title="开关台灯"
                    onClick={() => move({ op: "lamp" })}
                  />
                </div>
                <div
                  className="roomOffset"
                  style={displacement(room.layout, "tank")}
                >
                  <button
                    className="studyZoom"
                    title="放大水族箱"
                    aria-label="放大水族箱"
                    onClick={() => enlarge(true)}
                  >
                    <Maximize2 />
                  </button>
                </div>
              </>
            )}
            {decor && <span className="studyPreview">预览 · {decor.name}</span>}
          </div>
          {layout ? (
            <div className="layoutInstructions">
              拖动家具调整位置，也可选中后用方向键微调，按住 Shift
              可加快移动。保存后生效。
            </div>
          ) : (
            switcher
          )}
        </div>
        {panel && (
          <div className="studyPanel" ref={drawer} key={panel}>
            <div className="studyPanelTitle">
              <h3>{panels[panel].name}</h3>
              <small>{info[panel]}</small>
              <button aria-label="收起书房面板" onClick={() => select()}>
                <X />
              </button>
            </div>
            {panel === "shop" ? (
              <>
                <div className="roomChips">
                  {slots.map((k) => (
                    <button
                      key={k}
                      data-decor-slot={k}
                      aria-pressed={slot === k}
                      onClick={() => {
                        changeSlot(k);
                        tryId("");
                      }}
                    >
                      {decorSlots[k]}
                    </button>
                  ))}
                </div>
                <p>点选样式预览。购买后永久拥有，切换不再消耗墨水。</p>
                <div className="studyRows">
                  {finishes
                    .filter((f) => f.slot === slot)
                    .map((f) => {
                      const active = room.decor[slot] === f.id;
                      return (
                        <button
                          key={f.id}
                          data-finish={f.id}
                          className="studyRow"
                          aria-pressed={preview ? preview === f.id : active}
                          onClick={() => tryId(active ? "" : f.id)}
                        >
                          <span
                            className="studySwatch"
                            style={{
                              background: `linear-gradient(115deg,${f.colors[0]} 35%,${f.colors[1]} 35% 67%,${f.colors[2]} 67%)`,
                            }}
                          />
                          <span>
                            {f.name}
                            <small>
                              {active
                                ? "使用中"
                                : hasFinish(room, f)
                                  ? "已拥有"
                                  : f.cost + " 墨水"}
                            </small>
                          </span>
                          {active ? <Check /> : <ChevronRight />}
                        </button>
                      );
                    })}
                </div>
                {decor && (
                  <div className="roomApply">
                    <button onClick={() => tryId("")}>取消</button>
                    <button
                      className="primary"
                      disabled={!hasFinish(room, decor) && ink < decor.cost}
                      onClick={apply}
                    >
                      {hasFinish(room, decor)
                        ? "应用样式"
                        : ink < decor.cost
                          ? `还差 ${decor.cost - ink} 墨水`
                          : `购买并使用 · ${decor.cost} 墨水`}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p>
                  {panel === "tank"
                    ? "可放入最多 6 条已收藏的鱼。移出后仍保留收藏，杂物无法放入。"
                    : panel === "books"
                      ? "有正文或粗稿并标记完结的作品会自动上架。点击书名可打开作品。"
                      : "可展示 3 枚已解锁的成就。点击已展示的成就可取下，腾出位置。"}
                </p>
                {panel === "books" && count > 1 && (
                  <div className="studyPages">
                    <button
                      title="上一排"
                      disabled={!offset}
                      onClick={() => flip(offset - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    第 {offset + 1} / {count} 排
                    <button
                      title="下一排"
                      disabled={offset === count - 1}
                      onClick={() => flip(offset + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
                {panel === "awards" && room.trophies !== undefined && (
                  <button
                    className="studyReset"
                    onClick={() => move({ op: "autoTrophies" })}
                  >
                    <RotateCcw />
                    恢复自动展示
                  </button>
                )}
                {empty ? (
                  <div className="studyBlank">
                    <Armchair />
                    <strong>还没有{area}</strong>
                    <button
                      onClick={() =>
                        navigate(
                          panel === "tank"
                            ? "fishing"
                            : panel === "awards"
                              ? "author"
                              : "home",
                        )
                      }
                    >
                      {panel === "tank"
                        ? "去钓鱼和收藏"
                        : panel === "awards"
                          ? "查看成就图鉴"
                          : "返回书架"}
                      <ArrowRight />
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      className="roomQuery"
                      aria-label={"搜索" + area}
                      placeholder={"搜索" + area}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    <div className="studyRows">
                      {panel === "tank" &&
                        [...catches]
                          .sort(
                            (a, b) =>
                              Number(room.fish.includes(b.id)) -
                              Number(room.fish.includes(a.id)),
                          )
                          .filter((c) => match(byId.get(c.species)!.name))
                          .map((c) => {
                            const here = room.fish.includes(c.id),
                              f = byId.get(c.species)!;
                            return (
                              <button
                                key={c.id}
                                className="studyRow"
                                data-tank-id={c.id}
                                aria-pressed={here}
                                disabled={!here && room.fish.length >= capacity}
                                onClick={() => move({ op: "fish", id: c.id })}
                              >
                                <CatchArt fish={f} />
                                <span>
                                  {f.name}
                                  <small>
                                    {grades[f.grade].name} · {weight(c.grams)} ·
                                    第 {c.id} 竿
                                  </small>
                                </span>
                                {here ? <Minus /> : <Plus />}
                              </button>
                            );
                          })}
                      {panel === "books" &&
                        completed.map(
                          (b, i) =>
                            match(b.title) && (
                              <button
                                key={b.id}
                                className="studyRow"
                                data-room-book={i}
                                onClick={() => open(b)}
                              >
                                <BookOpen />
                                <span>
                                  {b.title || "未命名作品"}
                                  <small>
                                    第 {Math.floor(i / 5) + 1} 排 ·{" "}
                                    {b.chapters.length} 章
                                    {b.archived ? " · 已归档" : ""}
                                  </small>
                                </span>
                                <ChevronRight />
                              </button>
                            ),
                        )}
                      {panel === "awards" &&
                        [...awards]
                          .sort(
                            (a, b) =>
                              Number(trophies.includes(b.id)) -
                              Number(trophies.includes(a.id)),
                          )
                          .filter((b) => match(b.name))
                          .map((b) => {
                            const Icon = symbols[b.id] ?? Award,
                              here = trophies.includes(b.id);
                            return (
                              <button
                                key={b.id}
                                className="studyRow"
                                data-trophy-id={b.id}
                                aria-pressed={here}
                                disabled={
                                  !here && trophies.length >= trophyLimit
                                }
                                onClick={() => move({ op: "trophy", id: b.id })}
                              >
                                <Icon />
                                <span>
                                  {b.name}
                                  <small>{owned.get(b.id)} 解锁</small>
                                </span>
                                {here ? <Minus /> : <Plus />}
                              </button>
                            );
                          })}
                    </div>
                  </>
                )}
                {panel === "tank" && (
                  <button className="studyReset" onClick={() => enlarge(true)}>
                    <Maximize2 />
                    放大观赏
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {zoom && (
        <dialog
          className="roomViewer"
          ref={dialog}
          onClose={() => enlarge(false)}
        >
          <div className="studyPanelTitle">
            <h3>水族箱</h3>
            <small>{info.tank}</small>
            <button
              aria-label="关闭水族箱"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <Aquarium fish={fish} tank={shown.decor.tank} />
          <div className="roomFishCaption">
            {fish.length
              ? fish.map((c) => (
                  <span key={c.id}>
                    {byId.get(c.species)!.name} · {weight(c.grams)}
                  </span>
                ))
              : "在书房的「水族箱」面板中放入已收藏的鱼。"}
          </div>
        </dialog>
      )}
    </div>
  );
}
