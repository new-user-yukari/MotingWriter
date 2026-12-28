import { useState } from "react";
import { acceptedIndexes } from "./writing";
import { differences } from "../creation/coedit";
import type { Action, ChatView } from "./chatModel";
import "./writing.css";

export function WritingReview({
  view,
  dispatch,
  preview,
  focusInput,
}: {
  view: ChatView;
  dispatch: (a: Action) => void;
  preview: () => void;
  focusInput: () => void;
}) {
  const [page, setPage] = useState(0);
  const plan = view.writing!;
  const { id, rows, focus } = plan;
  const label = `「${plan.title}」${plan.rough ? "粗稿" : "正文"}`;
  const selected = acceptedIndexes(rows);
  const accepted = selected.length;
  const pending = rows.filter((r) => r.choice === "待定").length;
  const disabled = !!view.busy || !!view.writingIssue;
  const perPage = 3;
  const start = page * perPage;
  return (
    <section className="writingReview" aria-label="本章改稿方案">
      <div className="writingLine">
        <strong>{label}</strong>
        <small>
          {rows.length} 处 · 已选 {accepted} 处
        </small>
      </div>
      {view.writingPreviewError && (
        <div className="talkWarn">{view.writingPreviewError}</div>
      )}
      {rows.slice(start, start + perPage).map((r, offset) => {
        const index = start + offset;
        return (
          <div className="writingChange" key={index} data-choice={r.choice}>
            <div className="writingLine">
              <b>
                建议 {index + 1} · 第 {r.number} 段
              </b>
              <small>{r.after ? r.reason : "删除原文"}</small>
            </div>
            <div className="workPatch">
              <div>
                {differences(r.before, r.after).map((d, k) =>
                  d.kind === "same" ? (
                    d.text
                  ) : d.kind === "add" ? (
                    <ins key={k}>{d.text}</ins>
                  ) : (
                    <del key={k}>{d.text}</del>
                  ),
                )}
              </div>
            </div>
            <div className="writingLine">
              {(["接受", "拒绝"] as const).map((choice) => (
                <button
                  key={choice}
                  disabled={disabled}
                  aria-pressed={r.choice === choice}
                  onClick={() =>
                    dispatch({
                      op: "writingChoice",
                      id,
                      index,
                      choice: r.choice === choice ? "待定" : choice,
                    })
                  }
                >
                  {r.choice === choice ? "已" : ""}
                  {choice}
                </button>
              ))}
              <button
                className="writingFocus"
                disabled={disabled}
                aria-pressed={focus === index}
                onClick={() => {
                  dispatch({
                    op: "writingFocus",
                    id,
                    index: focus === index ? null : index,
                  });
                  focusInput();
                }}
              >
                {focus === index ? "取消指定" : "只改这处"}
              </button>
            </div>
          </div>
        );
      })}
      {rows.length > perPage && (
        <div className="writingLine">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            上一页
          </button>
          <small>
            {page + 1} / {Math.ceil(rows.length / perPage)}
          </small>
          <button
            disabled={start + perPage >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
        </div>
      )}
      <div className="writingLine writingActions">
        <button
          disabled={disabled || !pending}
          onClick={() => dispatch({ op: "writingAll", id })}
        >
          {rows.some((r) => r.choice === "拒绝")
            ? "接受剩余待定项"
            : "全部接受"}
        </button>
        <button
          disabled={disabled || view.writingPreview === undefined}
          onClick={preview}
        >
          通读已选
        </button>
        <button
          disabled={!!view.busy}
          onClick={() => {
            if (confirm(`放弃${label}的整份改稿方案？原稿会保留。`))
              dispatch({ op: "writingDiscard", id });
          }}
        >
          放弃方案
        </button>
        <button
          className="talkGreen writingApply"
          disabled={disabled || !accepted || view.writingPreview === undefined}
          onClick={() => {
            if (
              confirm(
                `将已接受的 ${accepted} 处修改写入${label}？其余建议将丢弃。写入前会备份，受影响的批注将转至待确认。`,
              )
            )
              dispatch({ op: "writingApply", id, selected });
          }}
        >
          写入已选{accepted ? ` · ${accepted}` : ""}
        </button>
      </div>
    </section>
  );
}
