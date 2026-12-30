import { ModelLink } from "../ai/models/TaskModel";
import { useState } from "react";
import type { StudioView } from "../story/studio";
import type { ProofView } from "./proof";
import {
  styleMetrics,
  defaultPatterns,
  patternList,
  type StyleStats,
} from "./styleProfile";
import "./styleProfile.css";
const send = window.tool.send;
export function MetricGrid({
  stats,
  baseline,
}: {
  stats: StyleStats;
  baseline?: StyleStats;
}) {
  return (
    <div className="metricGrid">
      {styleMetrics(stats, baseline).map((m) => (
        <div key={m.label} className={m.flag ? "deviation" : ""}>
          <small>{m.label}</small>
          <strong>{m.value}</strong>
          {m.base && (
            <small>
              样章 {m.base} {m.flag}
            </small>
          )}
        </div>
      ))}
    </div>
  );
}
export function ProfileEditor({
  s,
  back,
  dirty,
}: {
  s: StudioView;
  back: () => void;
  dirty: () => void;
}) {
  const profile = s.data.profile;
  const [sources, pick] = useState(
    () =>
      profile?.sources ??
      s.chapters
        .filter((c) => c.id === s.current && c.size)
        .map(({ id, stamp }) => ({ id, stamp })),
  );
  const [value, write] = useState(profile?.text ?? ""),
    [enabled, toggle] = useState(profile?.enabled ?? true),
    [query, search] = useState("");
  const chosen = new Set(sources.map((c) => c.id));
  const selected = s.chapters.filter((c) => chosen.has(c.id) && c.size);
  const stale = sources.some(
    (src) => !selected.some((c) => c.id === src.id && src.stamp === c.stamp),
  );
  const size = selected.reduce((n, c) => n + c.size, 0);
  const canRun = !!size && !stale && !s.busy;
  return (
    <div className="styleEditor">
      <button className="studioBack" onClick={back}>
        ‹ 返回文风样本
      </button>
      <div className="studioTop">
        <h2>作者文风档案</h2>
        {profile && (
          <button
            className="removeProfile"
            disabled={!!s.busy}
            onClick={() => {
              if (confirm("移除本书的文风档案？原有样章和独立文风样本会保留。"))
                send({ type: "studio", op: "styleClear" });
            }}
          >
            移除档案
          </button>
        )}
      </div>
      <p className="studioIntro">
        选择能代表你写法的正文。保存时在本机统计，规则可手写或由 AI
        提炼。引号内文字占比仅供估计对白量。
      </p>
      {profile && (
        <>
          <small>
            已保存的参照 · {profile.sources.length} 章 ·{" "}
            {profile.stats.chars.toLocaleString()} 字
          </small>
          <MetricGrid stats={profile.stats} />
        </>
      )}
      <details className="sampleChooser" open={!profile && !s.candidate}>
        <summary>
          样章选择 · {selected.length} 章 · {size.toLocaleString()} 字符
        </summary>
        <input
          type="search"
          placeholder="按章名查找"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div>
          {s.chapters
            .filter((c) => c.title.includes(query.trim()))
            .map((c) => (
              <label key={c.id}>
                <input
                  className="sampleSource"
                  type="checkbox"
                  disabled={!c.size || !!s.busy}
                  checked={chosen.has(c.id)}
                  onChange={(e) => {
                    dirty();
                    pick(
                      e.target.checked
                        ? [...sources, { id: c.id, stamp: c.stamp }]
                        : sources.filter((x) => x.id !== c.id),
                    );
                  }}
                />
                <span>{c.title}</span>
                <small>{c.size.toLocaleString()}</small>
              </label>
            ))}
        </div>
      </details>
      {stale && (
        <div className="styleWarning">
          样章已修改或移除。请核对后重新选取。
          <button
            onClick={() => {
              dirty();
              pick(selected.map(({ id, stamp }) => ({ id, stamp })));
            }}
          >
            按当前正文更新选择
          </button>
        </div>
      )}
      <div className="studioButtons">
        <small>
          摘要模型 ·{" "}
          <ModelLink task="summary" model={s.model} disabled={!!s.busy} /> ·
          仅发送勾选正文
        </small>
        {s.busy ? (
          <button onClick={() => send({ type: "studio", op: "stop" })}>
            停止
          </button>
        ) : (
          <button
            className="analyzeProfile"
            disabled={!canRun || !s.model || size > 125000}
            onClick={() => {
              if (
                confirm(
                  `向摘要模型发送 ${selected.length} 章正文，共 ${size.toLocaleString()} 字符，提炼文风？预计 1 次请求。`,
                )
              )
                send({ type: "studio", op: "styleAnalyze", sources });
            }}
          >
            AI 提炼文风
          </button>
        )}
      </div>
      {size > 125000 && (
        <small>请将样章缩减至 125,000 字符以内再请求模型。</small>
      )}
      {s.candidate && (
        <section className="styleCandidate">
          <b>待核对 · {s.candidate.sources.length} 章</b>
          <MetricGrid stats={s.candidate.stats} />
          <blockquote>{s.candidate.text}</blockquote>
          <div className="studioButtons">
            <button
              onClick={() => send({ type: "studio", op: "styleDismiss" })}
            >
              放弃建议
            </button>
            <button
              className="takeProfile"
              onClick={() => {
                if (
                  value &&
                  value !== profile?.text &&
                  !confirm("用本次建议替换编辑框中的文字和样章选择？")
                )
                  return;
                pick(s.candidate!.sources);
                write(s.candidate!.text);
                dirty();
                send({ type: "studio", op: "styleDismiss" });
              }}
            >
              采用并编辑
            </button>
          </div>
        </section>
      )}
      <label className="studioEditable">
        写作规则
        <textarea
          aria-label="作者文风规则"
          rows={6}
          maxLength={6000}
          disabled={!!s.busy}
          placeholder="例如，限知视角。对白短促，动作先于解释。"
          value={value}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <label className="studioTick studioEditable">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
        />
        启用规则，随写作工坊引用
      </label>
      <div className="studioButtons">
        <small>
          {s.candidate
            ? "请先采用或放弃本次建议。"
            : "保存后更新本书参照，原章保持不变。"}
        </small>
        <button
          className="primary saveProfile"
          disabled={!canRun || !!s.candidate}
          onClick={() =>
            send({
              type: "studio",
              op: "styleSave",
              sources,
              text: value,
              enabled,
            })
          }
        >
          保存档案
        </button>
      </div>
    </div>
  );
}
export function PatternEditor({ p }: { p: ProofView }) {
  const [text, set] = useState(p.patterns);
  let error = "";
  try {
    patternList(text);
  } catch (err) {
    error = String(err);
  }
  return (
    <details className="stylePatterns">
      <summary>
        本书句式规则 · {p.patterns.split("\n").filter(Boolean).length} 条
      </summary>
      <p>
        每行一个短语，省略号匹配同句内最多 80
        个字符。删除不需要的规则后保存，清空可只看统计。
      </p>
      <textarea
        aria-label="本书句式规则"
        rows={5}
        maxLength={5300}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
      {error && <div className="styleWarning">{error}</div>}
      <div className="proofLine">
        <button onClick={() => set(defaultPatterns)}>恢复默认</button>
        <button
          className="primary savePatterns"
          disabled={!!error || p.busy || text === p.patterns}
          onClick={() => {
            const value = patternList(text).join("\n");
            set(value);
            send({ type: "styleRules", value });
          }}
        >
          保存规则
        </button>
      </div>
    </details>
  );
}
