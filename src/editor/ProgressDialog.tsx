import { nextTitle } from "./directory";
import type { ChapterRequest } from "./ChapterPlanDialog";
const actions = {
  stage: "调整进度",
  insert: "插入新章",
  merge: "合并相邻章节",
  move: "移动与排序",
  number: "重新编号",
  export: "导出所选章节",
  delete: "批量删除",
};
import { useLayoutEffect, useRef, useState } from "react";
import { LockKeyhole, X } from "lucide-react";
import {
  chapterStage,
  progressBatch,
  stages,
  type StageChoice,
} from "./chapterProgress";
import type { Book } from "../library/shelf";
import type { Checkpoint } from "../revision/revisions";
import "./progress.css";
export function ProgressDialog({
  book,
  initial,
  organize,
  output,
  checkpoint,
  change,
  close,
}: {
  book: Book;
  initial: string;
  organize: (request: ChapterRequest) => void;
  output: (ids: string[]) => void;
  checkpoint: Checkpoint;
  change: () => void;
  close: () => void;
}) {
  const [task, setTask] = useState<keyof typeof actions>("stage");
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, pick] = useState(new Set([initial])),
    [query, search] = useState(""),
    [volume, scope] = useState(""),
    [stage, filter] = useState("");
  const [target, choose] = useState<StageChoice>(
      book.chapters.find((c) => c.id === initial)?.sealed
        ? "解除保护"
        : "已定稿",
    ),
    [seal, toggle] = useState(true),
    [error, tell] = useState("");
  const names = new Map(book.volumes?.map((v) => [v.id, v.title]));
  const rows = book.chapters.filter(
    (c) =>
      (!volume || c.volume === volume) &&
      (!stage || (stage === "保护中" ? c.sealed : chapterStage(c) === stage)) &&
      c.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const total = book.chapters.filter(
    (c) => chapterStage(c) === "已定稿",
  ).length;
  const all = !!rows.length && rows.every((c) => selected.has(c.id!));
  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current
      ?.querySelector("input:checked")
      ?.scrollIntoView({ block: "nearest" });
  }, []);
  function prepare() {
    const ids = book.chapters
      .filter((c) => selected.has(c.id!))
      .map((c) => c.id!);
    const first = book.chapters.find((c) => c.id === ids[0]);
    if (!first) return tell("请先勾选章节。");
    const index = book.chapters.indexOf(first);
    if (task === "export") {
      output(ids);
      return;
    }
    if (task === "insert" && ids.length !== 1)
      return tell("插入新章时请选择一个参照章节。");
    if (task === "merge" && ids.length === 1)
      return tell("请勾选至少两章相邻的章节。");
    tell("");
    switch (task) {
      case "insert":
        return organize({
          ids,
          command: {
            type: "insert",
            title: nextTitle(first, index + 2),
            before: false,
          },
        });
      case "merge":
        return organize({
          ids,
          command: { type: "merge", title: first.title || "合并章节" },
        });
      case "move":
        return organize({
          ids,
          command: {
            type: "move",
            volume: first.volume!,
            anchor: "",
            before: false,
          },
        });
      case "number":
        return organize({
          ids,
          command: {
            type: "number",
            start: 1,
            perVolume: false,
            chinese: false,
            skip: true,
          },
        });
      case "delete":
        return organize({ ids, command: { type: "delete" } });
    }
  }
  function apply() {
    try {
      const batch = progressBatch(book, [...selected], target, seal);
      if (
        target === "解除保护" &&
        !confirm(`解除所选章节的定稿保护？已定稿状态会保留。`)
      )
        return;
      if (!checkpoint("progress")) throw Error("备份失败，未修改状态。");
      if (!window.desk.save(book.id, JSON.stringify(batch.next)))
        throw Error("保存失败，未修改状态。");
      batch.commit();
      change();
      close();
    } catch (e) {
      tell(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <dialog className="progressDialog" ref={dialog} onCancel={close}>
      <div className="phaseBar">
        <b>章节管理</b>
        <small>
          已定稿 {total} / {book.chapters.length} 章
        </small>
        <button title="关闭进度" onClick={close}>
          <X />
        </button>
      </div>
      <div className="phaseBar phaseFilters">
        <select
          aria-label="进度分卷"
          value={volume}
          onChange={(e) => {
            scope(e.target.value);
            pick(new Set());
          }}
        >
          <option value="">全书</option>
          {book.volumes?.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </select>
        <select
          aria-label="筛选进度"
          value={stage}
          onChange={(e) => {
            filter(e.target.value);
            pick(new Set());
          }}
        >
          <option value="">全部状态</option>
          {[...stages, "保护中"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          type="search"
          aria-label="搜索章节"
          placeholder="搜索章名"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            pick(new Set());
          }}
        />
      </div>
      <label className="phaseAll">
        <input
          type="checkbox"
          checked={all}
          disabled={!rows.length}
          onChange={() =>
            pick(all ? new Set() : new Set(rows.map((c) => c.id!)))
          }
        />
        选中当前结果 · {rows.length} 章
        <span className="phaseCount">已选 {selected.size} 章</span>
      </label>
      <div className="phaseList">
        {rows.map((c) => (
          <label key={c.id}>
            <input
              type="checkbox"
              checked={selected.has(c.id!)}
              onChange={(e) => {
                const next = new Set(selected);
                if (e.target.checked) next.add(c.id!);
                else next.delete(c.id!);
                pick(next);
              }}
            />
            <span>{c.title || "未命名章节"}</span>
            <small>{names.get(c.volume ?? "")}</small>
            <em>
              {c.sealed && <LockKeyhole />}
              {chapterStage(c)}
            </em>
          </label>
        ))}
        {!rows.length && <p>没有匹配的章节</p>}
      </div>
      <div className="phaseBar">
        <select
          className="phaseTask"
          aria-label="章节操作"
          value={task}
          onChange={(e) => {
            setTask(e.target.value as keyof typeof actions);
            tell("");
          }}
        >
          {Object.entries(actions).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        {task === "stage" ? (
          <>
            <select
              aria-label="设置章节状态"
              value={target}
              onChange={(e) => {
                choose(e.target.value as StageChoice);
                tell("");
              }}
            >
              {[...stages, "解除保护"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {target === "已定稿" && (
              <label>
                <input
                  type="checkbox"
                  checked={seal}
                  onChange={(e) => toggle(e.target.checked)}
                />
                同步启用定稿保护
              </label>
            )}
            <button
              className="phaseApply"
              disabled={!selected.size}
              onClick={apply}
            >
              应用到 {selected.size} 章
            </button>
          </>
        ) : (
          <button
            className="phaseApply planOpen"
            disabled={!selected.size}
            onClick={prepare}
          >
            {task === "export" ? "导出设置" : "查看预览"}
          </button>
        )}
      </div>
      <small className={error ? "phaseError" : ""}>
        {error ||
          {
            stage: "保护后章名、正文和粗稿只读。仍可管理批注与书签。",
            merge: "勾选连续章节。正文、粗稿和细纲分别合并，保留首章编号。",
            insert: "勾选一章，可在它之前或之后插入空章。",
            move: "按当前目录顺序移动到指定卷或章节旁。",
            number: "只处理勾选的章节。勾选全部结果可为全书或整卷编号。",
            export: "可跨卷勾选不相邻的章节，支持五种阅读格式。",
            delete: "批量删除前会备份，可从回收站恢复。",
          }[task]}
      </small>
    </dialog>
  );
}
