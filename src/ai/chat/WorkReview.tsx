import { HelpTip } from "../../tutorial/HelpTip";
import { hitRate } from "../models/usage";
import { differences } from "../creation/coedit";
import { initialScope, scopeNames, type WorkTrace } from "./workSession";
import { useState } from "react";
import type { Action, ChatView } from "./chatModel";
import type { WorkMode } from "./workAgent";
import "./work.css";

type Props = { view: ChatView; dispatch: (a: Action) => void };
export function WorkBar({
  view,
  dispatch,
  history,
  review,
  scope,
}: Props & { history: () => void; review: () => void; scope: () => void }) {
  const options = view.work;
  if (!options) return null;
  const writing = options.mode === "对话写作";
  const special = options.mode === "作品管理" || options.mode === "作品查询";
  return (
    <>
      <div className="workBar">
        <div className="workMode">
          <select
            aria-label="对话模式"
            disabled={!!view.busy}
            value={options.mode}
            onChange={(e) =>
              dispatch({
                op: "workOptions",
                settings: { ...options, mode: e.target.value as WorkMode },
              })
            }
          >
            <option value="普通对话">普通对话 · 聊剧情</option>
            <option value="作品查询">作品查询 · 查出处</option>
            <option value="作品管理">作品管理 · 改资料</option>
            {!view.demo && <option value="对话写作">对话写作 · 写稿改稿</option>}
          </select>
          <HelpTip topic="chatModes" />
        </div>
        {writing && (
          <>
            <select
              aria-label="改稿对象"
              value={view.rough ? "粗稿" : "正文"}
              disabled={!!view.busy}
              onChange={(e) =>
                dispatch({
                  op: "writingTarget",
                  chapter: view.chapterId,
                  rough: e.target.value === "粗稿",
                })
              }
            >
              <option>正文</option>
              <option>粗稿</option>
            </select>
            <select
              aria-label="写作任务"
              disabled={!!view.busy || !!view.writing || !!view.composition}
              value={view.writingTask}
              onChange={(e) =>
                dispatch({
                  op: "writingTask",
                  task: e.target.value as import("./composition").WritingTask,
                  chapter: view.chapterId,
                  rough: view.rough,
                })
              }
            >
              <option disabled={!view.blank}>起稿</option>
              <option disabled={view.blank}>改稿</option>
              <option disabled={view.blank}>续写</option>
              <option>新章</option>
              <option>跨章改稿</option>
            </select>
            <small className="writingChapter" title={view.chapter}>
              {view.writingTask === "跨章改稿"
                ? `已选 ${view.batchIds?.length ?? 0} 章`
                : view.chapter}
            </small>
            {view.batchLog &&
              !view.batchLog.undone &&
              !view.writing &&
              !view.composition && (
                <button
                  className="batchUndo"
                  disabled={!!view.busy}
                  onClick={() => {
                    const log = view.batchLog!;
                    if (
                      confirm(
                        `撤销最近一批跨章改稿？将恢复以下 ${log.items.length} 章的${log.rough ? "粗稿" : "正文"}，其他稿件保留。\n${log.items.map((i) => i.title).join("、")}\n若有冲突，整批取消。`,
                      )
                    )
                      dispatch({ op: "batchUndo", id: log.id });
                  }}
                >
                  撤销上批
                </button>
              )}
            {view.writing && view.writing.focus !== null && (
              <button
                disabled={!!view.busy}
                onClick={() =>
                  dispatch({
                    op: "writingFocus",
                    id: view.writing!.id,
                    index: null,
                  })
                }
              >
                只改第 {view.writing.focus + 1} 处 ×
              </button>
            )}
          </>
        )}
        {!writing && (view.writing || view.composition) && (
          <button
            disabled={!!view.busy}
            onClick={() =>
              dispatch({
                op: "workOptions",
                settings: { ...options, mode: "对话写作" },
              })
            }
          >
            {view.composition
              ? "查看候选稿"
              : `待审改稿 ${view.writing?.rows.length}`}
          </button>
        )}
        {special && (
          <select
            aria-label="检索轮数"
            disabled={!!view.busy}
            value={options.rounds}
            onChange={(e) =>
              dispatch({
                op: "workOptions",
                settings: { ...options, rounds: +e.target.value },
              })
            }
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                最多查 {n} 轮
              </option>
            ))}
          </select>
        )}
        {special && (
          <button className="workScope" onClick={scope} disabled={!!view.busy}>
            范围 {options.scope?.length ?? initialScope.length}/
            {scopeNames.length}
          </button>
        )}
        {!writing &&
          (view.pending ? (
            <button
              className="talkGreen workReview"
              disabled={!!view.busy}
              onClick={review}
            >
              审核 {view.pending.rows.length} 项
            </button>
          ) : (
            (options.mode === "作品管理" || !!view.workLog?.length) && (
              <button className="workHistory" onClick={history}>
                管理记录
              </button>
            )
          ))}
      </div>
      {special && (
        <small className="workTip">
          {options.mode === "作品查询"
            ? "只读，可点编号核对原文"
            : "审核后更新资料，不改正文或粗稿"}
          {" · "}最多 {options.rounds + 1} 次请求（不含备用重试）
        </small>
      )}
    </>
  );
}
export function ScopePicker({
  view,
  dispatch,
  close,
}: Props & { close: () => void }) {
  const [scope, change] = useState(view.work?.scope ?? initialScope);
  return (
    <section className="scopePicker">
      <p>
        选择作品查询和作品管理可以读取的资料。设置按本书保存，也限制首轮固定资料和指定引用。
      </p>
      <div>
        {scopeNames.map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={scope.includes(k)}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? [...scope, k]
                    : scope.filter((s) => s !== k),
                )
              }
            />
            {k}
          </label>
        ))}
      </div>
      <small>
        批注需要同时允许对应稿件。记忆只查已确认事实。隐藏的伏笔真相、回收计划和阶段计划不参与检索。
      </small>
      <small>
        目录、当前问题、历史对话和手动粘贴的内容可能含有未选资料。需要隔离历史时，请新建对话。
      </small>
      <div className="talkRow">
        <button onClick={() => change(initialScope)}>恢复默认</button>
        <button
          className="talkGreen saveScope"
          onClick={() => {
            dispatch({ op: "workScope", scope });
            close();
          }}
        >
          保存本书范围
        </button>
      </div>
    </section>
  );
}
export function WorkSteps({
  trace,
  summary,
}: {
  trace: WorkTrace;
  summary: string;
}) {
  return (
    <details
      className="workSteps"
      onToggle={(event) => {
        const el = event.currentTarget;
        if (el.open) el.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary>{summary} · 执行记录</summary>
      <small>
        允许检索　{trace.scope.join("、") || "无"}
        <br />
        首轮资料　{trace.first} 项
      </small>
      {trace.rounds.map((step, i) => (
        <div key={i}>
          <b>
            第 {i + 1} 次 · {step.model}
          </b>
          {step.hits.map((h) => (
            <div key={h.term}>
              「{h.term}」匹配 {h.count} 项
            </div>
          ))}
          {!!step.hits.length && <div>追加 {step.sent} 份摘录</div>}
          <small>
            {[
              step.usage.input !== undefined && `输入 ${step.usage.input}`,
              step.usage.output !== undefined && `输出 ${step.usage.output}`,
              step.usage.total !== undefined &&
                `合计 ${step.usage.total} Token`,
              step.usage.cached !== undefined &&
                step.usage.input &&
                `缓存命中 ${hitRate(step.usage.cached, step.usage.input)}`,
            ]
              .filter(Boolean)
              .join(" · ") || "Token 用量未返回"}
          </small>
        </div>
      ))}
      {trace.filtered.map((message, i) => (
        <div key={i} className="talkWarn">
          {message}
        </div>
      ))}
    </details>
  );
}
export function WorkReview({ view, dispatch }: Props) {
  const { rows, id, draft, stale, calls } = view.pending!;
  const [locked, lock] = useState(() => new Set(draft?.locked ?? []));
  const available = rows.filter((r) => !stale.includes(r.index));
  const [included, setIncluded] = useState(
    () => new Set(draft?.included ?? rows.map((r) => r.index)),
  );
  const [values, setValues] = useState(
    () =>
      new Map<number, string>(
        draft?.values ?? rows.map((r) => [r.index, r.after]),
      ),
  );
  const selected = available
    .filter((r) => included.has(r.index))
    .map((r) => ({ index: r.index, text: values.get(r.index)! }));
  function remember(next: Set<number>, edits = values, protectedRows = locked) {
    lock(protectedRows);
    setIncluded(next);
    setValues(edits);
    dispatch({
      op: "workDraft",
      id,
      draft: {
        included: [...next],
        values: [...edits],
        locked: [...protectedRows],
      },
    });
  }
  function toggle(index: number, checked: boolean) {
    const next = new Set(included);
    if (checked) {
      next.add(index);
      for (const row of [...rows].reverse())
        if (next.has(row.index)) row.requires.forEach((n) => next.add(n));
    } else {
      next.delete(index);
      for (const row of rows)
        if (row.requires.some((n) => !next.has(n))) next.delete(row.index);
    }
    remember(next);
  }
  return (
    <section className="workReviewBody">
      <div className="talkRow">
        <b>
          已选 {selected.length} / {rows.length} 项
        </b>
        <button
          onClick={() =>
            remember(
              selected.length === available.length
                ? new Set()
                : new Set(rows.map((r) => r.index)),
            )
          }
        >
          {selected.length === available.length ? "全不选" : "全选"}
        </button>
      </div>
      <small>
        {view.error?.includes("保存失败") ? "保存失败" : "已在本书保存"} · 共{" "}
        {calls} 次请求。手改后自动锁定。关闭审核框，在作品管理里按编号继续调整。
        {stale.length > 0 && (
          <span className="talkWarn">
            {stale.length} 项资料已变化或依赖失效，本次不会写入。请重新核对。
          </span>
        )}
      </small>
      {rows.map((row) => (
        <article
          className="workRow"
          key={row.index}
          data-stale={stale.includes(row.index)}
        >
          <div className="talkRow">
            <label>
              <input
                type="checkbox"
                disabled={stale.includes(row.index)}
                checked={!stale.includes(row.index) && included.has(row.index)}
                onChange={(e) => toggle(row.index, e.target.checked)}
              />
              <strong>
                {row.index + 1}. {row.label}
              </strong>
            </label>
            {stale.includes(row.index) ? (
              <small className="talkWarn">已变化</small>
            ) : (
              <button
                className="rowLock"
                aria-pressed={locked.has(row.index)}
                onClick={() => {
                  const next = new Set(locked);
                  if (next.has(row.index)) next.delete(row.index);
                  else next.add(row.index);
                  remember(included, values, next);
                }}
              >
                {locked.has(row.index) ? "已锁定" : "锁定"}
              </button>
            )}
          </div>
          {row.reason && <small>{row.reason}</small>}
          {!!row.requires.length && (
            <small>
              依赖　
              {row.requires
                .map((i) => rows.find((r) => r.index === i)?.label)
                .join("、")}
            </small>
          )}
          {row.context ? (
            <div className="workPatch">
              <small>局部修改</small>
              <div>
                {row.context.left}
                {differences(row.before, values.get(row.index)!).map((d, i) =>
                  d.kind === "same" ? (
                    d.text
                  ) : d.kind === "remove" ? (
                    <del key={i}>{d.text}</del>
                  ) : (
                    <ins key={i}>{d.text}</ins>
                  ),
                )}
                {row.context.right}
              </div>
            </div>
          ) : (
            row.before && (
              <>
                <small>修改前</small>
                <div className="workBefore">{row.before}</div>
              </>
            )
          )}
          <small>
            {row.context
              ? "仅替换所选片段"
              : row.before
                ? "修改后"
                : "新增内容"}
          </small>
          {row.fixed ? (
            <div>{row.after}</div>
          ) : (
            <textarea
              aria-label={row.label}
              disabled={!included.has(row.index) || stale.includes(row.index)}
              maxLength={30000}
              rows={Math.min(9, Math.max(2, Math.ceil(row.after.length / 35)))}
              value={values.get(row.index)}
              onChange={(e) =>
                remember(
                  included,
                  new Map(values).set(row.index, e.target.value),
                  new Set(locked).add(row.index),
                )
              }
            />
          )}
        </article>
      ))}
      <div className="workFooter">
        {view.error && (
          <div role="alert" className="talkWarn">
            {view.error}
          </div>
        )}
        <div className="talkRow">
          <button
            className="workDiscard"
            onClick={() => {
              if (confirm("放弃整批方案？书稿保持原样。"))
                dispatch({ op: "workDiscard", id });
            }}
          >
            全部拒绝
          </button>
          <button
            className="talkGreen workApply"
            disabled={
              !selected.length ||
              selected.some((i) => !i.text.trim()) ||
              !!view.busy
            }
            onClick={() => dispatch({ op: "workApply", id, selected })}
          >
            备份并应用 {selected.length} 项
          </button>
        </div>
      </div>
    </section>
  );
}
export function WorkHistory({ view, dispatch }: Props) {
  return (
    <section className="workReviewBody">
      <small>
        本书保留最近 30
        批记录。最近一批可借助版本备份撤销，涉及的资料须保持未改动。
      </small>
      {view.error && <div className="talkWarn">{view.error}</div>}
      {!view.workLog?.length && <p>还没有已应用的方案。</p>}
      {view.workLog?.map((log, i) => (
        <article className="workRow" key={log.id}>
          <strong>
            {new Date(log.at).toLocaleString()} · {log.items.length} 项
            {log.undone ? " · 已撤销" : ""}
          </strong>
          <small>
            {log.calls} 次请求 ·{" "}
            {log.usage.total === undefined
              ? "用量未完整返回"
              : `${log.usage.total.toLocaleString()} tokens`}
          </small>
          {log.items.map((l, k) => (
            <div key={k}>{l}</div>
          ))}
          {!i && !log.undone && (
            <button
              className="workUndo"
              disabled={!!view.busy}
              onClick={() => {
                if (
                  confirm(
                    "备份当前书稿并撤销这批资料修改？后续正文和粗稿会保留。",
                  )
                )
                  dispatch({ op: "workUndo", id: log.id });
              }}
            >
              整批撤销
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
