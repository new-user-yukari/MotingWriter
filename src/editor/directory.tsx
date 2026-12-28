import { chapterStage, stages, protectedMessage } from "./chapterProgress";
import {
  LockKeyhole,
  Check,
  Circle,
  CircleCheck,
  PenLine,
  RotateCw,
} from "lucide-react";
import { chapterChanges, startWriting } from "./writingStats";
import { chapterWords } from "./counts";
import { useLayoutEffect, useRef, useState, type DragEvent } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  FolderPlus,
  GripVertical,
  RotateCcw,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import type { Book, Chapter } from "../library/shelf";
export type Volume = { id: string; title: string };
export const defaults = {
  font: "宋体",
  size: 19,
  line: 2,
  gap: 0.85,
  indent: 2,
  spacing: 0,
};
export function prepare(book: Book) {
  if (!book.volumes?.length)
    book.volumes = [{ id: crypto.randomUUID(), title: "第1卷" }];
  const known = new Set(book.volumes.map((v) => v.id));
  for (const c of book.chapters) {
    c.id ??= crypto.randomUUID();
    if (!c.volume || !known.has(c.volume)) c.volume = book.volumes[0].id;
  }
  book.style ??= { ...defaults };
}
export function nextTitle(last: Chapter | undefined, fallback: number) {
  const m = last?.title.match(/^\s*(第\s*)(\d+)(?:[.．]\d+)?(\s*章)/);
  if (m)
    return m[1] + String(Number(m[2]) + 1).padStart(m[2].length, "0") + m[3];
  const chinese = last?.title.match(
    /^\s*第\s*([一二三四五六七八九十百千万零两]+)\s*章/,
  );
  if (chinese) {
    let n = 0,
      d = 0;
    for (const c of chinese[1]) {
      const unit: Record<string, number> = {
        十: 10,
        百: 100,
        千: 1000,
        万: 10000,
      };
      if (c === "万") {
        n = (n + d) * 10000;
        d = 0;
      } else if (unit[c]) {
        n += (d || 1) * unit[c];
        d = 0;
      } else d = c === "两" ? 2 : "零一二三四五六七八九".indexOf(c);
    }
    return `第${n + d + 1}章`;
  }
  return `第${fallback}章`;
}
// Build in one pass because chapter objects and their stage can change in place.
export function directoryGroups(
  volumes: Volume[],
  chapters: Chapter[],
  collapsed: string[],
  filter: string,
) {
  const folded = new Set(collapsed);
  const groups = volumes.map((v) => ({
    v,
    indices: [] as number[],
    locked: false,
    folded: folded.has(v.id),
    start: 0,
  }));
  const byId = new Map(groups.map((group) => [group.v.id, group]));
  for (const [i, c] of chapters.entries()) {
    const group = byId.get(c.volume!);
    if (!group) continue;
    if (c.sealed) group.locked = true;
    if (!group.folded && (!filter || filter === chapterStage(c)))
      group.indices.push(i);
  }
  let size = 0;
  for (const group of groups) {
    group.start = size;
    size += 1 + group.indices.length;
  }
  return { groups, byId, size };
}
const rowHeight = 40;
export function Directory({
  rough,
  checkpoint,
  book,
  blank,
  go,
  progress,
  change,
}: {
  rough: boolean;
  checkpoint: import("../revision/revisions").Checkpoint;
  book: Book;
  blank: (n: number) => Chapter;
  progress: (id: string) => void;
  go: (i: number, kind: import("./chapterSession").OpenKind) => void;
  change: () => void;
}) {
  const volumes = book.volumes!,
    current = book.chapters[book.index];
  const [filter, showStage] = useState("");
  const icons = {
    未写: Circle,
    写作中: PenLine,
    初稿完成: CircleCheck,
    修订中: RotateCw,
    已定稿: Check,
  };
  const [collapsed, fold] = useState<string[]>([]),
    [target, hover] = useState(""),
    [pending, confirm] = useState<Chapter | null>(null);
  const [deleting, requestDelete] = useState<Volume | null>(null);
  const nav = useRef<HTMLElement>(null);
  const { groups, byId, size } = directoryGroups(
    volumes,
    book.chapters,
    collapsed,
    filter,
  );
  const windowed = book.chapters.length + volumes.length > 180;
  const activeGroup = byId.get(current.volume!);
  const activeRow = activeGroup
    ? activeGroup.start + 1 + activeGroup.indices.indexOf(book.index)
    : 0;
  const [view, scroll] = useState(() => ({
    first: Math.max(0, activeRow - 10),
    count: 24,
  }));
  const top = Math.max(0, view.first - 12),
    bottom = view.first + view.count + 12;
  const focusedVolume =
    nav.current?.ownerDocument.activeElement?.getAttribute("data-volume");
  function syncWindow() {
    const n = nav.current;
    if (!n || !windowed) return;
    const first = Math.max(0, Math.floor(n.scrollTop / rowHeight)),
      count = Math.ceil(n.clientHeight / rowHeight) + 1;
    scroll((v) =>
      v.first === first && v.count === count ? v : { first, count },
    );
  }
  useLayoutEffect(() => {
    if (!windowed || !nav.current) return;
    const observer = new ResizeObserver(syncWindow);
    observer.observe(nav.current);
    return () => observer.disconnect();
  }, [windowed]);
  useLayoutEffect(() => {
    const n = nav.current;
    if (!windowed || !n) return;
    const y = activeRow * rowHeight;
    if (y < n.scrollTop || y + rowHeight > n.scrollTop + n.clientHeight)
      n.scrollTop = Math.max(0, y - (n.clientHeight - rowHeight) / 2);
    syncWindow();
  }, [
    current.id,
    current.volume,
    book.index,
    windowed,
    filter,
    activeGroup?.folded,
  ]);
  useLayoutEffect(() => {
    syncWindow();
  }, [size]);
  useLayoutEffect(() => {
    fold((ids) =>
      ids.includes(current.volume!)
        ? ids.filter((id) => id !== current.volume)
        : ids,
    );
    const frame = requestAnimationFrame(() =>
      document
        .querySelector("aside nav .current")
        ?.scrollIntoView({ block: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [current.id, current.volume]);
  const affected = deleting
    ? book.chapters.filter((c) => c.volume === deleting.id)
    : [];
  const pos = deleting ? volumes.indexOf(deleting) : -1;
  const adjacent = volumes[pos - 1] ?? volumes[pos + 1];
  function removeVolume(keep: boolean) {
    if (!deleting || pos < 0) return;
    if (affected.some((c) => c.sealed)) return alert(protectedMessage);
    if (
      !checkpoint("delete", {
        kind: keep ? "empty" : "volume",
        id: deleting.id,
        title: deleting.title,
      })
    ) {
      requestDelete(null);
      return;
    }
    volumes.splice(pos, 1);
    if (!volumes.length)
      volumes.push({ id: crypto.randomUUID(), title: "第1卷" });
    if (keep) for (const c of affected) c.volume = adjacent.id;
    const left = book.chapters.filter((c) => c.volume !== deleting.id);
    if (!left.length)
      left.push({
        ...blank(1),
        volume: volumes[0].id,
        id: crypto.randomUUID(),
      });
    update(
      left,
      left.includes(current)
        ? current
        : left[Math.min(book.index, left.length - 1)],
    );
    requestDelete(null);
  }
  const drag = useRef<Chapter | null>(null);
  function update(chapters: Chapter[], selected: Chapter) {
    const next = directoryGroups(volumes, chapters, [], "").groups.flatMap(
      (g) => g.indices.map((i) => chapters[i]),
    );
    chapterChanges(startWriting(book), book.chapters, next);
    book.chapters = next;
    fold((a) => a.filter((id) => id !== selected.volume));
    go(book.chapters.indexOf(selected), "structure");
  }
  function append(v: Volume) {
    const group = book.chapters.filter((c) => c.volume === v.id);
    const c = {
      ...blank(1),
      id: crypto.randomUUID(),
      volume: v.id,
      title: nextTitle(group.at(-1), group.length + 1),
    };
    update([...book.chapters, c], c);
  }
  function dropZone(v: Volume, anchor?: Chapter) {
    function side(e: DragEvent) {
      const rect = e.currentTarget.getBoundingClientRect();
      return anchor && e.clientY < rect.top + rect.height / 2
        ? "before"
        : "after";
    }
    const key = anchor?.id ?? v.id;
    return {
      "data-drop":
        target === key + "before"
          ? "before"
          : target === key + "after"
            ? "after"
            : undefined,
      onDragOver: (e: DragEvent) => {
        if (!drag.current) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        hover(key + side(e));
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        const c = drag.current;
        drag.current = null;
        hover("");
        if (!c || c === anchor || c.sealed) return;
        const all = book.chapters.filter((x) => x !== c);
        c.volume = v.id;
        all.splice(
          anchor
            ? all.indexOf(anchor) + Number(side(e) === "after")
            : all.length,
          0,
          c,
        );
        update(all, current);
        fold((a) => a.filter((id) => id !== v.id));
      },
    };
  }
  return (
    <>
      <header>
        <select
          className="stageFilter"
          title="按章节状态筛选"
          aria-label="目录状态筛选"
          value={filter}
          onChange={(e) => showStage(e.target.value)}
        >
          <option value="">分卷目录</option>
          {stages.map((stage) => (
            <option key={stage}>{stage}</option>
          ))}
        </select>
        <button
          className="phaseButton"
          title="章节管理 · 进度、插入、合并、移动、编号、导出和删除"
          onClick={() => progress(current.id!)}
        >
          管理
        </button>
        <button
          title="新建卷"
          onClick={() => {
            const v = {
              id: crypto.randomUUID(),
              title: `第${volumes.length + 1}卷`,
            };
            volumes.push(v);
            change();
          }}
        >
          <FolderPlus />
        </button>
      </header>
      <nav
        ref={nav}
        className={windowed ? "longDirectory" : undefined}
        onScroll={syncWindow}
      >
        {groups.map(({ v, start, indices, locked, folded }) => {
          const first = windowed ? Math.max(0, top - start - 1) : 0;
          const end = windowed
            ? Math.min(indices.length, bottom - start - 1)
            : indices.length;
          const pinned =
            drag.current?.volume === v.id
              ? indices.findIndex((i) => book.chapters[i] === drag.current)
              : -1;
          const visible = Array.from(
            { length: Math.max(0, end - first) },
            (_, i) => i + first,
          );
          if (pinned >= 0 && (pinned < first || pinned >= end))
            visible.push(pinned);
          const height = windowed
            ? (indices.length + 1) * rowHeight
            : undefined;
          if (
            windowed &&
            (start > bottom || start + indices.length < top) &&
            pinned < 0 &&
            focusedVolume !== v.id
          )
            return <div key={v.id} style={{ height }} />;
          return (
            <div key={v.id} style={{ height }}>
              <div className="vol" {...dropZone(v)}>
                <button
                  title="展开或收起"
                  onClick={() =>
                    fold((a) =>
                      a.includes(v.id)
                        ? a.filter((id) => id !== v.id)
                        : [...a, v.id],
                    )
                  }
                >
                  {folded ? <ChevronRight /> : <ChevronDown />}
                </button>
                <input
                  data-volume={v.id}
                  aria-label="卷名"
                  placeholder="未命名卷"
                  value={v.title}
                  onChange={(e) => {
                    v.title = e.target.value;
                    change();
                  }}
                />
                <button
                  className="removeVolume remove"
                  disabled={locked}
                  title="删除卷"
                  onClick={() => requestDelete(v)}
                >
                  <Trash2 />
                </button>
                <button title="新建章节" onClick={() => append(v)}>
                  <Plus />
                </button>
              </div>
              {visible.map((offset) => {
                const i = indices[offset],
                  c = book.chapters[i];
                return (
                  <div
                    key={c.id}
                    style={
                      windowed
                        ? { top: (offset + 1) * rowHeight, height: rowHeight }
                        : undefined
                    }
                    className={"row " + (c === current ? "current" : "")}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      progress(c.id!);
                    }}
                    draggable={!c.sealed}
                    onDragStart={(e) => {
                      drag.current = c;
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", c.title);
                    }}
                    onDragEnd={() => {
                      drag.current = null;
                      hover("");
                    }}
                    {...dropZone(v, c)}
                  >
                    <button
                      className="stageDot"
                      data-stage={chapterStage(c)}
                      title={
                        chapterStage(c) +
                        (c.sealed ? " · 定稿保护" : "") +
                        " · 调整进度"
                      }
                      onClick={() => progress(c.id!)}
                    >
                      {(() => {
                        const Icon = c.sealed
                          ? LockKeyhole
                          : (icons[chapterStage(c)] ?? Circle);
                        return <Icon />;
                      })()}
                    </button>
                    <button
                      title={c.title}
                      className="jump"
                      onClick={() => go(i, "preview")}
                      onDoubleClick={() => go(i, "pin")}
                      onAuxClick={(e) => {
                        if (e.button === 1) go(i, "keep");
                      }}
                    >
                      <span>{c.title || "未命名章节"}</span>
                      <small>{chapterWords(c, rough)}</small>
                    </button>
                    <button
                      disabled={!!c.sealed}
                      title={c.sealed ? protectedMessage : "删除章节"}
                      className="remove"
                      onClick={() => confirm(c)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>
      {deleting && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => requestDelete(null)}
          className="deleteBox volumeDialog"
        >
          <h3>删除《{deleting.title || "未命名卷"}》？</h3>
          <p>
            本卷共 {affected.length} 章，正文{" "}
            {affected.reduce((n, c) => n + chapterWords(c), 0)} 字， 粗稿{" "}
            {affected.reduce((n, c) => n + chapterWords(c, true), 0)} 字。
            {affected.length > 0
              ? "连同章节删除后，可从版本历史的回收站恢复本卷、两份稿件和批注。"
              : "删除空卷不会影响其他章节。"}
          </p>
          {affected.length === book.chapters.length && (
            <p>
              若删除全部章节，将自动创建空白章节。
              {!adjacent && "全书仅剩此卷，将同时新建第1卷。"}
            </p>
          )}
          {adjacent && affected.length > 0 && (
            <button
              className="outlined keep"
              onClick={() => removeVolume(true)}
            >
              仅删卷，章节移至《{adjacent.title || "未命名卷"}》
            </button>
          )}
          <div className="actions">
            <button
              autoFocus
              className="cancel"
              onClick={() => requestDelete(null)}
            >
              取消
            </button>
            <button className="destroy" onClick={() => removeVolume(false)}>
              {affected.length ? "连同章节删除" : "删除空卷"}
            </button>
          </div>
        </dialog>
      )}
      {pending && (
        <div className="shade">
          <div className="deleteBox">
            <h3>删除《{pending.title || "未命名章节"}》？</h3>
            <p>
              正文、粗稿和批注将一起移入回收站。
              {book.chapters.length === 1 ? "删除后将创建一个空白章节。" : ""}
            </p>
            <div className="actions">
              <button autoFocus onClick={() => confirm(null)}>
                取消
              </button>
              <button
                className="destroy"
                onClick={() => {
                  if (
                    pending.sealed ||
                    !book.chapters.includes(pending) ||
                    !checkpoint("delete", {
                      kind: "chapter",
                      id: pending.id!,
                      title: pending.title,
                    })
                  ) {
                    confirm(null);
                    return;
                  }
                  const remaining = book.chapters.filter((c) => c !== pending);
                  if (!remaining.length) appendEmpty();
                  else
                    update(
                      remaining,
                      pending === current
                        ? remaining[Math.min(book.index, remaining.length - 1)]
                        : current,
                    );
                  confirm(null);
                  function appendEmpty() {
                    const fresh = {
                      ...blank(1),
                      id: crypto.randomUUID(),
                      volume: pending!.volume,
                    };
                    update([fresh], fresh);
                  }
                }}
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export function FormatControls({
  book,
  change,
  settings,
  hint,
  typewriter,
}: {
  settings: () => void;
  hint: string;
  typewriter: boolean;
  book: Book;
  change: () => void;
}) {
  const values = book.style!;
  function select(
    key: keyof typeof defaults,
    label: string,
    choices: (string | number)[],
    unit = "",
  ) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={values[key]}
          onChange={(e) => {
            Object.assign(values, {
              [key]: key === "font" ? e.target.value : Number(e.target.value),
            });
            change();
          }}
        >
          {choices.map((n) => (
            <option key={n} value={n}>
              {n}
              {unit}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <button
        className="formatToggle"
        popoverTarget="formatPanel"
        title="本书排版"
        aria-label="本书排版"
      >
        <Type />
        <span>排版</span>
      </button>
      <div
        className="quickPanel formatPanel"
        id="formatPanel"
        popover="auto"
        role="group"
        aria-label="本书排版设置"
      >
        <div className="formatHead">
          <strong>本书排版</strong>
          <button
            title="恢复默认排版"
            onClick={() => {
              book.style = { ...defaults };
              change();
            }}
          >
            <RotateCcw />
            恢复默认
          </button>
        </div>
        <div className="formatGrid">
          {select("font", "字体", [
            "宋体",
            "微软雅黑",
            "楷体",
            "仿宋",
            "黑体",
            "等线",
            "Arial",
            "Georgia",
          ])}
          {select(
            "size",
            "字号",
            [12, 14, 16, 17, 18, 19, 20, 21, 22, 24, 26, 28, 30, 32, 36],
            "px",
          )}
          {select("line", "行距", [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3], "倍")}
          {select("gap", "段后", [0, 0.25, 0.5, 0.75, 0.85, 1, 1.5, 2], "em")}
          {select("indent", "首行", [0, 1, 2, 3, 4], "字")}
          {select("spacing", "字距", [0, 0.5, 1, 1.5, 2, 3], "px")}
        </div>
        <small>应用于本书正文和粗稿。界面字体可在编辑设置中调整。</small>
      </div>
      <button
        className="openEditorDesk"
        aria-label="编辑设置"
        title={`编辑设置 (${hint})${typewriter ? " · 打字机模式已开启" : ""}`}
        aria-pressed={typewriter}
        onMouseDown={(e) => e.preventDefault()}
        onClick={settings}
      >
        <SlidersHorizontal />
        <span>编辑设置</span>
      </button>
    </>
  );
}
