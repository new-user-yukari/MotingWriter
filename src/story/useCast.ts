import { modelPicker } from "../ai/models/modelPicker";
import type { ModelView } from "../ai/models/profiles";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { Book } from "../library/shelf";
import type { ToolEvent, ToolId } from "../tools/plugins";
import type { Checkpoint } from "../revision/revisions";
import type { ChatSource } from "../ai/chat/chatSources";
import {
  emptyCast,
  castChapters,
  tracks,
  validCast,
  applyCast,
  castInput,
  parseCast,
  mergeCast,
  sourceStamp,
  type Cast,
  type CastAction,
  type CastView,
} from "./cast";
const api = window.desk;
export function useCast(
  book: Book,
  revision: number,
  reset: number,
  models: ModelView,
  save: () => boolean,
  change: () => void,
  checkpoint: Checkpoint,
  locate: (s: ChatSource) => void,
) {
  const model = models.summaryModel;
  const [open, show] = useState(false),
    [request, focus] = useState<CastView["request"]>(),
    [busy, progress] = useState(""),
    [notice, tell] = useState(""),
    [ack, bump] = useState(0);
  const job = useRef<{ id: string } | null>(null);
  function stop() {
    if (job.current?.id) api.chatStop(job.current.id);
    job.current = null;
    progress("");
  }
  useLayoutEffect(() => () => stop(), [reset]);
  function write(d: Cast, backup: boolean) {
    if (!validCast(d)) throw Error("人物记录格式有误。");
    if (backup && !checkpoint("ai")) throw Error("备份失败，未更改档案。");
    const before = book.cast;
    book.cast = d;
    if (!save()) {
      book.cast = before;
      throw Error("保存失败，已保留原记录。");
    }
    change();
  }
  async function extract(a: Extract<CastAction, { op: "extract" }>) {
    if (job.current) return;
    if (!model) return tell("请先配置摘要模型。");
    const token = { id: "" };
    job.current = token;
    let done = 0,
      added = 0;
    try {
      const list = castChapters(book),
        start = list.findIndex((c) => c.id === a.start),
        end = list.findIndex((c) => c.id === a.end);
      if (start < 0 || end < start) throw Error("请核对章节范围。");
      const tasks = list
        .slice(start, end + 1)
        .filter((c) => (a.source === "正文" ? c.size : c.memory));
      for (const chapter of tasks) {
        if (job.current !== token) return;
        const input = castInput(book, chapter.id, a.source);
        if (input.stamp !== sourceStamp(chapter, a.source))
          throw Error("章节内容已变化，任务停止。");
        if (input.messages[1].content.length > 980000)
          throw Error("章节过长，请尝试使用已确认记忆。");
        token.id = crypto.randomUUID();
        progress(`人物提取 ${done + 1}/${tasks.length} · ${chapter.name}`);
        const raw = await api.chatAsk(token.id, input.messages, "人物提取");
        if (job.current !== token) return;
        const fresh = castInput(book, chapter.id, a.source);
        if (
          input.stamp !== fresh.stamp ||
          input.messages[1].content !== fresh.messages[1].content
        )
          throw Error("来源或人物名册已变化，本章未写入。");
        const before = book.cast ?? emptyCast();
        const next = mergeCast(before, parseCast(raw, input));
        write(next, false);
        added += next.pending.length - before.pending.length;
        done++;
      }
      tell(`完成 ${done} 章，新增 ${added} 条候选。确认后才会生效。`);
    } catch (err) {
      if (job.current === token) tell(`已完成 ${done} 章。${String(err)}`);
    } finally {
      if (job.current === token) {
        job.current = null;
        progress("");
      }
    }
  }
  const receive = useEffectEvent((id: ToolId, e: ToolEvent) => {
    if (id === "find" && e.type === "goSource" && e.row.kind === "人物动态") {
      const c = book.cast?.changes.find((c) => c.id === e.row.id);
      if (!c) return;
      focus({ token: crypto.randomUUID(), person: c.person });
      api.openTool("cast");
      return;
    }
    if (id === "lore" && e.type === "openCast") {
      focus({ token: crypto.randomUUID(), person: e.person });
      api.openTool("cast");
      return;
    }
    if (id !== "cast") return;
    if (e.type === "ready") {
      show(true);
      return;
    }
    if (e.type === "closed") {
      stop();
      focus(undefined);
      show(false);
      return;
    }
    if (e.type !== "cast") return;
    if (e.op === "stop") {
      stop();
      tell("已停止，已完成的候选保留。");
      return;
    }
    if (!validCast(book.cast)) return tell("人物记录异常，已暂停写入。");
    if (e.op === "extract") {
      void extract(e);
      return;
    }
    if (e.op === "locate") {
      const c =
        book.cast?.changes.find((c) => c.id === e.id) ??
        book.cast?.pending.find((c) => c.id === e.id);
      if (c)
        locate({
          id: c.id,
          kind: "剧情",
          title: c.key,
          chapterId: c.chapter,
          excerpt: c.quote,
          rough: false,
        });
      return;
    }
    try {
      write(applyCast(book, e), e.op !== "reject");
      bump((n) => n + 1);
      tell(e.op === "save" ? "已保存人物变化。" : "已移除记录。");
    } catch (err) {
      tell(String(err));
    }
  });
  useLayoutEffect(() => api.onTool(receive), []);
  const sync = useEffectEvent(() => {
    const people = book.collections?.people ?? [],
      chapters = castChapters(book),
      blocked = !validCast(book.cast);
    api.updateTool({
      id: "cast",
      modelPicker: modelPicker(models, "summary"),
      book: book.title,
      fields: [],
      status: blocked
        ? "人物记录异常，已暂停编辑"
        : busy || notice || "本书人物动态 · 仅确认记录生效",
      cast: {
        data: blocked ? emptyCast() : (book.cast ?? emptyCast()),
        people,
        chapters,
        current: book.chapters[book.index].id!,
        request,
        events: tracks(book, people, chapters),
        ack,
        busy,
        notice,
        model,
        blocked,
      },
    });
  });
  useLayoutEffect(() => {
    if (open) sync();
  }, [open, revision, ack, busy, request, notice, models, book.title]);
}
