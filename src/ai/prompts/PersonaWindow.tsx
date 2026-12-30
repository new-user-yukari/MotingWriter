import { ModelLink } from "../models/TaskModel";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Info,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Undo2,
} from "lucide-react";
import type { ToolView } from "../../tools/plugins";
import {
  builtInPersonas,
  personaIssue,
  personaLimits,
  type Persona,
  type PersonaChange,
} from "./personas";
import { ToolFrame } from "../../tools/ToolFrame";
import "../../tools/entryDelete.css";
import "./personas.css";

type Confirmation = {
  title: string;
  message: string;
  label: string;
  proceed: () => void;
};

const builtInIds = new Set(builtInPersonas.map((p) => p.id));

function copyName(source: Persona, personas: Persona[]) {
  const names = new Set(personas.map((p) => p.name.trim()));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? " 副本" : ` 副本 ${n}`;
    const base = source.name
      .slice(0, personaLimits.name - suffix.length)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd();
    const name = base + suffix;
    if (!names.has(name)) return name;
  }
}

export function PersonaWindow({ view }: { view: ToolView }) {
  const { personas, activeId, model, refining, refined, error, blocked } =
    view.personas!;
  const shared = !!view.sharedLibrary;
  const active = personas.find((p) => p.id === activeId) ?? builtInPersonas[0];
  const [draft, setDraft] = useState(active);
  const [pending, setPending] = useState<"commit" | "refine" | "stop" | null>(
    null,
  );
  const [previousVoice, setPreviousVoice] = useState<string | null>(null);
  const [notice, setNotice] = useState(error || view.status);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const name = useRef<HTMLInputElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const saved = personas.find((p) => p.id === draft.id);
  const builtIn = builtInIds.has(draft.id);
  const dirty =
    !builtIn &&
    (!saved ||
      draft.name !== saved.name ||
      draft.voice !== saved.voice ||
      draft.example !== saved.example);
  const issue = dirty ? personaIssue(draft, personas) : "";
  const running = refining || pending === "refine" || pending === "stop";
  const busy = running || pending === "commit";
  const readOnly = builtIn || busy || !!blocked;
  const canSave =
    !busy &&
    !blocked &&
    !issue &&
    (dirty || (!shared && draft.id !== activeId));
  const hasSeed = !!(draft.name.trim() || draft.voice.trim());

  function open(persona: Persona, message = "") {
    setDraft(persona);
    setPreviousVoice(null);
    setNotice(message);
  }
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
    if (!saved) name.current?.select();
  }, [draft.id]);

  // Only a successful library change replaces the draft with the book's active persona.
  useLayoutEffect(() => {
    if (refining || !pending) return;
    setPending(null);
    if (error || blocked) {
      setNotice(error || "");
    } else if (pending === "commit") {
      open(active, view.status);
    } else if (
      pending === "refine" &&
      refined !== undefined &&
      refined !== draft.voice
    ) {
      setPreviousVoice(draft.voice);
      setDraft({ ...draft, voice: refined });
    }
  }, [view]);

  function commit(change: PersonaChange) {
    setPending("commit");
    window.tool.send({ type: "personas", change });
  }
  function save() {
    if (!canSave || confirm) return;
    commit(
      dirty
        ? { action: "save", persona: draft }
        : { action: "select", id: draft.id },
    );
  }
  function refine() {
    if (readOnly || !hasSeed) return;
    setNotice("");
    setPending("refine");
    window.tool.send({ type: "refinePersona", persona: draft });
  }
  function stop() {
    setPending("stop");
    window.tool.send({ type: "stopRefine" });
  }
  function edit(patch: Partial<Omit<Persona, "id">>) {
    if (readOnly) return;
    setNotice("");
    if (patch.voice !== undefined) setPreviousVoice(null);
    setDraft({ ...draft, ...patch });
  }
  function create(source?: Persona) {
    open({
      id: crypto.randomUUID(),
      name: source ? copyName(source, personas) : "",
      voice: source?.voice ?? "",
      example: source?.example ?? "",
    });
  }
  function leave(proceed: () => void) {
    if (busy || confirm) return;
    if (!dirty) return proceed();
    setConfirm({
      title: "放弃尚未保存的修改？",
      message: shared
        ? "取消后可以继续编辑，按 Ctrl+S 保存。"
        : "取消后可以继续编辑，按 Ctrl+S 保存并在本书使用。",
      label: "放弃修改",
      proceed,
    });
  }
  function requestClose() {
    leave(() => window.tool.confirmClose());
  }
  const guardClose = useEffectEvent(requestClose);
  useLayoutEffect(() => window.tool.onCloseRequest(guardClose), []);

  function remove() {
    if (readOnly || !saved || dirty) return;
    setConfirm({
      title: `删除「${saved.name}」？`,
      message:
        "此人格会从所有作品中删除。正在使用它的作品将切回「普通」。此操作无法撤销。",
      label: "确认删除",
      proceed: () => commit({ action: "delete", id: saved.id }),
    });
  }
  function status() {
    if (blocked)
      return error || view.status || "人格文件受保护，当前只能查看。";
    if (pending === "commit") return "正在保存…";
    if (pending === "stop") return "正在停止…";
    if (running) return "AI 正在完善描述，停止后可编辑或关闭。";
    if (notice || issue) return notice || issue;
    if (dirty)
      return shared
        ? "尚未保存 · Ctrl+S 保存到共享库"
        : "尚未保存 · Ctrl+S 保存并使用";
    if (shared) return "本账号共享人格";
    return draft.id === activeId ? "本书正在使用" : "仅查看，尚未在本书使用";
  }

  return (
    <ToolFrame
      view={{ ...view, status: status() }}
      onSave={save}
      onClose={requestClose}
      actions={
        <div className="currentPersona">
          <Check />
          {shared ? (
            "本账号共享人格"
          ) : (
            <>
              本书使用 <b title={active.name}>{active.name}</b>
            </>
          )}
        </div>
      }
      footer={
        <button
          className="primary savePersona"
          disabled={!canSave}
          onClick={save}
        >
          {dirty ? <Save /> : <Check />}
          {shared
            ? dirty
              ? "保存到共享库"
              : "已保存"
            : dirty
              ? "保存并使用"
              : draft.id === activeId
                ? "已使用"
                : "在本书使用"}
        </button>
      }
    >
      <div className="personaLayout" data-blocked={!!blocked}>
        <div className="personaLibrary">
          <button
            className="addPersona"
            disabled={busy || blocked}
            onClick={() => leave(() => create())}
          >
            <Plus /> 新建人格
          </button>
          <div className="personaList">
            {(saved ? personas : [...personas, draft]).map((p) => {
              const current = p.id === draft.id;
              const label = current
                ? draft.name.trim() || "未命名人格"
                : p.name;
              return (
                <button
                  key={p.id}
                  ref={current ? selected : null}
                  data-persona-id={p.id}
                  aria-pressed={current}
                  disabled={busy}
                  title={label}
                  onClick={() => !current && leave(() => open(p))}
                >
                  <span>{label}</span>
                  {builtInIds.has(p.id) && <small>内置</small>}
                  {current && dirty ? (
                    <i title="未保存" />
                  ) : (
                    !shared &&
                    p.id === activeId && <Check aria-label="本书使用" />
                  )}
                </button>
              );
            })}
          </div>
          <small>所有作品共享人格，修改会同步。每本书单独记住选择。</small>
        </div>
        <div className="personaEditor" key={draft.id}>
          <div className="personaName">
            <label htmlFor="personaName">人格名称</label>
            <input
              ref={name}
              id="personaName"
              readOnly={readOnly}
              value={draft.name}
              maxLength={personaLimits.name}
              placeholder="输入名称"
              onChange={(e) => edit({ name: e.target.value })}
            />
            <button
              className="copyPersona"
              title="复制为自定义人格"
              disabled={busy || blocked || dirty}
              onClick={() => create(draft)}
            >
              <Copy /> 复制
            </button>
            <button
              className="entryDelete deletePersona"
              disabled={readOnly || !saved || dirty}
              onClick={remove}
            >
              <Trash2 /> 删除
            </button>
          </div>
          <div className="personaLabel">
            <label htmlFor="personaVoice">人格描述</label>
            <small>
              {draft.voice.length} / {personaLimits.voice}
            </small>
            <ModelLink task="chat" model={model} disabled={!!running} />
            {previousVoice !== null && !running && (
              <button
                className="undoRefine"
                disabled={readOnly}
                onClick={() => edit({ voice: previousVoice })}
              >
                <Undo2 /> 撤销完善
              </button>
            )}
            {running ? (
              <button
                className="stop stopRefine"
                disabled={pending === "stop"}
                onClick={stop}
              >
                <Square /> 停止
              </button>
            ) : (
              <button
                className="refinePersona"
                disabled={readOnly || !hasSeed}
                onClick={refine}
                aria-describedby="personaHint"
                title={
                  !hasSeed
                    ? "请先填写名称或简短描述"
                    : "额外请求一次模型，仅替换人格描述"
                }
              >
                <Sparkles /> AI 完善
              </button>
            )}
          </div>
          <textarea
            id="personaVoice"
            readOnly={readOnly}
            value={draft.voice}
            maxLength={personaLimits.voice}
            placeholder={
              draft.id === "plain"
                ? "普通模式不会向 AI 附加人格。"
                : "简述说话风格，例如像一位直率的编辑，先指出问题，再给出具体改法。"
            }
            onChange={(e) => edit({ voice: e.target.value })}
          />
          <small className="personaHint" id="personaHint">
            <Info />
            {blocked
              ? "人格文件受保护，当前只能查看。"
              : builtIn
                ? "内置人格只读，复制为自定义人格后可编辑。"
                : "AI 完善额外请求一次，仅发送名称、描述和示例。只改描述，不自动保存。"}
          </small>
          <div className="personaLabel">
            <label htmlFor="personaExample">对话示例</label>
            <small>
              可选 · {draft.example.length} / {personaLimits.example}
            </small>
          </div>
          <textarea
            id="personaExample"
            readOnly={readOnly}
            value={draft.example}
            maxLength={personaLimits.example}
            placeholder={
              builtIn
                ? "无示例"
                : "写一段期望的回复，展示这个人格的语气和表达方式。"
            }
            onChange={(e) => edit({ example: e.target.value })}
          />
        </div>
      </div>
      {confirm && (
        <dialog
          className="entryDialog"
          aria-labelledby="personaConfirmTitle"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setConfirm(null)}
        >
          <h3 id="personaConfirmTitle">{confirm.title}</h3>
          <p>{confirm.message}</p>
          <div>
            <button
              className="cancel"
              autoFocus
              onClick={() => setConfirm(null)}
            >
              取消
            </button>
            <button
              className="confirmDelete"
              onClick={() => {
                setConfirm(null);
                confirm.proceed();
              }}
            >
              {confirm.label}
            </button>
          </div>
        </dialog>
      )}
    </ToolFrame>
  );
}
