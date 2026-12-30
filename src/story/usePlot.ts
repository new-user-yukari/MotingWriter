import { modelPicker } from "../ai/models/modelPicker";
import type { ModelView } from "../ai/models/profiles";
import {
  auditInput,
  parseAudit,
  recordRun,
  decisions,
  runStatus,
  type Run,
} from "./plotAudit";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { Book } from "../library/shelf";
import type { ToolEvent, ToolId } from "../tools/plugins";
import type { Checkpoint } from "../revision/revisions";
import type { ChatSource } from "../ai/chat/chatSources";
import {
  cardLinks,
  emptyPlot,
  validPlot,
  applyPlot,
  emptyEvent,
  plotChapters,
  plotInputs,
  parseProposals,
  mergeProposals,
  quoteState,
  getImports,
  type PlotAction,
  type PlotData,
  type Seed,
  type PlotView,
} from "./plot";
const api = window.desk;
export function usePlot(
  book: Book,
  revision: number,
  reset: number,
  models: ModelView,
  change: () => void,
  save: () => boolean,
  checkpoint: Checkpoint,
  locate: (s: ChatSource, note?: string) => void,
) {
  const model = models.summaryModel;
  const [open, show] = useState(false),
    [request, seed] = useState<Seed>(),
    [visit, openReview] = useState<PlotView["visit"]>(),
    [notice, tell] = useState(""),
    [busy, progress] = useState(""),
    [ack, bump] = useState(0);
  const job = useRef<{ id: string } | null>(null);
  function stop() {
    const running = job.current;
    job.current = null;
    if (running) api.chatStop(running.id);
    progress("");
  }
  useLayoutEffect(() => () => stop(), [reset]);
  function launch(quote: string, rough: boolean) {
    openReview(undefined);
    seed({
      event: {
        ...emptyEvent(book.chapters[book.index].id!, "埋设"),
        quote,
        rough,
        title: quote.replace(/\s+/g, " ").slice(0, 26),
      },
    });
    tell("");
    api.openTool("plot");
  }
  function write(next: PlotData, backup: boolean) {
    if (!validPlot(next)) throw Error("剧情数据无效，未写入。");
    if (backup && !checkpoint("plot")) throw Error("备份失败，未写入。");
    const before = book.plot;
    book.plot = next;
    if (!save()) {
      book.plot = before;
      throw Error("保存失败，已保留原记录。");
    }
    change();
  }
  async function scan(action: Extract<PlotAction, { op: "scan" | "audit" }>) {
    if (job.current) return;
    if (!model) return tell("请先设置摘要模型。");
    const current = { id: "" };
    job.current = current;
    let done = 0,
      added = 0;
    try {
      const chapters = plotChapters(book),
        start = chapters.findIndex((c) => c.id === action.start),
        end = chapters.findIndex((c) => c.id === action.end);
      if (start < 0 || end < start) throw Error("请核对章节范围。");
      const source = action.op === "audit" ? "审查" : action.source;
      const track = action.op === "scan" && !!action.track;
      const kinds = action.op === "audit" ? action.kinds : [];
      const tasks = chapters.slice(start, end + 1).filter((c) => {
        const old = book.plot?.runs?.find(
          (r) => r.chapter === c.id && r.source === source,
        );
        return (
          (source === "记忆" ? c.memoryStamp : c.size) &&
          (!action.only || runStatus(old, c, kinds, track) !== "已完成")
        );
      });
      if (!tasks.length) throw Error("范围内没有需要处理的资料。");
      for (const c of tasks) {
        if (job.current !== current) return;
        const run: Run = {
          chapter: c.id,
          source,
          stamp: source === "记忆" ? c.memoryStamp : c.stamp,
          context:
            source === "审查" ? c.context! : track ? "hooks:" + c.hooks : "",
          at: Date.now(),
          count: 0,
          kinds,
          issues: [],
        };
        const valid = () => {
          const latest = plotChapters(book).find((x) => x.id === c.id);
          return latest && runStatus(run, latest) === "已完成";
        };
        if (!valid()) throw Error("任务资料已变化，请重新选择。");
        const audit =
          action.op === "audit" ? auditInput(book, c.id, kinds) : null;
        const task =
          action.op === "scan"
            ? plotInputs(book, c.id, c.id, action.source, track)[0]
            : null;
        const messages = audit?.messages ?? task!.messages;
        if (messages.reduce((n, m) => n + m.content.length, 0) > 980000)
          throw Error("本章资料过长，请缩小范围或拆分章节。");
        current.id = crypto.randomUUID();
        progress(
          `${audit ? "审查" : "提取"} ${done + 1}/${tasks.length} · ${c.title}`,
        );
        const raw = await api.chatAsk(
          current.id,
          messages,
          audit ? "连续性审查" : "剧情提取",
        );
        if (job.current !== current) return;
        if (!valid()) throw Error("资料在分析时已变化，未写入本章结果。");
        let next = book.plot ?? emptyPlot();
        if (audit) {
          run.issues = parseAudit(raw, audit);
          run.count = run.issues.length;
          added += run.count;
        }
        if (task) {
          const proposals = parseProposals(raw, task);
          run.count = proposals.length;
          const n = next.proposals.length;
          next = mergeProposals(next, proposals);
          added += next.proposals.length - n;
        }
        write(recordRun(next, run), false);
        done++;
      }
      tell(
        `完成 ${done} 章，${source === "审查" ? `发现 ${added} 条疑点` : `新增 ${added} 条待审核记录`}。`,
      );
    } catch (e) {
      if (job.current === current) tell(`已完成 ${done} 章。` + String(e));
    } finally {
      if (job.current === current) {
        job.current = null;
        progress("");
      }
    }
  }
  const receive = useEffectEvent((id: ToolId, e: ToolEvent) => {
    if (
      id === "studio" &&
      e.type === "studio" &&
      e.op === "review" &&
      e.destination === "plot"
    ) {
      seed(undefined);
      const eventId =
        e.card && book.plot && validPlot(book.plot)
          ? cardLinks(book, book.plot).get(e.card)?.id
          : undefined;
      openReview({ token: crypto.randomUUID(), eventId });
      api.openTool("plot");
      return;
    }
    if (
      id === "find" &&
      e.type === "goSource" &&
      ["伏笔", "剧情线", "事件"].includes(e.row.kind)
    ) {
      seed(undefined);
      openReview({
        token: crypto.randomUUID(),
        ...(e.row.kind === "剧情线"
          ? { lineId: e.row.id }
          : { eventId: e.row.id }),
      });
      api.openTool("plot");
      return;
    }
    if (id !== "plot") return;
    if (e.type === "ready") {
      show(true);
      return;
    }
    if (e.type === "closed") {
      show(false);
      openReview(undefined);
      seed(undefined);
      if (job.current) stop();
      return;
    }
    if (e.type !== "plot") return;
    if (e.op === "stop") {
      stop();
      tell("任务已停止，已完成的结果保留。");
      return;
    }
    if (!validPlot(book.plot)) return tell("无法读取剧情记录，已暂停写入。");
    const d = book.plot ?? emptyPlot();
    if (e.op === "locate") {
      const event = d.events.find((x) => x.id === e.id);
      if (!event) return;
      const missing = quoteState(book, d).includes(event.id);
      locate({
        chapterId: event.chapter,
        id: event.id,
        kind: "剧情",
        title: event.title,
        rough: event.rough,
        excerpt: missing ? "" : event.quote,
      });
      if (missing) alert("原句已变化或不唯一，已打开来源章节。");
      return;
    }
    if (e.op === "discuss") return;
    if (e.op === "evidence" || e.op === "decision") {
      const run = d.runs?.find((r) => r.issues.some((i) => i.id === e.id));
      const issue = run?.issues.find((i) => i.id === e.id);
      const c = plotChapters(book).find((c) => c.id === run?.chapter);
      if (!run || !issue || !c || runStatus(run, c) !== "已完成")
        return tell("资料已变化，请先复查。");
      if (e.op === "evidence") {
        const earlier = e.side === "before";
        if (earlier && issue.prior === "profiles") return;
        locate(
          {
            id: e.id,
            kind: "剧情",
            chapterId: earlier ? issue.prior : run.chapter,
            title: c.title,
            excerpt: earlier ? issue.before : issue.quote,
            rough: false,
          },
          e.side === "note"
            ? `【${issue.kind}疑点】${issue.problem}\n${issue.advice}`
            : undefined,
        );
        return;
      }
      if (!decisions.includes(e.state)) return;
      try {
        write(
          {
            ...d,
            runs: d.runs!.map((r) =>
              r !== run
                ? r
                : {
                    ...r,
                    issues: r.issues.map((i) =>
                      i.id === e.id ? { ...i, state: e.state } : i,
                    ),
                  },
            ),
          },
          true,
        );
        tell("已保存处理状态。");
      } catch (err) {
        tell(String(err));
      }
      return;
    }
    if (e.op === "scan" || e.op === "audit") {
      void scan(e);
      return;
    }
    try {
      const next = applyPlot(d, e, plotChapters(book));
      if (e.op === "event") {
        const edited = next.events.find((x) => x.id === e.event.id);
        if (edited)
          for (const [id, old] of cardLinks(book, d)) {
            if (
              old.id === edited.id &&
              edited.origin !== "card:" + id &&
              !edited.linkedCards?.includes(id)
            )
              edited.linkedCards = [...(edited.linkedCards ?? []), id];
          }
      }
      write(next, e.op !== "reject");
      bump((x) => x + 1);
      tell(e.op === "reject" ? "已忽略候选。" : "剧情记录已保存。");
    } catch (error) {
      tell(String(error));
    }
  });
  useLayoutEffect(() => api.onTool(receive), []);
  const sync = useEffectEvent(() => {
    const blocked = !validPlot(book.plot),
      data = blocked ? emptyPlot() : (book.plot ?? emptyPlot());
    const chapter = book.chapters[book.index];
    const plot: PlotView = {
      data,
      chapters: plotChapters(book),
      current: chapter.id!,
      outlines: [
        { name: "全书大纲", text: book.tools?.outline ?? "" },
        {
          name: "本卷大纲",
          text: book.tools?.["outline-" + chapter.volume] ?? "",
        },
        { name: "本章细纲", text: book.tools?.["outline-" + chapter.id] ?? "" },
      ].filter((x) => x.text.trim()),
      people: (book.collections?.people ?? [])
        .map((p) => p.title)
        .filter(Boolean),
      imports: getImports(book, data),
      missingQuotes: quoteState(book, data),
      notice,
      busy,
      ack,
      request,
      visit,
      model,
      blocked,
    };
    api.updateTool({
      id: "plot",
      modelPicker: modelPicker(models, "summary"),
      fields: [],
      book: book.title,
      chapter: chapter.title,
      status: blocked
        ? "记录异常，暂停写入"
        : busy || notice || "剧情记录随本书保存",
      plot,
    });
  });
  useLayoutEffect(() => {
    if (open) sync();
  }, [open, request, visit, revision, busy, notice, ack, models, book.title]);
  return launch;
}
