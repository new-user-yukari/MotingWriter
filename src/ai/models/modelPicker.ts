import type { ModelView } from "./profiles";
export function modelPicker(models: ModelView, task: "chat" | "creation") {
  const primary = models.profiles.find((p) => p.id === models.routes.primary)!;
  return {
    task,
    selected: models.routes[task],
    options: [
      { id: "", label: "跟随默认 · " + primary.model },
      ...models.profiles.map((p) => ({
        id: p.id,
        label: p.name + " · " + p.model,
      })),
    ],
  };
}
