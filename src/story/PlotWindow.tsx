import { ModelLink } from "../ai/models/TaskModel";
import { StagePanel } from "./StagePanel";
import { stageProgress } from "./stages";
import { ReviewPanel, RunHistory } from "../revision/ReviewPanel";
import {
  currentDay,
  dayDelta,
  itemText,
  runStatus,
  readingHint,
} from "./plotAudit";
import { useState, useLayoutEffect, useEffectEvent, useRef } from "react";
import {
  Plus,
  ArrowUpRight,
  BookOpen,
  Check,
  GitBranch,
  Clock3,
  Bell,
  ScanText,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  Pencil,
  Square,
  Share2,
  Search,
} from "lucide-react";
import { ToolFrame } from "../tools/ToolFrame";
import type { ToolView } from "../tools/plugins";
import {
  ChapterSelect,
  Sheet,
  EventEditor,
  LineEditor,
  send,
} from "./PlotForms";
import {
  hookList,
  ordered,
  moment,
  continuity,
  isStale,
  emptyEvent,
  hues,
  eventFacts,
  type PlotView,
  type Seed,
  type PlotEvent,
  type PlotLine,
  type Proposal,
} from "./plot";
import "./plot.css";
const pages = [
  ["伏笔", Bookmark],
  ["剧情线", GitBranch],
  ["时间轴", Clock3],
  ["提醒", Bell],
  ["提取与审核", ScanText],
] as const;
type Page = (typeof pages)[number][0];
type Edit = (seed: Seed) => void;
function chapter(v: PlotView, id: string) {
  return v.chapters.find((c) => c.id === id)?.title ?? "章节已移除";
}
function Empty({ children }: { children: string }) {
  return <div className="pEmpty">{children}</div>;
}
function EventRow({
  v,
  e,
  edit,
  base,
}: {
  v: PlotView;
  e: PlotEvent;
  edit: Edit;
  base?: string;
}) {
  const missing = v.missingQuotes.includes(e.id);
  return (
    <div className="pEvent">
      <div className="pTime">
        <strong>{moment(e)}</strong>
        <small>{e.place || "地点待定"}</small>
        {base && e.day && <small>{dayDelta(e.day, base)}</small>}
        {e.endDay && <small>至第 {e.endDay} 天</small>}
      </div>
      <button className="pEventText" onClick={() => edit({ event: e })}>
        <strong>{e.title}</strong>
        <small>
          {[
            chapter(v, e.chapter),
            e.rough ? "粗稿" : "",
            e.actors.join("、"),
            e.kind === "事件" ? "" : e.kind + "伏笔",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
        {e.detail && <p>{e.detail}</p>}
        {e.items?.length ? <p className="itemSummary">{itemText(e)}</p> : null}
        {e.deadline && (
          <p>
            第 {e.deadline} 天到期 ·{" "}
            {e.fulfilled
              ? "已完成"
              : !base
                ? "待履行"
                : +base > +e.deadline
                  ? `已过 ${+base - +e.deadline} 天`
                  : dayDelta(e.deadline, base)}
          </p>
        )}
        {e.lines.length > 0 && (
          <div className="pWrap">
            {v.data.lines
              .filter((l) => e.lines.includes(l.id))
              .map((l) => (
                <span key={l.id} data-hue={l.color}>
                  <i />
                  {l.name}
                </span>
              ))}
          </div>
        )}
      </button>
      <button
        title="定位原文"
        disabled={!v.chapters.some((c) => c.id === e.chapter)}
        onClick={() => send({ type: "plot", op: "locate", id: e.id })}
      >
        <BookOpen />
        {missing ? "原句变动" : "原文"}
      </button>
    </div>
  );
}
function Hooks({ v, edit }: { v: PlotView; edit: Edit }) {
  const [filter, choose] = useState(""),
    [q, search] = useState("");
  const all = hookList(v.data, v.chapters, v.current),
    shown = all.filter(
      (x) =>
        (filter === "需关注" ? x.alert : !filter || x.status === filter) &&
        [x.h.title, x.h.detail, x.h.category, x.h.actors.join(" "), x.h.quote]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    );
  return (
    <>
      <div className="pBetween">
        <div className="pChoices">
          {["", "需关注", "待推进", "推进中", "已回收", "已废弃"].map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => choose(k)}
            >
              {k || "全部"}
              {!k ? " " + all.length : ""}
            </button>
          ))}
        </div>
        <input
          className="plotSearch"
          type="search"
          placeholder="搜索伏笔、人物或原句"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!shown.length && (
        <Empty>
          {all.length
            ? "没有符合条件的伏笔。"
            : "从正文或粗稿选中一句话，右键「标记为伏笔」。也可直接点右上角「埋设伏笔」。"}
        </Empty>
      )}
      <div className="pStack">
        {shown.map(({ h, steps, alert, status, payoff, last }) => {
          const add = (kind: "推进" | "回收") =>
            edit({
              event: {
                ...emptyEvent(v.current, kind),
                title: `${kind} · ${h.title}`,
                parent: h.id,
                actors: h.actors,
                lines: h.lines,
              },
            });
          return (
            <div className="hookCard" key={h.id}>
              <div className="pBetween">
                <div className="pWrap">
                  <h3>{h.title}</h3>
                  {h.important && <span className="pImportant">核心</span>}
                  <span className="pTag">{status}</span>
                  {alert && <span className="pAttention">{alert}</span>}
                </div>
                <button className="editHook" onClick={() => edit({ event: h })}>
                  <Pencil />
                  编辑
                </button>
              </div>
              <div className="hookMeta">
                {[
                  h.category,
                  h.actors.join("、"),
                  chapter(v, h.chapter) + " 埋设",
                  payoff
                    ? chapter(v, payoff.chapter) + " 回收"
                    : h.due
                      ? "计划 " + chapter(v, h.due)
                      : h.goal
                        ? `计划全书第 ${h.goal} 章`
                        : "回收待定",
                  steps.length && last
                    ? "最近推进 " + chapter(v, last.chapter)
                    : "",
                ]
                  .filter(Boolean)
                  .join("　·　")}
              </div>
              {h.quote && <blockquote>{h.quote}</blockquote>}
              {h.detail && <p>{h.detail}</p>}
              <div className="pBetween hookFoot">
                <div className="pWrap">
                  <button
                    className="findPlot"
                    disabled={!v.chapters.some((c) => c.id === h.chapter)}
                    onClick={() =>
                      send({ type: "plot", op: "locate", id: h.id })
                    }
                  >
                    <ArrowUpRight />
                    {v.missingQuotes.includes(h.id) ? "原句有变" : "定位原文"}
                  </button>
                  {!payoff && !h.dropped && (
                    <>
                      <button
                        className="advanceHook"
                        onClick={() => add("推进")}
                      >
                        记录推进
                      </button>
                      <button
                        className="resolveHook"
                        onClick={() => add("回收")}
                      >
                        <Check />
                        回收
                      </button>
                    </>
                  )}
                </div>
                <small>{steps.length} 个后续节点</small>
              </div>
              {(steps.length > 0 || h.truth || h.plan) && (
                <details>
                  <summary>查看经过与作者计划</summary>
                  {steps.map((e) => (
                    <EventRow key={e.id} {...{ v, e, edit }} />
                  ))}
                  {h.truth && (
                    <p>
                      <b>隐藏真相　</b>
                      {h.truth}
                    </p>
                  )}
                  {h.plan && (
                    <p>
                      <b>回收计划　</b>
                      {h.plan}
                    </p>
                  )}
                </details>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
function Lines({
  v,
  edit,
  line,
  select,
  manage,
}: {
  v: PlotView;
  edit: Edit;
  line: string;
  select: (id: string) => void;
  manage: (l: PlotLine) => void;
}) {
  const { lines } = v.data,
    active = lines.find((l) => l.id === line),
    events = ordered(v.data, v.chapters);
  const [start, move] = useState(() =>
    Math.max(
      0,
      Math.floor(v.chapters.findIndex((c) => c.id === v.current) / 6) * 6,
    ),
  );
  const visible = v.chapters.slice(start, start + 6);
  const addLine = () =>
    manage({
      id: crypto.randomUUID(),
      name: "",
      note: "",
      color: hues[lines.length % hues.length],
      done: false,
    });
  return (
    <>
      <div className="pBetween">
        <select
          aria-label="筛选剧情线"
          className="pFilter"
          value={active?.id ?? ""}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">全部剧情线 · 交汇视图</option>
          {lines.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <button className="newLine" onClick={addLine}>
          <Plus />
          新建剧情线
        </button>
      </div>
      {!lines.length ? (
        <Empty>
          先建一条主线或支线。点击表格中的空位，就能为对应章节添加事件。
        </Empty>
      ) : active ? (
        <>
          <div className="lineInfo pBetween" data-hue={active.color}>
            <div>
              <h3>
                <i />
                {active.name} · {active.done ? "已完结" : "进行中"}
              </h3>
              {active.note && <p>{active.note}</p>}
            </div>
            <button onClick={() => manage(active)}>
              <Pencil />
              编辑剧情线
            </button>
          </div>
          <StagePanel
            v={v}
            line={active}
            edit={edit}
            manage={() => manage(active)}
          />
          {events
            .filter((e) => e.lines.includes(line))
            .map((e) => (
              <EventRow key={e.id} {...{ v, e, edit }} />
            ))}
          {!events.some((e) => e.lines.includes(line)) && (
            <Empty>这条线还没有事件，点击右上角「记录事件」添加。</Empty>
          )}
        </>
      ) : (
        <>
          <div className="pBetween pNav">
            <small>
              点击线名查看进展，点击章节内的事件可编辑。交汇事件标有双线图标。
            </small>
            <div className="pWrap">
              <button
                title="上一组章节"
                disabled={!start}
                onClick={() => move(Math.max(0, start - 6))}
              >
                <ChevronLeft />
              </button>
              <select
                aria-label="从哪章开始查看"
                value={visible[0]?.id ?? ""}
                onChange={(e) =>
                  move(v.chapters.findIndex((c) => c.id === e.target.value))
                }
              >
                {v.chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <button
                title="下一组章节"
                disabled={start + 6 >= v.chapters.length}
                onClick={() => move(start + 6)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          <div className="lineGrid">
            <table>
              <thead>
                <tr>
                  <th>剧情线</th>
                  {visible.map((c) => (
                    <th
                      key={c.id}
                      data-current={c.id === v.current}
                      title={c.volume}
                    >
                      {c.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const progress = stageProgress(l, events, v.chapters);
                  return (
                    <tr data-hue={l.color} key={l.id}>
                      <th>
                        <button onClick={() => select(l.id)}>
                          <i />
                          {l.name}
                          <ChevronRight />
                        </button>
                        <small>
                          {l.done
                            ? "已完结"
                            : progress.total
                              ? `进度 ${progress.done}/${progress.total}`
                              : `${events.filter((e) => e.lines.includes(l.id)).length} 个节点`}
                        </small>
                      </th>
                      {visible.map((c) => (
                        <td key={c.id} data-current={c.id === v.current}>
                          {events
                            .filter(
                              (e) =>
                                e.chapter === c.id && e.lines.includes(l.id),
                            )
                            .map((e) => (
                              <button
                                key={e.id}
                                className="lineNode"
                                onClick={() => edit({ event: e })}
                              >
                                {e.lines.length > 1 && <GitBranch />}
                                {e.title}
                              </button>
                            ))}
                          <button
                            className="gridAdd"
                            title={`添加 · ${l.name} · ${c.title}`}
                            onClick={() =>
                              edit({
                                event: { ...emptyEvent(c.id), lines: [l.id] },
                              })
                            }
                          >
                            <Plus />
                          </button>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
function Tracks({
  items,
  actors,
  edit,
}: {
  items: PlotEvent[];
  actors: string[];
  edit: Edit;
}) {
  const rows = new Map<string, PlotEvent[]>();
  for (const e of items) {
    const key = e.day ? JSON.stringify([Number(e.day), e.clock]) : e.id;
    const row = rows.get(key) ?? [];
    row.push(e);
    rows.set(key, row);
  }
  if (!actors.length)
    return <Empty>给事件填写关联人物后，即可在这里对照行踪。</Empty>;
  return (
    <div className="lineGrid trackGrid">
      <table>
        <thead>
          <tr>
            <th>故事时间</th>
            {actors.map((a) => (
              <th key={a}>{a}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows.entries()].map(([key, ev]) => (
            <tr key={key}>
              <th>{moment(ev[0])}</th>
              {actors.map((actor, i) => {
                const related = ev.filter((e) => e.actors.includes(actor));
                return (
                  <td key={actor} data-hue={hues[i % hues.length]}>
                    {related.map((e) => (
                      <button
                        key={e.id}
                        className="lineNode"
                        onClick={() => edit({ event: e })}
                      >
                        <div>
                          <strong>{e.title}</strong>
                          <small>{e.place || "地点待定"}</small>
                        </div>
                      </button>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Timeline({ v, edit }: { v: PlotView; edit: Edit }) {
  const [tracks, compare] = useState(false);
  const [item, watch] = useState(""),
    [refDay, reference] = useState("");
  const base = refDay || currentDay(v.data.events, v.chapters, v.current);
  const objects = [
    ...new Set(v.data.events.flatMap((e) => e.items?.map((i) => i.name) ?? [])),
  ];
  const [story, sort] = useState(true),
    [person, filter] = useState(""),
    [q, search] = useState("");
  const actors = [...new Set(v.data.events.flatMap((e) => e.actors))];
  const items = ordered(v.data, v.chapters, story).filter(
    (e) =>
      (!person || e.actors.includes(person)) &&
      (!item || e.items?.some((i) => i.name === item)) &&
      [e.place, e.title, e.when, e.detail, itemText(e)]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="pBetween">
        <div className="pChoices">
          <button
            aria-pressed={story && !tracks}
            onClick={() => {
              sort(true);
              compare(false);
            }}
          >
            故事时间
          </button>
          <button
            className="showTracks"
            aria-pressed={tracks}
            onClick={() => {
              sort(true);
              compare(true);
              filter("");
            }}
          >
            人物对照
          </button>
          <button
            aria-pressed={!story}
            onClick={() => {
              sort(false);
              compare(false);
            }}
          >
            章节顺序
          </button>
        </div>
        <div className="pWrap">
          <select
            className="pFilter"
            aria-label="人物行踪"
            value={person}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">所有人物</option>
            {actors.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <input
            className="plotSearch"
            type="search"
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="搜索事件、时间或地点"
          />
        </div>
      </div>
      <div className="pWrap timeFilter">
        <select
          aria-label="物品流转"
          value={item}
          onChange={(e) => {
            watch(e.target.value);
            compare(false);
            filter("");
            sort(true);
          }}
        >
          <option value="">所有物品</option>
          {objects.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <label className="pInline">
          参照日序
          <input
            aria-label="参照日序"
            type="number"
            value={refDay}
            placeholder={base || "未确定"}
            onChange={(e) => reference(e.target.value)}
          />
        </label>
        <small>
          {refDay ? "仅用于本页对照" : "默认取截至当前章的最晚正文日序"}
        </small>
      </div>
      {item && (
        <div className="itemNow">
          {(() => {
            const reached = new Set(
              v.chapters
                .slice(0, v.chapters.findIndex((x) => x.id === v.current) + 1)
                .map((x) => x.id),
            );
            const latest = ordered(v.data, v.chapters, true)
              .filter(
                (x) =>
                  reached.has(x.chapter) &&
                  !x.rough &&
                  x.day &&
                  base &&
                  +x.day <= +base &&
                  x.items?.some((i) => i.name === item),
              )
              .at(-1);
            const info = latest?.items?.find((i) => i.name === item);
            return info
              ? `${item}　·　最近记录　${info.holder || "持有者待定"}　${info.state}　${info.place || latest!.place}　·　${moment(latest!)}`
              : "参照日内暂无明确日期的正文记录。";
          })()}
        </div>
      )}
      <p className="pIntro">
        {tracks
          ? "相同日序和时刻的事件按人物并排展示。没有时刻的记录仅表示同一天。"
          : story
            ? "按故事日序、时刻排列。同一时刻可对照不同人物的行踪。未填日序的记录列在最后。"
            : "按目录顺序查看读者获知事件的先后。回忆与插叙会出现在写到它们的章节。"}
      </p>
      {tracks ? (
        <Tracks
          items={items.filter((e) => e.actors.length)}
          actors={actors.filter(
            (a) =>
              items.some((e) => e.actors.includes(a)) &&
              (!person || a === person),
          )}
          edit={edit}
        />
      ) : (
        <div className="pTimeline">
          {items.map((e) => (
            <EventRow key={e.id} {...{ v, e, edit }} base={base} />
          ))}
          {!items.length && (
            <Empty>
              {v.data.events.length
                ? "没有匹配的事件。"
                : "添加事件并指定故事日序，例如第 1 天，或用负数标记回忆。"}
            </Empty>
          )}
        </div>
      )}
    </>
  );
}
function CheckList({
  v,
  edit,
  goLine,
}: {
  v: PlotView;
  edit: Edit;
  goLine: (id: string) => void;
}) {
  const [count, set] = useState(v.data.idle);
  const [ai, show] = useState(false);
  const items = continuity(v.data, v.chapters, v.current, v.missingQuotes);
  return (
    <>
      <div className="pChoices auditTabs">
        <button aria-pressed={!ai} onClick={() => show(false)}>
          本地提醒
        </button>
        <button
          className="showAudit"
          aria-pressed={ai}
          onClick={() => show(true)}
        >
          AI 专项审查
        </button>
      </div>
      {ai ? (
        <ReviewPanel v={v} />
      ) : (
        <>
          <div className="pBetween">
            <h3>连续性检查 · {items.length}</h3>
            <div className="pWrap">
              <label className="pInline">
                间隔{" "}
                <input
                  type="number"
                  aria-label="提醒间隔"
                  min={1}
                  max={99999}
                  value={count}
                  onChange={(e) => set(+e.target.value)}
                />{" "}
                章未推进时提醒
              </label>
              <button
                disabled={
                  count === v.data.idle ||
                  !Number.isInteger(count) ||
                  count < 1 ||
                  count > 99999
                }
                onClick={() => send({ type: "plot", op: "idle", count })}
              >
                保存间隔
              </button>
            </div>
          </div>
          <p className="pIntro">
            以写作台当前章为参照。时间冲突只检查相同日序、相同时刻和同名人物的不同地点，结果供核对。
          </p>
          {items.map((w, i) => (
            <button
              className="pAlertRow"
              key={i}
              onClick={() => {
                if (w.line) goLine(w.line);
                else {
                  const e = v.data.events.find((e) => e.id === w.id);
                  if (e) edit({ event: e });
                }
              }}
            >
              <Bell />
              <div>
                <b>{w.title}</b>
                <p>{w.message}</p>
              </div>
              <ChevronRight />
            </button>
          ))}
          {!items.length && (
            <Empty>当前记录中没有发现需要提醒的项目。</Empty>
          )}{" "}
        </>
      )}
    </>
  );
}
function Inbox({ v, edit }: { v: PlotView; edit: Edit }) {
  const [start, from] = useState(v.current),
    [end, to] = useState(v.current),
    [source, setSource] = useState<Proposal["source"]>("正文"),
    [only, limit] = useState(false),
    [track, trace] = useState(false);
  const a = v.chapters.findIndex((c) => c.id === start),
    b = v.chapters.findIndex((c) => c.id === end);
  const tasks =
    a < 0 || b < a
      ? []
      : v.chapters.slice(a, b + 1).filter(
          (c) =>
            (source === "正文" ? c.size : c.memoryStamp) &&
            (!only ||
              runStatus(
                v.data.runs?.find(
                  (r) => r.source === source && r.chapter === c.id,
                ),
                c,
                undefined,
                track,
              ) !== "已完成"),
        );
  return (
    <>
      <div className="scanSettings">
        <div className="pBetween">
          <h3>从章节提取</h3>
          <div className="pChoices">
            {(["正文", "记忆"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={source === k}
                onClick={() => setSource(k)}
              >
                {k === "记忆" ? "已确认记忆" : "章节正文"}
              </button>
            ))}
          </div>
        </div>
        <div className="pPair">
          <label>
            从
            <ChapterSelect
              v={v}
              label="提取起始章节"
              value={start}
              onChange={from}
            />
          </label>
          <label>
            到
            <ChapterSelect
              v={v}
              label="提取结束章节"
              value={end}
              onChange={to}
            />
          </label>
        </div>
        <div className="pWrap">
          <label className="pCheck">
            <input
              type="checkbox"
              aria-label="跨章追踪"
              checked={track}
              onChange={(e) => trace(e.target.checked)}
            />
            比对前章已入库的未回收伏笔
          </label>
          <label className="pCheck">
            <input
              type="checkbox"
              aria-label="仅需更新"
              checked={only}
              onChange={(e) => limit(e.target.checked)}
            />
            仅未提取或已变动
          </label>
        </div>
        <div className="pBetween">
          <small>
            <ModelLink task="summary" model={v.model} disabled={!!v.busy} /> ·{" "}
            {tasks.length} 次请求 ·{" "}
            {source === "正文" ? "空章跳过" : "仅有效的事实字段，缺失时跳过"}
          </small>
          {v.busy ? (
            <button onClick={() => send({ type: "plot", op: "stop" })}>
              <Square />
              停止提取
            </button>
          ) : (
            <button
              disabled={!tasks.length || !v.model}
              className="primary startPlotScan"
              onClick={() => {
                if (
                  confirm(
                    `将向摘要模型发送 ${tasks.length} 章${source}${track ? "及前章未回收伏笔和推进记录" : ""}，逐章提取事件、伏笔和剧情线建议，可能产生费用。是否继续？`,
                  )
                )
                  send({
                    type: "plot",
                    op: "scan",
                    source,
                    start,
                    end,
                    track,
                    only,
                  });
              }}
            >
              开始提取
            </button>
          )}
        </div>
      </div>
      <RunHistory v={v} source={source} track={track} />
      <h3>待审核 · {v.data.proposals.length}</h3>
      {v.data.proposals.map((p) => {
        const e = p.event,
          stale = isStale(p, v.chapters);
        return (
          <div key={e.id} className="pCandidate">
            <div>
              <small>
                {chapter(v, e.chapter)} · {p.source} ·{" "}
                {p.match?.action ?? (e.kind === "埋设" ? "候选伏笔" : "事件")}{" "}
                {stale && " · 来源已变动，请重新提取"}
              </small>
              <strong>{e.title}</strong>
              <p>{e.detail}</p>
              {p.match && <p className="itemSummary">{readingHint(p)}</p>}
              <small>
                {[moment(e), e.place, ...p.suggested]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            <button
              onClick={() => send({ type: "plot", op: "reject", id: e.id })}
            >
              {p.match?.action === "疑似重复" ? "沿用原记录" : "忽略"}
            </button>
            <button
              disabled={stale}
              className="reviewPlot"
              onClick={() =>
                edit({ event: e, suggested: p.suggested, candidate: e.id })
              }
            >
              审核
              <ChevronRight />
            </button>
          </div>
        );
      })}
      {!v.data.proposals.length && (
        <p className="pIntro">
          结果将在这里逐条列出。可修改时间、人物和剧情线后再确认。
        </p>
      )}
      {v.imports.length > 0 && (
        <>
          <h3>写作工坊 · 伏笔收藏</h3>
          {v.imports.map((s) => (
            <div className="pCandidate" key={s.event.id}>
              <div>
                <strong>{s.event.title}</strong>
                <small>{chapter(v, s.event.chapter)}</small>
              </div>
              <button className="importHook" onClick={() => edit(s)}>
                导入伏笔
                <ChevronRight />
              </button>
            </div>
          ))}
        </>
      )}
    </>
  );
}
function SendSheet({
  v,
  close,
  line,
}: {
  v: PlotView;
  close: () => void;
  line: string;
}) {
  const [ids, select] = useState<string[]>([]);
  const events = ordered(v.data, v.chapters).filter(
    (e) => !line || e.lines.includes(line),
  );
  const content = eventFacts(v.data, v.chapters, ids);
  function submit(mode: "对话" | "创作") {
    send({ type: "plot", op: "discuss", ids, mode });
    close();
  }
  return (
    <Sheet
      close={close}
      title="选取剧情参考"
      footer={
        <>
          <small>已选 {ids.length} 项</small>
          <button disabled={!content} onClick={() => submit("创作")}>
            送入创作要求
          </button>
          <button
            disabled={!content}
            className="primary checkPlot"
            onClick={() => submit("对话")}
          >
            去对话核查
          </button>
        </>
      }
    >
      <p className="pIntro">
        只填入输入框，发送由你确认。隐藏真相、回收计划与关联原句均不附加。初读对话不接收剧情资料。
      </p>
      <div className="pBetween">
        <button onClick={() => select(events.map((e) => e.id))}>
          全选当前列表
        </button>
        <button onClick={() => select([])}>取消选择</button>
      </div>
      <div className="pSendList">
        {events.map((e) => (
          <label className="pCheck" key={e.id}>
            <input
              type="checkbox"
              checked={ids.includes(e.id)}
              onChange={() =>
                select(
                  ids.includes(e.id)
                    ? ids.filter((i) => i !== e.id)
                    : [...ids, e.id],
                )
              }
            />
            {chapter(v, e.chapter)} · {e.title}
          </label>
        ))}
      </div>
      <h3>将带入的记录</h3>
      <blockquote>{content || "请先勾选事件。"}</blockquote>
    </Sheet>
  );
}
export function PlotWindow({ view }: { view: ToolView }) {
  const v = view.plot!,
    d = v.data;
  const [page, select] = useState<Page>("伏笔"),
    [seed, form] = useState<Seed>(),
    [line, filter] = useState(""),
    [editing, manage] = useState<PlotLine>(),
    [share, sharing] = useState(false),
    [error, report] = useState("");
  const dirty = useRef(false),
    ack = useRef(v.ack),
    last = useRef("");
  const alerts = continuity(d, v.chapters, v.current, v.missingQuotes).length;
  const leave = () => !dirty.current || confirm("放弃尚未保存的剧情修改？");
  function reset() {
    dirty.current = false;
    form(undefined);
    manage(undefined);
    sharing(false);
    report("");
  }
  function close() {
    if (leave()) reset();
  }
  const closeWindow = useEffectEvent(() => {
    if (!leave()) return;
    if (
      v.busy &&
      !confirm("关闭窗口将停止当前任务，已完成的结果会保留。继续关闭？")
    )
      return;
    window.tool.confirmClose();
  });
  useLayoutEffect(() => window.tool.onCloseRequest(closeWindow), []);
  useLayoutEffect(() => {
    if (v.request && v.request.event.id !== last.current) {
      last.current = v.request.event.id;
      if (leave()) {
        reset();
        form(v.request);
        dirty.current = true;
      }
    }
  }, [v.request?.event.id]);
  useLayoutEffect(() => {
    const visit = v.visit;
    if (!visit || !leave()) return;
    reset();
    if (visit.lineId) {
      select("剧情线");
      filter(visit.lineId);
      return;
    }
    const linked =
      visit.eventId && d.events.find((e) => e.id === visit.eventId);
    if (linked) {
      select(linked.kind === "埋设" ? "伏笔" : "时间轴");
      form({ event: linked });
    } else select("提取与审核");
  }, [v.visit?.token]);
  useLayoutEffect(() => {
    if (v.ack !== ack.current) {
      ack.current = v.ack;
      reset();
    }
  }, [v.ack]);
  useLayoutEffect(() => {
    if (v.notice.startsWith("Error:")) report(v.notice.slice(6));
  }, [v.notice]);
  const edit: Edit = (x) => {
    reset();
    form(x);
  };
  const common = {
    v,
    close,
    dirty: () => {
      dirty.current = true;
    },
    issue: error,
  };
  const add = () =>
    edit({
      event: {
        ...emptyEvent(v.current, page === "伏笔" ? "埋设" : "事件"),
        lines:
          page === "剧情线" && d.lines.some((l) => l.id === line) ? [line] : [],
      },
    });
  return (
    <ToolFrame
      view={view}
      actions={
        <div className="plotActions">
          <button
            disabled={v.blocked || !d.events.length}
            className="sendPlot"
            onClick={() => sharing(true)}
          >
            <Share2 />
            引用剧情
          </button>
          <button
            disabled={v.blocked}
            className="primary addPlot"
            onClick={add}
          >
            <Plus />
            {page === "伏笔" ? "埋设伏笔" : "记录事件"}
          </button>
        </div>
      }
    >
      <div className="plotDesk" inert={v.blocked}>
        <div className="plotTabs">
          {pages.map(([name, Icon]) => {
            const count =
              name === "提醒"
                ? alerts
                : name === "提取与审核"
                  ? d.proposals.length + v.imports.length
                  : 0;
            return (
              <button
                key={name}
                data-plot={name}
                aria-pressed={page === name}
                onClick={() => select(name)}
              >
                <Icon />
                {name}
                {count > 0 && <span>{count}</span>}
              </button>
            );
          })}
        </div>
        <div className="plotScroll" key={page}>
          <div className="plotMain">
            {page === "伏笔" ? (
              <Hooks {...{ v, edit }} />
            ) : page === "剧情线" ? (
              <Lines
                v={v}
                edit={edit}
                line={line}
                select={filter}
                manage={(l) => {
                  reset();
                  manage(l);
                }}
              />
            ) : page === "时间轴" ? (
              <Timeline {...{ v, edit }} />
            ) : page === "提醒" ? (
              <CheckList
                v={v}
                edit={edit}
                goLine={(id) => {
                  filter(id);
                  select("剧情线");
                }}
              />
            ) : (
              <Inbox {...{ v, edit }} />
            )}
          </div>
        </div>
        {seed && <EventEditor {...common} seed={seed} key={seed.event.id} />}
        {editing && <LineEditor {...common} value={editing} />}
        {share && (
          <SendSheet
            v={v}
            close={close}
            line={
              page === "剧情线" && d.lines.some((l) => l.id === line)
                ? line
                : ""
            }
          />
        )}
      </div>
    </ToolFrame>
  );
}
