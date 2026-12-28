import { useState, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import type { Schema } from "@tiptap/pm/model";
import {
  planChapters,
  type ChapterCommand,
  type ChapterCommit,
} from "./chapterOps";
import type { Book } from "../library/shelf";
import "./chapterPlan.css";

export type ChapterRequest = { ids: string[]; command: ChapterCommand };
const titles = {
  number: "重新编号",
  move: "移动章节",
  split: "从光标拆分章节",
  merge: "合并相邻章节",
  insert: "插入新章",
  excerpt: "移动选段",
  delete: "删除章节",
};
export function ChapterPlanDialog({
  book,
  request,
  schema,
  commit,
  close,
}: {
  book: Book;
  request: ChapterRequest;
  schema: Schema;
  commit: ChapterCommit;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cmd, set] = useState(request.command),
    [error, tell] = useState("");
  const wanted = new Set(request.ids),
    selected = book.chapters.filter((c) => wanted.has(c.id!));
  const [original] = useState(() => selected.map((c) => ({ ...c })));
  const stale =
    original.length !== selected.length ||
    original.some(
      (c, i) =>
        c.id !== selected[i].id ||
        c.body !== selected[i].body ||
        c.rough?.body !== selected[i].rough?.body ||
        c.volume !== selected[i].volume ||
        c.title !== selected[i].title,
    );
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  function update(next: ChapterCommand) {
    set(next);
    tell("");
  }
  let plan,
    issue = "";
  try {
    if (stale) throw Error("预览期间书稿或目录已改变，请返回后重新选择。");
    plan = planChapters(book, request.ids, cmd, schema);
  } catch (e) {
    issue = e instanceof Error ? e.message : String(e);
  }
  const preview = plan;
  const volumeNames = new Map(book.volumes!.map((v) => [v.id, v.title]));
  return (
    <dialog
      ref={dialog}
      className="chapterPlan"
      aria-label={titles[cmd.type]}
      onCancel={close}
    >
      <div className="phaseBar">
        <b>{titles[cmd.type]}</b>
        <button title="关闭整理预览" onClick={close}>
          <X />
        </button>
      </div>
      <div className="planOrigin">
        {selected.length === 1
          ? `《${selected[0].title}》`
          : `已选 ${selected.length} 章 · ${selected[0]?.title} 至 ${selected.at(-1)?.title}`}
      </div>
      {cmd.type === "number" && (
        <>
          <div className="planOptions">
            <label>
              编号方式
              <select
                aria-label="编号方式"
                value={cmd.perVolume ? "volume" : "book"}
                onChange={(e) =>
                  update({ ...cmd, perVolume: e.target.value === "volume" })
                }
              >
                <option value="book">连续编号</option>
                <option value="volume">每卷重置</option>
              </select>
            </label>
            <label>
              格式
              <select
                aria-label="编号格式"
                value={cmd.chinese ? "zh" : "ar"}
                onChange={(e) =>
                  update({ ...cmd, chinese: e.target.value === "zh" })
                }
              >
                <option value="ar">第1章</option>
                <option value="zh">第一章</option>
              </select>
            </label>
            <label>
              起始编号
              <input
                aria-label="起始编号"
                type="number"
                min={1}
                max={99999}
                value={cmd.start || ""}
                onChange={(e) =>
                  update({ ...cmd, start: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <label className="planCheck">
            <input
              type="checkbox"
              checked={cmd.skip}
              onChange={(e) => update({ ...cmd, skip: e.target.checked })}
            />
            跳过序章、番外、后记等特殊章节
          </label>
        </>
      )}
      {cmd.type === "move" && (
        <>
          <label>
            移至分卷
            <select
              aria-label="移至分卷"
              value={cmd.volume}
              onChange={(e) =>
                update({ ...cmd, volume: e.target.value, anchor: "" })
              }
            >
              {book.volumes!.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          </label>
          <div className="planOptions">
            <label>
              参照位置
              <select
                aria-label="参照章节"
                value={cmd.anchor}
                onChange={(e) => update({ ...cmd, anchor: e.target.value })}
              >
                <option value="">整卷</option>
                {book.chapters
                  .filter((c) => c.volume === cmd.volume && !wanted.has(c.id!))
                  .map((c, i) => (
                    <option key={c.id} value={c.id}>
                      {i + 1} · {c.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              放置位置
              <select
                aria-label="放置位置"
                value={cmd.before ? "before" : "after"}
                onChange={(e) =>
                  update({ ...cmd, before: e.target.value === "before" })
                }
              >
                <option value="before">
                  {cmd.anchor ? "章节之前" : "卷首"}
                </option>
                <option value="after">
                  {cmd.anchor ? "章节之后" : "卷末"}
                </option>
              </select>
            </label>
          </div>
        </>
      )}
      {cmd.type === "insert" && (
        <label>
          插入位置
          <select
            aria-label="插入位置"
            value={cmd.before ? "before" : "after"}
            onChange={(e) =>
              update({ ...cmd, before: e.target.value === "before" })
            }
          >
            <option value="before">所选章之前</option>
            <option value="after">所选章之后</option>
          </select>
        </label>
      )}
      {"title" in cmd && (
        <label>
          {cmd.type === "merge" ? "合并后章名" : "新章章名"}
          <input
            aria-label="新章章名"
            autoFocus
            value={cmd.title}
            onChange={(e) => update({ ...cmd, title: e.target.value })}
          />
        </label>
      )}
      {cmd.type === "split" && (
        <div className="planOptions">
          <label>
            {cmd.rough ? "原章正文" : "原章粗稿"}
            <select
              aria-label="另一稿件"
              value={cmd.other ? "move" : "keep"}
              onChange={(e) =>
                update({ ...cmd, other: e.target.value === "move" })
              }
            >
              <option value="keep">完整留在原章</option>
              <option value="move">整份移至新章</option>
            </select>
          </label>
          <label>
            本章细纲
            <select
              aria-label="细纲处理"
              value={cmd.outline}
              onChange={(e) =>
                update({
                  ...cmd,
                  outline: e.target.value as typeof cmd.outline,
                })
              }
            >
              <option value="keep">留在原章</option>
              <option value="move">移至新章</option>
              <option value="copy">两章保留</option>
            </select>
          </label>
        </div>
      )}
      {cmd.type === "excerpt" && (
        <div className="planOptions">
          <label>
            目标章节
            <select
              aria-label="选段目标章节"
              value={cmd.destination}
              onChange={(e) => update({ ...cmd, destination: e.target.value })}
            >
              <option value="">选择目标章节</option>
              {book.chapters.map(
                (c, i) =>
                  !wanted.has(c.id!) && (
                    <option key={c.id} value={c.id} disabled={!!c.sealed}>
                      {i + 1} · {volumeNames.get(c.volume!)} · {c.title}
                      {c.sealed ? "（保护中）" : ""}
                    </option>
                  ),
              )}
            </select>
          </label>
          <label>
            插入位置
            <select
              aria-label="选段位置"
              value={cmd.front ? "front" : "end"}
              onChange={(e) =>
                update({ ...cmd, front: e.target.value === "front" })
              }
            >
              <option value="end">章末</option>
              <option value="front">章首</option>
            </select>
          </label>
        </div>
      )}
      {"follow" in cmd && (
        <label className="planCheck">
          <input
            type="checkbox"
            checked={cmd.follow}
            onChange={(e) => update({ ...cmd, follow: e.target.checked })}
          />
          原句能在目标章唯一定位时，随文字移动人物和剧情记录
        </label>
      )}
      {preview && (
        <div className="planPreview">
          <strong>{preview.summary}</strong>
          <div className="planRows">
            {preview.rows.map((r, i) => (
              <div key={i}>{r}</div>
            ))}
          </div>
        </div>
      )}
      {issue || error ? (
        <div role="alert" className="phaseError">
          {error || issue}
        </div>
      ) : preview?.warning ? (
        <small>{preview.warning}</small>
      ) : null}
      <div className="planFooter">
        <small>应用前自动备份</small>
        <button onClick={close}>返回</button>
        <button
          className="phaseApply commitPlan"
          data-danger={cmd.type === "delete"}
          disabled={!preview}
          onClick={() => {
            try {
              if (preview) {
                const current = planChapters(book, request.ids, cmd, schema);
                if (
                  current.summary !== preview.summary ||
                  current.rows.length !== preview.rows.length ||
                  current.rows.some((line, i) => line !== preview.rows[i])
                )
                  throw Error("预览期间书稿已改变，请重新核对。");
                commit(current);
              }
            } catch (e) {
              tell(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          {cmd.type === "delete" ? "确认移入回收站" : "确认应用"}
        </button>
      </div>
    </dialog>
  );
}
