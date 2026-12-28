import { overview, type ReviewReport } from "../revision/reviewOverview";
import { idleLimit, type Session } from "../editor/writingStats";
import { editRound, reviewView, type ReviewAction } from "../revision/reviewDesk";
import { bookNotes, type NoteAction } from "../editor/notesData";
import { useProof } from "../proof/useProof";
import {
  useEffect,
  useState,
  useMemo,
  useLayoutEffect,
  useEffectEvent,
  useRef,
} from "react";
import { X, Plus } from "lucide-react";
import type { Book } from "../library/shelf";
import type { Editor } from "@tiptap/core";
import { combineEntries, entryStamp } from "../story/analysisReview";
import { EntryDelete } from "./EntryDelete";
import {
  plugins,
  type EntryAction,
  type EntryFocus,
  type EntryKind,
  type ToolEvent,
  type ToolId,
  type ToolView,
} from "./plugins";
import { hookList, validPlot } from "../story/plot";
import { toolIcons } from "./toolIcons";
import {
  referencesFor,
  collectionsFor,
  fieldsFor,
  findWords,
  validNumbers,
} from "./toolData";
import "./tools.css";
import { useLayouts, updateLayout } from "../appearance/layoutStore";

const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export type Goal = { words: number; start: number; rough: boolean };
export function Tools({
  rough,
  goalWords,
  outlineFocus,
  checkpoint,
  book,
  change,
  save,
  stats,
  annotation,
  reviewGo,
  reviewTools,
  jumpProof,
  rememberJump,
  ed,
  goal,
  lock,
  total,
  status,
}: {
  rough: boolean;
  goalWords: number;
  outlineFocus: number;
  checkpoint: import("../revision/revisions").Checkpoint;
  book: Book;
  change: () => void;
  save: () => boolean;
  stats: Session;
  annotation: (e: NoteAction) => void;
  reviewGo: (id: string, rough?: boolean) => void;
  reviewTools: Pick<
    ReturnType<typeof import("../revision/useRevisions").useRevisions>,
    "captureReview" | "compareReview" | "openFind"
  >;
  rememberJump: () => void;
  jumpProof: (hit: import("../proof/proof").ProofHit, note?: string) => void;
  ed: Editor | null;
  goal: Goal | null;
  lock: (goal: Goal | null) => void;
  total: number;
  status: string;
}) {
  const [consistencyFocus, focusConsistency] = useState(0);
  const [reviewNotice, reviewFeedback] = useState<{
    message?: string;
    error?: string;
  }>({});
  const job = useRef<AbortController | undefined>(undefined);
  const [report, showReport] = useState<ReviewReport>();
  function dismissOverview() {
    job.current?.abort();
    job.current = undefined;
    showReport(undefined);
  }
  useEffect(() => () => job.current?.abort(), []);
  async function loadOverview(
    event: Extract<ReviewAction, { op: "overview" }>,
  ) {
    dismissOverview();
    const controller = new AbortController();
    job.current = controller;
    const { token, rough: roughDraft } = event;
    try {
      const row = book.revisionDesk?.rounds.find((r) => r.id === event.id);
      if (
        !ed ||
        ed.isDestroyed ||
        !row?.snapshot ||
        row.id !== book.revisionDesk?.active ||
        row.snapshot !== event.key
      )
        throw Error("轮次已变化，请重新打开总览。");
      const source = window.desk.version(book.id, row.snapshot);
      if (!source) throw Error("本轮快照不可用，请检查版本历史或重新存快照。");
      const rows = await overview(
        source,
        book,
        row,
        roughDraft,
        ed.schema,
        controller.signal,
      );
      if (!controller.signal.aborted) showReport({ token, rows });
    } catch (e) {
      if (!controller.signal.aborted)
        showReport({
          token,
          rows: [],
          error: e instanceof Error ? e.message : "无法读取快照。",
        });
    }
  }
  function review(event: ReviewAction) {
    try {
      reviewFeedback({});
      if (event.op === "overview") return void loadOverview(event);
      if (event.op === "dismissOverview") return dismissOverview();
      if (event.op === "go") return reviewGo(event.chapter, event.rough);
      if (event.op === "consistency") {
        focusConsistency((n) => n + 1);
        return window.desk.openTool("words");
      }
      if (event.op === "versions") return window.desk.openTool("history");
      if (event.op === "replace") return reviewTools.openFind();
      if (event.op === "compare") {
        const row = book.revisionDesk?.rounds.find((r) => r.id === event.id);
        if (
          !row?.snapshot ||
          row.id !== book.revisionDesk?.active ||
          (event.key !== undefined && event.key !== row.snapshot) ||
          (!event.previewOnly &&
            !book.chapters.some((c) => c.id === event.chapter))
        )
          throw Error("请选择有效的章节和修订快照。");
        reviewTools.compareReview(
          row.snapshot,
          event.chapter,
          event.rough,
          event.previewOnly,
        );
        return;
      }
      const prior = book.revisionDesk;
      const next = editRound(book, event, reviewTools.captureReview);
      book.revisionDesk = next;
      change();
      if (!save()) {
        book.revisionDesk = prior;
        change();
        throw Error("修订进度保存失败，已撤销这次进度修改。");
      }
      if (event.op === "snapshot")
        reviewFeedback({ message: "已保存全书快照，可在版本历史中查看星标。" });
    } catch (e) {
      reviewFeedback({
        error: e instanceof Error ? e.message : "操作失败，请重试。",
      });
    }
  }
  const [open, setOpen] = useState<ToolId[]>([]),
    [now, tick] = useState(Date.now);
  const reminders = useMemo(
    () =>
      book.plot && validPlot(book.plot)
        ? hookList(
            book.plot,
            book.chapters.map((c) => ({ id: c.id!, title: c.title })),
            book.chapters[book.index].id!,
          ).filter((x) => x.alert).length
        : 0,
    [book.plot, book.index, book.chapters],
  );
  const proofView = useProof(book, rough, change, jumpProof);
  const lastViews = useRef(new Map<ToolId, string>());
  const collections = collectionsFor(book);
  const [focus, setFocus] = useState<
    Partial<Record<"ideas" | "lore", EntryFocus>>
  >({});
  function revealEntry(kind: EntryKind, id: string) {
    const tool = kind === "ideas" ? "ideas" : "lore";
    setFocus((prev) => ({
      ...prev,
      [tool]: { kind, id, token: (prev[tool]?.token ?? 0) + 1 },
    }));
  }
  function updateEntry(event: EntryAction) {
    const { kind } = event;
    const list = collections[kind];
    if (event.type === "newEntry") {
      // Reuse an untouched blank instead of accumulating empty drafts.
      let entry = list.find(
        (e) =>
          !e.rules &&
          !e.title &&
          !e.content &&
          !e.draft?.title &&
          !e.draft?.content,
      );
      if (!entry) {
        entry = { id: crypto.randomUUID(), title: "", content: "" };
        if (kind === "ideas") entry.draft = { title: "", content: "" };
        list.unshift(entry);
        change();
      }
      revealEntry(kind, entry.id);
      return;
    }
    const entry = list.find((e) => e.id === event.id);
    // A stale edit from an open window must never recreate a removed item.
    if (!entry) return;
    if (event.type === "mergeEntries") {
      const other = list.find((e) => e.id === event.other);
      const merged = other && combineEntries(entry, other);
      if (
        !other ||
        !merged ||
        entryStamp(entry) !== event.stamp ||
        entryStamp(other) !== event.otherStamp
      ) {
        alert("资料已变化，请重新核对合并预览。");
        return;
      }
      if (!checkpoint("delete", { kind, id: other.id, title: other.title }))
        return;
      merged.mergeToken = crypto.randomUUID();
      collections[kind] = list
        .filter((e) => e !== other)
        .map((e) => (e === entry ? merged : e));
      if (!save()) collections[kind] = list;
      else revealEntry(kind, entry.id);
      change();
      return;
    }
    if (event.type === "rules") {
      entry.rules = event.rules;
      change();
      return;
    }
    if (event.type === "writeEntry") {
      if (event.mergeToken !== entry.mergeToken) return;
      const { title, content } = event.text;
      if (typeof title !== "string" || typeof content !== "string") return;
      if (kind !== "ideas") Object.assign(entry, { title, content });
      else if (
        entry.title &&
        entry.title === title &&
        entry.content === content
      )
        delete entry.draft;
      else entry.draft = { title, content };
      change();
      return;
    }
    if (
      event.type === "deleteEntry" &&
      !checkpoint("delete", {
        kind,
        id: entry.id,
        title: (entry.draft ?? entry).title,
      })
    )
      return;
    const rest = list.filter((e) => e !== entry);
    if (event.type === "saveIdea") {
      const draft = entry.draft;
      if (!draft?.title.trim() || !draft.content.trim()) {
        save();
        return;
      }
      rest.unshift({
        id: entry.id,
        ...draft,
        ...(entry.bookmark && { bookmark: entry.bookmark }),
      });
    }
    collections[kind] = rest;
    change();
    // Display only successfully committed ideas and keep drafts on IO errors.
    if (!save()) collections[kind] = list;
  }
  function openIdea(id?: string) {
    if (id) revealEntry("ideas", id);
    else updateEntry({ type: "newEntry", kind: "ideas" });
    window.desk.openTool("ideas");
  }
  const [lockMode, chooseLock] = useState<"lock" | "random">("lock");
  const [timerMode, chooseTimer] = useState<"alarm" | "pom">("alarm");
  const settingFor = (id: ToolId) =>
    id === "lock" ? lockMode : id === "alarm" ? timerMode : id;
  const [alarm, remind] = useState(0),
    [pom, start] = useState<{
      work: number;
      rest: number;
      rounds: number;
      end: number;
      round: number;
      break: boolean;
    } | null>(null),
    [notice, say] = useState("");

  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const messages = [];
    if (alarm && now >= alarm) {
      messages.push("定时提醒时间到了");
      remind(0);
    }
    if (pom && now >= pom.end) {
      const done = !pom.break && pom.round >= pom.rounds;
      messages.push(
        done
          ? "番茄钟已完成"
          : pom.break
            ? "休息结束，开始写作"
            : "专注结束，休息一下",
      );
      start(
        done
          ? null
          : {
              ...pom,
              round: pom.round + Number(pom.break),
              break: !pom.break,
              end: now + 60000 * (pom.break ? pom.work : pom.rest),
            },
      );
    }
    if (messages.length) {
      say(messages.join(" · "));
      window.desk.notify(messages.join(" · "));
    }
  }, [now, alarm, pom]);
  const elapsed = Math.floor((now - stats.start) / 1000),
    active = Math.floor(
      (stats.active +
        Math.max(0, Math.min(idleLimit, now - stats.last)) *
          Number(!!stats.last)) /
        1000,
    );
  const chapter = book.chapters[book.index];
  const mode = rough ? "粗稿" : "正文";
  const doc = ed && !ed.isDestroyed ? ed.state.doc : undefined;
  const dictionary = open.includes("words") ? (book.tools?.words ?? "") : "";
  const hits = useMemo(() => findWords(doc, dictionary), [doc, dictionary]);
  const remaining = (end: number) =>
    clock(Math.max(0, Math.ceil((end - now) / 1000)));
  const countdown = alarm ? remaining(alarm) : undefined;
  const focusTime = pom
    ? `第 ${pom.round} 轮 · ${pom.break ? "休息" : "专注"} ${remaining(pom.end)}`
    : undefined;
  const progress = goal
    ? `${goal.rough ? "粗稿" : "正文"}写作锁定　${Math.max(0, goalWords - goal.start)} / ${goal.words} 字`
    : undefined;

  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (
      [
        "history",
        "draft",
        "prompts",
        "personas",
        "chat",
        "memory",
        "studio",
        "plot",
        "cast",
      ].includes(id)
    )
      return;
    if (id === "find" && event.type === "goSource") {
      const r = event.row;
      const kind =
        r.kind === "随笔"
          ? "ideas"
          : r.kind === "人物"
            ? "people"
            : r.kind === "世界观"
              ? "world"
              : null;
      if (kind && collections[kind].some((x) => x.id === r.id)) {
        revealEntry(kind, r.id);
        window.desk.openTool(kind === "ideas" ? "ideas" : "lore");
      }
      return;
    }
    if (id === "find") return;
    const setting = settingFor(id);
    switch (event.type) {
      case "settingMode":
        if (
          id === "lock" &&
          !goal &&
          (event.mode === "lock" || event.mode === "random")
        )
          chooseLock(event.mode);
        if (id === "alarm" && (event.mode === "alarm" || event.mode === "pom"))
          chooseTimer(event.mode);
        break;
      case "ready":
        lastViews.current.delete(id);
        setOpen((ids) => [...ids.filter((x) => x !== id), id]);
        break;
      case "closed":
        if (id === "words") focusConsistency(0);
        if (id === "notes") dismissOverview();
        lastViews.current.delete(id);
        setOpen((ids) => ids.filter((x) => x !== id));
        save();
        break;
      case "mergeEntries":
      case "rules":
      case "newEntry":
      case "writeEntry":
      case "deleteEntry":
      case "saveIdea":
        if (
          (id === "ideas" && event.kind === "ideas") ||
          (id === "lore" &&
            event.type !== "saveIdea" &&
            (event.kind === "world" || event.kind === "people"))
        )
          updateEntry(event);
        break;
      case "save":
        save();
        break;
      case "edit": {
        if (!fieldsFor(setting, book).some((f) => f.key === event.key)) return;
        (book.tools ??= {})[event.key] = event.value;
        change();
        break;
      }
      case "start": {
        if ((id !== "alarm" && id !== "lock") || event.mode !== setting) return;
        const fields = fieldsFor(setting, book);
        if (!validNumbers(setting, fields)) return;
        const [a, b, c] = fields.map((f) => Number(f.value));
        const startTime = Date.now();
        tick(startTime);
        if (id === "lock" && !goal)
          lock({
            rough,
            start: stats.words,
            words:
              setting === "lock"
                ? a
                : a + Math.floor(Math.random() * (b - a + 1)),
          });
        if (setting === "alarm" && !alarm) remind(startTime + a * 60000);
        if (setting === "pom" && !pom)
          start({
            end: startTime + a * 60000,
            round: 1,
            break: false,
            work: a,
            rest: b,
            rounds: c,
          });
        break;
      }
      case "stop":
        if (event.mode !== setting) return;
        if (id === "lock") lock(null);
        if (setting === "alarm") remind(0);
        if (setting === "pom") start(null);
        break;
      case "review":
        if (id === "notes") review(event);
        break;
      case "annotation":
        if (id === "notes") annotation(event);
        break;
      case "jump": {
        if (
          id !== "words" ||
          !ed ||
          ed.isDestroyed ||
          chapter.id !== event.chapterId
        )
          return;
        const { from, to, text } = event.item;
        if (
          !hits.some((h) => h.from === from && h.to === to && h.text === text)
        )
          return;
        rememberJump();
        ed.chain()
          .focus()
          .setTextSelection({ from, to })
          .scrollIntoView()
          .run();
        break;
      }
    }
  });
  useLayoutEffect(() => window.desk.onTool(receive), []);
  useLayoutEffect(() => {
    for (const id of open) {
      const state: ToolView = {
        rough,
        id,
        book: book.title || "未命名小说",
        status,
        fields: fieldsFor(settingFor(id), book),
      };
      if (
        id === "words" ||
        id === "notes" ||
        id === "outline" ||
        id === "lore"
      ) {
        const volume = book.volumes?.find((v) => v.id === chapter.volume);
        state.chapter = `${volume?.title || "未命名卷"} · ${chapter.title || "未命名章节"}`;
        state.chapterId = chapter.id;
        if (id === "notes" || id === "words") state.chapter += ` · ${mode}`;
      }
      if (id === "ideas" || id === "lore") {
        state.collections =
          id === "ideas"
            ? { ideas: collections.ideas }
            : { world: collections.world, people: collections.people };
        state.focus = focus[id];
        if (id === "lore")
          state.references = referencesFor(
            [...collections.world, ...collections.people],
            rough ? (chapter.rough?.text ?? "") : chapter.text,
          );
      }
      if (id === "outline") state.outlineFocus = outlineFocus;
      if (id === "words") {
        state.matches = hits;
        state.proof = { ...proofView(), consistencyFocus };
      }
      if (id === "notes" && ed && !ed.isDestroyed) {
        state.annotations = bookNotes(book, ed.schema);
        state.review = { ...reviewView(book), ...reviewNotice, report };
      }
      if (id === "rate") state.total = total;
      if (id === "lock") {
        state.mode = lockMode;
        state.running = progress;
      }
      if (id === "alarm") {
        state.mode = timerMode;
        state.running = timerMode === "alarm" ? countdown : focusTime;
        state.otherRunning = !!(timerMode === "alarm" ? focusTime : countdown);
      }
      // Scan results are immutable for a given token. Avoid serializing all excerpts on every timer tick.
      const key = JSON.stringify(
        state.proof
          ? {
              ...state,
              proof: { ...state.proof, result: !!state.proof.result },
            }
          : state,
      );
      if (key === lastViews.current.get(id)) continue;
      lastViews.current.set(id, key);
      window.desk.updateTool(state);
    }
  });

  const { current: layout } = useLayouts();
  const shortcuts = layout.tools.filter((id) => !layout.hidden.includes(id));
  const ideas = layout.ideaList ? collections.ideas.filter((e) => e.title) : [];
  const metrics = [
    ["本次净增", stats.words.toLocaleString()],
    [
      "字 / 分",
      Math.round((stats.words * 60) / Math.max(60, active)).toLocaleString(),
    ],
    ["码字时间", clock(active)],
    ["空闲时间", clock(Math.max(0, elapsed - active))],
  ];
  return (
    <div className="toolbox">
      {shortcuts.length > 0 ? (
        <>
          <div className="plugins">
            {shortcuts.map((id) => {
              const Icon = toolIcons[id];
              const [label, title] = plugins[id];
              return (
                <button
                  key={id}
                  data-tool={id}
                  title={title}
                  aria-label={title}
                  aria-pressed={open.includes(id)}
                  onClick={() => window.desk.openTool(id)}
                >
                  <Icon />
                  <span>{label}</span>
                  {id === "plot" && reminders > 0 && (
                    <small
                      className="plotBadge"
                      title={reminders + " 条伏笔提醒"}
                    >
                      {reminders > 99 ? "99+" : reminders}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <small>插件入口已隐藏，可在「编辑设置 → 自定义布局」中恢复。</small>
      )}
      {countdown && (
        <button
          className="running"
          onClick={() => {
            chooseTimer("alarm");
            window.desk.openTool("alarm");
          }}
        >
          定时提醒 · {countdown}
        </button>
      )}
      {focusTime && (
        <button
          className="running"
          onClick={() => {
            chooseTimer("pom");
            window.desk.openTool("alarm");
          }}
        >
          {focusTime}
        </button>
      )}
      {notice && (
        <button onClick={() => say("")}>
          {notice}
          <X />
        </button>
      )}
      <header className="statTitle">
        <span>实时统计</span>
        <button
          onClick={() => {
            if (!updateLayout({ ...layout, metrics: !layout.metrics }))
              say("未能保存布局，请检查本机存储空间。");
          }}
        >
          {layout.metrics ? "隐藏" : "显示"}
        </button>
      </header>
      {layout.metrics && (
        <>
          <div className="metrics">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <strong data-negative={label === "本次净增" && stats.words < 0}>
                  {value}
                </strong>
              </div>
            ))}
          </div>
          <small>按{mode}净增统计，停笔 30 秒后计为空闲。</small>
        </>
      )}
      {layout.ideaList && (
        <>
          <header className="statTitle ideaHeader">
            <span>
              灵感随笔 <small>{ideas.length}</small>
            </span>
            <button onClick={() => openIdea()}>
              <Plus />
              新建随笔
            </button>
          </header>
          <div className="ideaList">
            {!ideas.length && <small>保存随笔后，可以在这里查看和修改。</small>}
            {ideas.map((entry) => (
              <div className="ideaCard" key={entry.id}>
                <button
                  className="ideaPreview"
                  onClick={() => openIdea(entry.id)}
                  title={`编辑随笔「${entry.title}」`}
                >
                  <strong>{entry.title}</strong>
                  <small>{entry.content.slice(0, 160)}</small>
                </button>
                <EntryDelete
                  kind="ideas"
                  compact
                  entry={entry}
                  remove={() =>
                    updateEntry({
                      type: "deleteEntry",
                      kind: "ideas",
                      id: entry.id,
                    })
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
