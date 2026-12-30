import { styleCatalog, selectedStyle } from "../ai/prompts/presetStyle";
import type { PromptPreset } from "../ai/prompts/prompts";
import { modelPicker } from "../ai/models/modelPicker";
import type { ModelView } from "../ai/models/profiles";
import {
  makeProfile,
  styleRequest,
  type StyleSource,
  type AuthorStyle,
} from "../proof/styleProfile";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { Book } from "../library/shelf";
import {
  acceptLore,
  loreKind,
  routeFindings,
  sameMaterial,
  linkedCards,
} from "./analysisReview";
import { validPlot } from "./plot";
import { collectionsFor } from "../tools/toolData";
import type { ToolEvent, ToolId } from "../tools/plugins";
import type { Checkpoint } from "../revision/revisions";
import type { ChatSource } from "../ai/chat/chatSources";
import {
  newStudio,
  validStudio,
  sourceFor,
  parseFindings,
  scanPlan,
  type Scan,
  type StudioOpen,
  type StudioView,
  type StudioData,
  type Origin,
  type Card,
} from "./studio";
const api = window.desk;
export function useStudio(
  book: Book,
  preset: PromptPreset,
  revision: number,
  reset: number,
  models: ModelView,
  change: () => void,
  save: () => boolean,
  checkpoint: Checkpoint,
  locate: (source: ChatSource) => void,
  memoryInUse: (key: string) => boolean,
) {
  const model = models.summaryModel;
  const [candidate, suggest] = useState<AuthorStyle>();
  const [open, show] = useState(false),
    [request, setRequest] = useState<StudioView["request"]>({
      token: "",
      page: "小说分析",
    }),
    [busy, progress] = useState(""),
    [notice, tell] = useState(""),
    [ack, bump] = useState(0);
  const job = useRef<{ id: string } | null>(null);
  function stop() {
    if (job.current) api.chatStop(job.current.id);
    job.current = null;
    progress("");
  }
  useLayoutEffect(() => {
    suggest(undefined);
    return () => stop();
  }, [reset]);
  function launch({ page, capture }: StudioOpen) {
    setRequest({ page, capture, token: crypto.randomUUID() });
    tell("");
    api.openTool("studio");
  }
  function write(next: StudioData, extras: Partial<Book> = {}, backup = true) {
    if (!validStudio(next)) throw Error("请检查条目和设置。");
    if (backup && !checkpoint("ai")) throw Error("备份失败，原数据保留。");
    const before = {
      studio: book.studio,
      collections: book.collections,
      memories: book.memories,
      plot: book.plot,
    };
    Object.assign(book, { studio: next }, extras);
    if (!save()) {
      Object.assign(book, before);
      throw Error("保存失败，已撤销本次修改。");
    }
    change();
  }
  async function styleAnalyze(sources: StyleSource[]) {
    if (!model) return tell("请先配置摘要模型。");
    const current = { id: crypto.randomUUID() };
    job.current = current;
    try {
      const request = styleRequest(book, sources);
      progress("正在提炼作者文风…");
      const text = (await api.chatAsk(current.id, request, "小说分析")).trim();
      if (job.current !== current) return;
      if (!text) throw Error("模型没有返回文风规则。");
      suggest(makeProfile(book, sources, text, false));
      tell("已提炼文风，请在文风样本中核对并保存。");
    } catch (err) {
      if (job.current === current) tell(String(err));
    } finally {
      if (job.current === current) {
        job.current = null;
        progress("");
      }
    }
  }
  async function scan(settings: Scan) {
    if (!model) return tell("请先在写作台配置摘要模型。");
    const current = { id: "" };
    job.current = current;
    let done = 0;
    try {
      const tasks = scanPlan(book, settings);
      for (const t of tasks) {
        if (job.current !== current) return;
        const c = book.chapters.find((c) => c.id === t.id);
        if (!c || c.text !== t.text || c.title !== t.title)
          throw Error("章节有改动，请重新选择分析范围。");
        if (t.text.length > 980000)
          throw Error("章节过长，请缩小分析范围或拆分该章。");
        progress(`正在分析 ${done + 1}/${tasks.length} · ${t.title}`);
        current.id = crypto.randomUUID();
        const raw = await api.chatAsk(current.id, t.messages, "小说分析");
        if (job.current !== current) return;
        if (
          !book.chapters.some(
            (ch) =>
              ch.id === t.id && ch.text === t.text && ch.title === t.title,
          )
        )
          throw Error("分析期间章节已变动，未保存该章结果。");
        const result = parseFindings(raw, t, settings.kinds);
        const { studio, extras } = routeFindings(book, result, memoryInUse);
        write(studio, extras, false);
        done++;
      }
      tell(`已分析 ${done} 章，请在对应的审核列表核对。`);
    } catch (e) {
      if (current === job.current) tell(`已完成 ${done} 章。` + String(e));
    } finally {
      if (current === job.current) {
        job.current = null;
        progress("");
      }
    }
  }
  const receive = useEffectEvent((id: ToolId, e: ToolEvent) => {
    if (id === "find" && e.type === "goSource" && e.row.kind === "收藏") {
      launch({ type: "studioOpen", page: "收藏夹" });
      return;
    }
    if (e.type === "studioOpen") {
      launch(e);
      return;
    }
    if (id !== "studio") return;
    if (e.type === "ready") {
      show(true);
      return;
    }
    if (e.type === "closed") {
      show(false);
      setRequest({ page: "小说分析", token: "" });
      return;
    }
    if (e.type !== "studio") return;
    if (e.op === "managePrompts") {
      api.openTool("prompts");
      return;
    }
    if (e.op === "review") {
      if (e.destination === "memory") api.openTool("memory");
      return;
    }
    if (e.op === "stop") {
      stop();
      tell("已停止。完成的分析结果已保留。");
      return;
    }
    if (!validStudio(book.studio)) return tell("工坊记录异常，已暂停写入。");
    if (e.op === "styleAnalyze") {
      if (!job.current) void styleAnalyze(e.sources);
      return;
    }
    if (e.op === "styleDismiss") {
      suggest(undefined);
      return;
    }
    if (e.op === "scan") {
      if (!job.current) void scan(e.scan);
      return;
    }
    const s = book.studio ?? newStudio();
    let next = { ...s };
    const extras: Partial<Book> = {};
    try {
      let message = "已保存到本书。";
      if (e.op === "jump") {
        const origin = s.cards.find((c) => c.id === e.id)?.origin;
        if (origin?.chapter) {
          locate({
            id: origin.chapter,
            chapterId: origin.chapter,
            excerpt: origin.quote,
            title: origin.label,
            kind: "章节",
            rough: origin.rough,
          });
        }
        return;
      }
      if (e.op === "styleSave" || e.op === "styleClear") {
        if (job.current) throw Error("请等待分析结束或先停止分析。");
        if (e.op === "styleClear") delete next.profile;
        else next.profile = makeProfile(book, e.sources, e.text, e.enabled);
        write(next);
        suggest(undefined);
        bump((n) => n + 1);
        tell(next.profile ? "作者文风档案已保存。" : "已移除作者文风档案。");
        return;
      }
      if (e.op === "settings") {
        const ref = e.value.presetStyle;
        if (
          ref &&
          !selectedStyle(styleCatalog(preset), ref) &&
          (ref.presetId !== s.direction.presetStyle?.presetId ||
            ref.blockId !== s.direction.presetStyle?.blockId)
        )
          throw Error("所选文风已不在当前预设中，请重新选择。");
        next.direction = e.value;
      } else if (e.op === "summary")
        next.summaries = { ...s.summaries, [e.kind]: e.value };
      else if (e.op === "moveIdea") {
        const card = s.cards.find((c) => c.id === e.card.id);
        if (!card || card.kind !== "收藏" || !sameMaterial(card, e.card))
          throw Error("收藏已变动，请重新打开条目。");
        if (
          !validPlot(book.plot) ||
          linkedCards(book).some((link) => link.card === card.id)
        )
          throw Error("请先核对关联的剧情记录。");
        const collections = collectionsFor(book);
        if (
          collections.ideas.some(
            (i) =>
              i.content.trim() === card.text.trim() ||
              i.draft?.content.trim() === card.text.trim(),
          )
        )
          throw Error("随笔已有相同内容，已保留原收藏，请核对。");
        const idea = {
          id: crypto.randomUUID(),
          title: card.title,
          content: card.text,
          bookmark: { category: card.category, origin: card.origin },
        };
        extras.collections = {
          ...collections,
          ideas: [idea, ...collections.ideas],
        };
        next.cards = s.cards.filter((c) => c.id !== card.id);
        message = "已转为随笔，原出处随条目保留。";
      } else if (e.op === "delete")
        next.cards = s.cards.filter((c) => c.id !== e.id);
      else if (e.op === "card") {
        if (linkedCards(book).some((link) => link.card === e.value.id))
          throw Error("此收藏已关联剧情，请在剧情管理中编辑。");
        if (
          s.cards.some((c) => c.id !== e.value.id && sameMaterial(c, e.value))
        )
          throw Error("已有相同来源和内容的条目，请编辑原条目。");
        next.cards = [e.value, ...s.cards.filter((c) => c.id !== e.value.id)];
      } else if (e.op === "accept" || e.op === "reject") {
        const f = s.findings.find((f) => f.id === e.id);
        if (!f) return;
        next.findings = s.findings.filter((x) => x.id !== e.id);
        if (e.op === "accept") {
          const chapter = sourceFor(book).find((c) => c.id === f.chapter);
          if (!chapter || f.stamp !== chapter.stamp)
            throw Error("原文已变动，旧结果仍可复制。请重新分析。");
          if (!e.title.trim() || !e.text.trim())
            throw Error("名称和内容不能为空。");
          const kind = loreKind(f.kind);
          if (kind) {
            const entries = collectionsFor(book);
            extras.collections = acceptLore(
              entries,
              kind,
              e.title,
              e.text,
              e.target,
            );
            message =
              extras.collections === entries
                ? "已有相同内容，已清除重复候选。"
                : e.target
                  ? "已补充到原条目。"
                  : "已新增资料。";
          } else if (f.kind === "剧情" || f.kind === "伏笔") {
            // Legacy findings and summaries deferred while the memory editor was in use.
            const routed = routeFindings(
              { ...book, studio: next },
              [{ ...f, title: e.title.trim(), text: e.text.trim() }],
              memoryInUse,
            );
            if (routed.studio.findings.some((x) => x.id === f.id))
              throw Error(
                "请先处理该章已有候选，并关闭该章记忆编辑页后再转交。",
              );
            Object.assign(extras, routed.extras);
            message =
              f.kind === "剧情"
                ? "已核对重复项，请在「记忆」确认摘要。"
                : "已核对重复项，请在「剧情」审核伏笔。";
          } else {
            const origin: Origin = {
              chapter: f.chapter,
              label: chapter.title,
              quote: f.quote,
            };
            const card: Card = {
              id: crypto.randomUUID(),
              kind: "文风样本",
              category: f.kind,
              enabled: false,
              title: e.title,
              text: e.text,
              origin,
            };
            if (s.cards.some((c) => sameMaterial(c, card)))
              message = "已有相同样本，未重复保存。";
            else {
              next.cards = [card, ...s.cards];
              message = "已存入文风样本，启用后才会引用。";
            }
          }
        }
      } else return;
      write(next, extras);
      bump((n) => n + 1);
      tell(message);
    } catch (err) {
      tell(String(err));
    }
  });
  useLayoutEffect(() => api.onTool(receive), []);
  const sync = useEffectEvent(() => {
    const chapter = book.chapters[book.index];
    const { people, world } = collectionsFor(book);
    const plotValid = validPlot(book.plot);
    const studio: StudioView = {
      styles: styleCatalog(preset),
      candidate,
      entries: { people, world },
      linked: plotValid ? linkedCards(book) : [],
      plotCount: plotValid ? (book.plot?.proposals.length ?? 0) : 0,
      memoryCount: Object.entries(book.memories ?? {}).filter(
        ([k, pair]) => k.startsWith("chapter:") && pair.pending,
      ).length,
      data: (validStudio(book.studio) && book.studio) || newStudio(),
      request,
      busy,
      notice,
      ack,
      model,
      chapters: sourceFor(book),
      current: chapter.id!,
    };
    api.updateTool({
      id: "studio",
      modelPicker: modelPicker(models, "summary"),
      fields: [],
      book: book.title,
      chapter: chapter.title,
      status: busy || notice || "所有设置仅用于当前作品",
      studio,
    });
  });
  useLayoutEffect(() => {
    if (open) sync();
  }, [open, request, revision, models, preset, busy, notice, ack, candidate]);
  return launch;
}
