import {
  bookStyle,
  selectedStyle,
  type StyleCatalog,
} from "../ai/prompts/presetStyle";
import { tones, type Direction } from "./studio";

export function StyleChoice({
  catalog,
  direction,
  change,
  manage,
}: {
  catalog: StyleCatalog;
  direction: Direction;
  change: (d: Direction) => void;
  manage: () => void;
}) {
  const selected = selectedStyle(catalog, bookStyle(direction));
  const fallback = !!direction.presetStyle && !selected;
  const defaults = catalog.items.filter((s) => s.enabled);
  const preview = selected
    ? [selected]
    : direction.choices.文风
      ? []
      : defaults;
  const groups = new Set(catalog.items.map((s) => s.group));
  function choose(value: string) {
    const choices = { ...direction.choices };
    delete choices.文风;
    const { presetStyle: old, ...next } = direction;
    const item = catalog.items.find((s) => value === `preset:${s.id}`);
    if (item)
      change({
        ...next,
        choices,
        presetStyle: { presetId: catalog.id, blockId: item.id },
      });
    else {
      if (value !== "default") choices.文风 = value;
      change({ ...next, choices });
    }
  }
  const source = selected
    ? `preset:${selected.id}`
    : fallback
      ? "unavailable"
      : (direction.choices.文风 ?? (groups.size ? "default" : "跟随原文"));
  return (
    <div className="studioStyle studioEditable">
      <div className="styleSource">
        <label htmlFor="studioWritingStyle">文风</label>
        <small title={catalog.name}>当前预设 · {catalog.name}</small>
        <button className="manageStylePreset" onClick={manage}>
          管理预设
        </button>
      </div>
      <select
        id="studioWritingStyle"
        aria-label="文风"
        value={source}
        onChange={(e) => choose(e.target.value)}
      >
        {fallback && (
          <option disabled value="unavailable">
            原文风不可用 · 暂跟随当前预设
          </option>
        )}
        {(!!groups.size || fallback) && (
          <option value="default">
            跟随预设 · {defaults.map((s) => s.name).join("、") || "未启用文风"}
          </option>
        )}
        <option value="跟随原文">跟随原文</option>
        {Array.from(groups, (group) => (
          <optgroup label={`预设 · ${group}`} key={group}>
            {catalog.items
              .filter((s) => s.group === group)
              .map((item) => (
                <option key={item.id} value={`preset:${item.id}`}>
                  {item.name}
                  {item.enabled ? "（预设默认）" : ""}
                </option>
              ))}
          </optgroup>
        ))}
        <optgroup label="墨汀内置">
          {tones.文风.slice(1).map((t) => (
            <option key={t} value={t}>
              {groups.size ? `内置 · ${t}` : t}
            </option>
          ))}
        </optgroup>
      </select>
      {fallback && (
        <small role="status">
          预设已切换或原条目已移除。可重新选择，或切回原预设。
        </small>
      )}
      {!groups.size && (
        <small>
          此预设没有可选文风。可在「条目编排」编辑互斥组，勾选「作为工坊文风」。
        </small>
      )}
      {!!groups.size && (
        <small>
          {selected
            ? "本书创作只用这条预设文风。保留原任务范围与插入位置。"
            : direction.choices.文风
              ? "本书创作时关闭预设文风组，其他条目照常使用。"
              : "按预设中已启用的文风写作。也可单独为本书选择一条。"}
        </small>
      )}
      {preview.map((s) => (
        <details className="stylePreview" key={s.id}>
          <summary>
            查看提示词 · {s.name} · {s.text.length.toLocaleString()} 字符
          </summary>
          <small>
            适用任务 · {s.scope}　插入位置 · {s.position}
          </small>
          <pre>{s.text}</pre>
        </details>
      ))}
    </div>
  );
}
