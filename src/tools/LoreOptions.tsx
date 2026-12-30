import { useState } from "react";
import type { Entry, LoreRules } from "./plugins";

export function LoreOptions({
  entry,
  kind,
  categories,
  reason,
}: {
  entry: Entry;
  kind: "world" | "people";
  categories: string[];
  reason?: string;
}) {
  const [r, set] = useState<LoreRules>(entry.rules ?? {});
  function update(patch: LoreRules) {
    const rules = { ...r, ...patch };
    set(rules);
    window.tool.send({ type: "rules", kind, id: entry.id, rules });
  }
  const enabled = r.enabled !== false;
  const mode = r.mode ?? "keyword";
  function field(
    name:
      | "category"
      | "aliases"
      | "keywords"
      | "identity"
      | "goal"
      | "relations"
      | "appearance"
      | "habits"
      | "voice"
      | "inner",
    label: string,
    hint: string,
  ) {
    return (
      <label>
        {label}
        <input
          aria-label={label}
          list={name === "category" ? "categories" : undefined}
          value={r[name] ?? ""}
          placeholder={hint}
          onChange={(e) => update({ [name]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <div className="lorePanel">
      <div className="loreGrid">
        {field(
          "category",
          "分类",
          kind === "world" ? "如 地理、势力" : "如 主角、配角",
        )}
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {field("aliases", "别名", "多个别名用逗号分隔")}
        {field("keywords", "触发词", "如 渡船、船票")}
      </div>
      <div className="ruleLine">
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
          />
          启用
        </label>
        <select
          aria-label="引用方式"
          value={mode}
          disabled={!enabled}
          onChange={(e) =>
            update({ mode: e.target.value as LoreRules["mode"] })
          }
        >
          <option value="keyword">关键词触发</option>
          <option value="always">始终引用</option>
          <option value="manual">手动引用</option>
        </select>
        {mode === "manual" && (
          <label>
            <input
              type="checkbox"
              checked={!!r.selected}
              disabled={!enabled}
              onChange={(e) => update({ selected: e.target.checked })}
            />
            加入参考
          </label>
        )}
        <label title="数字越大，参考顺序越靠前">
          优先级
          <input
            type="number"
            aria-label="优先级"
            min="0"
            max="999"
            defaultValue={r.priority ?? 50}
            onChange={(e) =>
              update({
                priority: Math.max(
                  0,
                  Math.min(999, Math.trunc(+e.target.value)),
                ),
              })
            }
            onBlur={(e) => (e.target.value = String(r.priority ?? 50))}
          />
        </label>
        <small className="reason" title={reason}>
          {enabled ? (reason ?? "未匹配") : "已停用"}
        </small>
      </div>
      <small className="loreModeHint" role="status">
        {!enabled
          ? "已停用，内容保留。"
          : mode === "keyword"
            ? "名称、别名或触发词匹配时列入参考。"
            : mode === "always"
              ? "每章都列入参考。实际发送范围仍由对话或创作页决定。"
              : "勾选「加入参考」后列入本书的参考列表。"}
      </small>
      {kind === "people" && (
        <details className="profile">
          <summary>人物档案</summary>
          <div className="loreGrid">
            {field("identity", "身份", "身份或职业")}
            {field("goal", "动机", "最想达成的目标")}
            {field("relations", "关系", "重要的人和关系")}
            {field("appearance", "外貌与年龄", "基础特征")}
            {field("habits", "言行习惯", "动作、爱好和日常习惯")}
            {field(
              "voice",
              "语言风格",
              "称呼、句式、口头禅，如惜字如金，惯用反问",
            )}
            {field("inner", "内在性格", "价值观、恐惧与愿望")}
          </div>
        </details>
      )}
    </div>
  );
}
