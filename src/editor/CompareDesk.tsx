import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { Editor } from "@tiptap/core";
import {
  ArrowLeftRight,
  GripVertical,
  Lock,
  LockOpen,
  RefreshCw,
  Undo2,
  Redo2,
  X,
} from "lucide-react";
import { count, chapterWords } from "./counts";
import { reasons } from "../revision/revisions";
import {
  comparisonChapter,
  historicalChapter,
  preferredPin,
  sources,
  splitRatio,
  type CompareSource,
} from "./compare";
import type { Book, Chapter } from "../library/shelf";
import type { Answer } from "../ai/creation/drafts";
import "./compare.css";
const api = window.desk;
function Empty({ children }: { children: ReactNode }) {
  return <div className="compareEmpty">{children}</div>;
}
function SheetText({ text, title }: { text: string; title: string }) {
  return (
    <div className="compareScroll comparePage" tabIndex={0}>
      <h3>{title}</h3>
      <div className="compareText">{text || "暂无内容"}</div>
    </div>
  );
}
function HistoryPane({ book, rough }: { book: Book; rough: boolean }) {
  const [key, pick] = useState(""),
    [tick, refresh] = useState(0);
  const chapter = book.chapters[book.index];
  const versions = useMemo(
    () => api.versions(book.id),
    [book.id, tick, chapter.id],
  );
  const selected = versions?.find((x) => x.key === key) ?? versions?.[0];
  const old = useMemo(
    () =>
      selected
        ? historicalChapter(api.version(book.id, selected.key), chapter.id!)
        : undefined,
    [book.id, selected?.key, chapter.id, tick],
  );
  const text = rough ? old?.rough?.text : old?.text;
  return (
    <>
      <div className="compareSub">
        <select
          aria-label="对照历史版本"
          value={selected?.key ?? ""}
          onChange={(e) => pick(e.target.value)}
        >
          {versions?.map((v) => (
            <option value={v.key} key={v.key}>
              {v.label ? `★ ${v.label} · ` : ""}
              {new Date(v.at).toLocaleString("zh-CN")} · {reasons[v.reason]}
            </option>
          ))}
        </select>
        <button title="刷新版本" onClick={() => refresh((n) => n + 1)}>
          <RefreshCw />
        </button>
        <small>只读</small>
      </div>
      {!versions ? (
        <Empty>无法读取版本目录</Empty>
      ) : !selected ? (
        <Empty>本书还没有备份。可在版本历史中手动备份。</Empty>
      ) : !old ? (
        <Empty>该版本缺少此章或无法读取，请选择其他版本。</Empty>
      ) : (
        <SheetText
          key={selected.key + chapter.id + rough}
          title={`${old.title} · 旧${rough ? "粗稿" : "正文"}`}
          text={text ?? ""}
        />
      )}
    </>
  );
}
export function DraftPane({
  versions,
  active,
  busy,
  blocked,
  stale,
}: {
  versions: Answer[];
  active?: string;
  busy: boolean;
  blocked: boolean;
  stale: (a: Answer) => boolean;
}) {
  const [key, pick] = useState("");
  const current =
    versions.find((v) => v.token === key) ??
    versions.find((v) => v.token === active) ??
    versions.at(-1);
  if (blocked) return <Empty>本章草稿读取失败，原文件已保留。</Empty>;
  if (!current)
    return (
      <Empty>
        {busy
          ? "草稿生成中…"
          : "本章还没有未采纳的 AI 草稿。可在 AI 助手的创作页生成。"}
      </Empty>
    );
  return (
    <>
      <div className="compareSub">
        <select
          aria-label="对照草稿版本"
          value={current.token}
          onChange={(e) => pick(e.target.value)}
        >
          {versions.map((v, i) => (
            <option key={v.token} value={v.token}>
              第 {i + 1} 版 · {v.plan.data.任务} · {count(v.text)} 字
            </option>
          ))}
        </select>
        <small>{stale(current) ? "已过期 · " : ""}只读</small>
      </div>
      <SheetText
        key={current.token}
        title={
          current.plan.append
            ? "续写部分"
            : current.plan.toRough
              ? "粗稿候选"
              : "正文候选"
        }
        text={current.text}
      />
    </>
  );
}
type MakeEditor = (
  chapter: Chapter,
  rough: boolean,
) => { ed: Editor; top: number; release: (top: number) => void };
function OtherChapter({
  chapter,
  create,
  rough,
}: {
  chapter: Chapter;
  create: MakeEditor;
  rough: boolean;
}) {
  const [write, unlock] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    editor = useRef<Editor | null>(null);
  useLayoutEffect(() => {
    const { ed, release, top } = create(chapter, rough);
    editor.current = ed;
    ed.setEditable(false, false);
    const pane = host.current!.parentElement!;
    host.current!.replaceChildren(ed.view.dom);
    pane.scrollTop = top;
    return () => {
      release(pane.scrollTop);
      editor.current = null;
    };
  }, [chapter, rough]);
  useLayoutEffect(() => {
    const ed = editor.current!;
    ed.setEditable(write && !chapter.sealed, false);
    if (chapter.sealed) unlock(false);
    else if (write) ed.commands.focus();
  }, [write, chapter, rough, chapter.sealed]);
  return (
    <>
      <div className="compareSub peerTools">
        <b title={chapter.title}>{chapter.title}</b>
        <small>{chapterWords(chapter, rough)} 字</small>
        {write && (
          <>
            <button
              title="撤销对照栏修改"
              onClick={() => editor.current?.chain().focus().undo().run()}
            >
              <Undo2 />
            </button>
            <button
              title="重做对照栏修改"
              onClick={() => editor.current?.chain().focus().redo().run()}
            >
              <Redo2 />
            </button>
          </>
        )}
        <button
          className="peerLock"
          disabled={!!chapter.sealed}
          aria-pressed={write}
          title={write ? "锁定为只读" : "允许编辑此章，修改将自动保存"}
          onClick={() => unlock(!write)}
        >
          {write ? <LockOpen /> : <Lock />}
          {chapter.sealed ? "定稿保护" : write ? "编辑中" : "只读"}
        </button>
      </div>
      <div className="compareScroll comparePage">
        <div ref={host} />
      </div>
    </>
  );
}
function OutlinePane({ book, change }: { book: Book; change: () => void }) {
  const c = book.chapters[book.index],
    key = "outline-" + c.id,
    value = book.tools?.[key] ?? "";
  return (
    <>
      <div className="compareSub">
        <b>{c.title}</b>
        <small>{count(value)} 字 · 与目录同步</small>
      </div>
      <textarea
        aria-label="对照本章细纲"
        className="compareOutline"
        key={key}
        value={value}
        placeholder="写下本章的场景、冲突与转折…"
        onChange={(e) => {
          (book.tools ??= {})[key] = e.target.value;
          change();
        }}
      />
    </>
  );
}
export function CompareDesk({
  book,
  source,
  compareTarget,
  select,
  rough,
  roughMount,
  create,
  change,
  draftHost,
  children,
  activate,
  context,
  mark,
}: {
  book: Book;
  source: CompareSource | null;
  compareTarget?: { id: string; rough: boolean };
  select: (source: CompareSource | null) => void;
  rough: boolean;
  roughMount: RefObject<HTMLDivElement | null>;
  create: MakeEditor;
  change: () => void;
  draftHost: (node: HTMLDivElement | null) => void;
  children: ReactNode;
  activate: (isRough: boolean) => void;
  context: (e: React.MouseEvent) => void;
  mark: (e: React.MouseEvent) => void;
}) {
  const [pin, choose] = useState(() => preferredPin(book)),
    [secondary, mode] = useState(false),
    [flipped, flip] = useState(false);
  useLayoutEffect(() => {
    if (compareTarget) {
      choose(compareTarget.id);
      mode(compareTarget.rough);
    }
  }, [compareTarget]);
  const [width, resize] = useState(() =>
    splitRatio(Number(localStorage.splitRatio || "50")),
  );
  const desk = useRef<HTMLDivElement>(null);
  const [vertical, stack] = useState(false);
  useLayoutEffect(() => {
    const observer = new ResizeObserver((entries) =>
      stack(entries[0].contentRect.width < 625),
    );
    observer.observe(desk.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    localStorage.splitRatio = String(width);
  }, [width]);
  const c = book.chapters[book.index];
  const peer = source ? comparisonChapter(book, source, pin) : null;
  const pair = source === "pair";
  const style = book.style!;
  const minimum = vertical ? "min(145px, 44%)" : "min(258px, 44%)";
  const columns = `minmax(${minimum}, ${flipped ? 100 - width : width}fr) 11px minmax(${minimum}, ${flipped ? width : 100 - width}fr)`;
  const vars = {
    "--face": style.font,
    "--size": style.size + "px",
    "--lineHeight": style.line,
    "--gap": style.gap + "em",
    "--indent": style.indent + "em",
    "--spacing": style.spacing + "px",
    ...(source && {
      [vertical ? "gridTemplateRows" : "gridTemplateColumns"]: columns,
    }),
  } as React.CSSProperties;
  function chooseSource(next: CompareSource) {
    if (next === "chapter" && !comparisonChapter(book, next, pin))
      choose(preferredPin(book));
    select(next);
  }
  const missingPin = !book.chapters.some((x) => x.id === pin);
  const pinned = pin === c.id;
  return (
    <div
      ref={desk}
      className={
        "compareDesk" +
        (source ? " isSplit" : "") +
        (vertical ? " vertical" : "") +
        (flipped ? " flipped" : "")
      }
      style={vars}
    >
      {source && (
        <div className="comparePane referencePane" data-active={pair && rough}>
          <div className="compareTop">
            <select
              aria-label="对照内容"
              value={source}
              onChange={(e) => chooseSource(e.target.value as CompareSource)}
            >
              {Object.entries(sources).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            {(source === "previous" ||
              source === "chapter" ||
              source === "history") && (
              <select
                aria-label="对照稿件"
                className="secondaryMode"
                value={secondary ? "粗稿" : "正文"}
                onChange={(e) => mode(e.target.value === "粗稿")}
              >
                <option>正文</option>
                <option>粗稿</option>
              </select>
            )}
            {pair && <small>粗稿 · {chapterWords(c, true)} 字</small>}
            <button
              className="compareFlip"
              title="交换两栏位置"
              onClick={() => flip(!flipped)}
            >
              <ArrowLeftRight />
            </button>
          </div>
          {pair && (
            <div
              className="compareScroll comparePage roughPane"
              onFocusCapture={() => activate(true)}
              onClick={mark}
              onContextMenu={context}
            >
              <h3>{c.title || "未命名章节"}</h3>
              <div ref={roughMount} />
            </div>
          )}
          {source === "outline" && <OutlinePane book={book} change={change} />}
          {source === "draft" && (
            <div className="draftMirror" ref={draftHost} />
          )}
          {source === "history" && (
            <HistoryPane book={book} rough={secondary} />
          )}
          {source === "chapter" && (
            <div className="compareSub">
              <select
                aria-label="固定对照章节"
                value={pin}
                onChange={(e) => choose(e.target.value)}
              >
                {missingPin && (
                  <option value={pin} disabled>
                    请选择章节
                  </option>
                )}
                {book.chapters.map((ch) => (
                  <option value={ch.id} key={ch.id} disabled={ch === c}>
                    {book.volumes?.find((v) => v.id === ch.volume)?.title} ·{" "}
                    {ch.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          {(source === "previous" || source === "chapter") &&
            (peer ? (
              <OtherChapter
                key={`${peer.id}/${secondary}`}
                chapter={peer}
                create={create}
                rough={secondary}
              />
            ) : (
              <Empty>
                {source === "previous"
                  ? "当前已经是第一章。"
                  : pinned
                    ? "对照章节已在主栏打开，请选择另一章。"
                    : "请重新选择对照章节。"}
              </Empty>
            ))}
        </div>
      )}
      {source && (
        <div
          className="compareDivider"
          role="separator"
          aria-label="调整双栏比例"
          aria-orientation={vertical ? "horizontal" : "vertical"}
          aria-valuemin={27}
          aria-valuemax={73}
          aria-valuenow={width}
          tabIndex={0}
          title="拖动调整比例，双击平分"
          onDoubleClick={() => resize(50)}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const box = desk.current!.getBoundingClientRect();
            const pos = vertical
              ? (e.clientY - box.top) / box.height
              : (e.clientX - box.left) / box.width;
            resize(splitRatio((flipped ? 1 - pos : pos) * 100));
          }}
          onKeyDown={(e) => {
            if (e.key === "Home") resize(50);
            else if (
              ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(
                e.key,
              )
            ) {
              e.preventDefault();
              resize(
                splitRatio(
                  width +
                    (["ArrowLeft", "ArrowUp"].includes(e.key) ? -3 : 3) *
                      (flipped ? -1 : 1),
                ),
              );
            }
          }}
        >
          <GripVertical />
        </div>
      )}
      <div
        key="writer"
        className="comparePane primaryPane"
        data-active={!pair || !rough}
      >
        {source && (
          <div className="compareTop">
            <strong>{pair ? "正文" : rough ? "粗稿" : "正文"}</strong>
            <small>{chapterWords(c, pair ? false : rough)} 字</small>
            <button
              title="关闭双栏"
              className="compareClose"
              onClick={() => select(null)}
            >
              <X />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
