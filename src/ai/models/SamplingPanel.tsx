import { HelpTip } from "../../tutorial/HelpTip";
import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import {
  controls,
  validSampling,
  parameterText,
  type Sampling,
  type SamplingKey,
} from "./sampling";
import { hitRate } from "./usage";
import type { Variant } from "../chat/chatModel";
import "./sampling.css";

export function ReplyUsage({ version }: { version: Variant }) {
  const { usage, edited, sampling } = version;
  const fields: string[] = [];
  if (usage?.input !== undefined)
    fields.push(`输入 ${usage.input.toLocaleString()}`);
  if (usage?.output !== undefined)
    fields.push(`输出 ${usage.output.toLocaleString()}`);
  if (usage?.total !== undefined)
    fields.push(`合计 ${usage.total.toLocaleString()} Token`);
  else if (fields.length) fields[fields.length - 1] += " Token";
  else fields.push(usage ? "Token 用量未返回" : "Token 用量未记录");
  if (usage?.cached !== undefined && usage.input)
    fields.push(`缓存命中 ${hitRate(usage.cached, usage.input)}`);
  const hint = [
    edited && "手动编辑不消耗 Token，显示原回复用量",
    usage?.cached !== undefined &&
      `缓存命中 ${usage.cached.toLocaleString()} 个输入 Token`,
    version.model && `回复模型　${version.model}`,
    sampling && `本次生成参数　${parameterText(sampling)}`,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <small className="replyUsage" title={hint}>
      {edited ? "手动编辑 · 原回复 " : ""}
      {fields.join(" · ")}
    </small>
  );
}
const quick = [
  ["严谨核对", 0.25],
  ["剧情讨论", 0.75],
  ["自由构思", 1.1],
] as const;
export function SamplingPanel({
  context,
  value = {},
  apply,
}: {
  context?: string;
  value?: Sampling;
  apply: (settings: Sampling) => void;
}) {
  const [settings, set] = useState<Sampling>(value);
  const [modern, mode] = useState(value.max_completion_tokens !== undefined);
  function change(key: keyof Sampling, next: number | undefined) {
    set((before) => {
      const after = { ...before };
      if (next === undefined) delete after[key];
      else after[key] = next;
      return after;
    });
  }
  function row(name: SamplingKey) {
    const spec = controls[name],
      max = name === "max_tokens";
    const key = max && modern ? "max_completion_tokens" : name;
    const active = settings[key] !== undefined;
    const current = settings[key] ?? spec.start;
    const invalid = active && !validSampling({ [key]: current });
    return (
      <div className="sampleRow" data-active={active} key={name}>
        <div className="sampleHead">
          <label>
            <input
              type="checkbox"
              aria-label={`启用${spec.label}`}
              checked={active}
              onChange={() => change(key, active ? undefined : spec.start)}
            />
            {spec.label}
          </label>
          {!max && (
            <input
              type="range"
              aria-label={`${spec.label}滑块`}
              min={spec.min}
              max={spec.max}
              step={spec.step}
              value={Number.isFinite(current) ? current : spec.start}
              onChange={(e) => change(key, +e.target.value)}
            />
          )}
          {max && (
            <select
              aria-label="输出长度字段"
              value={key}
              onChange={(e) => {
                const next = e.target.value === "max_completion_tokens";
                mode(next);
                if (active) {
                  const result = { ...settings };
                  delete result[key];
                  result[next ? "max_completion_tokens" : "max_tokens"] =
                    current;
                  set(result);
                }
              }}
            >
              <option value="max_tokens">max_tokens</option>
              <option value="max_completion_tokens">
                max_completion_tokens
              </option>
            </select>
          )}
          <input
            type="number"
            name={key}
            aria-label={spec.label}
            aria-invalid={invalid}
            min={spec.min}
            max={spec.max}
            step={spec.step}
            placeholder="默认"
            value={active && Number.isFinite(current) ? current : ""}
            onChange={(e) =>
              change(key, e.target.value === "" ? NaN : e.target.valueAsNumber)
            }
          />
        </div>
        <small>
          {invalid
            ? `请输入 ${spec.min} 到 ${spec.max} 之间的${spec.step === 1 ? "整数" : "数值"}。`
            : spec.hint}
        </small>
      </div>
    );
  }
  return (
    <div className="samplingPanel">
      <p>
        {context ? "在此处应用后，记得保存外层设置。" : "仅对当前对话生效。"}
        拖动或输入数值即可启用，未勾选的参数沿用上层设置。
      </p>
      <div className="sampleQuick">
        <span>
          快速调温
          <HelpTip topic="sampling" />
        </span>
        {quick.map(([label, n]) => (
          <button
            key={label}
            aria-pressed={settings.temperature === n}
            onClick={() => change("temperature", n)}
          >
            {label} {n}
          </button>
        ))}
      </div>
      {row("temperature")}
      {row("top_p")}
      {row("max_tokens")}
      <details
        open={[
          "frequency_penalty",
          "presence_penalty",
          "top_k",
          "min_p",
          "repetition_penalty",
        ].some((k) => Object.hasOwn(value, k))}
      >
        <summary>更多采样与重复控制</summary>
        {row("frequency_penalty")}
        {row("presence_penalty")}
        {row("top_k")}
        {row("min_p")}
        {row("repetition_penalty")}
      </details>
      <small>
        部分模型仅支持少数参数。若请求被拒绝，可逐项关闭或恢复默认。
      </small>
      <div className="sampleBottom">
        <button
          onClick={() => {
            set({});
            mode(false);
          }}
        >
          <RotateCcw />
          {context ? "清除参数" : "恢复继承设置"}
        </button>
        <button
          className="talkGreen applySampling"
          disabled={!validSampling(settings)}
          onClick={() => apply(settings)}
        >
          <Check />
          {context ? "应用参数" : "应用到当前对话"}
        </button>
      </div>
    </div>
  );
}
