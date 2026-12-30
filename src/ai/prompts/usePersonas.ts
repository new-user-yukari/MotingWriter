import { modelPicker } from "../models/modelPicker";
import type { ModelView } from "../models/profiles";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { Book } from "../../library/shelf";
import type { ToolEvent, ToolId, ToolView } from "../../tools/plugins";
import {
  builtInPersonas,
  personaLimits,
  refinePersonaMessages,
  type Persona,
  type PersonaChange,
} from "./personas";

const api = window.desk;
const fallback = { personas: builtInPersonas, activeId: "plain" };
const damaged =
  "无法读取 personas.json，暂用普通人格。请检查文件后重新打开作品。";
const failed = "人格保存失败，请检查名称及书稿目录中的 personas.json。";

export function usePersonas(
  book: Pick<Book, "id" | "title">,
  models: ModelView,
) {
  const model = models.model;
  const [state, setState] = useState(() => api.personas(book.id));
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const job = useRef<string | null>(null);
  const library = state ?? fallback;
  const persona =
    library.personas.find((p) => p.id === library.activeId) ??
    builtInPersonas[0];

  function update(change: PersonaChange) {
    if (!state) return null;
    const next = api.personas(book.id, change);
    if (next) setState(next);
    setError(next ? "" : failed);
    return next;
  }
  // Only send action results to the manager. Its unsaved draft lives in that window.
  function show(
    result: Partial<NonNullable<ToolView["personas"]>>,
    status = "",
  ) {
    api.updateTool({
      id: "personas",
      modelPicker: modelPicker(models, "chat"),
      sharedLibrary: book.id === "shelf",
      book: book.title,
      fields: [],
      status,
      personas: { ...library, model, blocked: !state, ...result },
    });
  }
  const syncModels = useEffectEvent(() => {
    if (open && !job.current) show({});
  });
  useLayoutEffect(() => {
    syncModels();
  }, [models]);
  function stop() {
    if (job.current) api.chatStop(job.current);
    job.current = null;
  }
  async function refine(draft: Persona) {
    if (!model) return show({ error: "请先在上方配置 AI 模型。" });
    const id = crypto.randomUUID();
    job.current = id;
    show({ refining: true });
    try {
      const refined = (
        await api.chatAsk(id, refinePersonaMessages(draft), "人格完善")
      ).trim();
      if (job.current !== id) return;
      if (!refined || refined.length > personaLimits.voice)
        throw Error(
          `模型返回的描述为空或超过 ${personaLimits.voice} 字，已保留原描述。`,
        );
      show({ refined });
    } catch (e) {
      if (job.current === id)
        show({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      if (job.current === id) job.current = null;
    }
  }
  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (id !== "personas") return;
    if (event.type === "closed") {
      stop();
      setOpen(false);
      return;
    }
    if (event.type === "ready") setOpen(true);
    if (!state) return show({ error: damaged });
    if (event.type === "stopRefine") {
      stop();
      show({ error: "已停止完善，原描述保留。" });
      return;
    }
    if (job.current) return;
    if (event.type === "ready") show({});
    if (event.type === "refinePersona") void refine(event.persona);
    if (event.type === "personas") {
      const next = update(event.change);
      if (!next) return show({ error: failed });
      show(
        next,
        event.change.action === "delete"
          ? "已删除人格"
          : book.id === "shelf"
            ? "已保存到共享库"
            : "已在本书使用",
      );
    }
  });
  useLayoutEffect(() => {
    const off = api.onTool(receive);
    return () => {
      off();
      stop();
    };
  }, []);
  return {
    library,
    persona,
    error: state ? error : damaged,
    locked: open || !state,
    select(id: string) {
      if (!open) update({ action: "select", id });
    },
  };
}
