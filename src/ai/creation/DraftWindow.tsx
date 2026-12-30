import { isDemoCourse } from "../../tutorial/tutorialDemo";
import { KeepButton } from "../chat/CaptureMenu";
import { useRef, useState } from "react";
import { RotateCcw, Check, PenLine } from "lucide-react";
import type { ToolView } from "../../tools/plugins";
import { ToolFrame } from "../../tools/ToolFrame";
import { count } from "../../editor/counts";
import { progress, type DraftAction } from "./ai";
import "./draft.css";

export function DraftWindow({ view }: { view: ToolView }) {
  return <DraftContent key={view.draft!.token} view={view} />;
}
function DraftContent({ view }: { view: ToolView }) {
  const d = view.draft!;
  const editor = useRef<HTMLTextAreaElement>(null);
  const [compare, setCompare] = useState(""),
    [text, setText] = useState(d.texts[0]),
    [instruction, setInstruction] = useState("");
  const original = count(d.originals[0]),
    added = count(text),
    total = added + (d.append ? original : 0);
  const meter = progress(d.goal, d.tolerance, total);
  const invalid = d.busy || d.stale;
  const other = d.versions.find((v) => v.token === compare);
  const source = d.toRough
    ? "本章细纲"
    : d.rough
      ? `本章粗稿 · ${count(d.rough).toLocaleString()} 字`
      : original
        ? `原文 · ${original.toLocaleString()} 字`
        : "本章细纲";
  const multiple = d.versions.length > 1;
  function send(
    action: DraftAction["action"],
    content = text,
    version?: string,
  ) {
    window.tool.send({
      type: "draft",
      token: d.token,
      action,
      texts: [content],
      instruction,
      version,
    });
  }
  return (
    <ToolFrame
      view={view}
      actions={
        <div className="draftGoal">
          <small className="draftPreset" title={d.presetName}>
            预设 · {d.presetName}
          </small>
          <strong>{d.title}</strong>
          <span className={meter.ok ? "within" : "warning"}>{meter.text}</span>
          <small>
            {meter.ok ? "已达标" : "目标偏差 ±" + d.tolerance + "%"}
          </small>
        </div>
      }
      footer={
        <>
          <button disabled={d.busy} onClick={() => send("丢弃")}>
            {multiple ? "放弃当前版本" : "放弃草稿"}
          </button>
          <button
            className="primary applyDraft"
            disabled={d.sealed || invalid || !text.trim()}
            onClick={() => send("接受")}
          >
            <Check />
            {d.sealed ? "本章定稿保护" : d.label}
          </button>
        </>
      }
    >
      <div className="draftBody">
        <div className="parallel">
          <div className="draftPage">
            <div className="draftHeading">
              {multiple ? (
                <select
                  aria-label="对比版本"
                  value={compare}
                  onChange={(e) => {
                    const value = e.target.value;
                    setCompare(value);
                    if (
                      view.practiceCourse === "create" &&
                      value &&
                      value !== d.token &&
                      d.versions.some((v) => v.token === value)
                    )
                      window.tool.send({ type: "demoCompared" });
                  }}
                >
                  <option value="">{source}</option>
                  {d.versions
                    .filter((v) => v.token !== d.token)
                    .map((v) => (
                      <option key={v.token} value={v.token}>
                        {v.label}
                      </option>
                    ))}
                </select>
              ) : (
                source
              )}
              {other && (
                <small>对比 · {count(other.text).toLocaleString()} 字</small>
              )}
            </div>
            <div className="sourcePage" key={compare}>
              {other ? (
                <div className="sourceText">{other.text}</div>
              ) : d.toRough ? (
                <>
                  {d.rough && (
                    <details>
                      <summary>
                        将被替换的粗稿 · {count(d.rough).toLocaleString()} 字
                      </summary>
                      <div className="sourceText">{d.rough}</div>
                    </details>
                  )}
                  {!!original && (
                    <details>
                      <summary>本章正文 · 仅供参考</summary>
                      <div className="sourceText">{d.originals[0]}</div>
                    </details>
                  )}
                  <div className="sourceText">{d.outline}</div>
                </>
              ) : (
                <>
                  {d.rough && original > 0 && (
                    <details>
                      <summary>
                        将被替换的正文 · {original.toLocaleString()} 字
                      </summary>
                      <div className="sourceText">{d.originals[0]}</div>
                    </details>
                  )}
                  {(d.rough || original > 0) && d.outline && (
                    <details>
                      <summary>本章细纲</summary>
                      <div className="sourceText">{d.outline}</div>
                    </details>
                  )}
                  <div className="sourceText">
                    {d.rough || (original ? d.originals[0] : d.outline)}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="draftPage">
            <div className="draftHeading">
              <PenLine />
              {multiple ? (
                <select
                  aria-label="当前版本"
                  disabled={d.busy}
                  value={d.token}
                  onChange={(e) => send("切换版本", text, e.target.value)}
                >
                  {d.versions.map((v) => (
                    <option key={v.token} value={v.token}>
                      {v.label}
                    </option>
                  ))}
                </select>
              ) : d.toRough ? (
                "生成粗稿"
              ) : d.append ? (
                "续写部分"
              ) : (
                "生成正文"
              )}
              <small>{added.toLocaleString()} 字 · 可编辑</small>
              <KeepButton
                text={() => {
                  const t = editor.current;
                  return t && t.selectionStart !== t.selectionEnd
                    ? text.slice(t.selectionStart, t.selectionEnd)
                    : text;
                }}
                origin={{
                  label: [view.chapter, d.title, d.presetName].join(" · "),
                }}
              />
            </div>
            <div className="draftSingle">
              <textarea
                ref={editor}
                aria-label="生成结果 1"
                value={text}
                readOnly={d.busy}
                onChange={(e) => {
                  setText(e.target.value);
                  send("编辑", e.target.value);
                }}
              />
            </div>
          </div>
        </div>
        {d.stale ? (
          <div className="warning">
            章节、稿件、批注或参考资料已变动，请回到写作台重新生成。
          </div>
        ) : d.error ? (
          <div className="warning">{d.error}</div>
        ) : null}
        <div className="draftControls">
          <button
            className="regenerate"
            title="沿用原任务另写一版，不带当前草稿和追加要求"
            disabled={invalid}
            onClick={() => send("重新生成")}
          >
            <RotateCcw />
            重新生成
          </button>
          {!isDemoCourse(view.practiceCourse) && (
            <>
              <button
                title="带上当前草稿，补充尚未写完的内容"
                disabled={invalid}
                onClick={() => send("继续补写")}
              >
                继续补写
              </button>
              <button disabled={invalid} onClick={() => send("精简正文")}>
                {d.toRough ? "精简粗稿" : "精简正文"}
              </button>
              <input
                placeholder="追加要求，例如：让结尾更含蓄"
                aria-label="追加要求"
                disabled={invalid}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
              />
              <button
                className="adjust"
                title="带上当前草稿和追加要求，生成修改后的版本"
                disabled={invalid || !instruction.trim()}
                onClick={() => send("继续修改")}
              >
                继续修改
              </button>
            </>
          )}
          {isDemoCourse(view.practiceCourse) && (
            <small>教学演示提供两版样稿，重新生成可切换写法。</small>
          )}
        </div>
      </div>
    </ToolFrame>
  );
}
