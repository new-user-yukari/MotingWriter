import type { Book } from "../../library/shelf";
import { studioRefs } from "../../story/studio";
import {
  expandPrompt,
  promptContext,
  type PromptPreset,
} from "../prompts/prompts";
import { resolveStyle } from "../prompts/presetStyle";

// These editors opt into workshop material, not the entire generation preset.
export function editingStudio(
  book: Book,
  preset: PromptPreset | undefined,
  task: "局部改写" | "协同改稿",
) {
  const refs = studioRefs(book);
  if (!preset) return refs;
  const context = promptContext(book);
  const style = resolveStyle(preset, context.style);
  const texts = style.catalog.items
    .filter(
      (s) =>
        (s.scope === "创作" || s.scope === "全部") && style.writingEnabled(s),
    )
    .map((s) => expandPrompt(s.text, preset, context, task));
  if (!texts.length) return refs;
  return {
    ...refs,
    叙事设置: [...new Set([...(refs?.叙事设置 ?? []), ...texts])],
  };
}
