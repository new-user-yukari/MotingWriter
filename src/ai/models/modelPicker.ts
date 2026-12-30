import type { ModelView } from "./profiles";
import type { ToolId } from "../../tools/plugins";

export const taskLabels = {
  chat: "对话与试读",
  creation: "小说创作",
  summary: "记忆与对话摘要",
} as const;
export type ModelTask = keyof typeof taskLabels;
export const toolModelTasks: Partial<Record<ToolId, readonly ModelTask[]>> = {
  chat: ["chat", "creation", "summary"],
  draft: ["creation"],
  personas: ["chat"],
  memory: ["summary"],
  plot: ["summary"],
  cast: ["summary"],
  studio: ["summary"],
  words: ["chat"],
};

// Only labels and profile IDs cross into a manuscript tool.
export function modelPicker(models: ModelView, task: ModelTask) {
  const primary = models.profiles.find((p) => p.id === models.routes.primary)!;
  return {
    task,
    selected: models.routes[task],
    configured: !!primary.model,
    damaged: models.damaged,
    options: [
      { id: "", label: "跟随默认 · " + (primary.model || "未配置") },
      ...models.profiles
        .filter((p) => p.model)
        .map((p) => ({
          id: p.id,
          label: p.name + " · " + p.model,
        })),
    ],
  };
}
export type ModelPicker = ReturnType<typeof modelPicker>;
