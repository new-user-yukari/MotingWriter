import { NotesWindow } from "../revision/ReviewWindow";
import { CastWindow } from "../story/CastWindow";
import { ProofWindow } from "../proof/ProofWindow";
import { PlotWindow } from "../story/PlotWindow";
import { UsageButton } from "../ai/models/UsageButton";
import { StudioWindow } from "../story/StudioWindow";
import { MemoryWindow } from "../story/MemoryWindow";
import { CreationPanel } from "../ai/creation/CreationPanel";
import { MessageCircle, Feather } from "lucide-react";
import { FindWindow, HistoryWindow } from "../revision/RevisionWindows";
import { Chat } from "../ai/chat/Chat";
import { PersonaWindow } from "../ai/prompts/PersonaWindow";
import { PromptWindow } from "../ai/prompts/PromptWindow";
import { DraftWindow } from "../ai/creation/DraftWindow";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Search } from "lucide-react";
import {
  settingGroups,
  type SettingMode,
  type ToolField,
  type ToolView,
} from "./plugins";
import { CollectionEditor } from "./CollectionEditor";
import { ToolFrame } from "./ToolFrame";
import { validNumbers } from "./toolData";
import { count } from "../editor/counts";
import "./tool.css";
import { followAppearance } from "../appearance/appearanceStore";
followAppearance();

const send = window.tool.send;
function edit(key: string, value: string) {
  send({ type: "edit", key, value });
}
function Outline({ fields, outlineFocus }: ToolView) {
  const [page, setPage] = useState(outlineFocus ? 2 : 0);
  const field = fields[page];
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (outlineFocus) setPage(2);
  }, [outlineFocus]);
  // Ignore older echoes of local keystrokes while typing in this window.
  useLayoutEffect(() => {
    const el = input.current!;
    if (el !== document.activeElement || !document.hasFocus())
      el.value = field.value;
  }, [field.value, field.key]);
  return (
    <div className="notebook">
      <div className="subnav">
        {fields.length > 1 && (
          <div className="switches">
            {fields.map((f, i) => (
              <button
                key={f.label}
                aria-pressed={i === page}
                onClick={() => setPage(i)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        <small>{count(field.value).toLocaleString()} 字</small>
      </div>
      <textarea
        ref={input}
        className="journal"
        key={field.key}
        autoFocus
        aria-label={field.label}
        placeholder={field.placeholder}
        defaultValue={field.value}
        onChange={(e) => edit(field.key, e.target.value)}
      />
      <small>本卷和本章大纲随编辑器当前章节切换。</small>
    </div>
  );
}
function Words({ fields, chapterId, matches = [] }: ToolView) {
  const [field] = fields;
  return (
    <div className="wordCheck">
      <div className="dictionary">
        <h3>{field.label}</h3>
        <textarea
          aria-label={field.label}
          autoFocus
          defaultValue={field.value}
          onChange={(e) => edit(field.key, e.target.value)}
          placeholder={field.placeholder}
        />
        <small>用换行、逗号或顿号分隔词语。</small>
      </div>
      <div className="results">
        <h3>
          本章匹配{" "}
          <small>
            {matches.length === 100 ? "仅显示 100" : matches.length} 处
          </small>
        </h3>
        <div className="scroll">
          {!matches.length && (
            <div className="empty">
              <Search />
              {field.value.trim()
                ? "本章没有匹配的词语"
                : "输入词语后自动检查本章"}
            </div>
          )}
          {matches.map((item) => (
            <button
              className="match"
              key={item.from + "-" + item.text}
              onClick={() =>
                send({ type: "jump", chapterId: chapterId!, item })
              }
            >
              <b>{item.text}</b>
              <small>位置 {item.from}</small>
              <ArrowUpRight />
            </button>
          ))}
        </div>
        <small>点击结果回到原文。</small>
      </div>
    </div>
  );
}
const options = {
  lock: ["开始锁定", "紧急解除", "锁定期间无法返回书架，可随时紧急解除。"],
  random: [
    "随机锁定",
    "紧急解除",
    "在范围内随机选取字数目标，可随时紧急解除。",
  ],
  alarm: ["开始计时", "取消提醒", "关闭设置窗口后继续计时，返回书架时结束。"],
  pom: ["开始专注", "结束番茄钟", "每轮专注后休息一次，最后一轮结束后停止。"],
};
function Settings({
  id: windowId,
  mode,
  fields,
  total = 0,
  running,
  rough,
  otherRunning,
}: ToolView) {
  const id = mode ?? windowId;
  const modes =
    windowId === "lock" || windowId === "alarm"
      ? settingGroups[windowId]
      : null;
  const valid = validNumbers(id, fields);
  const [a, b, c] = fields.map((field) => +field.value);
  function summary() {
    if (running) return running;
    if (!valid)
      return id === "random" && a > b
        ? "最多字数不能小于最少字数"
        : "请检查输入的数值范围";
    switch (id) {
      case "lock":
        return `净增 ${a.toLocaleString()} 字后解除`;
      case "random":
        return `目标范围　${a.toLocaleString()} – ${b.toLocaleString()} 字`;
      case "alarm":
        return `将在 ${a} 分钟后提醒`;
      case "pom":
        return `合计专注 ${a * c} 分钟，休息 ${b * (c - 1)} 分钟`;
      case "rate":
        return `预计稿费　¥ ${((a * total) / 1000).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }
  const config = options[id as keyof typeof options];
  return (
    <div className="settings">
      {modes && (
        <div className="switches settingModes">
          {Object.entries(modes).map(([key, label]) => (
            <button
              key={key}
              data-mode={key}
              aria-pressed={key === mode}
              disabled={windowId === "lock" && !!running}
              onClick={() =>
                send({ type: "settingMode", mode: key as SettingMode })
              }
            >
              {label}
              {otherRunning && key !== mode && <small>计时中</small>}
            </button>
          ))}
        </div>
      )}
      <div className="numbers">
        {fields.map((f: ToolField) => (
          <label key={f.key}>
            {f.label}
            <span>
              <input
                aria-label={f.label}
                type="number"
                disabled={!!running}
                defaultValue={f.value}
                min={id === "rate" ? 0 : 1}
                step={id === "rate" ? 0.01 : 1}
                max={f.max}
                onChange={(e) => edit(f.key, e.target.value)}
              />
              {f.unit}
            </span>
          </label>
        ))}
      </div>
      <div className={valid ? "estimate" : "estimate warning"}>
        <strong>{summary()}</strong>
        <small>
          {id === "rate"
            ? `全书 ${total.toLocaleString()} 字，按${rough ? "粗稿" : "正文"}非空白字符数估算。`
            : config[2]}
        </small>
      </div>
      {config && (
        <button
          className={"toggle " + (running ? "stop" : "primary")}
          disabled={!valid && !running}
          onClick={() => send({ type: running ? "stop" : "start", mode })}
        >
          {config[running ? 1 : 0]}
        </button>
      )}
    </div>
  );
}
function AssistantWindow({ view }: { view: ToolView }) {
  const { chat, creation } = view;
  const [wide, setWide] = useState(innerWidth >= 950);
  useLayoutEffect(() => {
    const resize = () => setWide(innerWidth >= 950);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const picker = view.modelPicker;
  const actions = (
    <>
      {picker && picker.options.length > 2 && (
        <select
          className="fastModel"
          aria-label="切换任务模型"
          disabled={!!chat?.busy || creation?.busy}
          title={`切换全局${chat ? "对话与试读" : "小说创作"}模型，立即保存`}
          value={picker.selected}
          onChange={(e) =>
            send({
              type: "selectModel",
              task: picker.task,
              profile: e.target.value,
            })
          }
        >
          {picker.options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      )}
      <div className="modes" aria-label="AI 助手功能">
        <button
          aria-pressed={!!chat}
          className={chat ? "chosen" : ""}
          onClick={() => send({ type: "assistantMode", creating: false })}
        >
          <MessageCircle />
          对话
        </button>
        <button
          aria-pressed={!!creation}
          className={creation ? "chosen" : ""}
          onClick={() => send({ type: "assistantMode", creating: true })}
        >
          <Feather />
          创作
        </button>
      </div>
    </>
  );
  return (
    <ToolFrame
      view={view}
      actions={actions}
      footer={<UsageButton api={window.tool} />}
    >
      {chat && (
        <Chat
          wide={wide}
          view={chat}
          dispatch={(action) =>
            send({ type: "chat", thread: chat.thread.id, action })
          }
        />
      )}
      {creation && <CreationPanel key={creation.chapterId} view={creation} />}
    </ToolFrame>
  );
}
function ToolWindow({ view }: { view: ToolView }) {
  const { id } = view;
  if (id === "words")
    return (
      <ProofWindow view={view}>
        <Words {...view} />
      </ProofWindow>
    );
  if (id === "notes") return <NotesWindow view={view} />;
  if (id === "cast") return <CastWindow view={view} />;
  if (id === "plot") return <PlotWindow view={view} />;
  if (id === "studio") return <StudioWindow view={view} />;
  if (id === "memory") return <MemoryWindow view={view} />;
  if (id === "chat") return <AssistantWindow view={view} />;
  if (id === "personas") return <PersonaWindow view={view} />;
  if (id === "prompts") return <PromptWindow view={view} />;
  if (id === "draft") return <DraftWindow view={view} />;
  if (id === "history") return <HistoryWindow view={view} />;
  if (id === "find") return <FindWindow view={view} />;
  if (id === "ideas" || id === "lore") return <CollectionEditor view={view} />;
  return (
    <ToolFrame view={view}>
      {id === "outline" ? <Outline {...view} /> : <Settings {...view} />}
    </ToolFrame>
  );
}
const root = createRoot(document.getElementById("root")!);
window.tool.listen((view) => root.render(<ToolWindow view={view} />));
