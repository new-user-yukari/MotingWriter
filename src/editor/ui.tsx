import { useModelAccess } from "../ai/models/useModelAccess";
import { isHelpTopic } from "../tutorial/helpTopics";
import { MotingMark } from "../assets/MotingMark";
import { WriterChanges } from "../storage/writerChanges";
import { undoDepth, redoDepth } from "@tiptap/pm/history";
import { EditionDialog } from "../edition/EditionDialog";
import { TutorialTour } from "../tutorial/TutorialTour";
import { practiced } from "../tutorial/tutorial";
import { demoView, isDemoCourse } from "../tutorial/tutorialDemo";
import { BookOpen, GraduationCap } from "lucide-react";
import { EditorDialog, type EditingDesk } from "./EditorDialog";
import { writerFeatures, syncFeatures } from "./writerFeatures";
import {
  keyOf,
  keyLabel,
  actions,
  bindingIssue,
  loadEditorPrefs,
  prefsKey,
  type EditorPrefs,
} from "./editorPrefs";
import { paragraphChange, tidyChange, type ParagraphAction } from "./editorOps";
import { closeHistory } from "@tiptap/pm/history";
import {
  changeNote,
  findMark,
  readMarks,
  noteKinds,
  type NoteKind,
  type NoteAction,
} from "./notesData";
import { ProgressDialog } from "./ProgressDialog";
import { protection, guardChapter, protectedMessage } from "./chapterProgress";
import { ChapterTabs, QuickChapter } from "./ChapterTabs";
import {
  loadSession,
  type OpenKind,
  type CloseKind,
  type Place,
} from "./chapterSession";
import { CompareDesk } from "./CompareDesk";
import { validSource, type CompareSource } from "./compare";
import { Columns2 } from "lucide-react";
import { EditDialog, type EditSession } from "../ai/creation/EditDialog";
import { editTarget, editTransaction } from "../ai/creation/coedit";
import {
  builtins,
  checkCommands,
  type QuickEdit,
} from "../ai/creation/quickEdits";
import { useEffectEvent } from "react";
import { FilePenLine } from "lucide-react";
import { useCast } from "../story/useCast";
import { RewriteDialog } from "../ai/creation/RewriteDialog";
import {
  rewriteTarget,
  rewriteTransaction,
  type RewriteTarget,
} from "../ai/creation/rewrite";
import { ModelDialog } from "../ai/models/ModelDialog";
import { usePlot } from "../story/usePlot";
import { useStudio } from "../story/useStudio";
import { useMemory } from "../story/useMemory";
import { Assistant, useAssistantPrompts } from "../ai/chat/Assistant";
import { ChapterOutline } from "./ChapterOutline";
import { DetachedNotes, detached, resolveNote } from "../ai/creation/aiEdits";
import type { RangeNote } from "../ai/creation/ai";
import { useRevisions } from "../revision/useRevisions";
import { History, Search } from "lucide-react";
import {
  localDay,
  bookWords,
  chapterWords,
  count,
  useDayRollover,
} from "./counts";
import { WritingCalendar } from "./WritingCalendar";
import {
  todayWords,
  session,
  addChange,
  startWriting,
  writingClock,
  editorChange,
  idleLimit,
} from "./writingStats";
import { Tools, type Goal } from "../tools/tools";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { flushSync } from "react-dom";
import { planChapters } from "./chapterOps";
import { composeTransaction, draftParagraphs } from "../ai/creation/aiEdits";
import { compositionIssue, type Composition } from "../ai/chat/composition";
import { ChapterPlanDialog, type ChapterRequest } from "./ChapterPlanDialog";
import { Directory, FormatControls, prepare, nextTitle } from "./directory";
import { useMemo, useState, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Editor, Mark, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  CalendarDays,
  ExternalLink,
  FolderOpen,
  Settings2,
  Download,
  Undo2,
  Redo2,
  Sparkles,
  MessageSquareText,
  Check,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import "./ui.css";
import { startAppearance } from "../appearance/appearanceStore";
import { authorSession } from "../author/authorSession";
import { isHistoryTransaction } from "@tiptap/pm/history";
import { Shelf, type Book, type Chapter } from "../library/shelf";
import { Library } from "lucide-react";

const api = window.desk;
const tutorial = api.tutorialMode();
const practice = tutorial.practice;
const demo =
  practice && isDemoCourse(tutorial.course) ? tutorial.course : undefined;

function blank(n: number) {
  return {
    title: `第${n}章`,
    body: { type: "doc", content: [{ type: "paragraph" }] } as JSONContent,
    text: "",
  };
}
const Note = Mark.create({
  name: "note",
  inclusive: false,
  addAttributes: () => ({
    memo: { default: "" },
    uid: { default: "" },
    kind: { default: "批注" },
    done: { default: false },
  }),
  renderHTML: ({ mark }) => [
    "mark",
    {
      title: mark.attrs.memo || mark.attrs.kind,
      "data-kind": mark.attrs.kind,
      "data-done": String(mark.attrs.done),
    },
    0,
  ],
});
function notes(ed: Editor) {
  return ed.isDestroyed ? [] : readMarks(ed.state.doc);
}
function Writer({
  book,
  back,
  review,
}: {
  book: Book;
  back: () => void;
  review: boolean;
}) {
  const [settings] = useState(() => (demo ? demoView(demo) : api.config()));
  const [changes] = useState(() => new WriterChanges(book));
  // Rebuild the membership index only when the chapter structure changes.
  const liveChapters = useMemo(() => {
    prepare(book);
    return new Set(book.chapters);
  }, [book, book.chapters, book.volumes]);
  const day = useDayRollover();
  const [calendar, showCalendar] = useState(false);
  const [rewards] = useState(() => authorSession(practice));
  const [clock] = useState(() => {
    startWriting(book);
    return writingClock(book, rewards.timed);
  });
  const idle = useRef(0);
  const [sessionTabs] = useState(() => loadSession(book));
  useLayoutEffect(() => {
    const token = crypto.randomUUID();
    api.startTools(token);
    if (!api.writingSession("begin", book.id))
      setStatus("异常退出记录未保存，请检查本机目录");
    if (review) api.openTool("history");
    return () => api.closeTools(token);
  }, []);
  const [progressFor, progress] = useState("");
  const [chapterPlan, organize] = useState<ChapterRequest>();
  const [exportIds, chooseExport] = useState<string[]>();
  const [prefs, setPrefs] = useState(loadEditorPrefs);
  const [desk, showDesk] = useState<EditingDesk>();
  const [quickOpen, quick] = useState(false);
  const [edition, setEdition] = useState<"reading" | "export">();
  const [compareTarget, setCompareTarget] = useState<{
    id: string;
    rough: boolean;
  }>();
  const [rough, setRough] = useState(false);
  const mode = rough ? "粗稿" : "正文";
  const bodyTotal = bookWords(book),
    roughTotal = bookWords(book, true);
  const total = rough ? roughTotal : bodyTotal,
    today = todayWords(book, total, rough);
  const [bodyStats] = useState(session),
    [roughStats] = useState(session),
    [goal, lock] = useState<Goal | null>(null),
    [tab, panel] = useState(0);
  const stats = rough ? roughStats : bodyStats;
  const goalStats = goal?.rough ? roughStats : bodyStats;
  function recordTotals(next: Book) {
    const bodyDelta = bookWords(next) - bodyTotal;
    const roughDelta = bookWords(next, true) - roughTotal;
    bodyStats.words += bodyDelta;
    roughStats.words += roughDelta;
  }
  const [left, L] = useState(localStorage.left !== "off"),
    [right, R] = useState(localStorage.right !== "off");
  const [widths, resize] = useState([
    Number(localStorage.lw) || 224,
    Number(localStorage.rw) || 312,
  ]);
  useLayoutEffect(() => {
    localStorage.left = left ? "on" : "off";
    localStorage.right = right ? "on" : "off";
    localStorage.lw = widths[0];
    localStorage.rw = widths[1];
  }, [left, right, widths]);
  function drag(e: React.PointerEvent, side: number) {
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent, side: number) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const next = [...widths];
    next[side] = Math.min(
      side ? 420 : 320,
      Math.max(side ? 298 : 210, side ? innerWidth - e.clientX : e.clientX),
    );
    resize(next);
  }
  useLayoutEffect(() => {
    if (goal && goalStats.words - goal.start >= goal.words) {
      lock(null);
      api.notify("本次写作目标已达成");
    }
  });
  function reveal(t: number) {
    zen(false);
    if (split) toggleTools(true);
    else R(true);
    panel(t);
  }

  const style = book.style!;
  const [menu, popup] = useState<{
    left: number;
    top: number;
    at?: number;
  } | null>(null);
  const [quickMenu, menuCommands] = useState(false);
  const [rewrite, revise] = useState<RewriteTarget>();
  const [editing, startEdit] = useState<EditSession>();
  function applyComposition(
    target: Parameters<typeof editTransaction>[0],
    draft: Composition,
  ) {
    if (
      target.ed !== editor.current ||
      target.ed.isDestroyed ||
      target.rough !== rough ||
      target.chapter !== book.chapters[book.index].id ||
      !target.ed.state.doc.eq(target.doc)
    )
      throw Error("编辑器已切换，请重新核对。");
    const issue = compositionIssue(book, target, draft.task, draft);
    if (issue) throw Error(issue);
    if (draft.task === "新章") {
      if (!flushDrafts.current()) throw Error("请先保存创作草稿。");
      pauseWriting();
      const schema = target.ed.schema;
      const plan = planChapters(
        book,
        [target.chapter],
        { type: "insert", before: false, title: draft.name },
        schema,
      );
      const { next } = plan;
      const added = next.chapters[next.index];
      const doc = schema.topNodeType.createChecked(
        null,
        draftParagraphs(schema, draft.text),
      );
      const ms = { text: draft.text, body: doc.toJSON() };
      if (rough) added.rough = ms;
      else Object.assign(added, ms);
      next.writing = structuredClone(book.writing ?? { days: {} });
      addChange(
        next.writing,
        rough,
        { added: count(draft.text), removed: 0 },
        true,
      );
      next.lastWrittenAt = Date.now();
      revisions.organize(plan);
      sessionTabs.open(added.id!, "structure", rough);
      persistTabs();
      compare(null);
      return;
    }
    guardChapter(book.chapters[book.index]);
    const tr = composeTransaction(target.ed, draft.text, draft.task === "续写");
    if (!revisions.checkpoint("ai")) throw Error("备份失败，未写入候选稿。");
    target.ed.view.dispatch(tr.setMeta("aiAccepted", true));
    if (!save()) throw Error("保存失败，修改仍在编辑器中，请及时导出备份。");
  }
  function applyManuscriptEdits(
    target: Parameters<typeof editTransaction>[0],
    rows: Parameters<typeof editTransaction>[1],
  ) {
    if (
      target.ed !== editor.current ||
      target.chapter !== book.chapters[book.index].id ||
      target.rough !== rough ||
      target.title !== chapter.title
    )
      throw Error("目标章节或稿件已变化。");
    guardChapter(book.chapters[book.index]);
    const tr = editTransaction(target, rows);
    if (!revisions.checkpoint("ai")) throw Error("备份失败，未写入修改。");
    target.ed.view.dispatch(tr.setMeta("aiAccepted", true));
    const saved = save();
    if (!saved) alert("书稿保存失败，修改仍在编辑器中，请及时导出备份。");
    return saved;
  }
  function launchEdit(command: QuickEdit = builtins[0], useSelection = true) {
    const current = editor.current;
    if (book.chapters[book.index].sealed) {
      alert(protectedMessage);
      return;
    }
    if (
      !current ||
      current.isDestroyed ||
      document.querySelector("dialog[open],.shade")
    )
      return;
    const args = [
      current,
      chapter.id!,
      chapter.title,
      rough,
      notes(current),
    ] as const;
    const whole = editTarget(...args, false);
    const selection = editTarget(...args, true);
    popup(null);
    startEdit({
      whole,
      selection: selection.lines.length ? selection : undefined,
      command,
      useSelection: useSelection && !!selection.lines.length,
    });
  }
  const [writing, compose] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const dismiss = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".context")) return;
      popup(null);
    };
    window.addEventListener("mousedown", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("mousedown", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, []);
  const [revision, refresh] = useState(0),
    redraw = () => refresh((n) => n + 1);
  const [, refreshSelection] = useState(0);
  const [status, setStatus] = useState("本地书稿"),
    [config, setConfig] = useState(settings),
    [modal, show] = useState(false);
  const changeModel = useModelAccess(config, setConfig, modal || practice);
  const [focus, zen] = useState(false);
  const [split, setSplit] = useState<CompareSource | null>(null),
    [splitTools, toggleTools] = useState(false);
  const [draftHost, setDraftHost] = useState<HTMLDivElement | null>(null);
  const paired = split === "pair";
  const rightVisible = (split ? splitTools : right) && !focus;
  const roughMount = useRef<HTMLDivElement>(null);
  const peerFocus = useRef<Editor | null>(null);
  function undoTarget() {
    const other = peerFocus.current;
    if (
      (split === "previous" || split === "chapter") &&
      other &&
      !other.isDestroyed &&
      other.isEditable
    )
      return other;
    return editor.current;
  }
  function compare(next: CompareSource | null) {
    if (next) localStorage.splitSource = next;
    if (!split) toggleTools(false);
    setSplit(next);
  }
  function toggleSplit() {
    compare(split ? null : validSource(localStorage.splitSource ?? null));
  }
  const [selectNote, selectForAI] = useState(0),
    [reset, resetAssistant] = useState(0),
    [outlineFocus, focusOutline] = useState(0);
  function openOutline() {
    focusOutline((n) => n + 1);
    api.openTool("outline");
  }
  const [memo, setMemo] = useState("");
  const [noteKind, chooseNote] = useState<NoteKind>("批注"),
    [doneNote, markDone] = useState(false);
  const [noteFilter, filterNotes] = useState("");
  const memoryInUse = useMemory(
    book,
    revision,
    config,
    save,
    change,
    reset,
  );
  const flushChat = useRef<(requireReadable?: boolean) => boolean>(() => true);
  const flushDrafts = useRef(() => true);
  const mount = useRef<HTMLDivElement>(null),
    editors = useRef<{ body: Editor; rough: Editor } | null>(null),
    editor = useRef<Editor | null>(null),
    timer = useRef(0),
    positionTimer = useRef(0),
    writeFailed = useRef(false);
  const chapter = book.chapters[book.index];
  const pool = useRef(new Map<Chapter, { body?: Editor; rough?: Editor }>());
  const mountedPeer = useRef<Editor | null>(null);
  const parked = useRef(new WeakSet<Editor>());
  const [, repaintTabs] = useState(0);
  const currentPlace = useEffectEvent(() => readPlace());
  function position(
    ed: Editor,
    c: Chapter,
    isRough: boolean,
    top?: number,
  ): Place {
    const { from, to } = ed.state.selection;
    return {
      id: c.id!,
      rough: isRough,
      from,
      to,
      top:
        top ??
        ed.view.dom.closest<HTMLElement>("article,.compareScroll")?.scrollTop ??
        0,
    };
  }
  function readPlace() {
    const ed = editor.current;
    if (ed && !ed.isDestroyed) return position(ed, chapter, rough);
    return { id: chapter.id!, rough, from: 1, to: 1, top: 0 };
  }
  function persistTabs() {
    try {
      localStorage.setItem("chapterTabs:" + book.id, sessionTabs.serialize());
    } catch {
      /* The manuscript has separate storage. */
    }
  }
  function tabsChanged() {
    persistTabs();
    repaintTabs((n) => n + 1);
  }
  function rememberJump() {
    sessionTabs.record(readPlace());
    tabsChanged();
  }
  const revisions = useRevisions(
    book,
    editor,
    rough,
    (next, restore) => {
      clearTimeout(timer.current);
      clearTimeout(positionTimer.current);
      writeFailed.current = false;
      positionTimer.current = 0;
      changes.checkpoint();
      timer.current = 0;
      recordTotals(next);
      if (restore) {
        api.closeEditors();
        resetAssistant((n) => n + 1);
        show(false);
        for (const key of Object.keys(book) as (keyof Book)[])
          if (!(key in next)) delete book[key];
      }
      Object.assign(book, next);
      if (restore) {
        sessionTabs.previous = [];
        sessionTabs.next = [];
        sessionTabs.last = undefined;
        sessionTabs.positions.clear();
      }
      sessionTabs.reconcile(book);
      persistTabs();
      compose(false);
      popup(null);
      setStatus("已保存");
      redraw();
    },
    (i, from, to) => {
      flushSync(() => switchTo(i, "jump"));
      editor.current
        ?.chain()
        .focus()
        .setTextSelection({ from, to })
        .scrollIntoView()
        .run();
    },
  );
  function pauseWriting() {
    clearTimeout(idle.current);
    if (clock.pause()) scheduleSave();
  }
  function openCalendar() {
    pauseWriting();
    showCalendar(true);
  }
  const large =
    book.chapters.length > 180 || bodyTotal + roughTotal >= 1_000_000;
  function save() {
    return persistManuscript(false);
  }
  function savePending() {
    if (!large || timer.current || positionTimer.current || writeFailed.current)
      return persistManuscript(true);
    return true;
  }
  function persistManuscript(incremental: boolean) {
    clearTimeout(positionTimer.current);
    positionTimer.current = 0;
    clearTimeout(timer.current);
    timer.current = 0;
    let ok = false;
    try {
      const patch =
        large && incremental && !writeFailed.current
          ? changes.encode(book)
          : undefined;
      if (patch) ok = api.saveDelta(book.id, patch);
      if (!ok) {
        ok = api.save(book.id, JSON.stringify(book));
        if (ok) changes.checkpoint();
      }
    } catch {
      /* Keep pending edits in memory for retry on the next save. */
    }
    writeFailed.current = !ok;
    setStatus(
      !ok
        ? "保存失败，请导出备份"
        : rewards.flush()
          ? "已保存"
          : "书稿已保存，作者奖励未保存",
    );
    return ok;
  }
  function change() {
    changes.requireFull();
    scheduleSave();
  }
  function scheduleSave() {
    clearTimeout(positionTimer.current);
    positionTimer.current = 0;
    revisions.markDirty();
    redraw();
    setStatus("保存中…");
    if (!timer.current) timer.current = window.setTimeout(savePending, 650);
  }
  useLayoutEffect(() => {
    function keepPosition() {
      if (editor.current && !editor.current.isDestroyed)
        sessionTabs.remember(currentPlace());
      persistTabs();
    }
    function close(e: BeforeUnloadEvent) {
      keepPosition();
      pauseWriting();
      if (!save() || !flushDrafts.current() || !flushChat.current(false)) {
        e.preventDefault();
        return;
      }
      revisions.finish();
      api.writingSession("end", book.id);
    }
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        popup(null);
        compose(false);
        zen(false);
        show(false);
      }
    }
    window.addEventListener("beforeunload", close);
    window.addEventListener("keydown", keys);
    window.addEventListener("blur", keepPosition);
    window.addEventListener("blur", pauseWriting);
    window.addEventListener("blur", savePending);
    return () => {
      clearTimeout(timer.current);
      clearTimeout(positionTimer.current);
      window.removeEventListener("beforeunload", close);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("blur", keepPosition);
      clearTimeout(idle.current);
      window.removeEventListener("blur", pauseWriting);
      window.removeEventListener("blur", savePending);
    };
  }, []);
  function makeEditor(chapter: Chapter, isRough: boolean, secondary = false) {
    const key = isRough ? "rough" : "body";
    const pair = pool.current.get(chapter) ?? {};
    const cached = pair[key];
    // Refresh recency without rebuilding a Tiptap view for an inactive tab.
    if (cached) {
      pool.current.delete(chapter);
      pool.current.set(chapter, pair);
      if (parked.current.delete(cached))
        cached.mount(document.createElement("div"));
    }
    const label = (secondary ? "对照章" : "本章") + (isRough ? "粗稿" : "正文");
    if (cached && !cached.isDestroyed) {
      cached.setOptions({
        editorProps: {
          ...cached.options.editorProps,
          attributes: { "aria-label": label },
        },
      });
      if (!secondary && cached.isEditable === !!chapter.sealed)
        cached.setEditable(!chapter.sealed, false);
      return cached;
    }
    const created = new Editor({
      editable: !secondary && !chapter.sealed,
      element: document.createElement("div"),
      editorProps: {
        handleDOMEvents: rewards.events,
        attributes: {
          "aria-label": label,
        },
      },
      extensions: [
        StarterKit.configure({
          link: false,
          heading: false,
          codeBlock: false,
          blockquote: false,
          bulletList: false,
          orderedList: false,
          horizontalRule: false,
        }),
        Note,
        protection(chapter),
        writerFeatures,
        DetachedNotes,
        Placeholder.configure({
          placeholder: isRough
            ? "在这里写下本章粗稿…"
            : "在这里写下故事的第一句…",
        }),
      ],
      content: isRough ? chapter.rough?.body : chapter.body,
      onUpdate: ({ editor, transaction }) => {
        if (!book.chapters.includes(chapter)) return;
        const before = chapterWords(chapter, isRough);
        const oldText = isRough ? (chapter.rough?.text ?? "") : chapter.text;
        const body = editor.getJSON();
        const text = editor.getText({ blockSeparator: "\n" });
        if (isRough) chapter.rough = { body, text };
        else Object.assign(chapter, { body, text });
        const spot = position(editor, chapter, isRough);
        if (text !== oldText) sessionTabs.last = spot;
        sessionTabs.remember(spot);
        sessionTabs.retain(chapter.id!);
        if (text !== oldText) {
          const delta = chapterWords(chapter, isRough) - before;
          const current = isRough ? roughStats : bodyStats;
          current.words += delta;
          const edits = editorChange(transaction, oldText, text, delta);
          if (practice && !isRough && edits.added) practiced("body");
          if (!practice && (edits.added || edits.removed)) {
            book.lastWrittenAt = Date.now();
            const now = new Date();
            const ai = !!transaction.getMeta("aiAccepted");
            addChange(book.writing!, isRough, edits, ai, localDay(now));
            if (!ai) {
              if (transaction.getMeta("typedMark")) rewards.typedMark();
              const external = transaction.getMeta("uiEvent");
              clock.begin(
                current,
                isRough,
                now,
                external !== "paste" &&
                  external !== "drop" &&
                  !isHistoryTransaction(transaction),
              );
              clearTimeout(idle.current);
              idle.current = window.setTimeout(pauseWriting, idleLimit);
            }
          }
        }
        changes.edit(chapter);
        scheduleSave();
      },
      onBlur: pauseWriting,
      onFocus: ({ editor: active }) => {
        peerFocus.current = mountedPeer.current === active ? active : null;
      },
      onSelectionUpdate: ({ editor: active }) => {
        if (active === editor.current) refreshSelection((n) => n + 1);
      },
    });
    pair[key] = created;
    pool.current.set(chapter, pair);
    const p = sessionTabs.place(chapter.id!, isRough);
    if (p) selectPlace(created, p);
    return created;
  }
  function noteEditor(c: Chapter, rough: boolean) {
    const cached = pool.current.get(c)?.[rough ? "rough" : "body"];
    return cached && !cached.isDestroyed ? cached : makeEditor(c, rough);
  }
  function selectPlace(ed: Editor, p: Place) {
    const max = Math.max(1, ed.state.doc.content.size - 1);
    ed.commands.setTextSelection({
      from: Math.min(max, p.from),
      to: Math.min(max, p.to),
    });
  }
  function compareEditor(c: Chapter, r: boolean) {
    const ed = makeEditor(c, r, true);
    mountedPeer.current = ed;
    return {
      ed,
      top: sessionTabs.place(c.id!, r)?.top ?? 0,
      release: (top: number) => {
        if (!ed.isDestroyed) sessionTabs.remember(position(ed, c, r, top));
        if (mountedPeer.current === ed) mountedPeer.current = null;
        if (peerFocus.current === ed) peerFocus.current = null;
      },
    };
  }
  useLayoutEffect(() => {
    editors.current = {
      body: makeEditor(chapter, false),
      rough: makeEditor(chapter, true),
    };
  }, [chapter]);
  useLayoutEffect(
    () => () => {
      for (const pair of pool.current.values()) {
        pair.body?.destroy();
        pair.rough?.destroy();
      }
      pool.current.clear();
      persistTabs();
    },
    [],
  );
  // Keep both DOM views mounted when focus changes between this chapter's two manuscripts.
  const primaryRough = !paired && rough;
  useLayoutEffect(() => {
    const pair = editors.current!,
      main = primaryRough ? pair.rough : pair.body;
    const article = mount.current!.closest("article")!;
    const side = paired
      ? roughMount.current?.closest<HTMLElement>(".roughPane")
      : null;
    if (main.view.dom.parentElement !== mount.current)
      mount.current!.replaceChildren(main.view.dom);
    if (side && roughMount.current)
      roughMount.current.replaceChildren(pair.rough.view.dom);
    article.scrollTop = sessionTabs.place(chapter.id!, primaryRough)?.top ?? 0;
    if (side) side.scrollTop = sessionTabs.place(chapter.id!, true)?.top ?? 0;
    return () => {
      if (!main.isDestroyed)
        sessionTabs.remember(
          position(main, chapter, primaryRough, article.scrollTop),
        );
      if (side && !pair.rough.isDestroyed)
        sessionTabs.remember(
          position(pair.rough, chapter, true, side.scrollTop),
        );
    };
  }, [chapter, primaryRough, paired]);
  useLayoutEffect(() => {
    peerFocus.current = null;
    editor.current = rough ? editors.current!.rough : editors.current!.body;
    const tab = sessionTabs.tab(chapter.id!);
    if (tab) tab.rough = rough;
    compose(false);
    popup(null);
    setMemo("");
    redraw();
  }, [chapter, rough]);
  useLayoutEffect(() => {
    for (const ed of [editors.current?.body, editors.current?.rough])
      if (ed && !ed.isDestroyed && ed.isEditable === !!chapter.sealed)
        ed.setEditable(!chapter.sealed, false);
    const live = liveChapters;
    const recent = new Set([...pool.current.keys()].slice(-6));
    const ids = new Set(sessionTabs.tabs.map((t) => t.id));
    for (const [c, pair] of pool.current) {
      const keep = live.has(c) && ids.has(c.id!);
      if (keep && (recent.has(c) || c === chapter)) continue;
      for (const key of ["body", "rough"] as const) {
        const ed = pair[key];
        if (ed && ed !== mountedPeer.current) {
          if (keep) {
            if (parked.current.has(ed)) continue;
            if (undoDepth(ed.state) || redoDepth(ed.state)) {
              ed.unmount();
              parked.current.add(ed);
              continue;
            }
          }
          ed.destroy();
          delete pair[key];
        }
      }
      if (!pair.body && !pair.rough) pool.current.delete(c);
    }
    const highlight = revisions.highlight;
    for (const [c, pair] of pool.current) {
      for (const side of ["body", "rough"] as const) {
        const active = pair[side];
        if (!active || active.isDestroyed || !active.view.dom.isConnected)
          continue;
        const q =
          highlight &&
          highlight.rough === (side === "rough") &&
          (highlight.query.scope === "book" ||
            (highlight.query.scope === "chapter"
              ? c.id === highlight.chapter
              : c.volume === highlight.volume))
            ? highlight.query
            : undefined;
        syncFeatures(active, prefs, q?.term, q?.exact);
      }
    }
    const dest = sessionTabs.restore;
    if (
      !dest ||
      dest.id !== chapter.id ||
      dest.rough !== rough ||
      !editor.current
    )
      return;
    sessionTabs.restore = undefined;
    const ed = editor.current;
    selectPlace(ed, dest);
    ed.view.focus();
    const pane = ed.view.dom.closest<HTMLElement>("article,.roughPane");
    if (pane) pane.scrollTop = dest.top;
  });
  function switchMode(next: boolean) {
    if (rough === next) return;
    savePending();
    setRough(next);
    if (practice && next) practiced("rough");
  }
  const ed = editor.current,
    { from, to } = ed?.state.selection ?? { from: 0, to: 0 };
  const selected = ed?.state.doc.textBetween(from, to, "\n", "\n") ?? "";
  const list = ed ? notes(ed) : [];
  useLayoutEffect(() => filterNotes(""), [chapter.id, rough, reset]);
  const keyword = noteFilter.trim().toLowerCase();
  const visibleNotes =
    keyword && tab === 2
      ? list.filter(
          (n) =>
            n.memo.toLowerCase().includes(keyword) ||
            ed!.state.doc
              .textBetween(n.from, n.to, "\n")
              .toLowerCase()
              .includes(keyword),
        )
      : list;
  const active = list.find(
    (n) =>
      (from === to && from >= n.from && to <= n.to) ||
      (from === n.from && to === n.to),
  );
  const overlap = list.some((n) => from < n.to && to > n.from && n !== active);
  useLayoutEffect(() => {
    setMemo(active?.memo ?? "");
    chooseNote(active?.kind ?? "批注");
    markDone(!!active?.done);
  }, [
    active?.uid,
    active?.memo,
    active?.kind,
    active?.done,
    chapter.id,
    rough,
  ]);
  const excerpt = active
    ? ed!.state.doc.textBetween(active.from, active.to, "\n", "\n")
    : selected;
  function writeAnnotation(kind: NoteKind, body: string, done: boolean) {
    if (!ed || ed.isDestroyed || overlap) return;
    try {
      changeNote(ed, active ?? { from, to }, { kind, memo: body, done });
      if (practice) practiced("note");
      compose(false);
      popup(null);
      ed.view.focus();
    } catch (err) {
      alert(String(err));
    }
  }
  function showLockedSelection(
    target: Editor,
    item: { from: number; to: number },
  ) {
    // A sealed ProseMirror view cannot take the browser selection through
    // contenteditable. Mirror its own selection without making the text editable.
    if (!target.isEditable) {
      const view = target.view;
      view.dom.tabIndex = -1;
      view.dom.focus({ preventScroll: true });
      const a = view.domAtPos(item.from, 1),
        b = view.domAtPos(item.to, -1);
      window
        .getSelection()
        ?.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
      const first =
        a.node.nodeType === Node.TEXT_NODE
          ? a.node.parentElement
          : (a.node as HTMLElement);
      first?.scrollIntoView({ block: "nearest" });
    }
  }
  function annotation(event: NoteAction) {
    const item = event.item,
      index = book.chapters.findIndex((c) => c.id === item.chapterId),
      c = book.chapters[index];
    const manuscript = item.rough ? c?.rough : c;
    if (!manuscript || !editor.current)
      return alert("章节已变化，请重新打开批注。");
    const doc = editor.current.schema.nodeFromJSON(manuscript.body);
    if (!item.loose && !findMark(doc, item))
      return alert("这条批注或原文已变化，请重新核对。");
    if (event.op === "locate") {
      flushSync(() => {
        switchTo(index, "jump", item.rough);
        reveal(2);
        filterNotes("");
      });
      if (item.loose) {
        document
          .querySelector(".pendingNote")
          ?.scrollIntoView({ block: "nearest" });
        return;
      }
      const target = editor.current;
      target
        .chain()
        .focus()
        .setTextSelection({ from: item.from, to: item.to })
        .scrollIntoView()
        .run();
      showLockedSelection(target, item);
      return;
    }
    if (item.loose) return;
    const target = noteEditor(c, item.rough);
    if (!findMark(target.state.doc, item))
      return alert("原文已变化，请重新核对。");
    try {
      changeNote(
        target,
        item,
        event.op === "save"
          ? { kind: event.kind, memo: event.memo, done: event.done }
          : undefined,
      );
      if (!save()) alert("批注保存失败，请重试。");
    } catch (err) {
      alert(String(err));
    }
  }
  function locateSource(
    {
      chapterId,
      excerpt,
      kind,
      rough: sourceRough,
    }: import("../ai/chat/chatSources").ChatSource,
    note?: string,
  ) {
    if (
      note &&
      memo.trim() &&
      memo !== active?.memo &&
      !confirm("将审查建议填入批注框？当前未保存的批注内容会被替换。")
    )
      return;
    const index = book.chapters.findIndex((c) => c.id === chapterId);
    if (index < 0) {
      alert("来源章节已删除或移入回收站。");
      return;
    }
    flushSync(() => {
      switchTo(
        index,
        "jump",
        sourceRough ?? (kind === "本章粗稿" || kind === "粗稿批注"),
      );
    });
    const ed = editor.current;
    if (!ed || ed.isDestroyed) return;
    if (kind === "剧情" && excerpt) {
      const ranges: { line: string; pos: number }[] = [];
      ed.state.doc.forEach((node, pos) =>
        ranges.push({
          line: node.textBetween(0, node.content.size, "", "\n"),
          pos: pos + 1,
        }),
      );
      const content = ranges.map((r) => r.line).join("\n");
      const left = content.indexOf(excerpt);
      function offset(at: number) {
        for (const { line, pos } of ranges) {
          if (at <= line.length) return pos + at;
          at -= line.length + 1;
        }
        return ed!.state.doc.content.size - 1;
      }
      if (left >= 0 && content.indexOf(excerpt, left + 1) === -1) {
        const range = { from: offset(left), to: offset(left + excerpt.length) };
        flushSync(() => {
          ed.chain().focus().setTextSelection(range).scrollIntoView().run();
        });
        if (note) {
          if (notes(ed).some((n) => n.to > range.from && n.from < range.to)) {
            alert("已有批注，请手动整理，原批注已保留。");
            return;
          }
          flushSync(() => {
            zen(false);
            reveal(2);
            compose(true);
            setMemo(note);
          });
          input.current?.focus();
        }
        return;
      }
      alert("已打开章节，原句已改变或无法唯一定位。");
      return;
    }
    const needle = excerpt
      ?.split(/\r?\n/)
      .sort((a, b) => b.length - a.length)[0]
      ?.trim();
    let from = 1;
    let length = 0;
    if (needle)
      ed.state.doc.forEach((node, pos) => {
        const start = node
          .textBetween(0, node.content.size, "", "\n")
          .indexOf(needle);
        if (!length && start >= 0) {
          from = pos + 1 + start;
          length = needle.length;
        }
      });
    ed.chain()
      .focus()
      .setTextSelection({ from, to: from + length })
      .scrollIntoView()
      .run();
    if (needle && !length)
      alert("已打开来源章节。内容可能有改动，未找到原来的片段。");
  }
  function visitComment(
    comment: import("../edition/reading").ReaderComment,
    annotate: boolean,
  ) {
    const index = book.chapters.findIndex((c) => c.id === comment.chapterId);
    if (index < 0 || !comment.quote) return;
    if (
      annotate &&
      memo.trim() &&
      memo !== active?.memo &&
      !confirm("用这条段评替换尚未保存的批注输入？")
    )
      return;
    flushSync(() => {
      switchTo(index, "jump", false);
    });
    const body = editor.current;
    if (!body || body.isDestroyed) return;
    const matches: { from: number; to: number }[] = [];
    body.state.doc.forEach((node, pos) => {
      const raw = node.textBetween(0, node.content.size, "", "\n");
      let offset = 0;
      for (const line of raw.split("\n")) {
        if (line.trim() === comment.quote) {
          const from = pos + 1 + offset + line.indexOf(comment.quote);
          matches.push({ from, to: from + comment.quote.length });
        }
        offset += line.length + 1;
      }
    });
    if (matches.length !== 1) {
      alert("原段已修改或出现多次，无法唯一定位。请根据段评中的原文手动查找。");
      return;
    }
    const range = matches[0];
    flushSync(() => {
      body.chain().setTextSelection(range).scrollIntoView().run();
    });
    if (!annotate) {
      body.commands.focus();
      return;
    }
    if (notes(body).some((n) => n.to > range.from && n.from < range.to)) {
      alert("原段已有批注，已保留原批注。请手动整理后再保存。");
      return;
    }
    flushSync(() => {
      zen(false);
      reveal(2);
      compose(true);
      setMemo(`${comment.name} · ${comment.kind}\n${comment.text}`);
    });
    input.current?.focus();
    input.current?.scrollIntoView({ block: "nearest" });
  }
  function switchTo(
    i: number,
    kind: OpenKind = "keep",
    forcedMode?: boolean,
    dest?: Place,
  ) {
    const c = book.chapters[i];
    if (!c?.id) return;
    const id = c.id;
    const same = chapter === c;
    const next =
      forcedMode ??
      (kind === "tab" ? sessionTabs.tab(id)?.rough : undefined) ??
      rough;
    if (kind !== "travel" && (kind === "jump" || !same || next !== rough))
      sessionTabs.record(readPlace());
    sessionTabs.open(id, kind, next);
    if (!same || kind === "jump" || kind === "travel" || next !== rough) {
      compose(false);
      popup(null);
      if (kind !== "jump")
        sessionTabs.restore = dest ??
          sessionTabs.place(id, next) ?? {
            id,
            rough: next,
            from: 1,
            to: 1,
            top: 0,
          };
    }
    if (kind === "structure") recordTotals(book);
    book.index = i;
    if (kind === "structure") sessionTabs.reconcile(book);
    if (next !== rough) setRough(next);
    if (!same || kind === "structure") {
      // A clean navigation only moves book.index. Persist tabs immediately,
      // coalesce position writes, and never postpone actual manuscript edits.
      if (
        kind !== "structure" &&
        !timer.current &&
        !writeFailed.current &&
        large
      ) {
        clearTimeout(positionTimer.current);
        positionTimer.current = window.setTimeout(savePending, 1500);
      } else {
        revisions.markDirty();
        persistManuscript(kind !== "structure");
      }
      redraw();
    }
    tabsChanged();
  }
  function goById(id: string, kind: OpenKind) {
    const i = book.chapters.findIndex((c) => c.id === id);
    if (i >= 0) switchTo(i, kind);
  }
  function travel(dir: "previous" | "next" | "last") {
    const now = readPlace();
    const dest =
      dir === "last" ? sessionTabs.last : sessionTabs.travel(dir, now);
    if (!dest) {
      tabsChanged();
      return;
    }
    const index = book.chapters.findIndex((c) => c.id === dest.id);
    if (index < 0) return;
    if (dir === "last") sessionTabs.record(now);
    switchTo(index, "travel", dest.rough, dest);
  }
  function closeTab(id: string, how: CloseKind) {
    const next = sessionTabs.close(id, how, chapter.id!);
    if (next !== chapter.id) goById(next, "tab");
    else tabsChanged();
  }
  function savePreferences(next: EditorPrefs) {
    const issue = bindingIssue(next.keys);
    if (issue) throw Error(issue);
    try {
      localStorage.setItem(prefsKey, JSON.stringify(next));
    } catch {
      throw Error("本机设置未能保存，请检查可用空间。");
    }
    setPrefs(next);
  }
  function openEditorDesk(page: EditingDesk["page"]) {
    const target = peerFocus.current ?? editor.current;
    if (!target || target.isDestroyed || target.view.composing) return;
    for (const [c, pair] of pool.current) {
      if (target !== pair.body && target !== pair.rough) continue;
      popup(null);
      showDesk({
        editor: target,
        state: target.state,
        page,
        label: `${c.title || "未命名章节"} · ${target === pair.rough ? "粗稿" : "正文"}`,
      });
      return;
    }
  }
  function finishDesk() {
    showDesk(undefined);
    const target = desk?.editor;
    if (target)
      requestAnimationFrame(() => {
        if (!target.isDestroyed && target.view.dom.isConnected)
          target.view.focus();
      });
  }
  function editParagraph(target: Editor, action: ParagraphAction) {
    if (
      target.isDestroyed ||
      !target.isEditable ||
      !target.view.dom.isConnected
    )
      throw Error("稿件只读或已切换。");
    const tr = paragraphChange(target.state, action);
    if (!tr) return;
    if (action === "remove" && !revisions.checkpoint("format"))
      throw Error("备份失败，未删除段落。");
    target.view.dispatch(tr);
    target.view.dispatch(closeHistory(target.state.tr));
    target.view.focus();
  }
  const chapterKeys = useEffectEvent((event: KeyboardEvent) => {
    // A text selection can keep focus in ProseMirror when the toolbar opens.
    // Close its popover before the editor or focus mode handles Escape.
    if (event.key === "Escape" && !event.isComposing) {
      const panel = document.querySelector<HTMLElement>(
        ".formatPanel:popover-open",
      );
      if (panel) {
        event.preventDefault();
        event.stopPropagation();
        panel.hidePopover();
        return;
      }
    }
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.keyCode === 229 ||
      event.metaKey ||
      document.querySelector("dialog[open],.shade")
    )
      return;
    const key = keyOf(event);
    if (!key) return;
    const target = event.target;
    const editingView = [editor.current, mountedPeer.current].find(
      (ed) =>
        ed &&
        !ed.isDestroyed &&
        target instanceof Node &&
        ed.view.dom.contains(target),
    );
    if (editingView?.view.composing) return;
    const action = actions.find((a) => prefs.keys[a] === key);
    if (!action) {
      if (
        !event.repeat &&
        editingView &&
        editingView === editor.current &&
        /^Ctrl\+Alt\+[A-Z0-9]$/.test(key) &&
        book.quickEdits &&
        !checkCommands(book.quickEdits)
      ) {
        const command = book.quickEdits.find((c) => c.key === key.at(-1));
        if (command) {
          event.preventDefault();
          event.stopPropagation();
          launchEdit(command);
        }
      }
      return;
    }
    if (
      ["up", "down", "duplicate", "remove", "edit", "tidy"].includes(action) &&
      !editingView
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat && !["up", "down", "next", "previous"].includes(action))
      return;
    try {
      switch (action) {
        case "up":
        case "down":
        case "duplicate":
        case "remove":
          if (editingView?.isEditable) editParagraph(editingView, action);
          break;
        case "settings":
          openEditorDesk("编辑习惯");
          break;
        case "tidy":
          openEditorDesk("整理排版");
          break;
        case "typewriter":
          savePreferences({ ...prefs, typewriter: !prefs.typewriter });
          break;
        case "edit":
          if (editingView === editor.current) launchEdit();
          break;
        case "save":
          save();
          break;
        case "find":
        case "replace":
        case "lookup":
          revisions.openFind(action === "lookup");
          break;
        case "split":
          toggleSplit();
          break;
        case "next":
        case "previous": {
          const tabs = sessionTabs.tabs;
          const i = tabs.findIndex((t) => t.id === chapter.id);
          goById(
            tabs[
              (i + tabs.length + (action === "previous" ? -1 : 1)) % tabs.length
            ].id,
            "tab",
          );
          break;
        }
        case "jump":
          quick(true);
          break;
        case "last":
        case "back":
        case "forward":
          travel(
            action === "last"
              ? "last"
              : action === "back"
                ? "previous"
                : "next",
          );
          break;
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });
  useLayoutEffect(() => {
    window.addEventListener("keydown", chapterKeys, true);
    return () => window.removeEventListener("keydown", chapterKeys, true);
  }, []);
  useCast(
    book,
    revision,
    reset,
    config,
    save,
    change,
    revisions.checkpoint,
    locateSource,
  );
  const markPlot = usePlot(
    book,
    revision,
    reset,
    config,
    change,
    save,
    revisions.checkpoint,
    locateSource,
  );
  const assistantPrompts = useAssistantPrompts(book, demo === "prompt");
  const launchStudio = useStudio(
    book,
    assistantPrompts.prompts.preset,
    revision,
    reset,
    config,
    change,
    save,
    revisions.checkpoint,
    locateSource,
    memoryInUse,
  );
  const pending = ed && !ed.isDestroyed ? detached(ed.state.doc) : [];
  function markClick(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest("mark")) reveal(2);
  }
  function showContext(e: React.MouseEvent) {
    e.preventDefault();
    menuCommands(false);
    if (!editor.current?.view.dom.contains(e.target as Node)) return;
    const hit = editor.current.view.posAtCoords({
      left: e.clientX,
      top: e.clientY,
    });
    popup({
      at: hit?.pos ?? editor.current.state.selection.from,
      left: Math.min(innerWidth - 190, e.clientX),
      top: Math.max(
        6,
        Math.min(innerHeight - (excerpt.trim() ? 486 : 116), e.clientY),
      ),
    });
  }
  const splitHere = menu && (
    <button
      className="splitHere"
      disabled={chapter.sealed}
      onClick={() => {
        const at = menu.at ?? from;
        popup(null);
        organize({
          ids: [chapter.id!],
          command: {
            type: "split",
            at,
            rough,
            title: nextTitle(chapter, book.index + 2),
            other: false,
            outline: "keep",
            follow: true,
          },
        });
      }}
    >
      从此处拆分章节
    </button>
  );
  return (
    <div
      className="shell"
      data-practice={practice}
      style={{
        gridTemplateColumns: `min(23vw, ${left && !focus ? widths[0] : 0}px) minmax(0,1fr) min(32vw, ${rightVisible ? widths[1] : 0}px)`,
      }}
    >
      {practice && (
        <TutorialTour
          noteTarget={
            menu
              ? ".context"
              : tab === 2
                ? "section .noteFields"
                : rough
                  ? ".manuscriptSwitch"
                  : ".paper"
          }
          initial={tutorial.step}
          course={tutorial.course}
          book={book}
          revision={revision}
          save={save}
          chapters={book.chapters.length}
          prepare={(step) => {
            if (step === "lore") reveal(0);
            if (step === "body" || step === "rough") switchMode(false);
            if (step === "chapter" || step === "outline") {
              zen(false);
              L(true);
            }
          }}
        />
      )}
      {desk && (
        <EditorDialog
          desk={desk}
          preferences={prefs}
          close={finishDesk}
          stale={
            desk.editor.isDestroyed ||
            !desk.editor.view.dom.isConnected ||
            !desk.editor.state.doc.eq(desk.state.doc)
          }
          commit={(next) => {
            savePreferences(next);
            finishDesk();
          }}
          run={(action) => {
            if (!desk.editor.state.doc.eq(desk.state.doc))
              throw Error("原文已变化。");
            editParagraph(desk.editor, action);
            finishDesk();
          }}
          tidy={(preview) => {
            const target = desk.editor;
            if (
              target.isDestroyed ||
              !target.view.dom.isConnected ||
              !target.isEditable ||
              !target.state.doc.eq(desk.state.doc)
            )
              throw Error("原文或稿件状态已变化，请重新预览。");
            const tr = tidyChange(target.state, preview);
            if (!tr) throw Error("没有需要整理的段落。");
            if (!revisions.checkpoint("format"))
              throw Error("备份失败，未整理排版。");
            target.view.dispatch(tr);
            target.view.dispatch(closeHistory(target.state.tr));
            if (!save())
              alert("保存失败，已保留编辑器中的修改，请及时导出备份。");
            finishDesk();
          }}
        />
      )}
      {editing && (
        <EditDialog
          session={editing}
          preset={assistantPrompts.prompts.preset}
          configure={() => void changeModel("creation")}
          book={book}
          models={config}
          stale={
            !!chapter.sealed ||
            editing.whole.ed !== ed ||
            editing.whole.chapter !== chapter.id ||
            editing.whole.title !== chapter.title ||
            editing.whole.rough !== rough ||
            editing.whole.ed.isDestroyed ||
            !editing.whole.ed.state.doc.eq(editing.whole.doc)
          }
          close={() => {
            startEdit(undefined);
            editor.current?.commands.focus();
          }}
          saveCommands={(list) => {
            const issue = checkCommands(list);
            if (issue) throw Error(issue);
            const old = book.quickEdits;
            if (!revisions.checkpoint("manual"))
              throw Error("备份失败，未修改快捷指令。");
            book.quickEdits = list;
            if (!save()) {
              book.quickEdits = old;
              throw Error("保存失败，已保留原指令。");
            }
            redraw();
          }}
          write={(target, rows) => {
            applyManuscriptEdits(target, rows);
            startEdit(undefined);
            target.ed.commands.focus();
          }}
        />
      )}
      {rewrite && (
        <RewriteDialog
          target={rewrite}
          models={config}
          configure={() => void changeModel("creation")}
          close={() => revise(undefined)}
          stale={
            !!chapter.sealed ||
            rewrite.ed !== ed ||
            rewrite.chapter !== chapter.id ||
            rewrite.ed.isDestroyed ||
            !rewrite.ed.state.doc.eq(rewrite.doc)
          }
          accept={(text, append) => {
            if (
              rewrite.ed !== editor.current ||
              rewrite.chapter !== book.chapters[book.index].id ||
              rewrite.rough !== rough
            )
              return;
            try {
              guardChapter(book.chapters[book.index]);
              const tr = rewriteTransaction(rewrite, text, append);
              if (!revisions.checkpoint("ai"))
                throw Error("备份失败，改写未写入。");
              rewrite.ed.view.dispatch(tr.setMeta("aiAccepted", true));
              revise(undefined);
              if (!save())
                alert("书稿保存失败，修改仍在编辑器中，请及时备份。");
              rewrite.ed.commands.focus();
            } catch (err) {
              alert(String(err));
            }
          }}
        />
      )}
      {menu && (
        <div
          className="context"
          style={{
            left: menu.left,
            top: menu.top,
            maxHeight: `calc(100vh - ${menu.top + 8}px)`,
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          {!excerpt.trim() ? (
            <>
              {splitHere}
              <button
                onClick={() => {
                  popup(null);
                  progress(chapter.id!);
                }}
              >
                章节管理
              </button>
            </>
          ) : quickMenu ? (
            <>
              <button className="quickBack" onClick={() => menuCommands(false)}>
                ‹ 返回操作
              </button>
              {[
                ...(book.quickEdits && !checkCommands(book.quickEdits)
                  ? book.quickEdits
                  : []),
                ...builtins.slice(1),
              ].map((c) => (
                <button
                  className="quickChoice"
                  key={c.id}
                  title={c.prompt}
                  onClick={() => launchEdit(c)}
                >
                  <span>{c.name}</span>
                  {c.key && <small>Ctrl+Alt+{c.key}</small>}
                </button>
              ))}
            </>
          ) : (
            <>
              <button
                disabled={overlap}
                onClick={() => {
                  flushSync(() => {
                    popup(null);
                    zen(false);
                    reveal(2);
                    compose(true);
                  });
                  input.current?.focus();
                  input.current?.scrollIntoView({ block: "nearest" });
                }}
              >
                <MessageSquareText />
                {active ? "编辑批注" : overlap ? "批注范围重叠" : "添加批注"}
              </button>
              {!active && (
                <button
                  className="addBookmark"
                  disabled={overlap}
                  onClick={() => writeAnnotation("书签", "", false)}
                >
                  添加书签
                </button>
              )}
              {selected.trim() &&
                selected.length <= 200 &&
                !selected.includes("\n") && (
                  <button
                    className="lookupSelection"
                    title={`本书资料 (${keyLabel(prefs.keys.lookup)})`}
                    onClick={() => {
                      popup(null);
                      revisions.openFind(true);
                    }}
                  >
                    <Search />
                    查本书资料
                  </button>
                )}
              <button
                onClick={() => {
                  popup(null);
                  compose(false);
                  selectForAI((n) => n + 1);
                }}
              >
                <Sparkles /> 发送至 AI 对话
              </button>
              <div className="quickSplit">
                <button
                  className="coeditSelection"
                  title="逐处比较改动，按需接受或拒绝"
                  disabled={chapter.sealed}
                  onClick={() => launchEdit()}
                >
                  <FilePenLine />
                  协同改稿
                </button>
                <button title="快捷改稿指令" onClick={() => menuCommands(true)}>
                  ›
                </button>
              </div>
              <button
                className="rewriteSelection"
                title="把选段整体改写成另一版，可替换或追加"
                disabled={chapter.sealed}
                onClick={() => {
                  popup(null);
                  if (ed)
                    revise(
                      rewriteTarget(
                        ed,
                        active?.from ?? from,
                        active?.to ?? to,
                        rough,
                        book,
                        list,
                        assistantPrompts.prompts.preset,
                      ),
                    );
                }}
              >
                AI 局部改写
              </button>
              <button
                className="markPlot"
                onClick={() => {
                  popup(null);
                  markPlot(excerpt, rough);
                }}
              >
                标记为伏笔
              </button>
              <button
                className="saveSample"
                onClick={() => {
                  popup(null);
                  launchStudio({
                    type: "studioOpen",
                    page: "文风样本",
                    capture: {
                      kind: "文风样本",
                      title: chapter.title + " · 选段",
                      text: excerpt,
                      origin: {
                        chapter: chapter.id!,
                        rough,
                        label: chapter.title,
                        quote: excerpt,
                      },
                    },
                  });
                }}
              >
                存为文风样本
              </button>
              <button
                onClick={() => {
                  ed?.commands.focus();
                  document.execCommand("copy");
                  popup(null);
                }}
              >
                复制
              </button>
              {from === to ? (
                splitHere
              ) : (
                <button
                  className="chapterCmd"
                  disabled={!!chapter.sealed || !selected.trim()}
                  onClick={() => {
                    popup(null);
                    organize({
                      ids: [chapter.id!],
                      command: {
                        type: "excerpt",
                        from,
                        to,
                        rough,
                        destination: "",
                        front: false,
                        follow: true,
                      },
                    });
                  }}
                >
                  移动选段到其他章
                </button>
              )}
            </>
          )}
        </div>
      )}
      <aside style={{ visibility: left && !focus ? "visible" : "hidden" }}>
        <h2>
          <MotingMark size={29} />
          {practice ? "墨汀 · 练习" : "墨汀"}
          {!practice && (
            <button
              className="mtWriterHelp"
              title="教程中心 (F1)"
              aria-label="教程中心"
              onClick={() => api.tutorialCenter()}
            >
              <GraduationCap />
            </button>
          )}
        </h2>
        <button
          className="back"
          disabled={!!goal}
          onClick={() => {
            if (practice) {
              window.close();
              return;
            }
            pauseWriting();
            if (!goal && save()) {
              if (!flushDrafts.current()) {
                setStatus("AI 草稿保存失败，请在创作中重试或复制备份");
                return;
              }
              if (!flushChat.current(false)) {
                setStatus("AI 对话未能保存，请重试后再返回书架");
                return;
              }
              sessionTabs.remember(readPlace());
              persistTabs();
              revisions.finish();
              api.writingSession("end", book.id);
              back();
            }
          }}
        >
          <Library />
          {practice ? "退出练习" : "返回书架"}
        </button>
        <input
          className="book"
          aria-label="书名"
          placeholder="输入书名"
          value={book.title}
          onChange={(e) => {
            book.title = e.target.value;
            change();
          }}
        />
        <Directory
          rough={rough}
          checkpoint={revisions.checkpoint}
          book={book}
          blank={blank}
          go={switchTo}
          progress={progress}
          change={change}
        />
        <small>
          {book.volumes!.length} 卷　{book.chapters.length} 章
        </small>
        <ChapterOutline
          book={book}
          change={() => {
            if (practice) practiced("outline");
            sessionTabs.retain(chapter.id!);
            change();
          }}
          open={openOutline}
        />
        <button onClick={() => api.folder()}>
          <FolderOpen />
          书稿目录
        </button>
        <button
          className={demo ? "demoConfig" : undefined}
          disabled={practice && !demo}
          title={
            demo
              ? "教学演示 · 模型设置"
              : practice
                ? "练习不调用 AI"
                : "模型设置"
          }
          onClick={() => show(true)}
        >
          <Settings2 />
          模型设置
        </button>
      </aside>
      {edition && ed && !ed.isDestroyed && (
        <EditionDialog
          key={edition}
          picked={exportIds}
          exportProject={(includePreset) => {
            pauseWriting();
            if (!save()) throw Error("保存书稿失败，已取消导出。");
            if (!flushDrafts.current())
              throw Error("AI 草稿未能保存，已取消导出。");
            if (!flushChat.current())
              throw Error("AI 对话未能保存或读取，已取消导出。");
            return api.exportProject(book.id, includePreset);
          }}
          book={book}
          rough={rough}
          reading={edition === "reading"}
          schema={ed.schema}
          revision={revision}
          close={() => {
            if (practice && edition === "export") practiced("export");
            setEdition(undefined);
            chooseExport(undefined);
          }}
          annotate={(s, kind, memo) => {
            const c = book.chapters.find((c) => c.id === s.chapter);
            if (!c || (s.rough ? c.rough?.body : c.body) !== s.body)
              throw Error("稿件已变动，请重新选择原文。");
            const target = noteEditor(c, s.rough);
            if (
              target.state.doc.textBetween(s.from, s.to, "\n", "\n") !== s.text
            )
              throw Error("原文已变化，请重新选择。");
            changeNote(
              target,
              { from: s.from, to: s.to },
              { memo, kind, done: false },
            );
            if (!save())
              throw Error("保存失败，标记仍留在编辑器中，请返回写作台重试。");
          }}
          edit={(id, isRough, start, end) => {
            const index = book.chapters.findIndex((c) => c.id === id);
            if (index < 0) return alert("原章节已移除。");
            flushSync(() => {
              setEdition(undefined);
              switchTo(index, "jump", isRough);
            });
            const target = editor.current;
            if (!target || target.isDestroyed) return;
            const max = Math.max(1, target.state.doc.content.size - 1);
            target
              .chain()
              .focus()
              .setTextSelection({
                from: Math.min(start, max),
                to: Math.min(end, max),
              })
              .scrollIntoView()
              .run();
          }}
        />
      )}
      {calendar && (
        <WritingCalendar
          book={book}
          today={day}
          rough={rough}
          change={change}
          close={() => showCalendar(false)}
        />
      )}
      {progressFor && (
        <ProgressDialog
          book={book}
          initial={progressFor}
          organize={organize}
          output={(ids) => {
            progress("");
            chooseExport(ids);
            setEdition("export");
          }}
          checkpoint={revisions.checkpoint}
          change={change}
          close={() => progress("")}
        />
      )}
      {chapterPlan && ed && !ed.isDestroyed && (
        <ChapterPlanDialog
          request={chapterPlan}
          book={book}
          schema={ed.schema}
          close={() => organize(undefined)}
          commit={(plan) => {
            if (!flushDrafts.current())
              throw Error("AI 草稿保存失败，请重试后再整理章节。");
            pauseWriting();
            revisions.organize(plan);
            if (plan.focusRough !== undefined) setRough(plan.focusRough);
            if (
              plan.deleted ||
              chapterPlan.command.type === "merge" ||
              chapterPlan.command.type === "split" ||
              chapterPlan.command.type === "excerpt"
            )
              compare(null);
            organize(undefined);
            progress("");
          }}
        />
      )}
      {quickOpen && (
        <QuickChapter
          book={book}
          close={() => quick(false)}
          go={(id) => {
            quick(false);
            goById(id, "keep");
          }}
        />
      )}
      <main>
        <ChapterTabs
          shortcuts={prefs.keys}
          book={book}
          session={sessionTabs}
          hidden={focus}
          travel={travel}
          go={goById}
          close={closeTab}
          changed={tabsChanged}
          quick={() => quick(true)}
          compare={(id) => {
            setCompareTarget({
              id,
              rough: sessionTabs.tab(id)?.rough ?? false,
            });
            compare("chapter");
          }}
        />
        <header className="writerActions">
          <button
            title="撤销"
            onClick={() => undoTarget()?.chain().focus().undo().run()}
          >
            <Undo2 />
          </button>
          <button
            title="重做"
            onClick={() => undoTarget()?.chain().focus().redo().run()}
          >
            <Redo2 />
          </button>
          <div className="manuscriptSwitch" role="group" aria-label="切换稿件">
            <button
              aria-pressed={!rough}
              onClick={() => {
                switchMode(false);
                if (paired) editors.current?.body.commands.focus();
              }}
            >
              正文
            </button>
            <button
              aria-pressed={rough}
              onClick={() => {
                switchMode(true);
                if (paired) editors.current?.rough.commands.focus();
              }}
            >
              粗稿
            </button>
          </div>
          <button
            className="splitToggle"
            title={`双栏对照 (${keyLabel(prefs.keys.split)})`}
            aria-label="双栏对照"
            aria-pressed={!!split}
            onClick={toggleSplit}
          >
            <Columns2 />
            <span>双栏</span>
          </button>
          <button
            className="openCoedit"
            disabled={chapter.sealed}
            title={`AI 协同改稿 (${keyLabel(prefs.keys.edit)})`}
            onClick={() => launchEdit()}
          >
            <FilePenLine />
            <span>改稿</span>
          </button>
          <button
            data-tool="find"
            title={`查找与替换 (${keyLabel(prefs.keys.find)} / ${keyLabel(prefs.keys.replace)}) · 本书资料 (${keyLabel(prefs.keys.lookup)})`}
            onClick={() => revisions.openFind()}
          >
            <Search />
            <span>查找替换</span>
          </button>
          <button
            data-tool="history"
            title="版本历史与回收站"
            onClick={() => api.openTool("history")}
          >
            <History />
            <span>版本历史</span>
          </button>
          <i />
          <button
            className="openReading"
            title="连续阅读"
            onClick={() => setEdition("reading")}
          >
            <BookOpen />
            <span>通读</span>
          </button>
          <button
            className="openPublish"
            title="导出作品"
            onClick={() => setEdition("export")}
          >
            <Download />
            <span>导出</span>
          </button>
          <FormatControls
            book={book}
            change={change}
            settings={() => openEditorDesk("编辑习惯")}
            hint={keyLabel(prefs.keys.settings)}
            typewriter={prefs.typewriter}
          />
          <button title="专注模式" onClick={() => zen(!focus)}>
            {focus ? <Minimize2 /> : <Maximize2 />}
          </button>
        </header>
        {chapter.sealed && (
          <div className="phaseHint">
            已定稿 · 正文与粗稿受保护
            <button
              className="phaseUnlock"
              onClick={() => progress(chapter.id!)}
            >
              管理保护
            </button>
          </div>
        )}
        <CompareDesk
          book={book}
          source={split}
          select={compare}
          rough={rough}
          roughMount={roughMount}
          create={compareEditor}
          compareTarget={compareTarget}
          change={() => {
            sessionTabs.retain(chapter.id!);
            change();
          }}
          draftHost={setDraftHost}
          activate={switchMode}
          context={showContext}
          mark={markClick}
        >
          <article>
            <div className="paper">
              <input
                aria-label="章名"
                readOnly={!!chapter.sealed}
                placeholder="输入章节标题"
                value={chapter.title}
                onChange={(e) => {
                  if (chapter.sealed) return;
                  sessionTabs.retain(chapter.id!);
                  chapter.title = e.target.value;
                  changes.edit(chapter);
                  scheduleSave();
                }}
              />
              <div
                ref={mount}
                style={
                  {
                    "--face": style.font,
                    "--size": style.size + "px",
                    "--lineHeight": style.line,
                    "--gap": style.gap + "em",
                    "--indent": style.indent + "em",
                    "--spacing": style.spacing + "px",
                  } as React.CSSProperties
                }
                onFocusCapture={() => {
                  if (paired) switchMode(false);
                }}
                onClick={markClick}
                onContextMenu={showContext}
              />
            </div>
          </article>
        </CompareDesk>
        {goal && (
          <div className="progress">
            {goal.rough ? "粗稿" : "正文"}写作锁定　
            {Math.max(0, goalStats.words - goal.start)} / {goal.words} 字
            <button onClick={() => lock(null)}>紧急解除</button>
          </div>
        )}
        {left && !focus && (
          <div
            className="grip start"
            onPointerDown={(e) => drag(e, 0)}
            onPointerMove={(e) => move(e, 0)}
          />
        )}
        {rightVisible && (
          <div
            className="grip end"
            onPointerDown={(e) => drag(e, 1)}
            onPointerMove={(e) => move(e, 1)}
          />
        )}
        <button
          className="edge start"
          title={left && !focus ? "收起目录" : "展开目录"}
          onClick={() => {
            if (focus) R(false);
            L(focus || !left);
            zen(false);
          }}
        >
          {left && !focus ? <ChevronsLeft /> : <ChevronsRight />}
        </button>
        <button
          className="edge end"
          title={rightVisible ? "收起右栏" : "展开右栏"}
          onClick={() => {
            if (focus) L(false);
            if (split) toggleTools(!rightVisible);
            else R(focus || !right);
            zen(false);
          }}
        >
          {rightVisible ? <ChevronsRight /> : <ChevronsLeft />}
        </button>
        <footer className="wordBar">
          <span className={status.includes("失败") ? "error" : "saveState"}>
            {status === "已保存" && <Check />}
            {status}
          </span>
          {revisions.backupError && (
            <span className="error">备份失败，请检查书稿目录</span>
          )}
          <i />
          {selected && <span>选中 {count(selected).toLocaleString()} 字</span>}
          <span>
            本章{rough && "粗稿"}{" "}
            {chapterWords(chapter, rough).toLocaleString()} 字
          </span>
          <span className="bookTotal">
            全书{rough && "粗稿"} {total.toLocaleString()} 字
          </span>
          <button
            className="dailyTotal openCalendar"
            onClick={openCalendar}
            data-negative={today < 0}
            title={`查看写作日历 · 本书今日${mode}净增，删除和撤销会扣回`}
          >
            <CalendarDays />
            今日净增 {today.toLocaleString()} 字
          </button>
        </footer>
      </main>
      <section
        style={{ visibility: rightVisible ? "visible" : "hidden" }}
        className={writing ? "writing" : ""}
      >
        <div className="tabs">
          {["工具箱", "AI 助手", "批注"].map((t, i) => (
            <button
              key={i}
              className={demo && i === 1 ? "demoAssistant" : undefined}
              disabled={practice && !demo && i === 1}
              title={
                i === 1
                  ? demo
                    ? "打开教学演示"
                    : practice
                      ? "练习不调用 AI"
                      : "打开独立 AI 助手窗口"
                  : undefined
              }
              aria-pressed={i === 1 ? undefined : i === tab}
              onClick={() => {
                if (i === 1) return api.openTool("chat");
                compose(false);
                panel(i);
              }}
            >
              {t}
              {i === 1 && <ExternalLink size={13} />}
              {i === 2 && list.length + pending.length
                ? " " + (list.length + pending.length)
                : ""}
            </button>
          ))}
        </div>
        <div hidden={tab !== 0}>
          <Tools
            rough={rough}
            goalWords={goalStats.words}
            outlineFocus={outlineFocus}
            checkpoint={revisions.checkpoint}
            book={book}
            change={change}
            stats={stats}
            annotation={annotation}
            reviewGo={(id, mode) => {
              const i = book.chapters.findIndex((c) => c.id === id);
              if (i >= 0) switchTo(i, "jump", mode);
            }}
            reviewTools={revisions}
            rememberJump={rememberJump}
            jumpProof={(hit, note) => {
              if (
                note &&
                memo.trim() &&
                memo !== active?.memo &&
                !confirm("用检查结果替换尚未保存的批注输入？")
              )
                return;
              const index = book.chapters.findIndex((c) => c.id === hit.id);
              if (index < 0) return;
              flushSync(() => switchTo(index, "jump"));
              const target = editor.current;
              if (!target || target.isDestroyed) return;
              let offset = 0,
                start = -1;
              target.state.doc.forEach((node, pos) => {
                const text = node.textBetween(0, node.content.size, "", "\n");
                const local = hit.at - offset;
                if (local >= 0 && text.startsWith(hit.text, local))
                  start = pos + 1 + local;
                offset += text.length + 1;
              });
              if (start < 0) return alert("原文无法定位，请重新检查。");
              const range = { from: start, to: start + hit.text.length };
              flushSync(() => {
                target.chain().setTextSelection(range).scrollIntoView().run();
              });
              if (!note) {
                if (target.isEditable) target.view.focus();
                else showLockedSelection(target, range);
                return;
              }
              if (
                notes(target).some(
                  (n) => n.to > range.from && n.from < range.to,
                )
              )
                return alert(
                  "这里已有批注或书签，已保留原标记。请核对原文后手动整理。",
                );
              flushSync(() => {
                reveal(2);
                compose(true);
                chooseNote("待核对");
                markDone(false);
                setMemo(note);
              });
              input.current?.focus();
              input.current?.scrollIntoView({ block: "nearest" });
            }}
            total={total}
            status={revisions.backupError ? "备份失败，请检查书稿目录" : status}
            save={save}
            ed={ed}
            goal={goal}
            lock={lock}
          />
        </div>
        <div hidden={tab !== 2}>
          <h3>
            <MessageSquareText />
            {mode}批注
            <button
              className="openNotes"
              title="全书批注与修订工作台"
              aria-label="放大批注管理"
              onClick={() => api.openTool("notes")}
            >
              <Maximize2 />
              全书批注与修订
            </button>
          </h3>
          <small>
            {active
              ? "正在编辑已标记的文字"
              : selected
                ? "已选中 " + count(selected) + " 字 · 右键可添加批注"
                : `选中${mode}后右键添加批注，或点击高亮查看批注。`}
          </small>
          <div className="noteFields">
            <select
              aria-label="批注类型"
              value={noteKind}
              onChange={(e) => chooseNote(e.target.value as NoteKind)}
            >
              {noteKinds.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={doneNote}
                onChange={(e) => markDone(e.target.checked)}
              />
              已处理
            </label>
          </div>
          <textarea
            aria-label={mode + "批注"}
            ref={input}
            placeholder={
              noteKind === "书签"
                ? "书签说明可以留空"
                : "写下修改要求，例如少些心理描写，保留最后一句。"
            }
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
          <header>
            <button
              className="outlined"
              disabled={
                !excerpt.trim() ||
                (!memo.trim() && noteKind !== "书签") ||
                overlap
              }
              onClick={() => writeAnnotation(noteKind, memo, doneNote)}
            >
              <MessageSquareText />
              {noteKind === "书签"
                ? active
                  ? "更新书签"
                  : "保存书签"
                : active
                  ? "更新批注"
                  : "保存批注"}
            </button>
            {active && (
              <button
                onClick={() =>
                  ed!
                    .chain()
                    .focus()
                    .setTextSelection({ from: active.from, to: active.to })
                    .unsetMark("note")
                    .run()
                }
              >
                移除标记
              </button>
            )}
          </header>
          {overlap && <small>选段与已有批注重叠，请重新选择。</small>}
          {tab === 2 && (
            <button
              className="outlined sendNoteToChat"
              disabled={!excerpt.trim()}
              onClick={() => {
                selectForAI((n) => n + 1);
                compose(false);
              }}
            >
              发送至 AI 对话 <Sparkles />
            </button>
          )}
          <div hidden={tab !== 2}>
            <hr />
            <h4>
              本章批注 · {keyword ? `${visibleNotes.length} / ` : ""}
              {list.length}
            </h4>
            {!!list.length && (
              <input
                type="search"
                className="noteFilter"
                placeholder="搜索批注或原文"
                aria-label="搜索批注或原文"
                value={noteFilter}
                onChange={(e) => filterNotes(e.target.value)}
              />
            )}
            {keyword && !!list.length && !visibleNotes.length && (
              <small>没有匹配的批注</small>
            )}
            {visibleNotes.map((n) => (
              <button
                className="note"
                key={n.from}
                onClick={() => {
                  rememberJump();
                  ed!
                    .chain()
                    .focus()
                    .setTextSelection({ from: n.from, to: n.to })
                    .scrollIntoView()
                    .run();
                }}
              >
                {n.done ? "✓ " : ""}
                {n.kind !== "批注" ? `${n.kind} · ` : ""}
                {n.memo ||
                  ed!.state.doc.textBetween(n.from, n.to, " ").slice(0, 60)}
              </button>
            ))}
            {!list.length && <small>保存批注后，可在这里跳回原文。</small>}
            {pending.length > 0 && (
              <>
                <h4>待确认 · {pending.length}</h4>
                <small>整章改写后未能唯一定位。选中新原文后可重新关联。</small>
                {pending.map((n, i) => (
                  <div className="note pendingNote" key={i}>
                    <blockquote>{n.text}</blockquote>
                    {n.done ? "已处理 · " : ""}
                    {n.kind ?? "批注"}　{n.memo}
                    <header>
                      <button
                        disabled={
                          chapter.sealed ||
                          !selected.trim() ||
                          !!active ||
                          overlap
                        }
                        onClick={() => resolveNote(ed!, i, true)}
                      >
                        关联选段
                      </button>
                      <button
                        disabled={chapter.sealed}
                        onClick={() => resolveNote(ed!, i, false)}
                      >
                        已处理
                      </button>
                    </header>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
        {editors.current && (
          <Assistant
            library={assistantPrompts}
            draftHost={draftHost}
            commitBatch={(prepare, undo) => {
              if (!flushDrafts.current()) throw Error("请先保存创作草稿。");
              if (document.querySelector("dialog[open],.shade"))
                throw Error("请先关闭写作台中正在编辑的窗口。");
              pauseWriting();
              const next = prepare();
              revisions.commitBatch(next, undo);
              compare(null);
              return next;
            }}
            applyComposition={applyComposition}
            applyManuscriptEdits={applyManuscriptEdits}
            onEditRequest={(prompt) =>
              launchEdit({ ...builtins[0], prompt }, false)
            }
            flushChat={flushChat}
            flushDrafts={flushDrafts}
            revision={revision}
            book={book}
            ed={editors.current.body}
            list={
              ed === editors.current.body ? list : notes(editors.current.body)
            }
            roughEd={editors.current.rough}
            roughList={
              ed === editors.current.rough ? list : notes(editors.current.rough)
            }
            rough={rough}
            switchMode={switchMode}
            change={change}
            save={save}
            locate={locateSource}
            visitComment={visitComment}
            selection={excerpt}
            memo={active || writing ? memo : ""}
            checkpoint={revisions.checkpoint}
            model={config.model}
            models={config}
            configure={(task="chat") => demo ? show(true) : void changeModel(task, "chat")}
            selectNote={selectNote}
            openOutline={openOutline}
            reset={reset}
          />
        )}
      </section>
      {modal && (
        <ModelDialog
          config={config}
          saved={(next) => {
            setConfig(next);
            if (demo) practiced("connected");
          }}
          close={() => show(false)}
        />
      )}
    </div>
  );
}
function App() {
  const [book, open] = useState<Book | null>(() =>
    practice
      ? (api.load().books.find((b: Book) => b.id === "book" && !b.broken) ??
        null)
      : null,
  );
  const [first, welcoming] = useState(tutorial.welcome);
  const [review, inspect] = useState(false);
  useLayoutEffect(() => {
    document.title = practice
      ? "墨汀 · 教程练习"
      : book
        ? "墨汀 · 写作台"
        : "墨汀 · 我的书架";
    if (practice) return;
    function help(e: KeyboardEvent) {
      if (e.key === "F1" && !e.isComposing) {
        e.preventDefault();
        if (!e.repeat && !document.querySelector(".mtWelcome[open]")) {
          const topic =
            document.querySelector<HTMLElement>("dialog[open] [data-help]")
              ?.dataset.help ??
            document.querySelector<HTMLElement>(".shelf .hubTitle [data-help]")
              ?.dataset.help;
          api.tutorialCenter(isHelpTopic(topic) ? topic : undefined);
        }
      }
    }
    window.addEventListener("keydown", help, true);
    return () => window.removeEventListener("keydown", help, true);
  }, [book]);
  if (practice && !book)
    return (
      <div className="mtPracticeError">
        练习书稿无法读取。请在教程中心重置示例。
        <button onClick={() => window.close()}>关闭练习</button>
      </div>
    );
  return book ? (
    <Writer book={book} review={review} back={() => open(null)} />
  ) : (
    <Shelf
      welcome={first}
      open={(b, review = false) => {
        welcoming(false);
        inspect(review);
        open(b);
      }}
      blank={blank}
    />
  );
}
void startAppearance();
createRoot(document.getElementById("root")!).render(<App />);
