import { ModelLink } from "../ai/models/TaskModel";
import { useState } from "react";
import {
  checks,
  decisions,
  runStatus,
  type Check,
  type Run,
} from "../story/plotAudit";
import { ChapterSelect, send } from "../story/PlotForms";
import type { PlotView } from "../story/plot";
export function RunHistory({
  v,
  source,
  track = false,
}: {
  v: PlotView;
  source: Run["source"];
  track?: boolean;
}) {
  const runs = v.data.runs?.filter((r) => r.source === source) ?? [];
  if (!runs.length) return null;
  return (
    <details className="plotHistory">
      <summary>
        {source === "审查" ? "审查" : source + "提取"}历史 · {runs.length} 章
      </summary>
      {runs.map((r) => {
        const c = v.chapters.find((x) => x.id === r.chapter);
        return (
          <div className="pBetween" key={r.chapter}>
            <b>{c?.title ?? "章节已删除"}</b>
            <small>
              {new Date(r.at).toLocaleString("zh-CN")} · {r.kinds.join("、")}{" "}
              {r.count} 条
            </small>
            <span>
              {c
                ? runStatus(r, c, undefined, track || !!r.context)
                : "来源缺失"}
            </span>
            {!!r.previous?.length && (
              <details>
                <summary>此前 {r.previous.length} 次</summary>
                {r.previous.map((x, i) => (
                  <p key={i}>
                    {new Date(x.at).toLocaleString("zh-CN")} · {x.count} 条
                  </p>
                ))}
              </details>
            )}
          </div>
        );
      })}
    </details>
  );
}
export function ReviewPanel({ v }: { v: PlotView }) {
  const [start, from] = useState(v.current),
    [end, to] = useState(v.current),
    [kinds, choose] = useState<Check[]>([...checks]),
    [only, changed] = useState(true),
    [all, expand] = useState(false);
  const a = v.chapters.findIndex((c) => c.id === start),
    b = v.chapters.findIndex((c) => c.id === end);
  const runs = v.data.runs?.filter((r) => r.source === "审查") ?? [];
  const tasks =
    a < 0 || b < a
      ? []
      : v.chapters.slice(a, b + 1).filter(
          (c) =>
            c.size &&
            (!only ||
              runStatus(
                runs.find((r) => r.chapter === c.id),
                c,
                kinds,
              ) !== "已完成"),
        );
  const issues = runs.flatMap((r) => {
    const c = v.chapters.find((x) => x.id === r.chapter);
    const stale = !c || runStatus(r, c) !== "已完成";
    return r.issues
      .filter((i) => all || i.state === "待核对")
      .map((i) => ({ i, c, stale }));
  });
  return (
    <>
      <div className="scanSettings">
        <div className="pBetween">
          <h3>AI 连续性审查</h3>
          <small>
            <ModelLink task="summary" model={v.model} disabled={!!v.busy} />
          </small>
        </div>
        <div className="pPair">
          <label>
            从
            <ChapterSelect
              v={v}
              label="审查起始章节"
              value={start}
              onChange={from}
            />
          </label>
          <label>
            到
            <ChapterSelect
              v={v}
              label="审查结束章节"
              value={end}
              onChange={to}
            />
          </label>
        </div>
        <div className="pWrap auditKinds">
          {checks.map((k) => (
            <button
              aria-pressed={kinds.includes(k)}
              key={k}
              onClick={() =>
                choose(
                  kinds.includes(k)
                    ? kinds.filter((x) => x !== k)
                    : [...kinds, k],
                )
              }
            >
              {k}
            </button>
          ))}
        </div>
        <p className="pIntro">
          每章发送正文、前文节选及已登记的剧情事实。人物、认知或世界观检查还会带入已启用的非手动设定。请核对资料中的剧透。
        </p>
        <div className="pBetween">
          <label className="pCheck">
            <input
              type="checkbox"
              checked={only}
              onChange={(e) => changed(e.target.checked)}
            />
            仅未查、已变动或缺少检查项的章节
          </label>
          {v.busy ? (
            <button onClick={() => send({ type: "plot", op: "stop" })}>
              停止任务
            </button>
          ) : (
            <button
              className="primary runAudit"
              disabled={!tasks.length || !kinds.length || !v.model}
              onClick={() => {
                if (
                  confirm(
                    `审查 ${tasks.length} 章，向摘要模型请求 ${tasks.length} 次，可能产生费用。将更新这些章节的审查记录，继续吗？`,
                  )
                )
                  send({ type: "plot", op: "audit", kinds, start, end, only });
              }}
            >
              开始审查 · {tasks.length} 次
            </button>
          )}
        </div>
      </div>
      <RunHistory v={v} source="审查" />
      <div className="pBetween">
        <h3>全书疑点 · {issues.length}</h3>
        <button aria-pressed={all} onClick={() => expand(!all)}>
          {all ? "只看待核对" : "显示已处理"}
        </button>
      </div>
      {issues.map(({ i, c, stale }) => {
        const go = (side: "quote" | "before" | "note") =>
          send({ type: "plot", op: "evidence", id: i.id, side });
        return (
          <div className="auditCard" key={i.id}>
            <div className="pBetween">
              <b>
                {c?.title ?? "已删除章节"} · {i.kind}
                {stale ? " · 资料已变动，请复查" : ""}
              </b>
              <select
                aria-label="疑点处理"
                value={i.state}
                disabled={stale}
                onChange={(e) =>
                  send({
                    type: "plot",
                    op: "decision",
                    id: i.id,
                    state: e.target.value as typeof i.state,
                  })
                }
              >
                {decisions.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <p>{i.problem}</p>
            <button
              disabled={stale || i.prior === "profiles"}
              onClick={() => go("before")}
            >
              {i.prior === "profiles"
                ? "人物或设定"
                : v.chapters.find((x) => x.id === i.prior)?.title}
              　「{i.before}」
            </button>
            <button
              className="auditTarget"
              disabled={stale}
              onClick={() => go("quote")}
            >
              本章　「{i.quote}」
            </button>
            <p>建议　{i.advice}</p>
            <button
              className="auditNote"
              disabled={stale}
              onClick={() => go("note")}
            >
              转为批注草稿
            </button>
          </div>
        );
      })}
      {!issues.length && (
        <p className="pIntro">暂无待核对的疑点。审查只覆盖提供给模型的资料。</p>
      )}
    </>
  );
}
