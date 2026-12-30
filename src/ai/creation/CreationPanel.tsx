import { ModelLink } from "../models/TaskModel";
import { HelpTip } from "../../tutorial/HelpTip";
import { TokenAnalysis } from "../models/TokenAnalysis";
import { SourcePicker } from "../chat/SourcePicker";
import { useLayoutEffect, useRef } from "react";
import {
  ExternalLink,
  X,
  FileText,
  SlidersHorizontal,
  FilePenLine,
  Library,
  Sparkles,
} from "lucide-react";
import { chatLimits } from "../chat/chatModel";
import { parameterText } from "../models/sampling";
import { MemoryPicker } from "../../story/MemoryPicker";
import { count } from "../../editor/counts";
import { styles, progress, usesRough, messages, type Task } from "./ai";
import type { CreationView, CreationEvent } from "./Creation";
import "../chat/assistant.css";
const destinations: Record<Task["style"], string> = {
  细纲生成: "整章起稿",
  细纲续写: "章末追加",
  细纲扩写: "整章扩写",
  粗稿生成: "粗稿转正文",
  细纲生成粗稿: "写入粗稿",
};

export function CreationPanel({ view }: { view: CreationView }) {
  const {
    chapterId,
    chapterIndex,
    revision,
    style,
    goal,
    tolerance,
    refs,
    manual,
    previous,
    brief,
    rough,
    model,
    catalog,
    options,
    includedEnd,
    fixedCount,
    quoteCount,
    roughCount,
    plan,
    issue,
    busy,
    stale,
    sealed,
    error,
    total,
    answer,
    version,
    versionCount,
    drafts,
  } = view;
  const fromRough = style === "粗稿生成",
    toRough = plan.toRough;
  function send(
    command: CreationEvent["command"],
    patch?: CreationEvent["patch"],
  ) {
    window.tool.send({
      type: "creation",
      chapterId,
      revision,
      token: answer?.token,
      command,
      patch,
    });
  }
  const setStyle = (value: Task["style"]) => send("edit", { style: value });
  const setGoal = (value: string) => send("edit", { goal: value });
  const setTolerance = (value: number) => send("edit", { tolerance: value });
  const setRefs = (value: string[]) => send("edit", { refs: value });
  const setPicked = (value: string[]) => send("edit", { picked: value });
  const setPrevious = (value: number) => send("edit", { previous: value });
  const setBrief = (value: string) => send("edit", { brief: value });
  // The editor echoes changes over IPC. Don't move the caret while the writer types.
  const goalInput = useRef<HTMLInputElement>(null),
    briefInput = useRef<HTMLTextAreaElement>(null),
    previousInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    function sync(
      field: HTMLInputElement | HTMLTextAreaElement | null,
      value: string,
    ) {
      if (field && field !== document.activeElement && field.value !== value)
        field.value = value;
    }
    sync(goalInput.current, goal);
    sync(briefInput.current, brief);
    sync(previousInput.current, String(previous));
  }, [goal, brief, previous]);
  return (
    <div className="assistant creationGrid">
      <div className="createSetup">
        <h3>
          <FilePenLine />
          创作设置
        </h3>
        <small className="createModel">
          创作模型 ·{" "}
          {view.demo ? (
            model
          ) : (
            <ModelLink task="creation" model={model} disabled={busy} />
          )}
        </small>
        <button
          className="openStudio"
          onClick={() =>
            window.tool.send({ type: "studioOpen", page: "叙事设置" })
          }
        >
          文风与叙事
          <span>
            {view.styleName ??
              ("写作工坊" in plan.data.参考资料 ? "已启用" : "跟随原文")}{" "}
            <ExternalLink />
          </span>
        </button>
        {view.styleNotice && <small role="status">{view.styleNotice}</small>}
        <div className="promptPicker">
          <label htmlFor="promptPreset">提示词</label>
          <select
            id="promptPreset"
            aria-label="提示词预设"
            value={view.preset}
            onChange={(e) => send("edit", { preset: e.target.value })}
          >
            {view.presets.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            title="管理提示词预设"
            disabled={view.promptBlocked}
            onClick={() => send("manage")}
          >
            <SlidersHorizontal />
            管理
          </button>
        </div>
        {view.promptError && (
          <small className="issue">{view.promptError}</small>
        )}
        <label>
          创作方式
          <select
            aria-label="创作方式"
            aria-describedby="creationDestination"
            disabled={view.demo}
            title={view.demo ? "教学演示使用细纲生成的两份样稿" : undefined}
            value={style}
            onChange={(e) => setStyle(e.target.value as Task["style"])}
          >
            {styles.map((s) => (
              <option key={s} value={s}>
                {s} · {destinations[s]}
              </option>
            ))}
          </select>
        </label>
        <small id="creationDestination" role="status">
          {plan.append
            ? `保留已有 ${count(plan.data.本章正文)} 字，预计续写 ${Math.max(0, plan.data.本次输出字数)} 字。全章目标包含原文。`
            : toRough
              ? "按细纲写简短的叙事和对白，保留正文。"
              : fromRough
                ? "按粗稿生成完整正文，原粗稿保留。"
                : style === "细纲扩写"
                  ? "在原文中补足场景和细节，返回完整一章。"
                  : "从章首按细纲起稿，已有正文仅供参考。"}
          <strong className="destinationHint">
            确认后{plan.label.replace(/^接受并/, "")}
          </strong>
        </small>
        <div className="goalRow">
          <label>
            全章目标字数
            <input
              type="number"
              min="1"
              max="100000"
              aria-label="全章目标字数"
              ref={goalInput}
              defaultValue={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </label>
          <label>
            允许偏差
            <select
              aria-label="允许偏差"
              value={tolerance}
              onChange={(e) => setTolerance(+e.target.value)}
            >
              {[5, 10, 15, 20].map((n) => (
                <option key={n} value={n}>
                  ±{n}%
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="presets">
          {[1000, 2000, 3000, 5000].map((n) => (
            <button
              key={n}
              aria-pressed={goal === String(n)}
              onClick={() => {
                setGoal(String(n));
                if (goalInput.current) goalInput.current.value = String(n);
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="scopeSummary">
          <FileText />
          本章正文 {count(plan.data.本章正文)} 字 · 已保存批注 {quoteCount} 条
        </div>
        {usesRough(style) && (
          <button
            className="outlineInfo roughInfo"
            onClick={() => send("toggleRough")}
          >
            <span>
              本章粗稿 · {count(plan.data.本章粗稿 ?? "")} 字 · {roughCount}{" "}
              条批注
            </span>
            <small>{rough ? "看正文" : "写粗稿"}</small>
          </button>
        )}
        <button className="outlineInfo" onClick={() => send("outline")}>
          <span>
            本章细纲 · {count(plan.data.参考资料.本章细纲)} 字
            {fromRough && "（可留空）"}
          </span>
          <ExternalLink />
        </button>
      </div>
      <div className="createRefs">
        <h3>
          <Library />
          参考资料
          <HelpTip topic="sources" />
        </h3>
        <label>
          智能分配前文
          <select
            aria-label="创作上下文预算"
            value={view.smartLimit}
            onChange={(e) => send("edit", { smartLimit: +e.target.value })}
          >
            <option value={0}>关闭 · 按原选择发送</option>
            {chatLimits.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()} 字符
              </option>
            ))}
          </select>
        </label>
        {view.smartLimit > 0 && (
          <small>
            先保留本章任务与手选资料，再从所选前章取正文或已确认的事实摘要。
          </small>
        )}
        <MemoryPicker
          value={view.memory}
          update={(memory) => send("edit", { memory })}
        />
        <details open className="refBox">
          <summary>
            可选参考资料 · 前 {previous} 章 · 已选 {manual.length + fixedCount}{" "}
            项
          </summary>
          <label className="creationPrevious">
            带入前
            <input
              type="number"
              aria-label="带入前几章正文"
              min="0"
              max={chapterIndex}
              disabled={!chapterIndex}
              ref={previousInput}
              defaultValue={previous}
              onFocus={(e) => e.target.select()}
              onBlur={(e) => {
                e.target.value = String(
                  Math.min(
                    chapterIndex,
                    Math.max(0, Math.trunc(+e.target.value)),
                  ),
                );
              }}
              onChange={(e) =>
                setPrevious(
                  Math.min(
                    chapterIndex,
                    Math.max(0, Math.trunc(Number(e.target.value))),
                  ),
                )
              }
            />
            章正文
            <small>可跨卷，空章跳过</small>
          </label>
          <SourcePicker
            creation
            catalog={catalog}
            picked={manual}
            change={setPicked}
          />
          <small>章节只用正文，重复资料只发送一次。</small>
          {Object.entries(options).map(([k, v]) =>
            k === "本章细纲" ? null : (
              <label key={k}>
                <input
                  type="checkbox"
                  aria-label={k}
                  disabled={!v.length || (k === "上一章结尾" && includedEnd)}
                  checked={
                    !!v.length &&
                    ((k === "上一章结尾" && includedEnd) || refs.includes(k))
                  }
                  onChange={(e) =>
                    setRefs(
                      e.target.checked
                        ? [...refs, k]
                        : refs.filter((x) => x !== k),
                    )
                  }
                />
                {k}
                <small>
                  {k === "上一章结尾" && includedEnd
                    ? "已含在正文中"
                    : v || "暂无"}
                </small>
              </label>
            ),
          )}
        </details>
      </div>
      <div className="createBody">
        <h3>
          <Sparkles />
          创作要求与草稿
        </h3>
        <label>
          额外创作要求
          <textarea
            aria-label="额外创作要求"
            defaultValue={brief}
            ref={briefInput}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="例如：第三人称，结尾停在敲门声响起时。"
          />
        </label>
        {view.duplicateBrief && (
          <small role="status">创作要求中已有这段内容，未重复追加。</small>
        )}
        {brief && (
          <button
            onClick={() => {
              setBrief("");
              if (briefInput.current) briefInput.current.value = "";
            }}
          >
            清空要求
          </button>
        )}
        {plan.allocation && (
          <details className="budgetDetails" open>
            <summary>
              智能分配 · {plan.allocation.used.toLocaleString()} /{" "}
              {view.smartLimit.toLocaleString()} 字符
            </summary>
            {plan.allocation.notes.map((s, i) => (
              <div key={i}>{s}</div>
            ))}
          </details>
        )}
        {plan.hints
          ?.filter(
            (h) =>
              h.includes("知情时点") ||
              h.startsWith("人物动态") ||
              h.startsWith("未匹配到本章"),
          )
          .map((h) => (
            <small className="castHint" key={h}>
              {h}
            </small>
          ))}
        {view.tokens && <TokenAnalysis report={view.tokens} scope="创作" />}
        <details className="payload">
          <summary>查看完整发送内容</summary>
          {plan.hints
            ?.filter(
              (h) =>
                !h.includes("知情时点") &&
                !h.startsWith("人物动态") &&
                !h.startsWith("未匹配到本章"),
            )
            .map((hint) => (
              <small key={hint}>{hint}</small>
            ))}
          <small>
            模型 {model} · {parameterText(view.effectiveSampling)}
          </small>
          <pre>
            {messages(plan)
              .map((m) => m.content)
              .join("\n\n")}
          </pre>
        </details>
        {issue && <small className="issue">{issue}</small>}
        <button
          className="primary generate"
          disabled={
            busy || drafts.blocked || drafts.failed || (!!model && !!issue)
          }
          onClick={() => send(model ? "generate" : "configure")}
        >
          {busy ? "生成中…" : !model ? "配置 AI 接口" : "开始创作"}
        </button>
        <div className="createResult">
          {(drafts.blocked || drafts.failed) && (
            <p className="error">
              {drafts.status}
              {drafts.failed && (
                <button onClick={() => send("save")}>重试保存</button>
              )}
            </p>
          )}
          {error && <p className="error">{error}</p>}
          {answer && (
            <div className="response">
              <header>
                {answer.plan.data.任务} · {answer.plan.data.章名}
                <button
                  title="丢弃建议"
                  aria-label="放弃当前版本"
                  disabled={busy}
                  onClick={() => send("clear")}
                >
                  <X />
                </button>
              </header>
              <small>
                第 {version} / {versionCount} 版 · {drafts.status}
              </small>
              <small>生成预设 · {answer.plan.presetName}</small>
              <small>
                {
                  progress(
                    answer.plan.data.目标全章字数,
                    answer.plan.data.允许偏差百分比,
                    total,
                  ).text
                }
              </small>
              <details>
                <summary>查看原正文</summary>
                <p>{answer.plan.data.本章正文}</p>
              </details>
              {answer.plan.data.本章粗稿 && (
                <details>
                  <summary>查看生成所用粗稿</summary>
                  <p>{answer.plan.data.本章粗稿}</p>
                </details>
              )}
              <p>{answer.text}</p>
              <button className="previewDraft" onClick={() => send("preview")}>
                <ExternalLink />
                {versionCount > 1 ? "预览与对比版本" : "打开独立预览"}
              </button>
              {sealed ? (
                <small className="error">
                  本章定稿保护，解除保护后可采纳。
                </small>
              ) : stale ? (
                <small className="error">
                  章节、稿件、批注或参考资料已变动，请重新生成。
                </small>
              ) : (
                <button
                  className="primary"
                  disabled={busy || !answer.text.trim()}
                  onClick={() => send("accept")}
                >
                  {answer.plan.label}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
