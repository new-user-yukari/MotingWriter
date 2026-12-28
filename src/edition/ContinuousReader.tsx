import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  MessageSquareText,
  PenLine,
  Settings2,
  X,
} from "lucide-react";
import type { JSONContent } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import type { Book, Chapter } from "../library/shelf";
import { noteKinds, readMarks, type NoteKind } from "../editor/notesData";
import {
  manuscript,
  progressKey,
  readAppearance,
  readerLookKey as lookKey,
  readerDefault,
  readingFonts,
  type ReadingRange,
  type ReadingPrefs,
  type ReadingSpot,
} from "./edition";

export type ReadSelection = {
  chapter: string;
  rough: boolean;
  from: number;
  to: number;
  text: string;
  body: JSONContent;
};
export type ReaderActions = {
  annotate: (s: ReadSelection, kind: NoteKind, memo: string) => void;
  edit: (chapter: string, rough: boolean, from: number, to: number) => void;
};

function appearance() {
  try {
    return readAppearance(localStorage.getItem(lookKey));
  } catch {
    return readerDefault;
  }
}
const Leaf = memo(function Leaf({
  schema,
  id,
  title,
  volume,
  body,
  notes,
}: {
  schema: Schema;
  id: string;
  title: string;
  volume: string;
  body?: JSONContent;
  notes: boolean;
}) {
  const doc = body ? schema.nodeFromJSON(body) : null;
  const marks = notes && doc ? readMarks(doc) : [];
  const rows: ReactNode[] = [];
  let cursor = 0;
  doc?.forEach((block, pos, i) => {
    const start = pos + 1,
      text = block.textBetween(0, block.content.size, "", "\n");
    const content: ReactNode[] = [];
    let left = 0;
    while (cursor < marks.length && marks[cursor].to <= start) cursor++;
    for (
      let j = cursor;
      j < marks.length && marks[j].from < start + text.length;
      j++
    ) {
      const n = marks[j],
        a = Math.max(0, n.from - start),
        b = Math.min(n.to - start, text.length);
      if (a > left) content.push(text.slice(left, a));
      content.push(
        <mark
          key={j}
          data-kind={n.kind}
          data-done={!!n.done}
          title={`${n.kind}${n.done ? " · 已处理" : ""}${n.memo ? " · " + n.memo : ""}`}
        >
          {text.slice(a, b)}
        </mark>,
      );
      left = b;
    }
    if (left < text.length) content.push(text.slice(left));
    rows.push(
      <p key={i} data-p={i} data-pos={start}>
        {content}
      </p>,
    );
  });
  return (
    <div className="readLeaf" data-chapter={id}>
      <div className="readHead" data-p="-1" data-pos="1">
        {volume && <small>{volume}</small>}
        <h2>{title || "未命名章节"}</h2>
      </div>
      {doc?.textContent.trim() ? (
        rows
      ) : (
        <div className="readEmpty">本章暂无内容</div>
      )}
    </div>
  );
});
// Resolve offsets against individual plain text paragraphs, never by searching for repeated quotes.
function endpoint(node: Node, offset: number) {
  const p = (
    node instanceof Element ? node : node.parentElement
  )?.closest<HTMLElement>("p[data-pos]");
  if (!p) return;
  const range = document.createRange();
  range.selectNodeContents(p);
  range.setEnd(node, offset);
  return {
    chapter: p.closest<HTMLElement>("[data-chapter]")!.dataset.chapter!,
    pos: Number(p.dataset.pos) + range.toString().length,
  };
}
function locate(root: HTMLElement) {
  const threshold = root.getBoundingClientRect().top + 30;
  const nodes = root.querySelectorAll<HTMLElement>("[data-p]");
  let lo = 0,
    hi = nodes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (nodes[mid].getBoundingClientRect().bottom < threshold) lo = mid + 1;
    else hi = mid;
  }
  const node = nodes[Math.min(lo, nodes.length - 1)];
  if (!node) return;
  const rect = node.getBoundingClientRect();
  return {
    chapter: node.closest<HTMLElement>("[data-chapter]")!.dataset.chapter!,
    paragraph: Number(node.dataset.p),
    fraction: Math.max(
      0,
      Math.min(1, (threshold - rect.top) / Math.max(1, rect.height)),
    ),
  };
}
function anchorNode(root: HTMLElement, spot: ReadingSpot) {
  const leaf = Array.from(
    root.querySelectorAll<HTMLElement>("[data-chapter]"),
  ).find((el) => el.dataset.chapter === spot.chapter);
  return (
    leaf?.querySelector<HTMLElement>(`[data-p="${spot.paragraph}"]`) ??
    leaf?.querySelector<HTMLElement>("[data-p]")
  );
}
function scrollToSpot(root: HTMLElement, spot: ReadingSpot) {
  const node = anchorNode(root, spot);
  if (!node) return;
  const rect = node.getBoundingClientRect();
  root.scrollTop +=
    rect.top -
    root.getBoundingClientRect().top -
    30 +
    rect.height * spot.fraction;
}
export function ContinuousReader({
  book,
  chapters,
  range,
  initial,
  schema,
  annotate,
  edit,
  close,
  options,
}: ReaderActions & {
  book: Book;
  chapters: Chapter[];
  range: ReadingRange;
  initial: ReadingSpot;
  schema: Schema;
  close: () => void;
  options: () => void;
}) {
  const pane = useRef<HTMLDivElement>(null),
    modal = useRef<HTMLDialogElement>(null);
  const [pref, update] = useState(appearance);
  const [active, setActive] = useState(initial.chapter),
    [tools, toggle] = useState(false);
  const current = Math.max(
    0,
    chapters.findIndex((c) => c.id === active),
  );
  const [center, setCenter] = useState(current),
    [selected, select] = useState<ReadSelection>();
  const [entry, form] = useState(false),
    [kind, choose] = useState<NoteKind>("批注"),
    [memoText, write] = useState(""),
    [error, tell] = useState("");
  const [tip, showTip] = useState("");
  const key = progressKey(book.id, range),
    restore = useRef<ReadingSpot | undefined>(initial);
  const frame = useRef(0),
    saveTimer = useRef(0),
    last = useRef(initial);
  const first = Math.max(0, center - 6),
    end = Math.min(chapters.length, center + 7);
  const volumes = new Map(book.volumes?.map((v) => [v.id, v.title]));
  function persist() {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = 0;
    try {
      localStorage.setItem(key, JSON.stringify(last.current));
    } catch {}
  }
  function remember(later = false) {
    const spot = pane.current && locate(pane.current);
    if (spot) last.current = spot;
    if (later) {
      if (!saveTimer.current)
        saveTimer.current = window.setTimeout(persist, 400);
    } else persist();
    return last.current;
  }
  function observe() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (!pane.current || restore.current) return;
      const spot = remember(true),
        i = chapters.findIndex((c) => c.id === spot.chapter);
      if (i < 0) return;
      setActive(spot.chapter);
      // Recenter a bounded group of chapters and keep the same line at the top.
      if (
        Math.abs(i - center) >= 4 &&
        !window.getSelection()?.toString() &&
        !entry
      ) {
        restore.current = spot;
        setCenter(i);
      }
    });
  }
  useLayoutEffect(() => {
    modal.current?.showModal();
    pane.current?.focus({ preventScroll: true });
    const flush = () => remember();
    window.addEventListener("beforeunload", flush);
    return () => {
      cancelAnimationFrame(frame.current);
      persist();
      window.removeEventListener("beforeunload", flush);
    };
  }, []);
  useLayoutEffect(() => {
    const root = pane.current;
    if (root && restore.current) {
      scrollToSpot(root, restore.current);
      last.current = restore.current;
      restore.current = undefined;
      observe();
    }
  }, [center, pref, chapters]);
  function style(patch: Partial<ReadingPrefs>) {
    if (patch.notes === false) showTip("");
    restore.current = remember();
    const next = { ...pref, ...patch };
    update(next);
    try {
      localStorage.setItem(lookKey, JSON.stringify(next));
    } catch {}
  }
  function discard() {
    if (entry && memoText.trim() && !confirm("放弃未保存的批注？"))
      return false;
    select(undefined);
    form(false);
    write("");
    tell("");
    showTip("");
    return true;
  }
  function go(i: number) {
    if (!chapters[i] || !discard()) return;
    window.getSelection()?.removeAllRanges();
    const spot = { chapter: chapters[i].id!, paragraph: -1, fraction: 0 };
    setActive(spot.chapter);
    toggle(false);
    if (center === i) {
      scrollToSpot(pane.current!, spot);
      observe();
    } else {
      restore.current = spot;
      setCenter(i);
    }
    pane.current?.focus({ preventScroll: true });
  }
  function leave(action: () => void) {
    if (!discard()) return;
    remember();
    action();
  }
  function writeHere() {
    const spot = remember(),
      node = anchorNode(pane.current!, spot),
      pos = Number(node?.dataset.pos ?? 1);
    const chosen = selected && chapters.find((c) => c.id === selected.chapter);
    if (
      selected &&
      (!chosen || manuscript(chosen, range.rough)?.body !== selected.body)
    ) {
      tell("稿件已变化，请重新选择原文。");
      return;
    }
    const target = selected ?? {
      chapter: spot.chapter,
      rough: range.rough,
      from: pos,
      to: pos,
    };
    leave(() => edit(target.chapter, target.rough, target.from, target.to));
  }
  function capture() {
    if (entry) return;
    const s = window.getSelection();
    select(undefined);
    tell("");
    showTip("");
    if (!s || s.isCollapsed || !s.rangeCount) return;
    const r = s.getRangeAt(0);
    if (!pane.current?.contains(r.commonAncestorContainer)) return;
    const a = endpoint(r.startContainer, r.startOffset),
      b = endpoint(r.endContainer, r.endOffset);
    if (!a || !b || a.chapter !== b.chapter) {
      tell("请在同一章的文字内选择批注范围。");
      return;
    }
    const ch = chapters.find((c) => c.id === a.chapter);
    const ms = ch && manuscript(ch, range.rough);
    if (!ms) return;
    const doc = schema.nodeFromJSON(ms.body);
    if (b.pos > doc.content.size) return;
    const text = doc.textBetween(a.pos, b.pos, "\n", "\n");
    if (!text.trim()) return;
    select({
      chapter: a.chapter,
      rough: range.rough,
      body: ms.body,
      from: a.pos,
      to: b.pos,
      text,
    });
  }
  function submit(bookmark: boolean) {
    if (!selected) return;
    try {
      annotate(selected, bookmark ? "书签" : kind, bookmark ? "" : memoText);
      form(false);
      select(undefined);
      write("");
      choose("批注");
      tell("");
      showTip(bookmark ? "已添加书签。" : "已保存批注。");
      window.getSelection()?.removeAllRanges();
    } catch (e) {
      tell(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <dialog
      ref={modal}
      className="continuousRead"
      data-theme={pref.theme}
      onCancel={(e) => {
        e.preventDefault();
        if (entry || selected) discard();
        else if (tools) toggle(false);
        else leave(close);
      }}
    >
      <div className="readTop">
        <button
          className="readClose"
          onClick={() => leave(close)}
          title="退出通读"
        >
          <ArrowLeft />
          退出
        </button>
        <strong>{book.title}</strong>
        <small>{range.rough ? "粗稿" : "正文"}</small>
        <button className="readRange" onClick={() => leave(options)}>
          <BookOpen />
          范围
        </button>
        <button
          className="readLook"
          onClick={() => toggle(!tools)}
          aria-pressed={tools}
        >
          <Settings2 />
          阅读设置
        </button>
        <button className="readEdit" onClick={writeHere}>
          <PenLine />
          回到此处编辑
        </button>
      </div>
      {tools && (
        <div className="readControls">
          <label>
            字体
            <select
              aria-label="阅读字体"
              value={pref.font}
              onChange={(e) => style({ font: e.target.value })}
            >
              {readingFonts.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            字号
            <input
              type="range"
              aria-label="阅读字号"
              min={14}
              max={36}
              value={pref.size}
              onChange={(e) => style({ size: +e.target.value })}
            />
            {pref.size}
          </label>
          <label>
            行距
            <select
              aria-label="阅读行距"
              value={pref.line}
              onChange={(e) => style({ line: +e.target.value })}
            >
              {[1.5, 1.75, 1.95, 2.25, 2.5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {(["纸白", "暖黄", "夜间"] as const).map((theme) => (
            <button
              key={theme}
              aria-pressed={theme === pref.theme}
              onClick={() => style({ theme })}
            >
              {theme}
            </button>
          ))}
          <label>
            <input
              className="showReadingNotes"
              type="checkbox"
              checked={pref.notes}
              onChange={(e) => style({ notes: e.target.checked })}
            />
            显示批注
          </label>
        </div>
      )}
      <div
        ref={pane}
        className="readerFlow"
        tabIndex={0}
        onScroll={observe}
        onMouseUp={capture}
        onKeyUp={(e) => {
          if (e.shiftKey) capture();
        }}
        onClick={(e) => {
          if (
            (e.target as Element).tagName === "MARK" &&
            window.getSelection()?.isCollapsed
          )
            showTip((e.target as HTMLElement).title);
        }}
      >
        <div
          className="readPage"
          style={
            {
              "--read-size": pref.size + "px",
              "--read-font": pref.font,
              "--read-line": pref.line,
            } as CSSProperties
          }
        >
          {chapters.slice(first, end).map((c) => (
            <Leaf
              key={c.id}
              schema={schema}
              id={c.id!}
              volume={volumes.get(c.volume ?? "") ?? ""}
              title={c.title}
              body={manuscript(c, range.rough)?.body}
              notes={pref.notes}
            />
          ))}
          {end === chapters.length && (
            <div className="readEnd">本次通读结束</div>
          )}
        </div>
      </div>
      {(selected || error || tip) && (
        <div className="readerAction">
          {selected && (
            <>
              <div className="readExcerpt">{selected.text}</div>
              {entry ? (
                <>
                  <select
                    aria-label="通读批注类型"
                    value={kind}
                    onChange={(e) => choose(e.target.value as NoteKind)}
                  >
                    {noteKinds.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                  <input
                    autoFocus
                    aria-label="通读批注"
                    value={memoText}
                    placeholder="写下要核对或修改的内容"
                    onChange={(e) => write(e.target.value)}
                  />
                  <button
                    className="readSave"
                    disabled={!memoText.trim() && kind !== "书签"}
                    onClick={() => submit(false)}
                  >
                    保存批注
                  </button>
                </>
              ) : (
                <>
                  <button className="readBookmark" onClick={() => submit(true)}>
                    <Bookmark />
                    书签
                  </button>
                  <button className="readAnnotate" onClick={() => form(true)}>
                    <MessageSquareText />
                    批注
                  </button>
                </>
              )}
            </>
          )}
          {error || tip ? <span>{error || tip}</span> : null}
          <button title="收起批注" onClick={discard}>
            <X />
          </button>
        </div>
      )}
      <div className="readBottom">
        <button
          className="readPrev"
          disabled={!current}
          onClick={() => go(current - 1)}
        >
          <ChevronLeft />
          上一章
        </button>
        <select
          aria-label="通读目录"
          value={chapters[current]?.id}
          onChange={(e) =>
            go(chapters.findIndex((c) => c.id === e.target.value))
          }
        >
          {chapters.map((c, i) => (
            <option key={c.id} value={c.id}>
              {i + 1} · {volumes.get(c.volume ?? "")} · {c.title}
            </option>
          ))}
        </select>
        <small>
          {current + 1} / {chapters.length} 章
        </small>
        <button
          className="readNext"
          disabled={current + 1 >= chapters.length}
          onClick={() => go(current + 1)}
        >
          下一章
          <ChevronRight />
        </button>
      </div>
    </dialog>
  );
}
