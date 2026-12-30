import { practiced } from "../../tutorial/tutorial";
import { demoDrafts } from "../../tutorial/tutorialDemo";
import { InputMeter, type TokenReport } from "../models/tokenEstimate";
import { createPortal } from "react-dom";
import { DraftPane } from "../../editor/CompareDesk";
import { containsNote } from "../../story/analysisReview";
import { bookStyle, resolveStyle } from "../prompts/presetStyle";
import { modelPicker } from "../models/modelPicker";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { aiNote } from "../../editor/notesData";
import { emptyOptions, type MemoryOptions } from "../../story/memory";
import type { Editor } from "@tiptap/core";
import { combinedSampling } from "../models/sampling";
import type { usePrompts } from "../prompts/usePrompts";
import { count } from "../../editor/counts";
import type { Book } from "../../library/shelf";
import type { Answer, Snapshot } from "./drafts";
import { useDrafts } from "./useDrafts";
import { chatCatalog, resolvePicks } from "../chat/chatSources";
import type { Checkpoint } from "../../revision/revisions";
import type { ToolId, ToolEvent } from "../../tools/plugins";
import type { ChatSource } from "../chat/chatSources";
import {
  contextFor,
  makePlan,
  messages,
  type Plan,
  readQuotes,
  selectedReferences,
  fitPlan,
  usesRough,
  type Task,
  type RangeNote,
  type DraftAction,
} from "./ai";
import { draftTransaction } from "./aiEdits";

export type CreationView = {
  demo?: boolean;
  chapterId: string;
  chapterIndex: number;
  revision: number;
  style: Task["style"];
  goal: string;
  tolerance: number;
  refs: string[];
  manual: string[];
  memory: MemoryOptions;
  previous: number;
  smartLimit: number;
  brief: string;
  duplicateBrief: boolean;
  rough: boolean;
  model: string;
  effectiveSampling: import("../models/sampling").Sampling;
  catalog: ChatSource[];
  options: Record<string, string>;
  includedEnd: boolean;
  fixedCount: number;
  quoteCount: number;
  roughCount: number;
  plan: Plan;
  tokens?: TokenReport;
  issue: string;
  busy: boolean;
  stale: boolean;
  sealed?: boolean;
  error: string;
  total: number;
  answer?: Pick<Answer, "token" | "plan" | "text">;
  version: number;
  versionCount: number;
  drafts: { blocked: boolean; failed: boolean; status: string };
  presets: { id: string; name: string }[];
  preset: string;
  promptBlocked: boolean;
  styleName?: string;
  styleNotice?: string;
  promptError: string;
};
type FormChange = {
  memory?: MemoryOptions;
  style?: Task["style"];
  goal?: string;
  tolerance?: number;
  brief?: string;
  previous?: number;
  smartLimit?: number;
  refs?: string[];
  picked?: string[];
  preset?: string;
};
export type CreationEvent = {
  type: "creation";
  chapterId: string;
  revision: number;
  token?: string;
  command:
    | "edit"
    | "configure"
    | "generate"
    | "preview"
    | "clear"
    | "accept"
    | "save"
    | "outline"
    | "toggleRough"
    | "manage";
  patch?: FormChange;
};
const api = window.desk;
function originals(book: Book, style: Task["style"]) {
  const chapter = book.chapters[book.index];
  return JSON.stringify([
    chapter.id,
    chapter.body,
    usesRough(style) ? chapter.rough?.body : null,
  ]);
}
function changed(book: Book, ed: Editor, s: Snapshot) {
  const { data } = s.plan;
  const chapter = book.chapters[book.index];
  if (
    ed.isDestroyed ||
    originals(book, data.任务) !== s.originals ||
    chapter.title !== data.章名 ||
    (usesRough(data.任务) && (chapter.rough?.text ?? "") !== data.本章粗稿) ||
    chapter.text !== data.本章正文
  )
    return true;
  const refs = selectedReferences(
    book,
    contextFor(book, data.任务, s.task.refs, s.task.requirement),
    s.task,
  );
  fitPlan(book, s.task, s.referenceSystemLength ?? s.plan.system.length, {
    ...data,
    参考资料: refs,
  });
  return JSON.stringify(refs) !== JSON.stringify(data.参考资料);
}

export function Creation({
  draftHost,
  book,
  ed,
  list,
  roughEd,
  roughList,
  rough,
  switchMode,
  checkpoint,
  save,
  flushDrafts,
  model,
  models,
  configure,
  openOutline,
  visible,
  reset,
  style,
  setStyle,
  prompts,
  revision,
  reference,
}: {
  draftHost: HTMLDivElement | null;
  book: Book;
  ed: Editor;
  list: RangeNote[];
  roughEd: Editor;
  roughList: RangeNote[];
  rough: boolean;
  switchMode: (rough: boolean) => void;
  checkpoint: Checkpoint;
  save: () => boolean;
  flushDrafts: React.RefObject<() => boolean>;
  model: string;
  models: import("../models/profiles").ModelView;
  configure: () => void;
  openOutline: () => void;
  visible: boolean;
  reset: number;
  style: Task["style"];
  setStyle: (style: Task["style"]) => void;
  prompts: ReturnType<typeof usePrompts>;
  revision: number;
  reference?: { token: string; text: string; chapterId: string };
}) {
  const chapter = book.chapters[book.index];
  const { preset } = prompts;
  const bodyGoal = useState(models.demo ? "100" : "3000"),
    roughGoal = useState("1000");
  const toRough = style === "细纲生成粗稿";
  const [goal, setGoal] = toRough ? roughGoal : bodyGoal,
    [tolerance, setTolerance] = useState(10),
    [refs, setRefs] = useState<string[]>([]),
    [picked, setPicked] = useState<string[]>([]),
    [memory, setMemory] = useState(emptyOptions),
    [smartLimit, setSmartLimit] = useState(0),
    [previous, setPrevious] = useState(0),
    [brief, setBrief] = useState(""),
    [duplicateBrief, flagDuplicate] = useState(false);
  const drafts = useDrafts(
    book.id,
    chapter.id!,
    visible || !!draftHost,
    flushDrafts,
  );
  const { answer, versions, busy } = drafts;
  const [error, report] = useState(""),
    [opened, setOpened] = useState(false);
  const generation = useRef(0),
    lastChapter = useRef({ id: chapter.id, reset }),
    received = useRef(new Set<string>());
  useLayoutEffect(() => {
    const changed =
      lastChapter.current.id !== chapter.id ||
      lastChapter.current.reset !== reset;
    if (changed) {
      flagDuplicate(false);
      lastChapter.current = { id: chapter.id, reset };
      setBrief("");
      setRefs([]);
      setPicked([]);
      setPrevious(0);
      setMemory(emptyOptions);
    }
    if (
      !reference ||
      reference.chapterId !== chapter.id ||
      received.current.has(reference.token) ||
      !reference.text.trim()
    )
      return;
    received.current.add(reference.token);
    const repeated = !changed && containsNote(brief, reference.text);
    flagDuplicate(repeated);
    if (!repeated)
      setBrief((current) =>
        [current, reference.text].filter(Boolean).join("\n\n"),
      );
  }, [chapter.id, reset, reference]);
  useLayoutEffect(() => {
    setOpened(false);
    report("");
    return () => {
      generation.current++;
      api.closeDraft();
    };
  }, [chapter.id, reset]);

  const fromRough = style === "粗稿生成";
  const options = visible ? contextFor(book, style, refs, brief) : undefined;
  const stale = !!answer && (visible || opened) && changed(book, ed, answer);
  function clear() {
    api.closeDraft();
    setOpened(false);
    drafts.discard();
    report("");
  }
  async function generate(snapshot: Snapshot, follow?: DraftAction) {
    const id = ++generation.current;
    drafts.wait(true);
    report("");
    try {
      const payload = messages(snapshot.plan, follow);
      if (
        snapshot.task.smartLimit &&
        payload.reduce((n, m) => n + m.content.length, 0) >
          snapshot.task.smartLimit
      )
        throw Error(
          "发送内容超出该版本的智能预算，请精简要求或使用更大预算重新创作。",
        );
      if (
        models.demo &&
        (snapshot.task.style !== "细纲生成" ||
          (follow && follow.action !== "重新生成"))
      )
        throw Error("教学演示请使用「细纲生成」和「重新生成」。");
      const text = models.demo
        ? demoDrafts[versions.length % 2]
        : await api.ask(payload, snapshot.plan.sampling);
      const stored = drafts.add({
        ...snapshot,
        token: crypto.randomUUID(),
        text,
      });
      if (models.demo === "create" && stored)
        practiced(follow ? "draftTwo" : "draftOne");
      if (!follow && id === generation.current) api.openTool("draft");
    } catch (e) {
      if (id === generation.current)
        report(e instanceof Error ? e.message : String(e));
    } finally {
      drafts.wait(false);
    }
  }
  function accept(a: Answer) {
    if (book.chapters[book.index].sealed)
      return report("本章已启用定稿保护，草稿已保留。请先在目录解除保护。");
    const target = a.plan.toRough ? roughEd : ed;
    if (busy || !a.text.trim() || changed(book, target, a)) return;
    try {
      const quotes = readQuotes(target, a.plan.toRough ? roughList : list);
      const tr = draftTransaction(target, a.plan, quotes, a.text);
      if (!checkpoint("ai"))
        throw Error("备份失败，已取消写入。请检查书稿目录。");
      target.view.dispatch(tr.setMeta("aiAccepted", true));
      switchMode(a.plan.toRough);
      if (!save())
        throw Error("已写入编辑器，但书稿保存失败，已保留草稿。请导出备份。");
      if (models.demo === "create") practiced("acceptDemo");
      clear();
    } catch (e) {
      report(String(e));
    }
  }
  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (id !== "draft") return;
    if (event.type === "ready" || event.type === "closed") {
      setOpened(event.type === "ready");
      if (event.type === "closed") drafts.flush();
      return;
    }
    if (event.type === "save") return drafts.flush();
    if (
      event.type !== "draft" ||
      busy ||
      !answer ||
      event.token !== answer.token ||
      !Array.isArray(event.texts) ||
      event.texts.length !== 1 ||
      typeof event.texts[0] !== "string"
    )
      return;
    const next = { ...answer, text: event.texts[0] };
    if (event.action === "丢弃") return clear();
    if (next.text !== answer.text) drafts.edit(next.text);
    if (event.action === "编辑") return;
    if (event.action === "切换版本") {
      drafts.select(event.version ?? "");
      report("");
    } else if (event.action === "接受") accept(next);
    else if (!drafts.failed && !changed(book, ed, next))
      void generate(next, event);
  });
  useLayoutEffect(() => api.onTool(receive), []);
  useLayoutEffect(() => {
    if (!opened || !answer) return;
    const { token, plan, text } = answer;
    const { data } = plan;
    api.updateTool({
      id: "draft",
      modelPicker: models.demo ? undefined : modelPicker(models, "creation"),
      fields: [],
      book: book.title,
      chapter: data.章名,
      status: busy ? "生成中…" : drafts.status + " · 确认前不会修改原稿",
      draft: {
        token,
        versions: versions.map((v, i) => ({
          token: v.token,
          label: `第 ${i + 1} 版 · ${v.plan.data.任务}`,
          text: v.text,
        })),
        toRough: plan.toRough,
        texts: [text],
        originals: [data.本章正文],
        title: data.任务,
        presetName: plan.presetName,
        append: plan.append,
        goal: data.目标全章字数,
        tolerance: data.允许偏差百分比,
        stale,
        sealed: !!chapter.sealed,
        busy,
        error,
        label: plan.label,
        outline: data.参考资料.本章细纲,
        rough: data.本章粗稿,
      },
    });
  }, [
    opened,
    models,
    answer,
    versions,
    drafts.status,
    stale,
    busy,
    error,
    book.title,
    chapter.sealed,
  ]);
  function prepare(meter?: InputMeter) {
    if (!options) return null;
    const catalog = chatCatalog(book).filter((s) => s.chapterId !== chapter.id);
    const manual = resolvePicks(book, picked).filter((id) =>
      catalog.some((s) => s.id === id),
    );
    const includedEnd =
      !!(
        book.studio?.direction.previous && book.chapters[book.index - 1]?.text
      ) ||
      previous > 0 ||
      manual.includes(`chapter:${book.chapters[book.index - 1]?.id}`);
    const fixedCount = Object.entries(options).filter(
      ([key, v]) =>
        v.length &&
        refs.includes(key) &&
        !(key === "上一章结尾" && includedEnd),
    ).length;
    const quotes = readQuotes(ed, list);
    const task: Task = {
      style,
      goal: Number(goal),
      tolerance,
      refs,
      picked: manual,
      previous,
      smartLimit,
      memory,
      requirement: brief,
      studio: true,
    };
    const plan = makePlan(
      book,
      task,
      quotes,
      options,
      preset,
      usesRough(style) ? readQuotes(roughEd, roughList) : [],
      meter,
    );
    meter?.creation(plan.data);
    const issue =
      plan.allocation && plan.allocation.used > smartLimit
        ? "当前任务及指定资料已超出预算，请精简或提高预算。"
        : fromRough && !plan.data.本章粗稿?.trim()
          ? "先切换到粗稿，写下本章内容。"
          : !fromRough && !options.本章细纲.trim()
            ? "请先填写本章细纲。"
            : !Number.isInteger(task.goal) ||
                task.goal < 1 ||
                task.goal > 100000
              ? "目标字数应为 1 至 100000 的整数。"
              : !usesRough(style) &&
                  style !== "细纲生成" &&
                  !chapter.text.trim()
                ? "本章还没有正文，请使用细纲生成。"
                : plan.data.本次输出字数 <= 0
                  ? "续写目标应大于已有字数。"
                  : "";
    function ask() {
      if (!model) return configure();
      if (issue || busy || ed.isDestroyed || !visible) return;
      // Use the same JSON snapshot for the model and for comparing saved drafts after a restart.
      void generate(
        JSON.parse(
          JSON.stringify({ plan, task, originals: originals(book, style) }),
        ),
      );
    }
    const total = answer
      ? count(answer.text) +
        (answer.plan.append ? count(answer.plan.data.本章正文) : 0)
      : 0;
    const resolved = resolveStyle(preset, bookStyle(book.studio?.direction));
    const styleName =
      resolved
        .active(style)
        .map((s) => s.name)
        .join("、") || resolved.builtIn;
    const view: CreationView = {
      styleName,
      styleNotice: resolved.unavailable
        ? "原文风不可用，已暂时跟随当前预设。"
        : resolved.selected && !styleName
          ? `所选文风只用于「${resolved.selected.scope}」，本次没有发送该条目。`
          : undefined,
      demo: !!models.demo,
      chapterId: chapter.id!,
      chapterIndex: book.index,
      revision,
      style,
      goal,
      tolerance,
      refs,
      manual,
      memory,
      smartLimit,
      previous,
      brief,
      duplicateBrief,
      rough,
      model,
      effectiveSampling: combinedSampling(
        models.creationSampling,
        preset.sampling,
      ),
      catalog,
      options: {
        ...Object.fromEntries(
          Object.entries(options).map(([key, value]) => [
            key,
            !value.length
              ? ""
              : typeof value === "string"
                ? `${count(value)} 字`
                : `${value.length} 条匹配`,
          ]),
        ),
        ...(book.cast?.changes?.length ? { 人物动态: "按章取材" } : {}),
      },
      includedEnd,
      fixedCount:
        fixedCount +
        Number(refs.includes("人物动态") && !!book.cast?.changes?.length),
      quoteCount: quotes.filter(aiNote).length,
      roughCount: roughList.length,
      plan,
      tokens: meter?.report(messages(plan)),
      issue,
      busy,
      stale,
      sealed: !!chapter.sealed,
      error,
      total,
      answer: answer && {
        token: answer.token,
        plan: answer.plan,
        text: answer.text,
      },
      version: answer ? versions.indexOf(answer) + 1 : 0,
      versionCount: versions.length,
      drafts: {
        blocked: drafts.blocked,
        failed: drafts.failed,
        status: drafts.status,
      },
      presets: prompts.presets.map(({ id, name }) => ({ id, name })),
      preset: preset.id,
      promptBlocked: prompts.blocked,
      promptError: prompts.error,
    };
    return { view, ask };
  }
  const sync = useEffectEvent(() => {
    const current = prepare(new InputMeter());
    if (current)
      api.updateTool({
        id: "chat",
        fields: [],
        book: book.title,
        chapter: chapter.title,
        status: busy
          ? "正在创作…"
          : error || (answer ? drafts.status : "接受前不会修改书稿"),
        creation: current.view,
        modelPicker: modelPicker(models, "creation"),
      });
  });
  useLayoutEffect(() => {
    if (visible) sync();
  }, [
    visible,
    revision,
    chapter.id,
    chapter.title,
    chapter.sealed,
    book.title,
    style,
    goal,
    tolerance,
    refs,
    picked,
    memory,
    previous,
    smartLimit,
    brief,
    duplicateBrief,
    rough,
    model,
    models,
    busy,
    answer,
    versions,
    drafts.status,
    error,
    stale,
    preset,
    prompts.presets,
    prompts.error,
  ]);
  const handle = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (
      id !== "chat" ||
      event.type !== "creation" ||
      !visible ||
      event.chapterId !== chapter.id
    )
      return;
    const { command, patch } = event;
    if (command === "edit" && patch) {
      if (patch.goal !== undefined) setGoal(patch.goal);
      if (patch.style !== undefined) setStyle(patch.style);
      if (patch.brief !== undefined) {
        setBrief(patch.brief);
        flagDuplicate(false);
      }
      if (patch.tolerance !== undefined) setTolerance(patch.tolerance);
      if (patch.smartLimit !== undefined) setSmartLimit(patch.smartLimit);
      if (patch.previous !== undefined) setPrevious(patch.previous);
      if (patch.memory) setMemory(patch.memory);
      if (patch.refs) setRefs(patch.refs);
      if (patch.picked) setPicked(patch.picked);
      if (patch.preset) prompts.update({ action: "select", id: patch.preset });
    } else if (command === "configure") configure();
    else if (command === "toggleRough") switchMode(!rough);
    else if (command === "outline") openOutline();
    else if (command === "manage") api.openTool("prompts");
    else if (command === "save") drafts.flush();
    else if (command === "generate" && !drafts.blocked && !drafts.failed) {
      if (event.revision !== revision) {
        report("书稿已变动，请核对发送内容后重试。");
        return;
      }
      prepare()?.ask();
    } else if (answer && event.token === answer.token) {
      if (command === "preview") api.openTool("draft");
      if (command === "clear" && !busy) clear();
      if (command === "accept") accept(answer);
    }
  });
  useLayoutEffect(() => api.onTool(handle), []);
  return draftHost
    ? createPortal(
        <DraftPane
          key={chapter.id}
          versions={versions}
          active={answer?.token}
          busy={busy}
          blocked={drafts.blocked}
          stale={(version) =>
            changed(book, version.plan.toRough ? roughEd : ed, version)
          }
        />,
        draftHost,
      )
    : null;
}
