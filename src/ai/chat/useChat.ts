import {
  batchLimit,
  batchSources,
  batchRequest,
  prepareBatchEdit,
  undoBatchEdit,
  validBatchLog,
  type BatchSource,
} from "./batchWriting";
import {
  compositionIssue,
  composeAnchor,
  compositionRequest,
  compositionReply,
  editComposition,
  type ComposeAnchor,
  type Composition,
  type WritingTask,
} from "./composition";
import { practiced } from "../../tutorial/tutorial";
import { demoReply, splitFacts } from "../../tutorial/tutorialDemo";
import {
  editTarget,
  editTransaction,
  type EditTarget,
  type Suggestion,
} from "../creation/coedit";
import {
  acceptedIndexes,
  writingIssue,
  writingPreview,
  writingRequest,
  writingReply,
  type WritingPlan,
} from "./writing";
import {
  protectedMessage,
  protectExisting,
} from "../../editor/chapterProgress";
import {
  runWork,
  workPreview,
  sumUsage,
  workPrompt,
  defaultWork,
  reserve,
  type PendingWork,
  type WorkOptions,
} from "./workAgent";
import {
  initialScope,
  scopedThread,
  validScope,
  validDraft,
} from "./workSession";
import { InputMeter } from "../models/tokenEstimate";
import { prepareBatch, undoBatch, validWorkLog, staleRows } from "./workData";
import { styleReview } from "../../proof/styleProfile";
import { reviewDraft, reviewPreferences, reviewStamp } from "../../proof/proof";
import { takeResources } from "./lookup";
import { modelPicker } from "../models/modelPicker";
import {
  useState,
  useMemo,
  useRef,
  useEffect,
  useLayoutEffect,
  useEffectEvent,
} from "react";
import {
  readerBook,
  changedScope,
  reviewPlan,
  mergeReviews,
  parseReviews,
  type ReviewRequest,
  type ReaderComment,
} from "../../edition/reading";
import {
  combinedSampling,
  validSampling,
  type Sampling,
} from "../models/sampling";
import type { Usage } from "../models/usage";
import type { Book } from "../../library/shelf";
import type { Editor } from "@tiptap/core";
import { readQuotes, type RangeNote } from "../creation/ai";
import type { ToolEvent, ToolId } from "../../tools/plugins";
import type { Checkpoint } from "../../revision/revisions";
import { eventFacts, validPlot } from "../../story/plot";
import {
  containsNote,
  acceptLore,
  matchingEntries,
  entryStamp,
} from "../../story/analysisReview";
import { collectionsFor } from "../../tools/toolData";
import { chatCatalog, resolvePicks, type ChatSource } from "./chatSources";
import { usePersonas } from "../prompts/usePersonas";
import type { usePrompts } from "../prompts/usePrompts";
import {
  chosen,
  post,
  newThread,
  branchThread,
  firstReading,
  loadLibrary,
  planChat,
  summaryPlan,
  type Library,
  type Message,
  type Action,
  type ChatView,
  type Thread,
  type Variant,
  type RequestPlan,
} from "./chatModel";
const api = window.desk;
export type Props = {
  flushChat: React.RefObject<(requireReadable?: boolean) => boolean>;
  commitBatch: (prepare: () => Book, undo: boolean) => Book;
  applyComposition: (target: EditTarget, draft: Composition) => void;
  applyManuscriptEdits: (target: EditTarget, rows: Suggestion[]) => boolean;
  onEditRequest: (text: string) => void;
  revision: number;
  book: Book;
  ed: Editor;
  list: RangeNote[];
  roughEd: Editor;
  roughList: RangeNote[];
  rough: boolean;
  switchMode: (rough: boolean) => void;
  selection: string;
  memo: string;
  checkpoint: Checkpoint;
  model: string;
  models: import("../models/profiles").ModelView;
  configure: (task?: import("../models/modelPicker").ModelTask) => void;
  selectNote: number;
  openOutline: () => void;
  reset: number;
  change: () => void;
  save: () => boolean;
  visitComment: (c: ReaderComment, annotate: boolean) => void;
  locate: (source: ChatSource) => void;
};
type Options = Props & {
  show: boolean;
  prompts: ReturnType<typeof usePrompts>;
  onCreate: (text: string) => void;
  onQuote: () => void;
};
export function useChat({
  flushChat,
  applyManuscriptEdits,
  commitBatch,
  applyComposition,
  switchMode,
  onEditRequest,
  reset,
  openOutline,
  book,
  revision,
  ed,
  list,
  roughEd,
  roughList,
  rough,
  selection,
  memo,
  checkpoint,
  model,
  models,
  configure,
  selectNote,
  change,
  save,
  locate,
  visitComment,
  show,
  prompts,
  onCreate,
  onQuote,
}: Options) {
  const [{ lib, blocked }, setLibrary] = useState(() => {
    const raw = api.chatLoad(book.id);
    const loaded = loadLibrary(raw);
    if (models.demo === "model" && raw === undefined && loaded)
      loaded.threads[0].fixed = ["本章内容"];
    return { lib: loaded ?? loadLibrary(undefined)!, blocked: !loaded };
  });
  const [failed, fail] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(""),
    [stream, setStream] = useState("");
  const [notice, tell] = useState(""),
    [error, report] = useState("");
  const [draft, setDraft] = useState(""),
    [serial, bump] = useState(0),
    [terms, setTerms] = useState("");
  const drafts = useRef(new Map<string, string>());
  const [preview, previewPlan] = useState<RequestPlan>();
  const current = useRef<{
    id: string;
    stop: boolean;
    partial: string;
    review?: boolean;
    work?: boolean;
  } | null>(null);
  const thread = lib.threads.find((t) => t.id === lib.active)!;
  const [mode, chooseWork] = useState<WorkOptions>(defaultWork);
  const work = useMemo(
    () => ({ ...mode, scope: lib.workScope ?? initialScope }),
    [mode, lib.workScope],
  );
  const pending = thread.reading
    ? undefined
    : lib.pending?.find((p) => p.thread === thread.id);
  const stale = useMemo(
    () => (pending ? staleRows(book, pending) : []),
    [book, revision, pending?.id],
  );
  const writing = !thread.reading && work.mode === "对话写作";
  const manuscript = thread.reading
    ? undefined
    : lib.writing?.find((p) => p.thread === thread.id);
  const composition = thread.reading
    ? undefined
    : lib.compositions?.find((c) => c.thread === thread.id);
  const [choice, chooseTask] = useState<WritingTask>();
  const [selectionIds, setSelectionIds] = useState<string[]>([]);
  const batchIds = useMemo(
    () => manuscript?.batch?.map((c) => c.id) ?? selectionIds,
    [manuscript?.batch, selectionIds],
  );
  useLayoutEffect(() => setSelectionIds([]), [thread.id, rough, reset]);
  function withComposition(item?: Composition) {
    const compositions = (lib.compositions ?? []).filter(
      (p) => p.thread !== thread.id,
    );
    if (item) compositions.push(item);
    return { ...lib, compositions };
  }
  function withWriting(item?: WritingPlan) {
    const plans = (lib.writing ?? []).filter((p) => p.thread !== thread.id);
    if (item) plans.push(item);
    return { ...lib, writing: plans };
  }
  const special = !thread.reading && work.mode !== "普通对话";
  const prior = work.mode === "作品管理" ? pending : undefined;
  function withPending(item?: PendingWork) {
    const plans = (lib.pending ?? []).filter((p) => p.thread !== thread.id);
    if (item) plans.push(item);
    return { ...lib, pending: plans };
  }
  useLayoutEffect(() => {
    chooseWork(
      !thread.reading && !models.demo && (manuscript || composition)
        ? { ...defaultWork, mode: "对话写作" }
        : defaultWork,
    );
  }, [reset, thread.id]);
  const chapter = book.chapters[book.index];
  const active = show && open;
  function writingTarget() {
    const editor = rough ? roughEd : ed;
    if (editor.isDestroyed || !chapter.id) throw Error("请等待当前章打开。");
    return editTarget(
      editor,
      chapter.id,
      chapter.title,
      rough,
      rough ? roughList : list,
      false,
    );
  }
  const target = useMemo(() => {
    if (
      !writing ||
      !active ||
      !chapter.id ||
      (rough ? roughEd : ed).isDestroyed
    )
      return;
    return writingTarget();
  }, [
    writing,
    active,
    chapter.id,
    chapter.title,
    rough,
    ed,
    roughEd,
    revision,
  ]);
  const blank = !!target && target.doc.textContent.length === 0;
  const task: WritingTask =
    composition?.task ??
    (manuscript
      ? manuscript.batch
        ? "跨章改稿"
        : "改稿"
      : (choice ?? (blank ? "起稿" : "改稿")));
  const batch = writing && task === "跨章改稿";
  const batchState = useMemo(() => {
    if (!batch || !target) return;
    try {
      return {
        sources: batchSources(
          book,
          target.doc.type.schema,
          batchIds,
          rough,
          manuscript,
        ),
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [batch, target, book, batchIds, rough, manuscript, revision]);
  useLayoutEffect(() => chooseTask(undefined), [thread.id, reset, writing]);
  useLayoutEffect(
    () => chooseTask((old) => (old === "跨章改稿" ? old : undefined)),
    [chapter.id, rough],
  );
  function issueFor(edit?: EditTarget) {
    if (!edit) return "请等待当前章打开。";
    if (task === "跨章改稿")
      return (
        batchState?.error ?? (batchState?.sources ? "" : "请选择要改写的章节。")
      );
    if (task !== "改稿") return compositionIssue(book, edit, task, composition);
    return chapter.sealed ? protectedMessage : writingIssue(edit, manuscript);
  }
  const problem = writing ? issueFor(target) : "";
  const fullPreview = useMemo(() => {
    if (
      !manuscript ||
      !target ||
      problem ||
      !manuscript.rows.some((r) => r.choice === "接受")
    )
      return;
    try {
      if (manuscript.batch) {
        const next = prepareBatchEdit(book, target.doc.type.schema, manuscript);
        return {
          text: next.chapters
            .flatMap((c, i) =>
              c === book.chapters[i]
                ? []
                : [
                    `「${c.title}」${manuscript.rough ? "粗稿" : "正文"}\n${(manuscript.rough ? c.rough : c)?.text ?? ""}`,
                  ],
            )
            .join("\n\n"),
        };
      }
      const doc = editTransaction(target, manuscript.rows).doc;
      return { text: doc.textBetween(0, doc.content.size, "\n", "\n") };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }, [manuscript, target, problem, book]);
  const { preset, presets } = prompts;
  const overrides = combinedSampling(
    thread.reading ? undefined : preset.sampling,
    thread.sampling,
  );
  const voices = usePersonas(book, models);
  const { persona } = voices;
  const scoped = useMemo(
    () => (thread.reading ? readerBook(book, thread.reading) : book),
    [book, revision, thread.reading],
  );
  const catalog = useMemo(
    () =>
      active && scoped ? chatCatalog(scoped, !thread.reading && rough) : [],
    [scoped, revision, active, rough, thread.reading],
  );
  const chapters = useMemo(() => {
    if (!active) return [];
    const volumes = new Map(book.volumes?.map((v) => [v.id, v.title]));
    return book.chapters.map((c, i) => ({
      id: c.id!,
      title: [volumes.get(c.volume ?? ""), c.title || `第${i + 1}章`]
        .filter(Boolean)
        .join(" · "),
      size: c.text?.trim().length ?? 0,
      roughSize: c.rough?.text?.trim().length ?? 0,
      sealed: !!c.sealed,
    }));
  }, [book, revision, active]);
  const readId = thread.reading?.at(-1) ?? chapter.id!;
  const updateDraft = (text: string, force = false) => {
    setDraft(text);
    setTerms("");
    if (force) bump((n) => n + 1);
  };
  const quotes = () => {
    const editor = rough ? roughEd : ed;
    return !thread.reading &&
      thread.fixed.includes("本章批注") &&
      !editor.isDestroyed
      ? readQuotes(editor, rough ? roughList : list)
      : [];
  };
  function write(next: Library) {
    if (blocked) return false;
    const ok = api.chatSave(book.id, next);
    fail(!ok);
    setLibrary({ lib: next, blocked: false });
    return ok;
  }
  useLayoutEffect(() => {
    flushChat.current = (requireReadable = true) =>
      (!requireReadable || !blocked) && (!failed || write(lib));
    return () => {
      flushChat.current = () => true;
    };
  }, [flushChat, blocked, failed, lib]);
  function commit(t: Thread) {
    return write({
      ...lib,
      threads: lib.threads.map((old) => (old.id === t.id ? t : old)),
    });
  }
  function switchTo(threads: Thread[], id: string) {
    chooseWork(defaultWork);
    drafts.current.set(thread.id, draft);
    updateDraft(drafts.current.get(id) ?? "", true);
    write({ ...lib, active: id, threads });
  }
  // The writer owns the only network request. Closing the pop-out leaves it running.
  useLayoutEffect(() => {
    let timer = 0;
    const off = api.onChatChunk((id, delta) => {
      const job = current.current;
      if (!job || job.id !== id || job.stop || job.review || job.work) return;
      job.partial += delta;
      if (!timer)
        timer = window.setTimeout(() => {
          timer = 0;
          if (current.current === job) setStream(job.partial);
        }, 45);
    });
    return () => {
      clearTimeout(timer);
      off();
      if (current.current) api.chatStop(current.current.id);
      current.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    if (selectNote && selection) {
      onQuote();
      if (thread.reading) {
        tell(
          "初读对话不自动接收编辑器选段和批注。请切回作者助手，或自行粘贴已公开的内容。",
        );
        return;
      }
      const selectionBlock = [
        `【${chapter.title} · ${rough ? "粗稿选段" : "选段"}】\n${selection}`,
        memo && `【批注】${memo}`,
      ]
        .filter(Boolean)
        .join("\n\n");
      if (containsNote(draft, selectionBlock))
        return tell("输入框已有这段选文和批注。");
      updateDraft(
        [draft, selectionBlock].filter(Boolean).join("\n\n") + "\n",
        true,
      );
    }
  }, [selectNote]);
  // Edits mutate the book in place. Refresh after the writer renders, without scanning on each keystroke.
  function buildPlan(
    base: Thread,
    question: string,
    keywords: string,
    meter?: InputMeter,
    edit = target,
    sources = batchState?.sources,
  ): RequestPlan {
    if (writing) {
      const issue = issueFor(edit);
      if (issue || !edit)
        return {
          messages: [],
          sources: [],
          used: 0,
          blocked: true,
          warning: issue,
        };
      const req =
        task === "跨章改稿"
          ? batchRequest(sources!, manuscript)
          : task === "改稿"
            ? writingRequest(edit, manuscript)
            : compositionRequest(edit, task, composition);
      const basePlan = planChat(
        book,
        quotes(),
        {
          ...base,
          ...(task === "跨章改稿"
            ? {
                fixed: [],
                picked: [],
                auto: false,
                previous: 0,
                memory: undefined,
              }
            : { fixed: base.fixed.filter((k) => k !== "本章内容") }),
          limit: Math.max(
            0,
            base.limit - req.rules.length - req.body.length - 16,
          ),
        },
        preset,
        question,
        "",
        rough,
        persona,
        meter,
      );
      const result = writingPreview(basePlan, req, base.limit, meter);
      if (task === "跨章改稿" && result.blocked)
        result.warning = "所选章节与对话超出预算，请减少章节或调高上下文预算。";
      return result;
    }
    if (!special)
      return planChat(
        book,
        quotes(),
        base,
        preset,
        question,
        keywords,
        rough,
        persona,
        meter,
      );
    const prompt = workPrompt(book, base, work, prior);
    const input = planChat(
      book,
      quotes(),
      {
        ...scopedThread(book, base, work.scope, rough),
        limit: reserve(base.limit, prompt),
      },
      preset,
      question,
      "",
      rough,
      persona,
      meter,
    );
    if (input.messages.length) meter?.add("作品检索规则", prompt);
    return workPreview(base, prompt, input);
  }
  const refresh = useEffectEvent(() => {
    const meter = new InputMeter();
    const plan = buildPlan(thread, draft.trim(), terms, meter);
    previewPlan({ ...plan, tokens: meter.report(plan.messages) });
  });
  useEffect(() => {
    previewPlan(undefined);
    if (!active || busy || blocked) return;
    const timer = window.setTimeout(refresh, 220);
    return () => clearTimeout(timer);
  }, [
    active,
    thread,
    draft,
    preset,
    busy,
    terms,
    revision,
    blocked,
    rough,
    persona,
    work,
    target,
    batchState,
    manuscript,
    composition,
    task,
    prior,
  ]);

  // One isolated request per reader. Persist completed rounds before starting the next.
  async function review(request: ReviewRequest) {
    if (!model) {
      configure();
      return;
    }
    const job = { id: "", stop: false, partial: "", review: true };
    let next = lib;
    let completed = 0;
    current.current = job;
    try {
      if (!scoped || request.chapterId !== readId)
        throw Error("当前章节或阅读范围已变动，请重新打开试读。");
      const plans = reviewPlan(
        scoped,
        request,
        voices.library.personas,
        thread.limit,
      );
      if (request.smart && request.previous) {
        const details = plans
          .map((p) => p.persona.name + "\n" + p.allocation.join("\n"))
          .join("\n\n");
        if (!confirm("确认按以下前文分配试读？\n" + details)) return;
      }
      for (const { persona: reader, messages, lines } of plans) {
        job.id = crypto.randomUUID();
        setBusy(`试读 ${completed + 1}/${plans.length} · ${reader.name}`);
        const raw = await api.chatAsk(job.id, messages, "模拟读者");
        if (current.current !== job || job.stop) throw Error();
        const comments = parseReviews(
          raw,
          request.chapterId,
          reader,
          lines,
          request.kinds,
        );
        next = {
          ...next,
          comments: mergeReviews(next.comments ?? [], comments),
        };
        if (!write(next)) return;
        completed++;
      }
      tell(`${completed} 位读者完成试读，段评已保存。`);
    } catch (e) {
      if (current.current !== job) return;
      if (job.stop) tell(`已停止，保留了 ${completed} 位读者的反馈。`);
      else
        report(
          (completed ? `已保存 ${completed} 位读者的反馈。` : "") +
            (e instanceof Error ? e.message : String(e)),
        );
    } finally {
      if (current.current === job) {
        current.current = null;
        setBusy("");
      }
    }
  }
  async function run(
    kind: "send" | "retry" | "summary" | "research",
    text = "",
    index = -1,
  ) {
    if (current.current || blocked) return;
    if (!scoped) {
      report(changedScope);
      return;
    }
    if (!(kind === "summary" ? models.summaryModel : model)) {
      configure(kind === "summary" ? "summary" : "chat");
      return;
    }
    if (
      models.demo &&
      (special || thread.reading || !(kind === "send" || kind === "retry"))
    )
      return report("教学演示只提供普通对话的预写回复。");
    const job = {
      id: crypto.randomUUID(),
      stop: false,
      partial: "",
      work: special && (kind === "send" || kind === "retry"),
    };
    let updated = thread;
    let plan: RequestPlan | undefined;
    current.current = job;
    let replace = -1;
    let through = 0;
    let messages: Message[];
    let usage: Usage = {},
      applied: Sampling = overrides,
      usedModel = model;
    let writingSource: EditTarget | undefined;
    let batchInput: BatchSource[] | undefined;
    let anchor: ComposeAnchor | undefined;
    function finish(
      v: Variant,
      proposal?: Omit<PendingWork, "message">,
      edits?: WritingPlan | Composition,
    ) {
      v.usage = usage;
      v.sampling = applied;
      v.model = usedModel;
      if (persona.id !== "plain") v.persona = persona.name;
      const posts = updated.posts.slice();
      if (replace >= 0) {
        const old = posts[replace];
        posts[replace] = {
          ...old,
          versions: [...old.versions, v],
          at: old.versions.length,
        };
      } else posts.push(post("assistant", v));
      const next = { ...updated, posts };
      if (next.summary && replace >= 0 && replace < next.summary.through)
        delete next.summary;
      if (edits) {
        const state =
          "rows" in edits ? withWriting(edits) : withComposition(edits);
        write({
          ...state,
          threads: state.threads.map((t) => (t.id === next.id ? next : t)),
        });
      } else if (proposal) {
        const message = posts[replace >= 0 ? replace : posts.length - 1].id;
        const state = withPending({ ...proposal, message });
        write({
          ...state,
          threads: state.threads.map((t) => (t.id === next.id ? next : t)),
        });
      } else if (commit(next) && models.demo && kind === "send") {
        if (models.demo === "prompt")
          practiced(splitFacts(preset) ? "verifyPrompt" : "reply");
        if (
          models.demo === "model" &&
          thread.fixed.includes("本章内容") &&
          thread.fixed.includes("本章细纲")
        )
          practiced("reply");
      }
    }
    try {
      if (kind === "summary") {
        ({ through, messages } = summaryPlan(
          thread,
          book.studio?.summaries.对话,
        ));
      } else if (kind === "research") {
        if (!text.trim() || !thread.auto) return;
        messages = [
          {
            role: "system",
            content:
              "为小说全文检索提取最多六个短关键词，用空格分隔。只输出原文中可能出现的人名、地名、物件、章名或动作短语，不猜测情节，不回答问题。",
          },
          { role: "user", content: text.trim().slice(0, 4000) },
        ];
      } else {
        let base = thread;
        if (kind === "retry") {
          if (index < 0) return;
          const prompt =
            index - (thread.posts[index].role === "assistant" ? 1 : 0);
          if (thread.posts[prompt]?.role !== "user")
            throw Error("请保留原问题再重新生成。");
          text = chosen(thread.posts[prompt]).text;
          if (thread.posts[prompt + 1]?.role === "assistant")
            replace = prompt + 1;
          else if (prompt !== thread.posts.length - 1)
            throw Error("请复制该问题作为新消息发送。");
          base = { ...thread, posts: thread.posts.slice(0, prompt) };
          if (base.summary && base.summary.through > prompt)
            delete base.summary;
        }
        text = text.trim();
        if (!text) return;
        if (writing) {
          writingSource = writingTarget();
          if (task === "跨章改稿")
            batchInput = batchSources(
              book,
              writingSource.doc.type.schema,
              batchIds,
              rough,
              manuscript,
            );
          else if (task !== "改稿")
            anchor = composeAnchor(book, writingSource, task);
        }
        plan = buildPlan(
          base,
          text,
          kind === "send" ? terms : "",
          undefined,
          writingSource,
          batchInput,
        );
        if (plan.blocked) throw Error(plan.warning);
        messages = plan.messages;
        if (kind === "send") {
          updated = {
            ...thread,
            title:
              thread.title === "新对话" && !thread.posts.length
                ? text.replace(/\s+/g, " ").slice(0, 28)
                : thread.title,
            posts: [...thread.posts, post("user", { text })],
          };
          const ok = commit(updated);
          updateDraft("", true);
          if (!ok) return;
        }
      }
      setBusy(
        kind === "summary"
          ? "正在整理摘要"
          : kind === "research"
            ? "正在提取检索词"
            : "正在回复",
      );
      setStream("");
      let content: string;
      if (plan && writingSource) {
        setBusy(
          anchor
            ? composition
              ? "正在调整候选稿"
              : `正在${anchor.task === "新章" ? "起草新章" : anchor.task}`
            : manuscript
              ? "正在调整改稿方案"
              : "正在核对原文并拟稿",
        );
        const result = await api.chatReply(job.id, messages, overrides);
        if (current.current !== job) return;
        if (job.stop) {
          tell("已停止，原稿和已有建议不变。");
          return;
        }
        usage = result.usage;
        applied = result.sampling;
        usedModel = result.model;
        if (result.error) throw Error(result.error);
        try {
          if (anchor) {
            const resultDraft = compositionReply(
              result.text ?? "",
              thread.id,
              anchor,
              composition,
            );
            finish(
              {
                text: resultDraft.text,
                sources: plan.sources,
                warning: plan.warning,
              },
              undefined,
              resultDraft.draft,
            );
            return;
          }
          const reply = writingReply(
            result.text ?? "",
            thread.id,
            batchInput?.[0].target ?? writingSource,
            manuscript,
            batchInput,
          );
          finish(
            {
              text: reply.text,
              warning: [plan.warning, reply.warning].filter(Boolean).join(" "),
              sources: plan.sources,
            },
            undefined,
            reply.plan,
          );
        } catch (e) {
          finish({
            text: anchor
              ? "没有收到有效的候选稿，原稿和已有候选稿不变。"
              : "未生成可用的修改建议。",
            warning: String(e),
            incomplete: true,
          });
        }
        return;
      }
      if (plan && job.work) {
        const result = await runWork(
          book,
          thread,
          work,
          plan,
          async (messages, round) => {
            if (current.current !== job || job.stop) throw Error();
            job.id = crypto.randomUUID();
            setBusy(`${work.mode} · 第 ${round + 1} 次请求`);
            const res = await api.chatReply(job.id, messages, overrides);
            if (current.current !== job || job.stop) throw Error();
            return res;
          },
          prior,
        );
        if (current.current !== job || job.stop) return;
        usage = result.usage;
        applied = result.sampling;
        usedModel = result.model;
        finish(
          {
            text: result.text,
            sources: result.sources,
            warning: result.warning,
            workTrace: result.trace,
          },
          result.plan && {
            ...result.plan,
            usage: prior ? sumUsage([prior.usage, usage]) : usage,
            calls: (prior?.calls ?? 0) + result.calls,
          },
        );
        if (result.plan)
          tell(
            prior
              ? "方案已更新，请核对勾选和改动。"
              : "已生成修改方案，等待审核。",
          );
        return;
      }
      if (plan && models.demo) {
        content = demoReply(preset, thread.fixed.includes("本章细纲"));
      } else if (plan) {
        const result = await api.chatReply(job.id, messages, overrides);
        applied = result.sampling;
        usedModel = result.model;
        usage = result.usage;
        if (result.error) throw Error(result.error);
        content = result.text ?? "";
      } else
        content = await api.chatAsk(
          job.id,
          messages,
          kind === "summary" ? "对话摘要" : "AI 补查",
        );
      if (current.current !== job) return;
      if (job.stop) throw Error();
      if (!content.trim()) throw Error("模型没有返回内容。");
      if (kind === "summary") {
        commit({ ...thread, summary: { through, text: content } });
        tell(`已整理前 ${through} 条消息，原记录仍保留。`);
      } else if (kind === "research") {
        setTerms(content.trim().slice(0, 100));
        tell("已在本书补查，请核对资料后发送。");
      } else if (plan) {
        finish({ text: content, sources: plan.sources, warning: plan.warning });
      }
    } catch (e) {
      if (current.current !== job) return;
      if (plan && job.partial.trim())
        finish({
          text: job.partial,
          incomplete: true,
          sources: plan.sources,
          warning: plan.warning,
        });
      if (job.stop) tell("已停止。不完整的回复不会带入后续对话。");
      else report(e instanceof Error ? e.message : String(e));
    } finally {
      if (current.current === job) {
        current.current = null;
        setBusy("");
        setStream("");
      }
    }
  }
  function writeWork(next: Book, undo: boolean) {
    protectExisting(book, next);
    if (!checkpoint("work")) throw Error("备份失败，未修改作品。");
    if (!undo) {
      const backup = api.versions(book.id)?.[0];
      if (backup?.reason !== "work") throw Error("未能核对备份，已取消写入。");
      next.workLog![0].backup = backup.key;
    }
    if (!api.save(book.id, JSON.stringify(next)))
      throw Error("保存失败，原资料保留。");
    // Editors capture chapter objects. Preserve them across directory changes and undo.
    const chapters = new Map(book.chapters.map((c) => [c.id, c]));
    next.chapters = next.chapters.map((c) =>
      Object.assign(chapters.get(c.id)!, { title: c.title, volume: c.volume }),
    );
    Object.assign(book, next);
    change();
  }
  const launchSourceEdit = useEffectEvent(
    (id: string, roughMode: boolean, text: string) => {
      if (chapter.id === id && rough === roughMode && !thread.reading)
        onEditRequest(text);
    },
  );
  function dispatch(a: Action) {
    if (a.op === "stop") {
      const job = current.current;
      if (job) {
        job.stop = true;
        api.chatStop(job.id);
      }
      return;
    }
    if (a.op === "locate") {
      locate(a.source);
      return;
    }
    if (a.op === "configure") {
      configure();
      return;
    }
    if (a.op === "managePersonas") {
      api.openTool("personas");
      return;
    }
    if (a.op === "persona") {
      voices.select(a.id);
      return;
    }
    if (a.op === "manage") {
      api.openTool("prompts");
      return;
    }
    if (current.current || blocked) return;
    if (a.op === "batchUndo") {
      if (
        !writing ||
        failed ||
        models.demo ||
        !book.batchEdit ||
        !validBatchLog(book.batchEdit) ||
        a.id !== book.batchEdit.id ||
        manuscript ||
        composition
      )
        return report("请先核对待审稿件和撤销记录。");
      report("");
      tell("");
      try {
        const backup = api.version(book.id, book.batchEdit.backup);
        if (!backup) throw Error("改稿前的备份不可用，无法撤销这一批。");
        commitBatch(() => undoBatchEdit(book, backup, a.id), true);
        tell("已撤销上一批跨章修改，其他稿件保留。");
      } catch (error) {
        report(error instanceof Error ? error.message : String(error));
      }
      return;
    }
    if (a.op === "batchScope") {
      if (
        !batch ||
        manuscript ||
        composition ||
        failed ||
        models.demo ||
        rough !== a.rough ||
        !Array.isArray(a.ids) ||
        a.ids.length > batchLimit
      )
        return;
      report("");
      tell("");
      setSelectionIds(a.ids);
      return;
    }
    if (a.op === "writingTask") {
      if (
        !writing ||
        failed ||
        models.demo ||
        composition ||
        manuscript ||
        a.chapter !== chapter.id ||
        a.rough !== rough ||
        !["改稿", "起稿", "续写", "新章", "跨章改稿"].includes(a.task)
      )
        return;
      chooseTask(a.task);
      report("");
      tell("");
      return;
    }
    if (
      a.op === "compositionEdit" ||
      a.op === "compositionDiscard" ||
      a.op === "compositionApply"
    ) {
      if (
        !writing ||
        failed ||
        models.demo ||
        !composition ||
        a.id !== composition.id
      )
        return report("候选稿已变化，请重新核对。");
      report("");
      tell("");
      try {
        if (a.op === "compositionDiscard") {
          if (write(withComposition())) tell("已放弃候选稿，原稿未变。");
          chooseTask(undefined);
          return;
        }
        const live = writingTarget();
        const issue = issueFor(live);
        if (issue) throw Error(issue);
        if (a.op === "compositionEdit") {
          write(withComposition(editComposition(composition, a.text, a.name)));
          return;
        }
        applyComposition(live, composition);
        chooseTask(undefined);
        if (write(withComposition()))
          tell(
            `已${composition.task === "新章" ? "创建并打开" : "写入"}「${composition.name}」${composition.rough ? "粗稿" : "正文"}。`,
          );
      } catch (err) {
        report(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (a.op === "writingTarget" || a.op === "writingSend") {
      if (
        !writing ||
        failed ||
        models.demo ||
        a.chapter !== chapter.id ||
        (a.op === "writingSend" &&
          (a.rough !== rough ||
            a.task !== task ||
            (batch &&
              JSON.stringify(a.chapterIds) !== JSON.stringify(batchIds)) ||
            a.plan !== (composition?.id ?? manuscript?.id)))
      )
        return report("章节、方案或稿件已切换，请重新核对。");
      report("");
      tell("");
      if (a.op === "writingTarget") {
        if (typeof a.rough === "boolean") switchMode(a.rough);
      } else void run("send", a.text);
      return;
    }
    if (
      a.op === "batchChoice" ||
      a.op === "writingChoice" ||
      a.op === "writingAll" ||
      a.op === "writingApply" ||
      a.op === "writingDiscard" ||
      a.op === "writingFocus"
    ) {
      if (
        !writing ||
        failed ||
        models.demo ||
        !manuscript ||
        a.id !== manuscript.id
      )
        return report("改稿方案已切换，请重新核对。");
      report("");
      tell("");
      if (a.op === "writingDiscard") {
        if (write(withWriting())) tell("已放弃改稿方案，原稿未变。");
        return;
      }
      try {
        const live = writingTarget();
        const issue = issueFor(live);
        if (issue) throw Error(issue);
        const rows = manuscript.rows.slice();
        if (a.op === "writingApply") {
          const selected = acceptedIndexes(rows);
          const n = selected.length;
          if (
            !Array.isArray(a.selected) ||
            n !== a.selected.length ||
            selected.some((idx, i) => idx !== a.selected[i])
          )
            throw Error("所选建议已改变，请重新核对后写入。");
          if (!n) throw Error("请先接受要写入的修改。");
          if (manuscript.batch) {
            const next = commitBatch(
              () => prepareBatchEdit(book, live.doc.type.schema, manuscript),
              false,
            );
            if (write(withWriting()))
              tell(
                `已写入 ${next.batchEdit!.items.length} 章、${n} 处修改，可撤销本批。`,
              );
            return;
          }
          if (!applyManuscriptEdits(live, rows))
            throw Error("修改仍在编辑器中，书稿保存失败，请先保存。");
          if (write(withWriting()))
            tell(
              `已将 ${n} 处修改写入「${chapter.title}」${rough ? "粗稿" : "正文"}，可在写作台撤销。`,
            );
          return;
        }
        if (a.op === "writingFocus") {
          if (
            a.index !== null &&
            (!Number.isInteger(a.index) || !rows[a.index])
          )
            return;
          write(withWriting({ ...manuscript, focus: a.index }));
          return;
        }
        if (a.op === "batchChoice") {
          if (
            !manuscript.batch?.some((c) => c.id === a.chapter) ||
            !["接受", "拒绝", "待定"].includes(a.choice)
          )
            return;
          write(
            withWriting({
              ...manuscript,
              rows: rows.map((row) =>
                row.chapterId === a.chapter
                  ? { ...row, choice: a.choice }
                  : row,
              ),
            }),
          );
          return;
        }
        if (a.op === "writingChoice") {
          if (
            !Number.isInteger(a.index) ||
            !rows[a.index] ||
            !["接受", "拒绝", "待定"].includes(a.choice)
          )
            return;
          rows[a.index] = { ...rows[a.index], choice: a.choice };
        } else
          for (let i = 0; i < rows.length; i++)
            if (rows[i].choice === "待定")
              rows[i] = { ...rows[i], choice: "接受" };
        write(withWriting({ ...manuscript, rows }));
      } catch (err) {
        report(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (a.op === "workDraft") {
      if (pending && pending.id === a.id && validDraft(a.draft, pending)) {
        write(withPending({ ...pending, draft: a.draft }));
      }
      return;
    }
    if (a.op === "workEdit") {
      if (thread.reading || failed) return;
      const source = a.source;
      const c = book.chapters.find((c) => c.id === source.chapterId);
      if (
        !c ||
        !source.excerpt ||
        !(source.rough ? c.rough : c)?.text.includes(source.excerpt)
      )
        return report("引用内容已变化，请重新定位资料。");
      locate(source);
      launchSourceEdit(
        c.id!,
        !!source.rough,
        `只核对本章所引内容，保留无关段落。\n原文摘录：${source.excerpt}\n参考建议：${a.text}`,
      );
      return;
    }
    if (a.op === "coedit") {
      if (thread.reading || failed || !a.text.trim()) return;
      if (a.chapterId !== chapter.id || a.rough !== rough)
        return report("章节或稿件已切换，请重新确认。");
      onEditRequest(a.text.trim());
      return;
    }
    if (a.op === "input") {
      updateDraft(a.text);
      return;
    }
    report("");
    tell("");
    if (a.op === "save") {
      write(lib);
      return;
    }
    if (failed) return;
    if (a.op === "workScope") {
      if (!thread.reading && validScope(a.scope))
        write({ ...lib, workScope: a.scope });
      return;
    }
    if (a.op === "workOptions") {
      if (
        !thread.reading &&
        ["普通对话", "作品查询", "作品管理", "对话写作"].includes(
          a.settings.mode,
        ) &&
        !(models.demo && a.settings.mode === "对话写作") &&
        [1, 2, 3].includes(a.settings.rounds)
      ) {
        report("");
        tell("");
        chooseWork({ mode: a.settings.mode, rounds: a.settings.rounds });
        setTerms("");
      }
      return;
    }
    if (a.op === "workApply" || a.op === "workUndo" || a.op === "workDiscard") {
      if (thread.reading) return;
      try {
        if (a.op === "workUndo") {
          const latest = book.workLog?.[0];
          if (!latest || latest.id !== a.id || latest.undone)
            throw Error("当前没有可撤销的批次。");
          const old = api.version(book.id, latest.backup);
          if (!old) throw Error("原始备份不可用，未撤销。");
          writeWork(undoBatch(book, old, a.id), true);
          tell("已撤销最近一批修改。");
          return;
        }
        if (!pending || pending.id !== a.id)
          throw Error("方案已过期，请重新生成。");
        if (a.op === "workApply") {
          writeWork(
            prepareBatch(
              book,
              pending,
              a.selected,
              pending.calls,
              pending.usage,
            ),
            false,
          );
          tell(`已应用 ${a.selected.length} 项修改，可在管理记录中整批撤销。`);
        } else tell("已放弃本批方案，未修改作品。");
        write(withPending());
      } catch (err) {
        report(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (a.op === "review") {
      void review(a.request);
      return;
    }
    if (a.op === "read") {
      if (!book.chapters.some((c) => c.id === a.chapterId))
        return report(changedScope);
      const next = firstReading(book, a.chapterId);
      switchTo([next, ...lib.threads], next.id);
      return;
    }
    if (a.op === "clearComments") {
      if (a.chapterId === readId)
        write({
          ...lib,
          comments: lib.comments?.filter((c) => c.chapterId !== readId) ?? [],
        });
      return;
    }
    if (
      a.op === "discuss" ||
      a.op === "annotate" ||
      a.op === "findComment" ||
      a.op === "removeComment"
    ) {
      const c = lib.comments?.find(
        (c) => c.id === a.id && c.chapterId === readId,
      );
      if (!c) return report("段评或当前章节已变动，请重新打开。");
      if (a.op === "removeComment")
        write({ ...lib, comments: lib.comments!.filter((x) => x.id !== a.id) });
      else if (a.op === "discuss") {
        if (!scoped) return report(changedScope);
        const next = firstReading(book, readId);
        if (
          !voices.locked &&
          voices.library.personas.some((p) => p.id === c.readerId)
        )
          voices.select(c.readerId);
        drafts.current.set(
          next.id,
          [
            c.quote && "【原段】" + c.quote,
            "【" + c.name + "的试读反馈】" + c.text,
            "为什么会有这样的感受？",
          ]
            .filter(Boolean)
            .join("\n"),
        );
        switchTo([next, ...lib.threads], next.id);
      } else visitComment(c, a.op === "annotate");
      return;
    }
    if (a.op === "preset") {
      prompts.update({ action: "select", id: a.id });
      return;
    }
    if (writing && (a.op === "send" || a.op === "research" || a.op === "retry"))
      return report("请在对话写作中重新发送改稿要求。");
    if (a.op === "send" || a.op === "research") {
      void run(a.op, a.text);
      return;
    }
    if (a.op === "summary") {
      void run("summary");
      return;
    }
    if (a.op === "forget") {
      const next = { ...thread };
      delete next.summary;
      commit(next);
      return;
    }
    if (a.op === "options") {
      if (a.patch.sampling !== undefined && !validSampling(a.patch.sampling))
        return report("生成参数超出范围。");
      const options = { ...thread, ...a.patch };
      // Options from the pop-out must never replace the thread's reading boundary.
      if (thread.reading) options.reading = thread.reading;
      else delete options.reading;
      if (
        commit(options) &&
        models.demo === "model" &&
        a.patch.fixed &&
        options.fixed.includes("本章细纲") &&
        options.fixed.includes("本章内容")
      )
        practiced("refs");
      if (a.patch.auto === false) setTerms("");
      return;
    }
    if (a.op === "new" || a.op === "author") {
      const keepReading = a.op === "new" && thread.reading;
      if (keepReading && !scoped) return report(changedScope);
      const next = keepReading ? firstReading(book, readId) : newThread();
      switchTo([next, ...lib.threads], next.id);
      return;
    }
    if (a.op === "open") {
      if (lib.threads.some((t) => t.id === a.id)) switchTo(lib.threads, a.id);
      return;
    }
    if (a.op === "rename") {
      const title = a.text.trim().slice(0, 80);
      if (title)
        write({
          ...lib,
          threads: lib.threads.map((t) =>
            t.id === a.id ? { ...t, title } : t,
          ),
        });
      return;
    }
    if (
      a.op === "remove" &&
      (lib.pending?.some((p) => p.thread === a.id) ||
        lib.compositions?.some((p) => p.thread === a.id) ||
        lib.writing?.some((p) => p.thread === a.id))
    )
      return report("请先审核或放弃该对话的修改方案。");
    if (
      (pending || manuscript || composition) &&
      ["edit", "delete", "version", "retry"].includes(a.op)
    )
      return report("请先处理本轮修改方案。");
    if (a.op === "remove") {
      const threads = lib.threads.filter((t) => t.id !== a.id);
      if (!threads.length) threads.push(newThread());
      if (thread.id === a.id) switchTo(threads, threads[0].id);
      else write({ ...lib, threads });
      drafts.current.delete(a.id);
      return;
    }
    if (!("id" in a)) return;
    const index = thread.posts.findIndex((p) => p.id === a.id);
    const old = thread.posts[index];
    if (!old) return;
    if (a.op === "branch") {
      if (old.at !== a.at) return report("消息版本已更改，请重新选择。");
      const child = branchThread(thread, index, lib.threads);
      switchTo([child, ...lib.threads], child.id);
      tell("已复制到这条消息。原对话仍保留，可独立继续讨论。");
      return;
    }
    if (a.op === "retry") {
      void run("retry", "", index);
      return;
    }
    if (a.op === "use") {
      if (a.at !== old.at || a.chapterId !== chapter.id) {
        report("章节或回复已变动，请重新确认。");
        return;
      }
      const original = chosen(old);
      const text = a.excerpt ?? original.text;
      if (
        old.role !== "assistant" ||
        original.incomplete ||
        !text.trim() ||
        !original.text.includes(text)
      )
        return report("请重新选择一段完整回复。");
      if (a.target === "追问") {
        if (containsNote(draft, "【引用回复】\n" + text))
          return tell("输入框已引用这段回复。");
        updateDraft(
          [draft, "【引用回复】\n" + text + "\n"].filter(Boolean).join("\n"),
          true,
        );
        return;
      }
      if (a.target === "人物" || a.target === "世界观") {
        if (!a.title?.trim()) return report("请填写名称。");
        const kind = a.target === "人物" ? "people" : "world";
        const entries = collectionsFor(book);
        const matches = matchingEntries(entries[kind], a.title);
        if (matches.length > 1)
          return report(
            "有多条同名或同别名资料，请在世界观与人物中核对，或改用唯一的名称。",
          );
        const target = matches[0];
        const next = acceptLore(
          entries,
          kind,
          a.title,
          text,
          target && { id: target.id, stamp: entryStamp(target) },
        );
        if (next === entries) return tell("原条目中已有相同内容。");
        if (
          target &&
          !confirm(
            thread.reading
              ? "已有同名资料。要把选段追加到原条目吗？"
              : `将选段追加到已有${a.target}「${target.title}」吗？原文和设置会保留。\n\n${target.content.slice(0, 250)}${target.content.length > 250 ? "…" : ""}`,
          )
        )
          return;
        if (!checkpoint("ai")) return report("备份失败，未写入。");
        book.collections = next;
        if (!save()) {
          book.collections = entries;
          return report("保存失败，已撤销。");
        }
        change();
        tell(target ? "已合并到原条目。" : "已保存到" + a.target + "。");
        return;
      }
      if (a.target === "创作") {
        onCreate(text);
        return;
      }
      const key = "outline-" + chapter.id;
      const tools = (book.tools ??= {});
      const before = tools[key];
      const ideas = collectionsFor(book).ideas;
      if (a.target === "细纲" && containsNote(before ?? "", text))
        return tell("本章细纲已有这段内容，未重复追加。");
      if (
        a.target === "随笔" &&
        ideas.some((idea) => idea.content.trim() === text.trim())
      )
        return tell("已有相同内容的随笔，未重复保存。");
      if (!checkpoint("ai")) {
        report("备份失败，未写入作品。");
        return;
      }
      if (a.target === "细纲")
        tools[key] = [before, text].filter(Boolean).join("\n\n");
      else
        ideas.unshift({
          id: crypto.randomUUID(),
          title: thread.title.slice(0, 55),
          content: text,
        });
      if (save())
        tell(
          a.target === "细纲"
            ? `已追加到「${chapter.title}」细纲。`
            : "已保存到灵感随笔。",
        );
      else {
        if (a.target === "随笔") ideas.shift();
        else if (before === undefined) delete tools[key];
        else tools[key] = before;
        report("写入失败，已撤销本次修改。");
      }
      change();
      return;
    }
    const next = { ...thread, posts: thread.posts.slice() };
    if (a.op === "delete") next.posts.splice(index, 1);
    else if (a.op === "edit" && a.text.trim()) {
      if (a.text.trim() === chosen(old).text.trim())
        return tell("消息内容未变。");
      next.posts[index] = {
        ...old,
        versions: [
          ...old.versions,
          {
            ...chosen(old),
            text: a.text.trim(),
            ...(old.role === "assistant" && { edited: true }),
          },
        ],
        at: old.versions.length,
      };
    } else if (a.op === "version" && old.versions[a.at])
      next.posts[index] = { ...old, at: a.at };
    else return;
    if (next.summary && index < next.summary.through) {
      delete next.summary;
      tell("较早的记录已变动，原摘要已停用。");
    }
    commit(next);
  }
  const [point, setPoint] = useState<ChatView["point"]>();
  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (id === "words" && event.type === "proofReview") {
      if (thread.reading)
        return alert("请先切回作者对话，初读对话不接收审稿资料。");
      if (current.current || failed || blocked)
        return alert("请先处理对话任务或保存错误。");
      const r = event.input;
      if (
        r.chapter !== chapter.id ||
        r.rough !== rough ||
        event.stamp !== reviewStamp(book, rough)
      )
        return alert("稿件已变动，请重新核对。");
      const body = rough ? chapter.rough?.text : chapter.text;
      if (!r.sample && !body?.trim())
        return alert("本章没有要审读的文字，请先选择有内容的章节。");
      if (
        r.sample?.hits.some((h) => {
          const c = book.chapters.find((c) => c.id === h.id);
          const text = rough ? c?.rough?.text : c?.text;
          return (
            !text ||
            c?.title !== h.title ||
            text.slice(
              h.at - h.left.length,
              h.at + h.text.length + h.right.length,
            ) !==
              h.left + h.text + h.right
          );
        })
      )
        return alert("摘录原文已变动，请重新检查。");
      const text = reviewDraft(
        r,
        chapter.title,
        reviewPreferences(book),
        styleReview(book, rough),
      );
      if (text !== event.draft)
        return alert("本书偏好已变化，请重新核对预览。");
      if (event.edit) {
        if (r.sample) return alert("摘录可能跨章，请在当前章发起协同改稿。");
        onEditRequest(
          text.replace(
            "请按原文短引、具体问题、最小改法逐项列出。",
            "只提出有依据的最小修改。",
          ),
        );
        return;
      }
      chooseWork(defaultWork);
      if (!r.sample && !thread.fixed.includes("本章内容")) {
        if (
          !confirm(
            "当前作者对话未引用本章。为这次审稿开启本章引用并保留该对话设置？",
          )
        )
          return;
        if (!commit({ ...thread, fixed: [...thread.fixed, "本章内容"] }))
          return;
      }
      onQuote();
      if (!containsNote(draft, text))
        updateDraft([draft, text].filter(Boolean).join("\n\n"), true);
      tell("审稿要求已填入，请检查本轮资料和发送预览。");
      return;
    }
    if (id === "find" && event.type === "takeSources") {
      if (current.current || blocked || failed)
        return alert("请先处理对话任务或保存错误。");
      if (thread.reading && event.target === "对话")
        return alert("初读对话不接收全书检索结果，请先切回作者助手。");
      try {
        const body = takeResources(book, lib, event.q, event.keys);
        if (event.target === "创作") {
          onCreate(body);
          api.openTool("chat");
        } else {
          onQuote();
          if (!containsNote(draft, body))
            updateDraft(
              [draft, body].filter(Boolean).join("\n\n") + "\n",
              true,
            );
        }
      } catch (e) {
        alert(String(e));
      }
      return;
    }
    if (id === "find" && event.type === "goSource") {
      const r = event.row;
      if (r.kind === "大纲" || r.kind === "细纲") {
        const c =
          r.kind === "细纲"
            ? book.chapters.find((c) => c.id === r.id)
            : book.chapters.find((c) => c.volume === r.id);
        if (c)
          locate({ id: c.id!, chapterId: c.id, kind: r.kind, title: r.title });
        if (c || r.id === "outline") openOutline();
        else alert("该卷没有可定位的章节。");
        return;
      }
      if (r.kind === "正文" || r.kind === "粗稿" || r.kind === "批注")
        locate({
          kind: r.kind,
          id: r.id,
          chapterId: r.id,
          title: r.title,
          excerpt: r.excerpt,
          rough: r.kind === "粗稿" || r.post === "粗稿",
        });
      if (r.kind === "对话") {
        if (current.current || blocked || failed)
          return alert("请先处理当前对话任务。");
        const t = lib.threads.find((t) => t.id === r.id),
          p = t?.posts.find((p) => p.id === r.post);
        if (!t || !p) return alert("该条消息已移除。");
        if (t.id !== thread.id) switchTo(lib.threads, t.id);
        setPoint({ id: p.id, at: p.at, token: crypto.randomUUID() });
        onQuote();
      }
      return;
    }
    if (
      id === "plot" &&
      event.type === "plot" &&
      event.op === "discuss" &&
      book.plot &&
      validPlot(book.plot)
    ) {
      if (current.current || blocked || failed) {
        alert("请先处理对话生成任务或保存错误。");
        return;
      }
      if (event.mode === "对话" && thread.reading) {
        alert("初读对话隔离作者资料，请在 AI 助手切回作者对话。");
        return;
      }
      const facts = eventFacts(
        book.plot,
        book.chapters.map((c) => ({ id: c.id!, title: c.title })),
        event.ids,
      );
      if (!facts) return;
      if (event.mode === "创作") {
        onCreate("【剧情参考，按本章任务取舍】\n" + facts);
        api.openTool("chat");
      } else {
        onQuote();
        if (containsNote(draft, "【剧情记录】\n" + facts))
          return tell("输入框已有这组剧情记录。");
        updateDraft(
          [
            draft,
            "【剧情记录】\n" + facts,
            "请对照所选记录和本轮正文，核查人物行踪、时间与剧情线推进。找出可能漏记或尚未回收的伏笔。区分明确冲突、推测与资料不足，标明依据并提出改动最小的建议。",
          ]
            .filter(Boolean)
            .join("\n\n"),
          true,
        );
      }
      return;
    }
    if (id === "studio" && event.type === "studio" && event.op === "jump") {
      const origin = book.studio?.cards.find((c) => c.id === event.id)?.origin;
      if (!origin?.thread) return;
      if (current.current || blocked || failed) {
        alert("请先处理对话中的生成任务或保存错误。");
        return;
      }
      const target = lib.threads.find((t) => t.id === origin.thread),
        message = target?.posts.find((p) => p.id === origin.post);
      if (!target || !message) {
        alert("来源消息已移除，收藏内容仍保留。");
        return;
      }
      if (target.id !== thread.id) switchTo(lib.threads, target.id);
      setPoint({
        id: message.id,
        at: origin.at ?? message.at,
        token: crypto.randomUUID(),
      });
      tell("已定位来源消息 · 收藏自第 " + ((origin.at ?? 0) + 1) + " 版。");
      onQuote();
      return;
    }
    if (id !== "chat") return;
    if (event.type === "ready" || event.type === "closed")
      setOpen(event.type === "ready");
    if (event.type === "chat" && event.thread === thread.id)
      dispatch(event.action);
  });
  useLayoutEffect(() => api.onTool(receive), []);
  const view: ChatView = {
    demo: !!models.demo,
    writing: manuscript,
    batchIds: batch ? batchIds : undefined,
    batchContext:
      batchState?.sources && manuscript?.batch
        ? manuscript.rows.map((row) => {
            const line = batchState.sources
              .find((s) => s.meta.id === row.chapterId)
              ?.target.lines.find((p) => p.number === row.number);
            if (!line) return { left: "", right: "" };
            const left = line.text.slice(0, row.from - line.start),
              right = line.text.slice(row.to - line.start);
            return {
              left:
                (left.length > 32 ? "…" : "") +
                Array.from(left.slice(-66)).slice(-32).join(""),
              right:
                Array.from(right.slice(0, 66)).slice(0, 32).join("") +
                (right.length > 32 ? "…" : ""),
            };
          })
        : undefined,
    batchLog:
      writing && validBatchLog(book.batchEdit) ? book.batchEdit : undefined,
    composition,
    writingTask: task,
    blank,
    writingIssue: problem,
    writingPreview: fullPreview?.text,
    writingPreviewError: fullPreview?.error,
    work: thread.reading ? undefined : work,
    pending: pending && {
      rows: pending.rows,
      stale,
      calls: pending.calls,
      id: pending.id,
      message: pending.message,
      draft: pending.draft,
    },
    workLog:
      !thread.reading && validWorkLog(book.workLog) ? book.workLog : undefined,
    thread: scoped
      ? { ...thread, picked: resolvePicks(scoped, thread.picked) }
      : thread,
    others: lib.threads.map(({ id, title, branchOf }) => ({
      id,
      title,
      branchOf,
      pending:
        !thread.reading &&
        (lib.pending?.some((p) => p.thread === id) ||
          lib.compositions?.some((p) => p.thread === id) ||
          lib.writing?.some((p) => p.thread === id)),
    })),
    catalog,
    chapters,
    comments: active
      ? (lib.comments?.filter((c) => c.chapterId === readId) ?? [])
      : [],
    reviewing: !!current.current?.review,
    readingInvalid: !scoped,
    presets: presets.map(({ id, name }) => ({ id, name })),
    preset: preset.id,
    personas: voices.library.personas.map(({ id, name }) => ({ id, name })),
    persona: persona.id,
    personaLocked: voices.locked,
    effectiveSampling: combinedSampling(models.sampling, overrides),
    model,
    chatPicker: models.demo ? undefined : modelPicker(models, "chat"),
    summaryPicker: models.demo ? undefined : modelPicker(models, "summary"),
    chapter: chapter.title,
    chapterId: chapter.id!,
    chapterIndex: scoped?.index ?? 0,
    rough: !thread.reading && rough,
    busy,
    stream,
    error: blocked
      ? "无法读取此书对话记录。请检查 manuscript/chats，原文件不会被覆盖。"
      : failed
        ? "对话保存失败，请重试后再离开。"
        : error || prompts.error || voices.error,
    notice,
    draft,
    serial,
    point,
    terms,
    blocked,
    preview,
  };
  // Selection and autosave status changes in the editor do not affect the pop-out.
  const syncView = useEffectEvent(() =>
    api.updateTool({
      id: "chat",
      book: book.title,
      chapter: chapter.title,
      fields: [],
      status: busy || view.error || "对话记录保存在本机",
      chat: view,
      modelPicker: view.chatPicker,
    }),
  );
  useLayoutEffect(() => {
    if (active) syncView();
  }, [
    active,
    book.title,
    chapter.title,
    chapter.id,
    rough,
    lib,
    catalog,
    chapters,
    presets,
    preset.id,
    voices.library,
    voices.locked,
    model,
    models,
    busy,
    stream,
    view.error,
    work,
    manuscript,
    composition,
    task,
    blank,
    problem,
    fullPreview,
    pending,
    stale,
    book.workLog,
    book.batchEdit,
    batchIds,
    notice,
    draft,
    serial,
    point,
    terms,
    blocked,
    preview,
  ]);
  return open;
}
