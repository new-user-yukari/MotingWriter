import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { toolModelTasks, type ModelTask } from "./modelPicker";
import type { ModelView } from "./profiles";
import type { ToolEvent, ToolId } from "../../tools/plugins";

// Apply switches to the writer's current account, never to a copy kept by a tool.
export function useModelAccess(
  config: ModelView,
  set: (next: ModelView) => void,
  editing = false,
) {
  const pending = useRef(false);
  async function change(task: ModelTask, source?: ToolId, profile?: string) {
    if (config.demo || pending.current) return;
    if (editing) return alert("请先保存或关闭模型设置。");
    pending.current = true;
    try {
      if (profile === undefined) {
        const next = await window.desk.openModelSettings(task, source);
        if (next) set(next);
      } else if (profile !== config.routes[task]) {
        if (profile && !config.profiles.some((p) => p.id === profile))
          throw Error("配置已移除，请重新选择。");
        set(
          await window.desk.saveModels(
            config.profiles.map((p) => ({ ...p, key: "" })),
            { ...config.routes, [task]: profile },
          ),
        );
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : String(error));
    } finally {
      pending.current = false;
    }
  }
  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (
      (event.type === "selectModel" || event.type === "configureModel") &&
      toolModelTasks[id]?.includes(event.task)
    )
      void change(
        event.task,
        id,
        event.type === "selectModel" ? event.profile : undefined,
      );
  });
  useLayoutEffect(() => window.desk.onTool(receive), []);
  return change;
}
