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
  const chapters = plan.batch?.filter((c) =>
    rows.some((r) => r.chapterId === c.id),
  );
  const [filter, setFilter] = useState("");
  const visible = rows
    .map((r, index) => ({ r, index }))
    .filter(({ r }) => !filter || r.chapterId === filter);
  const chapterTitles = chapters
    ?.filter((c) =>
      rows.some((r) => r.chapterId === c.id && r.choice === "接受"),
    )
    .map((c) => c.title);
  const label = `${chapters ? `跨章改稿 · ${chapters.length} 章 · ` : `「${plan.title}」`}${plan.rough ? "粗稿" : "正文"}`;
  const selected = acceptedIndexes(rows);
  const accepted = selected.length;
  const pending = rows.filter((r) => r.choice === "待定").length;
  const disabled = !!view.busy || !!view.writingIssue;
  const perPage = 3;
  const start = page * perPage;
  return (
    <section
      className="writingReview"
      aria-label={chapters ? "跨章改稿方案" : "本章改稿方案"}
    >
      <div className="writingLine">
        <strong>{label}</strong>
        <small>
          {rows.length} 处 · 已选 {accepted} 处
        </small>
      </div>
      {chapters && (
        <div className="writingLine batchFilter">
          <select
            aria-label="按章审核"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="">
              全部章节 · {accepted}/{rows.length}
            </option>
            {chapters.map((c) => {
              const group = rows.filter((r) => r.chapterId === c.id);
              return (
                <option key={c.id} value={c.id}>
                  {c.title} · {group.filter((r) => r.choice === "接受").length}/
                  {group.length}
                </option>
              );
            })}
          </select>
          {filter &&
            (["接受", "拒绝", "待定"] as const).map((choice) => (
              <button
                disabled={disabled}
                key={choice}
                onClick={() =>
                  dispatch({ op: "batchChoice", id, chapter: filter, choice })
                }
              >
                {choice === "待定" ? "重置本章" : `${choice}本章`}
              </button>
            ))}
        </div>
      )}
      {view.writingPreviewError && (
        <div className="talkWarn">{view.writingPreviewError}</div>
      )}
      {visible.slice(start, start + perPage).map(({ r, index }) => {
        return (
          <div className="writingChange" key={index} data-choice={r.choice}>
            <div className="writingLine">
              <b>
                {chapters &&
                  `${chapters.find((c) => c.id === r.chapterId)?.title} · `}
                建议 {index + 1} · 第 {r.number} 段
              </b>
              <small>{r.after ? r.reason : "删除原文"}</small>
            </div>
            <div className="workPatch">
              <div>
                {view.batchContext?.[index].left}
                {differences(r.before, r.after).map((d, k) =>
                  d.kind === "same" ? (
                    d.text
                  ) : d.kind === "add" ? (
                    <ins key={k}>{d.text}</ins>
                  ) : (
                    <del key={k}>{d.text}</del>
                  ),
                )}
                {view.batchContext?.[index].right}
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
      {visible.length > perPage && (
        <div className="writingLine">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            上一页
          </button>
          <small>
            {page + 1} / {Math.ceil(visible.length / perPage)}
          </small>
          <button
            disabled={start + perPage >= visible.length}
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
          {chapters
            ? "接受全部待定项"
            : rows.some((r) => r.choice === "拒绝")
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
                chapterTitles
                  ? `将 ${accepted} 处已接受的修改写入 ${chapterTitles.length} 章的${plan.rough ? "粗稿" : "正文"}？\n${chapterTitles.join("、")}\n其余建议会丢弃。写入前会备份，可撤销最近一批。`
                  : `将已接受的 ${accepted} 处修改写入${label}？其余建议将丢弃。写入前会备份，受影响的批注将转至待确认。`,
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
