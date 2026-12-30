import { PresetHistoryDialog } from "./PresetHistoryDialog";
import { presetTokens } from "../models/tokenEstimate";
import { TokenAnalysis } from "../models/TokenAnalysis";
import { PrivacyButton, PromptExport } from "./PromptExport";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { PromptBlocks } from "./PromptBlocks";
import { ParameterDialog } from "../models/ParameterDialog";
import {
  Check,
  Download,
  Upload,
  SlidersHorizontal,
  Copy,
  Info,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import type { ToolView } from "../../tools/plugins";
import {
  defaultPreset,
  importPreset,
  presetIssue,
  promptSequence,
  promptTasks,
  type BasePrompt,
  type PromptChange,
  type PromptPreset,
} from "./prompts";
import { ToolFrame } from "../../tools/ToolFrame";
import "../../tools/entryDelete.css";
import "./prompts.css";

type Confirmation = {
  title: string;
  message: string;
  label: string;
  proceed: () => void;
};

function expandedGroups(p: PromptPreset) {
  return (p.groups ?? []).filter((g) => g.expanded).map((g) => g.id);
}
export function PromptWindow({ view }: { view: ToolView }) {
  const { presets, activeId, task, error } = view.prompts!;
  const shared = !!view.sharedLibrary;
  const active = presets.find((p) => p.id === activeId)!;
  const [draft, setDraft] = useState<PromptPreset>(active);
  const [expanded, expand] = useState<string[]>(() => expandedGroups(active));
  function openDraft(p: PromptPreset) {
    setDraft(p);
    expand(expandedGroups(p));
  }
  // Fold/unfold is a view operation. Include its state on save or export
  // without marking a preset dirty just because the user read a group.
  function snapshot(): PromptPreset {
    if (!draft.groups?.length) return draft;
    return {
      ...draft,
      groups: draft.groups.map((g) => ({
        ...g,
        expanded: expanded.includes(g.id),
      })),
    };
  }
  const [sharing, share] = useState<PromptPreset>();
  const [inspecting, inspect] = useState(false);
  const [blocks, showBlocks] = useState(false),
    [params, showParams] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  async function importFile(file: File) {
    try {
      const imported = importPreset(await file.text(), presets);
      leave(() => {
        openDraft(imported);
        showBlocks(!!(imported.groups?.length || imported.blocks?.length));
      });
    } catch (e) {
      alert(
        e instanceof Error &&
          !(e instanceof SyntaxError || e instanceof TypeError)
          ? e.message
          : "预设文件无效。请选择 墨汀 导出的单份 JSON 文件。",
      );
    }
  }
  const [tab, setTab] = useState(promptTasks.includes(task) ? task : "对话");
  const sequence = inspecting
    ? promptSequence(
        draft,
        tab,
        view.prompts?.context ?? {
          book: "{{book}}",
          chapter: "{{chapter}}",
          volume: "{{volume}}",
        },
        "{{char}}",
      )
    : [];
  const [versions, showVersions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const name = useRef<HTMLInputElement>(null);
  const saved = presets.find((p) => p.id === draft.id);
  const builtIn = draft.id === defaultPreset.id;
  const dirty = !saved || JSON.stringify(draft) !== JSON.stringify(saved);
  const issue = presetIssue(draft, presets);
  const canSave =
    !busy && !issue && (dirty || (!shared && draft.id !== activeId));

  // The parent only sends a new view after an action. Keep the draft on write failure.
  useLayoutEffect(() => {
    setBusy(false);
    if (!error && !view.prompts?.history) openDraft(active);
  }, [view]);
  function commit(change: PromptChange) {
    setBusy(true);
    window.tool.send({ type: "prompts", change });
  }
  function save() {
    if (canSave)
      commit(
        dirty
          ? { action: "save", preset: snapshot() }
          : { action: "select", id: draft.id },
      );
  }
  function leave(proceed: () => void) {
    if (!dirty) return proceed();
    setConfirm({
      title: "放弃尚未保存的修改？",
      message: "取消后可以继续编辑，按 Ctrl+S 保存预设。",
      label: "放弃修改",
      proceed,
    });
  }
  function requestClose() {
    if (!busy && !confirm && !sharing && !versions)
      leave(() => window.tool.confirmClose());
  }
  const guardClose = useEffectEvent(requestClose);
  useLayoutEffect(() => window.tool.onCloseRequest(guardClose), []);
  function copyOf(source: PromptPreset) {
    const base =
      source.id === defaultPreset.id ? "我的预设" : source.name + " 副本";
    let name = base;
    for (let n = 2; presets.some((p) => p.name === name); n++)
      name = `${base} ${n}`;
    return { ...source, id: crypto.randomUUID(), name };
  }
  function create(source: PromptPreset) {
    openDraft(copyOf(source === draft ? snapshot() : source));
    requestAnimationFrame(() => name.current?.select());
  }
  function edit(patch: Partial<PromptPreset>) {
    setDraft({ ...(builtIn ? copyOf(draft) : draft), ...patch });
  }
  function privacy(key: BasePrompt) {
    const keys = draft.privateBase ?? [];
    const active = keys.includes(key);
    return (
      <PrivacyButton
        active={active}
        toggle={() =>
          edit({
            privateBase: active
              ? keys.filter((k) => k !== key)
              : [...keys, key],
          })
        }
      />
    );
  }
  function editTask(text: string) {
    edit({ tasks: { ...draft.tasks, [tab]: text } });
  }
  function remove() {
    if (builtIn || !saved) return;
    setConfirm({
      title: `删除「${saved.name}」？`,
      label: "确认删除",
      message:
        "此预设及其全部历史与命名快照会从本账号删除。正在使用它的作品会切回内置默认，已有正文不会改变。此操作无法撤销。",
      proceed: () => commit({ action: "delete", id: saved.id }),
    });
  }
  const status = busy
    ? "正在保存…"
    : issue ||
      error ||
      (dirty
        ? shared
          ? "尚未保存 · Ctrl+S 保存到共享库"
          : "尚未保存 · Ctrl+S 保存并使用"
        : shared
          ? view.status || "本账号共享预设"
          : draft.id === activeId
            ? view.status || "本书正在使用"
            : "仅查看，尚未在本书使用");
  return (
    <ToolFrame
      view={{ ...view, status }}
      onSave={save}
      onClose={requestClose}
      actions={
        <div className="currentPreset">
          <Check />
          {shared ? (
            "本账号共享预设"
          ) : (
            <>
              本书使用 <b title={active.name}>{active.name}</b>
            </>
          )}
        </div>
      }
      footer={
        <button
          className="primary savePreset"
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
      <div className="promptLayout" inert={busy}>
        <div className="presetLibrary">
          <button
            className="addPreset"
            onClick={() => leave(() => create(defaultPreset))}
          >
            <Plus />
            新建预设
          </button>
          <div className="presetFiles">
            <input
              type="file"
              ref={upload}
              hidden
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void importFile(file);
              }}
            />
            <button
              className="importPreset"
              title="导入单份预设及其分组，创建独立副本"
              onClick={() => upload.current?.click()}
            >
              <Upload />
              导入
            </button>
            <button
              className="exportPreset"
              disabled={!!issue}
              title="选择导出范围，预览并保存 JSON"
              onClick={() => share(snapshot())}
            >
              <Download />
              导出
            </button>
          </div>
          <div className="presetList">
            {(saved ? presets : [...presets, draft]).map((p) => (
              <button
                key={p.id}
                aria-pressed={p.id === draft.id}
                title={p.name}
                onClick={() => {
                  if (draft.id !== p.id) leave(() => openDraft(p));
                }}
              >
                <span>
                  {p.id === draft.id ? draft.name || "未命名预设" : p.name}
                </span>
                {p.id === draft.id && dirty ? (
                  <i title="未保存" />
                ) : (
                  !shared && p.id === activeId && <Check />
                )}
              </button>
            ))}
          </div>
          <small>预设在当前账号的作品间共享。每本书单独记住选择。</small>
        </div>
        <div className="presetEditor">
          <div className="presetName">
            <label htmlFor="presetName">预设名称</label>
            <input
              id="presetName"
              ref={name}
              value={draft.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
            <button
              className="openPresetHistory"
              title={
                !saved || builtIn
                  ? "保存自定义预设后可查看历史"
                  : "查看历史、创建快照与回退"
              }
              disabled={!saved || builtIn}
              onClick={() => {
                showVersions(true);
                commit({ action: "history", op: "list", id: draft.id });
              }}
            >
              <History />
              历史
            </button>
            <button
              className="copyPreset"
              onClick={() => create(draft)}
              disabled={dirty}
              title="复制当前预设"
            >
              <Copy />
              复制
            </button>
            <button
              className="entryDelete"
              onClick={remove}
              disabled={builtIn || !saved || dirty}
              title="删除预设"
            >
              <Trash2 />
              删除
            </button>
          </div>
          <div className="presetModes">
            <button aria-pressed={!blocks} onClick={() => showBlocks(false)}>
              基础提示词
            </button>
            <button
              className="editBlocks"
              aria-pressed={blocks}
              onClick={() => showBlocks(true)}
            >
              条目编排 · {draft.blocks?.length ?? 0}
              {draft.groups?.length ? ` 项 / ${draft.groups.length} 组` : ""}
            </button>
            <button className="presetInspect" onClick={() => inspect(true)}>
              编排预览
            </button>
            <button className="presetParams" onClick={() => showParams(true)}>
              <SlidersHorizontal />
              绑定参数 · {Object.keys(draft.sampling ?? {}).length || "默认"}
            </button>
          </div>
          {blocks ? (
            <PromptBlocks
              draft={draft}
              edit={edit}
              expanded={expanded}
              expand={expand}
            />
          ) : (
            <>
              <div className="promptLabel">
                <input
                  type="checkbox"
                  aria-label="启用通用提示词"
                  checked={!draft.systemOff}
                  onChange={(e) => edit({ systemOff: !e.target.checked })}
                />
                <label htmlFor="systemPrompt">通用提示词</label>
                <small>对话与创作共用</small>
                {privacy("通用")}
                <button
                  disabled={defaultPreset.system === draft.system}
                  onClick={() => edit({ system: defaultPreset.system })}
                >
                  <RotateCcw />
                  恢复默认
                </button>
              </div>
              <textarea
                id="systemPrompt"
                value={draft.system}
                onChange={(e) => edit({ system: e.target.value })}
              />
              <div className="promptLabel">
                <input
                  type="checkbox"
                  aria-label="启用任务提示词"
                  checked={!draft.taskOff?.includes(tab)}
                  onChange={(e) =>
                    edit({
                      taskOff: e.target.checked
                        ? (draft.taskOff ?? []).filter((k) => k !== tab)
                        : [...(draft.taskOff ?? []), tab],
                    })
                  }
                />
                <label htmlFor="taskPrompt">任务提示词</label>
                <small>只发送所选任务的内容</small>
                {privacy(tab)}
                <button
                  className="resetTaskPrompt"
                  disabled={defaultPreset.tasks[tab] === draft.tasks[tab]}
                  onClick={() => editTask(defaultPreset.tasks[tab])}
                >
                  <RotateCcw />
                  恢复本项
                </button>
              </div>
              <div className="taskTabs" aria-label="编辑任务提示词">
                {promptTasks.map((key) => (
                  <button
                    key={key}
                    aria-pressed={key === tab}
                    onClick={() => setTab(key)}
                  >
                    {key}
                  </button>
                ))}
              </div>
              <textarea
                id="taskPrompt"
                key={tab}
                aria-label={tab + "提示词"}
                value={draft.tasks[tab]}
                onChange={(e) => editTask(e.target.value)}
              />
            </>
          )}
          <small className="promptHint">
            <Info />
            {builtIn
              ? "直接编辑会创建副本，内置默认始终保留。"
              : saved
                ? "修改将同步到使用此预设的其他作品。"
                : "保存后可在 AI 助手中切换预设。"}
            {tab === "对话"
              ? "对话写作也使用「对话」提示词。说话人格在对话面板单独选择。"
              : "创作时会附加正文格式和目标字数要求。"}
          </small>
        </div>
      </div>
      {versions && (
        <PresetHistoryDialog
          draft={snapshot()}
          dirty={dirty}
          error={error}
          issue={issue}
          busy={busy}
          history={view.prompts?.history ?? []}
          request={commit}
          close={() => showVersions(false)}
          apply={(next, target) => {
            openDraft(next);
            showVersions(false);
            if (target) {
              showBlocks("block" in target);
              if ("base" in target && target.base !== "通用")
                setTab(target.base);
            }
          }}
        />
      )}
      {sharing && (
        <PromptExport preset={sharing} close={() => share(undefined)} />
      )}
      {inspecting && (
        <dialog
          className="presetPreview"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => inspect(false)}
        >
          <div className="previewHead">
            <b>预设编排预览</b>
            <select
              aria-label="预览任务"
              value={tab}
              onChange={(e) => setTab(e.target.value as typeof tab)}
            >
              {promptTasks.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <button onClick={() => inspect(false)}>关闭</button>
          </div>
          <p>
            {sequence.length} 项 ·{" "}
            {sequence.reduce((n, r) => n + r.text.length, 0).toLocaleString()}{" "}
            字符 · 重复 {sequence.filter((r) => r.duplicate).length} 项
          </p>
          <small>
            按实际顺序展示，仅统计预设文本。人格、系统附加规则和参考资料另计。未确定的变量保留占位符。
            {tab !== "对话" &&
              view.prompts?.context?.style &&
              "已考虑本书在写作工坊选择的文风。"}
          </small>
          <TokenAnalysis scope="预设" report={presetTokens(sequence, tab)} />
          <div className="promptSequence">
            {sequence.map((row, i) => (
              <div key={i}>
                <b>
                  {i + 1}　{row.group && `${row.group} · `}
                  {row.name}
                </b>
                <small>
                  {row.tail ? "系统末尾 · " : ""}
                  {row.text.length} 字符
                </small>
                {row.duplicate && <em>与第 {row.duplicate} 项相同</em>}
                <p>{row.text}</p>
              </div>
            ))}
            {!sequence.length && <p>当前任务没有启用的预设条目。</p>}
          </div>
        </dialog>
      )}
      {params && (
        <ParameterDialog
          title="预设绑定参数"
          value={draft.sampling ?? {}}
          close={() => showParams(false)}
          apply={(sampling) => {
            edit({ sampling });
            showParams(false);
          }}
        />
      )}
      {confirm && (
        <dialog
          className="entryDialog"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setConfirm(null)}
        >
          <h3>{confirm.title}</h3>
          <p>{confirm.message}</p>
          <div>
            <button autoFocus onClick={() => setConfirm(null)}>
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
