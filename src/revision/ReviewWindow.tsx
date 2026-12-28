import { useState, useLayoutEffect, useRef } from "react";
import { RoundEditor, OverviewDialog } from "./ReviewDialogs";
import {
  ArrowUpRight,
  Camera,
  History,
  GitCompare,
  PenLine,
  Plus,
  Trash2,
  Replace,
  LockKeyhole,
} from "lucide-react";
import { Notes } from "../editor/NoteBoard";
import { ToolFrame } from "../tools/ToolFrame";
import type { ToolView } from "../tools/plugins";
import type { NoteItem } from "../editor/notesData";
import {
  isReviewTask,
  inReviewScope,
  nextReviewChapter,
  type ReviewView,
  type ReviewAction,
} from "./reviewDesk";
import "./reviewWindow.css";

const send = window.tool.send;
type Command<T> = T extends unknown ? Omit<T, "type"> : never;
function request(action: Command<ReviewAction>) {
  send({ type: "review", ...action });
}
function TaskCard({
  item,
  visit,
  rememberTask,
}: {
  rememberTask: () => void;
  item: NoteItem;
  visit: (id: string, rough: boolean) => void;
}) {
  const done = !!item.done;
  return (
    <div className="revisionTask" data-done={done}>
      <div>
        <span>{item.kind}</span>
        <small>
          {item.title} · {item.rough ? "粗稿" : "正文"}
          {item.loose && " · 待关联"}
        </small>
      </div>
      <p>{item.memo}</p>
      <blockquote>{item.text}</blockquote>
      <div>
        <button
          onClick={() => {
            visit(item.chapterId, item.rough);
            send({ type: "annotation", op: "locate", item, fromReview: true });
          }}
        >
          {item.loose ? "回到章节" : "定位原文"}
          <ArrowUpRight />
        </button>
        {!item.loose && (
          <button
            className="finishTask"
            onClick={() => {
              rememberTask();
              send({
                type: "annotation",
                op: "save",
                item,
                kind: item.kind!,
                memo: item.memo,
                done: !done,
              });
            }}
          >
            {done ? "重新打开" : "标为已处理"}
          </button>
        )}
      </div>
    </div>
  );
}
function ReviewPanel({
  data,
  items,
  chapterId,
  rough,
}: {
  data: ReviewView;
  items: NoteItem[];
  chapterId?: string;
  rough?: boolean;
}) {
  const { desk, volumes } = data;
  const round = desk.rounds.find((r) => r.id === desk.active);
  const chapters = data.chapters.filter(inReviewScope(round?.scope));
  const members = new Set(chapters.map((c) => c.id));
  const storage = round ? `lw.review:${data.bookId}:${round.id}` : "";
  const [prior] = useState(() => {
    try {
      const value =
        storage && JSON.parse(localStorage.getItem(storage) ?? "null");
      if (value && typeof value === "object")
        return value as Record<string, unknown>;
    } catch {}
    return {} as Record<string, unknown>;
  });
  const [editing, edit] = useState<"create" | "rename">(),
    [overview, showOverview] = useState(false);
  const [volume, scope] = useState(
      volumes.find((v) => v.id === prior.volume)?.id ?? "",
    ),
    [progress, filter] = useState(
      ["全部章节", "有待办", "本轮未完成", "本轮已完成", "待复核"].find(
        (v) => v === prior.progress,
      ) ?? "全部章节",
    ),
    [selected, pick] = useState(
      chapters.find((c) => c.id === prior.selected)?.id ?? "",
    ),
    [query, search] = useState(
      typeof prior.query === "string" ? prior.query : "",
    );
  const [status, choose] = useState(
      ["未处理", "已处理", "待关联", "全部任务"].find(
        (v) => v === prior.status,
      ) ?? "未处理",
    ),
    [limit, more] = useState(80),
    [taskLimit, extend] = useState(40);
  const [last, remember] = useState({
    id: chapters.find((c) => c.id === prior.last)?.id ?? "",
    rough: prior.rough === true,
  });
  const container = useRef<HTMLDivElement>(null);
  const recheck = new Set(data.recheck),
    completed = new Set(round?.done);
  const total = chapters.filter((c) => completed.has(c.id)).length;
  const tasks = items.filter(
    (t) => isReviewTask(t) && members.has(t.chapterId),
  );
  useLayoutEffect(() => {
    if (!storage) return;
    try {
      localStorage.setItem(
        storage,
        JSON.stringify({
          selected,
          volume,
          progress,
          status,
          query,
          last: last.id,
          rough: last.rough,
        }),
      );
    } catch {}
  }, [storage, selected, volume, progress, status, query, last]);
  function visit(id: string, isRough = !!rough) {
    if (!members.has(id)) return;
    remember({ id, rough: isRough });
    pick(id);
  }
  function go(id: string, isRough = !!rough) {
    visit(id, isRough);
    request({ op: "go", chapter: id, rough: isRough });
  }
  const counts = new Map<string, number>();
  for (const task of tasks)
    if (!task.done)
      counts.set(task.chapterId, (counts.get(task.chapterId) ?? 0) + 1);
  const term = query.trim().toLowerCase();
  const match = new Set(
    tasks
      .filter(
        (t) =>
          term && [t.text, t.memo].some((s) => s.toLowerCase().includes(term)),
      )
      .map((t) => t.chapterId),
  );
  const rows = chapters.filter(
    (c) =>
      (!volume || volume === c.volume) &&
      (!term || c.title.toLowerCase().includes(term) || match.has(c.id)) &&
      (progress === "全部章节" ||
        (progress === "有待办"
          ? counts.has(c.id)
          : progress === "待复核"
            ? recheck.has(c.id)
            : progress === "本轮已完成"
              ? completed.has(c.id)
              : !completed.has(c.id))),
  );
  const ids = new Set(rows.map((c) => c.id));
  const chosen = rows.find((c) => c.id === selected);
  const target = chosen ?? chapters.find((c) => c.id === chapterId);
  const resume = members.has(last.id) ? last.id : "";
  const upcoming = nextReviewChapter(
    rows.map((c) => c.id),
    chosen?.id ?? resume,
    completed,
    recheck,
  );
  const offset = chosen ? rows.indexOf(chosen) : -1;
  useLayoutEffect(() => {
    if (offset >= 0)
      container.current
        ?.querySelector('[data-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [selected, offset]);
  const scoped = tasks.filter(
    (t) =>
      (chosen ? t.chapterId === chosen.id : ids.has(t.chapterId)) &&
      (!term ||
        [t.title, t.text, t.memo].some((s) => s.toLowerCase().includes(term))),
  );
  const list = scoped.filter(
    (t) =>
      status === "全部任务" ||
      (status === "待关联" ? t.loose : !!t.done === (status === "已处理")),
  );
  const outstanding = scoped.filter((t) => !t.done).length;
  function reset() {
    pick("");
    more(80);
    extend(40);
  }
  return (
    <div className="roundDesk">
      {editing && (
        <RoundEditor
          data={data}
          rename={editing === "rename" ? round : undefined}
          close={() => edit(undefined)}
        />
      )}
      {overview && round?.snapshot && (
        <OverviewDialog
          data={data}
          round={round}
          rough={!!rough}
          close={() => showOverview(false)}
          visit={visit}
        />
      )}
      <div className="roundTools">
        {round && (
          <>
            <select
              aria-label="修订轮次"
              value={round.id}
              onChange={(e) => {
                request({ op: "select", id: e.target.value });
              }}
            >
              {desk.rounds.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button title="重命名轮次" onClick={() => edit("rename")}>
              <PenLine />
            </button>
            <button
              title="删除轮次"
              onClick={() => {
                if (
                  confirm(
                    `删除「${round.name}」的章节进度？原文、批注与星标快照都会保留。`,
                  )
                ) {
                  request({ op: "delete", id: round.id });
                  filter("全部章节");
                  reset();
                }
              }}
            >
              <Trash2 />
            </button>
          </>
        )}
        <button className="addReviewRound" onClick={() => edit("create")}>
          <Plus />
          新建轮次
        </button>
        <div className="roundLinks">
          {round?.snapshot && (
            <button
              className="reviewOverview"
              onClick={() => showOverview(true)}
            >
              变更总览
            </button>
          )}
          <button
            className="reviewSnapshot"
            disabled={!round}
            title="将整本书保存为星标版本"
            onClick={() => {
              if (
                round &&
                (!round.snapshot ||
                  confirm(
                    "本轮已有快照。将新快照设为对比基准？原快照仍保留在版本历史中。",
                  ))
              )
                request({ op: "snapshot", id: round.id });
            }}
          >
            <Camera />
            存快照
          </button>
          <button onClick={() => request({ op: "versions" })}>
            <History />
            版本历史
          </button>
          <button
            className="openConsistency"
            onClick={() => request({ op: "consistency" })}
          >
            一致性检查
          </button>
          <button onClick={() => request({ op: "replace" })}>
            <Replace />
            查找替换
          </button>
        </div>
      </div>
      <div className="roundSummary">
        {round ? (
          <>
            <b>
              本轮完成 {total} / {chapters.length} 章
            </b>
            <progress value={total} max={chapters.length || 1} />
            <span>{Math.round((total * 100) / (chapters.length || 1))}%</span>
          </>
        ) : (
          <span>新建轮次后可以逐章勾选进度，定稿状态保持不变。</span>
        )}
        {round?.scope && (
          <small>
            {round.scope.kind === "volume"
              ? (volumes.find(
                  (v) =>
                    v.id ===
                    (round.scope?.kind === "volume" ? round.scope.volume : ""),
                )?.title ?? "原卷已移除")
              : round.scope.kind === "range"
                ? "指定区间"
                : "手选章节"}
          </small>
        )}
        <small>
          {round?.scope ? "本轮" : "全书"}待办{" "}
          {tasks.filter((t) => !t.done).length} 项
        </small>
      </div>
      {round && (
        <div className="rdNav">
          <button
            className="resumeReview"
            disabled={!resume}
            title={
              chapters.find((c) => c.id === resume)?.title ??
              "选择章节后会记住位置"
            }
            onClick={() => go(resume, last.rough)}
          >
            继续修订
          </button>
          <button
            className="nextReview"
            disabled={!upcoming}
            title="按筛选后的目录顺序，包含待复核章节"
            onClick={() => upcoming && go(upcoming)}
          >
            下一待修章节
          </button>
          {!!recheck.size && (
            <button
              className="rdPending"
              onClick={() => {
                scope("");
                search("");
                filter("待复核");
                reset();
              }}
            >
              {recheck.size} 章待复核
            </button>
          )}
          {chosen &&
            completed.has(chosen.id) &&
            (recheck.has(chosen.id) ||
              !Object.hasOwn(round.checked ?? {}, chosen.id)) && (
              <button
                className="confirmReview"
                onClick={() =>
                  request({ op: "confirm", id: round.id, chapter: chosen.id })
                }
              >
                {recheck.has(chosen.id) ? "确认复核" : "建立复核基准"}
              </button>
            )}
        </div>
      )}
      {(data.error || data.message) && (
        <small className="roundFeedback" role="status">
          {data.error || data.message}
        </small>
      )}
      <div className="roundColumns">
        <div className="reviewChapters">
          <input
            type="search"
            placeholder="搜索章名、任务或原文"
            aria-label="检索修订任务"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
          <div className="roundFilter">
            <select
              aria-label="修订分卷"
              value={volume}
              onChange={(e) => {
                scope(e.target.value);
                reset();
              }}
            >
              <option value="">全书</option>
              {volumes.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
            <select
              aria-label="修订进度筛选"
              value={progress}
              onChange={(e) => {
                filter(e.target.value);
                reset();
              }}
            >
              <option>全部章节</option>
              <option>有待办</option>
              {round && (
                <>
                  <option>本轮未完成</option>
                  <option>本轮已完成</option>
                  <option>待复核</option>
                </>
              )}
            </select>
          </div>
          <div className="roundList" ref={container}>
            <button
              className="allReviewChapters"
              aria-pressed={!chosen}
              onClick={() => pick("")}
            >
              全部筛选结果 · {rows.length} 章
            </button>
            {rows
              .slice(0, limit)
              .concat(chosen && offset >= limit ? [chosen] : [])
              .map((c) => (
                <div
                  key={c.id}
                  className="roundChapter"
                  data-selected={chosen?.id === c.id}
                >
                  {round && (
                    <input
                      type="checkbox"
                      aria-label={`本轮完成「${c.title}」`}
                      checked={completed.has(c.id)}
                      onChange={(e) => {
                        remember({ id: c.id, rough: !!rough });
                        request({
                          op: "mark",
                          id: round.id,
                          chapter: c.id,
                          done: e.target.checked,
                        });
                      }}
                    />
                  )}
                  <button
                    title={c.title}
                    onClick={() => {
                      visit(c.id);
                      extend(40);
                    }}
                  >
                    {c.sealed && <LockKeyhole />}
                    <span>{c.title || "未命名章节"}</span>
                    {recheck.has(c.id) && <em className="rdFlag">待复核</em>}
                    {counts.has(c.id) && <b>{counts.get(c.id)}</b>}
                  </button>
                </div>
              ))}
            {rows.length > limit && (
              <button onClick={() => more(limit + 80)}>再显示 80 章</button>
            )}
          </div>
        </div>
        <div className="reviewItems">
          <div className="reviewTarget">
            <b>{chosen ? chosen.title : "修订任务"}</b>
            <select
              aria-label="修订任务状态"
              value={status}
              onChange={(e) => {
                choose(e.target.value);
                extend(40);
              }}
            >
              <option>未处理</option>
              <option>已处理</option>
              <option>待关联</option>
              <option>全部任务</option>
            </select>
          </div>
          <div className="reviewTarget">
            <small>
              {outstanding} 项待办 · 共 {scoped.length} 项
            </small>
            {chosen && (
              <button className="goReviewChapter" onClick={() => go(chosen.id)}>
                打开章节
                <ArrowUpRight />
              </button>
            )}
            {round?.snapshot && target && (
              <button
                className="compareReview"
                title={`与本轮快照对比「${target.title}」的${rough ? "粗稿" : "正文"}`}
                onClick={() =>
                  request({ op: "compare", id: round.id, chapter: target.id })
                }
              >
                <GitCompare />
                {chosen ? "对比快照" : "对比当前章"}
              </button>
            )}
          </div>
          <div className="roundList" key={`${chosen?.id}/${status}/${volume}`}>
            {list.slice(0, taskLimit).map((item, i) => (
              <TaskCard
                key={`${item.chapterId}:${item.uid}:${i}`}
                item={item}
                rememberTask={() =>
                  remember({ id: item.chapterId, rough: item.rough })
                }
                visit={visit}
              />
            ))}
            {list.length > taskLimit && (
              <button onClick={() => extend(taskLimit + 40)}>
                再显示 40 项
              </button>
            )}
            {!list.length && (
              <p className="reviewEmpty">
                {tasks.length
                  ? "当前范围内没有符合条件的任务。"
                  : "在正文或粗稿中选中文字，右键添加「待修改」或「待核对」批注。"}
              </p>
            )}
          </div>
          <small>任务与全书批注同步，各轮共用。勾选章节只记录本轮进度。</small>
        </div>
      </div>
    </div>
  );
}
export function NotesWindow({ view }: { view: ToolView }) {
  const [review, show] = useState(false);
  return (
    <ToolFrame
      view={view}
      actions={
        <div className="switches notesViews">
          <button aria-pressed={!review} onClick={() => show(false)}>
            批注与书签
          </button>
          <button
            className="openReviewDesk"
            aria-pressed={review}
            onClick={() => show(true)}
          >
            修订工作台
          </button>
        </div>
      }
    >
      <div hidden={review} className="notesPage">
        <Notes {...view} />
      </div>
      {view.review && (
        <div hidden={!review} className="notesPage">
          <ReviewPanel
            key={JSON.stringify([view.review.bookId, view.review.desk.active])}
            data={view.review}
            items={view.annotations ?? []}
            chapterId={view.chapterId}
            rough={view.rough}
          />
        </div>
      )}
    </ToolFrame>
  );
}
