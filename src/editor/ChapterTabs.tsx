import { chapterStage, stages } from "./chapterProgress";
import { chapterWords } from "./counts";
import { keyLabel, type EditorPrefs } from "./editorPrefs";
import { useMemo, useLayoutEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Pin,
  MapPin,
  Search,
  X,
  CornerDownLeft,
  Columns2,
} from "lucide-react";
import type { Book } from "../library/shelf";
import {
  chapterMatches,
  type ChapterSession,
  type CloseKind,
  type OpenKind,
} from "./chapterSession";
import "./chapterTabs.css";

export function QuickChapter({
  book,
  go,
  close,
}: {
  book: Book;
  go: (id: string) => void;
  close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [term, set] = useState(""),
    [at, highlight] = useState(book.index);
  const [stage, limit] = useState("");
  const rows = chapterMatches(book, term).filter((r) => {
      const c = book.chapters[r.index];
      return (
        !stage ||
        (stage === "有粗稿"
          ? !!c.rough?.text.trim()
          : stage === chapterStage(c))
      );
    }),
    index = Math.min(at, rows.length - 1);
  const start = Math.max(0, Math.floor(index / 80) * 80);
  useLayoutEffect(() => {
    modal.current?.showModal();
    modal.current?.querySelector("input")?.focus();
  }, []);
  useLayoutEffect(() => {
    modal.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [term, index, stage]);
  return (
    <dialog
      ref={modal}
      className="chapterPalette"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.target instanceof HTMLSelectElement)
          return;
        if ((e.ctrlKey || e.metaKey) && ["Home", "End"].includes(e.key)) {
          e.preventDefault();
          highlight(e.key === "Home" ? 0 : Math.max(0, rows.length - 1));
          return;
        }
        if (
          e.key === "Enter" &&
          e.target instanceof HTMLInputElement &&
          rows[index]
        ) {
          e.preventDefault();
          go(rows[index].id);
        } else if (
          ["ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(e.key)
        ) {
          e.preventDefault();
          highlight(
            Math.max(
              0,
              Math.min(
                rows.length - 1,
                index +
                  (e.key.endsWith("Up") ? -1 : 1) *
                    (e.key.startsWith("Page") ? 8 : 1),
              ),
            ),
          );
        }
      }}
    >
      <div className="jumpHeading">
        <Search />
        <input
          aria-label="快速跳章"
          autoComplete="off"
          placeholder="输入全书章序号、卷名或章名"
          value={term}
          onChange={(e) => {
            set(e.target.value);
            highlight(0);
          }}
        />
        <select
          aria-label="快速跳章筛选"
          value={stage}
          onChange={(e) => {
            limit(e.target.value);
            highlight(0);
            modal.current?.querySelector("input")?.focus();
          }}
        >
          <option value="">全部进度</option>
          {[...stages, "有粗稿"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button onClick={close} title="关闭快速跳章">
          <X />
        </button>
      </div>
      <div className="chapterChoices" role="listbox" aria-label="匹配章节">
        {rows.slice(start, start + 80).map((c, i) => (
          <button
            key={c.id}
            role="option"
            aria-selected={index === start + i}
            tabIndex={-1}
            onClick={() => go(c.id)}
          >
            <small>{c.index + 1}</small>
            <span>{c.title}</span>
            <small>{c.volume}</small>
            <small className="jumpStats">
              {chapterStage(book.chapters[c.index])} ·{" "}
              {chapterWords(book.chapters[c.index], stage === "有粗稿")} 字
            </small>
            {c.index === book.index && <em>当前</em>}
          </button>
        ))}
        {!rows.length && <p>没有找到章节。试试输入卷名或全书序号。</p>}
      </div>
      <div className="jumpHint">
        {rows.length > 80 && (
          <button disabled={start === 0} onClick={() => highlight(start - 80)}>
            上一页
          </button>
        )}
        <small>
          {rows.length ? `${index + 1} / ${rows.length} 章` : "无匹配"}
        </small>
        {rows.length > 80 && (
          <button
            disabled={start + 80 >= rows.length}
            onClick={() => highlight(start + 80)}
          >
            下一页
          </button>
        )}
        <small title="Ctrl + Home / End 跳到首个或末个匹配">
          ↑ ↓ 选择　Enter 打开　Esc 取消
        </small>
      </div>
    </dialog>
  );
}

export function ChapterTabs({
  shortcuts,
  book,
  session,
  travel,
  go,
  close,
  changed,
  quick,
  compare,
  hidden,
}: {
  book: Book;
  session: ChapterSession;
  shortcuts: EditorPrefs["keys"];
  travel: (d: "previous" | "next" | "last") => void;
  go: (id: string, kind: OpenKind) => void;
  close: (id: string, kind: CloseKind) => void;
  changed: () => void;
  quick: () => void;
  compare: (id: string) => void;
  hidden: boolean;
}) {
  const current = book.chapters[book.index].id!;
  const active = useRef<HTMLDivElement>(null),
    container = useRef<HTMLDivElement>(null),
    drag = useRef("");
  const [menu, show] = useState<{ x: number; y: number; id: string }>();
  const target = menu && session.tab(menu.id);
  const names = new Map(book.volumes?.map((v) => [v.id, v.title])),
    chapters = useMemo(
      () => new Map(book.chapters.map((c) => [c.id, c])),
      [book.chapters],
    );
  const order = session.tabs.map((t) => t.id).join("/");
  useLayoutEffect(() => {
    if (!hidden)
      active.current?.scrollIntoView({ inline: "nearest", block: "nearest" });
    show(undefined);
  }, [current, order, hidden]);
  useLayoutEffect(() => {
    if (!menu) return;
    const dismiss = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest(".chapterMenu")))
        show(undefined);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(undefined);
    };
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("blur", dismiss);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("keydown", escape);
    };
  }, [menu]);
  if (hidden) return null;
  return (
    <div className="chapterStrip">
      <button
        className="navBack"
        title={`后退 (${keyLabel(shortcuts.back)})`}
        disabled={!session.previous.length}
        onClick={() => travel("previous")}
      >
        <ArrowLeft />
      </button>
      <button
        className="navNext"
        title={`前进 (${keyLabel(shortcuts.forward)})`}
        disabled={!session.next.length}
        onClick={() => travel("next")}
      >
        <ArrowRight />
      </button>
      <button
        className="navEdit"
        title={`回到最近编辑位置 (${keyLabel(shortcuts.last)})`}
        disabled={!session.last}
        onClick={() => travel("last")}
      >
        <CornerDownLeft />
      </button>
      <div
        className="chapterRail"
        ref={container}
        onWheel={(e) => {
          if (e.deltaY && container.current)
            container.current.scrollLeft += e.deltaY;
        }}
      >
        {session.tabs.map((t) => {
          const c = chapters.get(t.id);
          if (!c) return null;
          const title = c.title || "未命名章节";
          const here = t.id === current;
          return (
            <div
              className="chapterChip"
              key={t.id}
              data-id={t.id}
              data-active={here}
              data-preview={t.preview}
              data-pinned={t.pinned}
              ref={here ? active : null}
              draggable
              onDragStart={(e) => {
                drag.current = t.id;
                e.dataTransfer.setData("application/x-loreweaver-tab", t.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => {
                drag.current = "";
              }}
              onDragOver={(e) => {
                if (drag.current) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }
              }}
              onDrop={(e) => {
                if (!drag.current) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                session.move(
                  drag.current,
                  t.id,
                  e.clientX > rect.left + rect.width / 2,
                );
                drag.current = "";
                changed();
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                show({
                  id: t.id,
                  x: Math.max(5, Math.min(e.clientX, innerWidth - 216)),
                  y: Math.max(5, Math.min(e.clientY, innerHeight - 264)),
                });
              }}
              onAuxClick={(e) => {
                if (e.button === 1 && !t.pinned) close(t.id, "one");
              }}
            >
              <button
                className="chapterPick"
                aria-pressed={here}
                title={[
                  names.get(c.volume ?? ""),
                  title,
                  t.preview ? "临时预览 · 双击固定" : t.pinned ? "已固定" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                onClick={() => go(t.id, "tab")}
                onDoubleClick={() => go(t.id, "pin")}
              >
                {t.pinned && <Pin />}
                <span>{title}</span>
                {t.rough && <small>粗</small>}
              </button>
              {!t.pinned && session.tabs.length > 1 && (
                <button
                  title="关闭标签"
                  className="chapterClose"
                  onClick={() => close(t.id, "one")}
                >
                  <X />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button
        className="quickChapter"
        title={`快速跳章 (${keyLabel(shortcuts.jump)})`}
        onClick={quick}
      >
        <Search />
        <span>跳章</span>
      </button>
      {target && menu && (
        <div
          role="menu"
          className="chapterMenu"
          style={{ left: menu.x, top: menu.y }}
          onClick={() => show(undefined)}
        >
          <button
            className="tabPin"
            onClick={() => {
              session.pin(target.id);
              changed();
            }}
          >
            <MapPin />
            {target.pinned ? "取消固定" : "固定标签"}
          </button>
          <button
            className="tabCompare"
            disabled={target.id === current}
            onClick={() => compare(target.id)}
          >
            <Columns2 />
            送入双栏对照
          </button>
          <hr />
          <button
            disabled={target.pinned || session.tabs.length < 2}
            onClick={() => close(target.id, "one")}
          >
            关闭标签
          </button>
          <button
            className="tabOthers"
            disabled={!session.tabs.some((t) => !t.pinned && t !== target)}
            onClick={() => close(target.id, "others")}
          >
            关闭其他未固定标签
          </button>
          <button
            className="tabRight"
            disabled={
              !session.tabs
                .slice(session.tabs.indexOf(target) + 1)
                .some((t) => !t.pinned)
            }
            onClick={() => close(target.id, "right")}
          >
            关闭右侧未固定标签
          </button>
        </div>
      )}
    </div>
  );
}
