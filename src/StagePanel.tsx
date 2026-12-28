import { useRef } from "react";
import {
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Check,
  ChevronRight,
} from "lucide-react";
import { emptyEvent, type PlotLine, type PlotView, type Seed } from "./plot";
import { stageProgress, type Stage, type StageNode } from "./stages";
import "./stages.css";
function reorder<T>(items: T[], i: number, d: number) {
  const next = items.slice();
  [next[i], next[i + d]] = [next[i + d], next[i]];
  return next;
}
function Order({
  index,
  length,
  move,
  remove,
}: {
  index: number;
  length: number;
  move: (d: number) => void;
  remove: () => void;
}) {
  return (
    <div className="stageOrder">
      <button title="上移" disabled={!index} onClick={() => move(-1)}>
        <ArrowUp />
      </button>
      <button
        title="下移"
        disabled={index === length - 1}
        onClick={() => move(1)}
      >
        <ArrowDown />
      </button>
      <button title="移除计划" onClick={remove}>
        <Trash2 />
      </button>
    </div>
  );
}
export function StageEditor({
  v,
  line,
  change,
}: {
  v: PlotView;
  line: PlotLine;
  change: (s: Stage[]) => void;
}) {
  const stages = line.stages ?? [];
  const initial = useRef(new Set(stages.map((s) => s.id)));
  const linked = new Set(stages.flatMap((s) => s.nodes.map((n) => n.event)));
  const events = v.data.events.filter((e) => e.lines.includes(line.id));
  const chapter = new Map(v.chapters.map((c) => [c.id, c.title]));
  return (
    <div className="stageEditor">
      <div className="pBetween">
        <b>阶段与计划</b>
        <button
          className="newStage"
          onClick={() =>
            change([
              ...stages,
              { id: crypto.randomUUID(), title: "", goal: "", nodes: [] },
            ])
          }
        >
          <Plus />
          添加阶段
        </button>
      </div>
      <small>
        按顺序规划这条线。正文事件计入进度，移除计划会保留实际事件。
      </small>
      {stages.map((s, i) => {
        const patch = (part: Partial<Stage>) =>
          change(stages.map((x) => (x === s ? { ...x, ...part } : x)));
        const nodes = (list: StageNode[]) => patch({ nodes: list });
        return (
          <details
            className="editStage"
            key={s.id}
            open={!initial.current.has(s.id)}
          >
            <summary>
              第 {i + 1} 阶段　{s.title || "未命名"} · {s.nodes.length} 个节点
            </summary>
            <div className="stageRow">
              <input
                aria-label="阶段名称"
                maxLength={60}
                placeholder="阶段名称，如 追查身世"
                value={s.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
              <Order
                index={i}
                length={stages.length}
                move={(d) => change(reorder(stages, i, d))}
                remove={() => {
                  if (
                    !s.nodes.length ||
                    confirm("删除这一阶段和计划节点？实际事件仍然保留。")
                  )
                    change(stages.filter((x) => x !== s));
                }}
              />
            </div>
            <input
              aria-label="阶段目标"
              placeholder="本阶段要达成什么？（选填）"
              value={s.goal}
              onChange={(e) => patch({ goal: e.target.value })}
            />
            {s.nodes.map((n, j) => {
              const edit = (part: Partial<StageNode>) =>
                nodes(s.nodes.map((x) => (x === n ? { ...x, ...part } : x)));
              return (
                <div className="stageNodeEdit" key={n.id}>
                  <div className="stageRow">
                    <input
                      aria-label="计划节点"
                      value={n.title}
                      placeholder="计划发生什么？"
                      onChange={(e) => edit({ title: e.target.value })}
                    />
                    <Order
                      index={j}
                      length={s.nodes.length}
                      move={(d) => nodes(reorder(s.nodes, j, d))}
                      remove={() => nodes(s.nodes.filter((x) => x !== n))}
                    />
                  </div>
                  <div className="pPair">
                    <label>
                      计划章节
                      <select
                        aria-label="计划章节"
                        value={n.chapter}
                        onChange={(e) => edit({ chapter: e.target.value })}
                      >
                        <option value="">暂不指定</option>
                        {n.chapter && !chapter.has(n.chapter) && (
                          <option value={n.chapter} disabled>
                            章节已移除
                          </option>
                        )}
                        {v.chapters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.volume} · {c.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      实际事件
                      <select
                        aria-label="实际事件"
                        value={n.event}
                        onChange={(e) => edit({ event: e.target.value })}
                      >
                        <option value="">尚未发生</option>
                        {events
                          .filter(
                            (e) =>
                              e.id === n.event ||
                              (!e.dropped && !linked.has(e.id)),
                          )
                          .map((e) => (
                            <option key={e.id} value={e.id}>
                              {chapter.get(e.chapter) ?? "章节已移除"} ·{" "}
                              {e.rough ? "粗稿 · " : ""}
                              {e.title}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                </div>
              );
            })}
            <button
              className="newStageNode"
              onClick={() =>
                nodes([
                  ...s.nodes,
                  {
                    id: crypto.randomUUID(),
                    title: "",
                    chapter: "",
                    event: "",
                  },
                ])
              }
            >
              <Plus />
              添加计划节点
            </button>
          </details>
        );
      })}
    </div>
  );
}
export function StagePanel({
  v,
  line,
  edit,
  manage,
}: {
  v: PlotView;
  line: PlotLine;
  edit: (s: Seed) => void;
  manage: () => void;
}) {
  const { stages, done, total, current, recorded } = stageProgress(
    line,
    v.data.events,
    v.chapters,
  );
  const chapters = new Map(v.chapters.map((c) => [c.id, c.title]));
  const events = new Map(v.data.events.map((e) => [e.id, e]));
  return (
    <>
      <div className="stagePanel">
        <div className="pBetween">
          <b>阶段计划 {total ? ` · ${done} / ${total}` : ""}</b>
          <button className="manageStages" onClick={manage}>
            {stages.length ? "调整计划" : "添加阶段"}
          </button>
        </div>
        {total > 0 && (
          <progress value={done} max={total} aria-label="剧情线进度" />
        )}
        {!stages.length && (
          <small>按阶段安排未来情节，也可关联这条线的已有事件。</small>
        )}
        {stages.map(({ stage: s, done: n, total: m, complete }, i) => (
          <details key={s.id} open={s.id === current || stages.length === 1}>
            <summary>
              <span>
                {complete
                  ? "已完成"
                  : !line.done && current === s.id
                    ? "当前阶段"
                    : n
                      ? "进行中"
                      : "待写"}
              </span>
              {i + 1}. {s.title}　{n}/{m}
            </summary>
            {s.goal && <p>{s.goal}</p>}
            {s.nodes.map((node) => {
              const actual = events.get(node.event),
                ok = recorded.has(node.event),
                planned = node.chapter
                  ? (chapters.get(node.chapter) ?? "章节已移除")
                  : "待定";
              return (
                <button
                  className="stageNode"
                  key={node.id}
                  onClick={() => {
                    if (actual) return edit({ event: actual });
                    edit({
                      event: {
                        ...emptyEvent(
                          chapters.has(node.chapter) ? node.chapter : v.current,
                        ),
                        title: node.title,
                        lines: [line.id],
                      },
                      planLink: { line: line.id, node: node.id },
                    });
                  }}
                >
                  <div>
                    {ok && <Check />}
                    {node.title}
                    <small>
                      计划 · {planned}
                      {actual
                        ? `　${actual.rough ? "粗稿 · 待写入正文" : ok ? "实际" : "待核对"} · ${chapters.get(actual.chapter) ?? "章节已移除"} · ${actual.title}`
                        : ""}
                    </small>
                  </div>
                  <span>
                    {actual ? "查看事件" : "记录事件"}
                    <ChevronRight />
                  </span>
                </button>
              );
            })}
          </details>
        ))}
        {!!v.outlines.length && (
          <details className="stageOutlines">
            <summary>对照大纲 · 写作台当前章</summary>
            {v.outlines.map((x) => (
              <div key={x.name}>
                <b>{x.name}</b>
                <p>{x.text}</p>
              </div>
            ))}
          </details>
        )}
      </div>
      <h3>已记录事件</h3>
    </>
  );
}
