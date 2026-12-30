import { modelPicker } from "../ai/models/modelPicker";
import type { ModelView } from "../ai/models/profiles";
import { useLayoutEffect, useEffectEvent, useState, useRef } from "react";
import { summaryHint } from "./studio";
import type { Book } from "../library/shelf";
import type { ToolId, ToolEvent } from "../tools/plugins";
import {
  memoryScopes,
  memoryMessages,
  parseMemory,
  validFields,
  validMemories,
  type Scope,
  type RecordPair,
  type MemoryView,
} from "./memory";
const api = window.desk;
export function useMemory(
  book: Book,
  revision: number,
  models: ModelView,
  save: () => boolean,
  change: () => void,
  reset: number,
) {
  const model = models.summaryModel;
  const [open, show] = useState(false),
    [selected, select] = useState(""),
    [busy, progress] = useState(""),
    [notice, tell] = useState("");
  const job = useRef<{ id: string } | null>(null);
  function stop() {
    const task = job.current;
    job.current = null;
    if (task) api.chatStop(task.id);
    progress("");
  }
  useLayoutEffect(
    () => () => {
      stop();
    },
    [reset],
  );
  function record(key: string, next: RecordPair) {
    const before = book.memories;
    book.memories = { ...before };
    if (next.confirmed || next.pending) book.memories[key] = next;
    else delete book.memories[key];
    if (!save()) {
      book.memories = before;
      throw Error("记忆保存失败，请检查书稿目录。");
    }
    change();
  }
  function targets(scopes: Scope[]) {
    return scopes.filter((s) => {
      const r = book.memories?.[s.key];
      return (
        s.kind === "chapter" &&
        s.size &&
        !r?.pending &&
        r?.confirmed?.stamp !== s.stamp
      );
    });
  }
  async function generate(scopes: Scope[]) {
    if (!model) return tell("请先在写作台配置模型。");
    const request = { id: "" };
    job.current = request;
    let done = 0;
    try {
      for (const target of scopes) {
        if (job.current !== request) return;
        const s = memoryScopes(book).find((s) => s.key === target.key);
        if (!s || s.stamp !== target.stamp)
          throw Error("书稿已变化，已暂停生成。");
        request.id = crypto.randomUUID();
        progress(`正在整理 ${done + 1}/${scopes.length} · ${s.title}`);
        const raw = await api.chatAsk(
          request.id,
          memoryMessages(
            s,
            summaryHint(
              book.studio?.summaries[
                s.kind === "book"
                  ? "全书"
                  : s.kind === "volume"
                    ? "分卷"
                    : "章节"
              ],
            ),
          ),
          "故事记忆",
        );
        if (job.current !== request) return;
        const pair = book.memories?.[s.key] ?? {};
        const fields = parseMemory(raw);
        const old = pair.pending?.fields ?? pair.confirmed?.fields;
        if (old?.作者设定) fields.作者设定 = old.作者设定;
        if (old?.未来构思) fields.未来构思 = old.未来构思;
        record(s.key, { ...pair, pending: { stamp: s.stamp, fields } });
        done++;
      }
      tell(`已保存 ${done} 份候选记忆，请核对后确认。`);
    } catch (e) {
      if (job.current === request)
        tell(
          `已保存 ${done} 份。` + (e instanceof Error ? e.message : String(e)),
        );
    } finally {
      if (job.current === request) {
        job.current = null;
        progress("");
      }
    }
  }
  const editing = useRef(""),
    jumpKey = useRef("");
  const receive = useEffectEvent((id: ToolId, e: ToolEvent) => {
    if (id === "find" && e.type === "goSource" && e.row.kind === "记忆") {
      if (
        open &&
        editing.current !== e.row.id &&
        !confirm("切换到这条记忆？请先保存当前未提交的修改。")
      )
        return;
      if (open) {
        editing.current = e.row.id;
        select(e.row.id);
      } else jumpKey.current = e.row.id;
      api.openTool("memory");
      return;
    }
    if (id !== "memory") return;
    if (e.type === "ready") {
      show(true);
      editing.current =
        jumpKey.current || "chapter:" + book.chapters[book.index].id;
      jumpKey.current = "";
      select(editing.current);
      return;
    }
    if (e.type === "closed") {
      editing.current = "";
      show(false);
      return;
    }
    if (e.type !== "memory") return;
    if (e.op === "stop") {
      stop();
      tell("已停止，已完成的候选记忆已保留。");
      return;
    }
    if (e.op === "select") {
      editing.current = e.key;
      select(e.key);
      tell("");
      return;
    }
    if (job.current) return;
    if (!validMemories(book.memories))
      return tell("记忆数据异常，已停止写入。");
    const scopes = memoryScopes(book),
      s = scopes.find((x) => x.key === e.key);
    if (!s || s.stamp !== e.stamp)
      return tell("原文或已确认的下级摘要已变动，请核对后重试。");
    const pair = book.memories?.[s.key] ?? {};
    tell("");
    if (e.op === "generate" || e.op === "batch") {
      void generate(e.op === "batch" ? targets(scopes) : [s]);
      return;
    }
    try {
      if (e.op === "discard") {
        record(s.key, pair.confirmed ? { confirmed: pair.confirmed } : {});
        tell("已放弃候选稿。");
        return;
      }
      if (
        !validFields(e.fields) ||
        !Object.values(e.fields).some((v) => v?.trim())
      )
        return tell("请至少填写一项内容。");
      if (e.op === "confirm") {
        record(s.key, { confirmed: { stamp: s.stamp, fields: e.fields } });
        tell("已确认，可在 AI 助手中选用。");
      } else {
        record(s.key, {
          ...pair,
          pending: { stamp: pair.pending?.stamp ?? s.stamp, fields: e.fields },
        });
        tell("已保存候选稿。");
      }
    } catch (e) {
      tell(String(e));
    }
  });
  useLayoutEffect(() => api.onTool(receive), []);
  const sync = useEffectEvent(() => {
    const scopes = memoryScopes(book),
      chosen = scopes.find((s) => s.key === selected) ?? scopes[0];
    editing.current = chosen.key;
    const items = scopes.map(({ key, title, kind, stamp, size }) => {
      const { confirmed, pending } = book.memories?.[key] ?? {};
      const state = pending
        ? pending.stamp !== stamp
          ? "候选过期"
          : "待确认"
        : confirmed
          ? confirmed.stamp === stamp
            ? "已确认"
            : "已过期"
          : size
            ? "未生成"
            : "空白";
      return {
        key,
        title,
        kind,
        stamp,
        size,
        state,
        current: key === "chapter:" + book.chapters[book.index].id,
      };
    });
    const memory: MemoryView = {
      items,
      selected: chosen.key,
      record: book.memories?.[chosen.key] ?? {},
      busy,
      notice,
      batch: targets(scopes).length,
      model,
    };
    api.updateTool({
      id: "memory",
      modelPicker: modelPicker(models, "summary"),
      book: book.title,
      chapter: chosen.title,
      fields: [],
      status: busy || notice || "仅已确认且未过期的记忆可以作为参考",
      memory,
    });
  });
  useLayoutEffect(() => {
    if (open) sync();
  }, [open, selected, busy, notice, revision, models, book.title]);
  return (key: string) => !!job.current || editing.current === key;
}
