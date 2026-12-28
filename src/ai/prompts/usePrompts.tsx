import { useEffectEvent, useLayoutEffect, useState } from "react";
import { practiced } from "../../tutorial/tutorial";
import { splitFacts } from "../../tutorial/tutorialDemo";
import type { Book } from "../../library/shelf";
import type { ToolEvent, ToolId } from "../../tools/plugins";
import {
  promptContext,
  defaultPreset,
  type PromptChange,
  type PromptTask,
} from "./prompts";

const api = window.desk;
const failed = "保存失败，请检查书稿目录中的 prompts.json。";
const fallback = { presets: [defaultPreset], activeId: defaultPreset.id };

export function usePrompts(
  book: Pick<Book, "id" | "title">,
  task: PromptTask,
  demo = false,
) {
  const [state, setState] = useState(() => api.prompts(book.id));
  const [error, setError] = useState("");
  const { presets, activeId } = state ?? fallback;
  const preset: import("./prompts").PromptPreset =
    presets.find((p) => p.id === activeId) ?? defaultPreset;

  function update(change: PromptChange) {
    const next = api.prompts(book.id, change);
    if (next) {
      setState(next);
      if (
        demo &&
        change.action === "save" &&
        next.activeId === change.preset.id &&
        splitFacts(change.preset)
      )
        practiced("preset");
    }
    setError(next ? "" : failed);
    return next;
  }
  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (
      id !== "prompts" ||
      (event.type !== "ready" && event.type !== "prompts")
    )
      return;
    const change = event.type === "prompts" ? event.change : undefined;
    // Only the modal history browser receives historical text. Looking at or
    // naming versions must not replace the editing draft or select a preset.
    const history = change?.action === "history";
    const next = history
      ? api.prompts(book.id, change)
      : change
        ? update(change)
        : state;
    api.updateTool({
      id,
      sharedLibrary: book.id === "shelf",
      book: book.title,
      fields: [],
      status:
        !change || history
          ? ""
          : change.action === "delete"
            ? "已删除预设"
            : book.id === "shelf"
              ? "已保存到共享库"
              : "已在本书使用",
      prompts: {
        ...(history ? (state ?? fallback) : (next ?? state ?? fallback)),
        ...(history && next && { history: next.history }),
        task,
        context: book.id === "shelf" ? undefined : promptContext(book),
        error: next
          ? undefined
          : history
            ? "无法读取或写入预设历史，请检查文件后重试。"
            : failed,
      },
    });
  });
  useLayoutEffect(() => api.onTool(receive), []);

  return {
    preset,
    presets,
    update,
    blocked: !state,
    error: state
      ? error
      : "无法读取 prompts.json，暂用内置默认。请检查文件后重新打开作品。",
  };
}
