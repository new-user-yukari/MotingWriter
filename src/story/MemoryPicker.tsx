import { emptyOptions, type MemoryOptions } from "./memory";
export function MemoryPicker({
  value = emptyOptions,
  reader = false,
  update,
}: {
  value?: MemoryOptions;
  reader?: boolean;
  update: (v: MemoryOptions) => void;
}) {
  function check(
    key: "book" | "volumes" | "search" | "privateNotes",
    title: string,
  ) {
    return (
      <label>
        <input
          type="checkbox"
          checked={value[key]}
          onChange={() => update({ ...value, [key]: !value[key] })}
        />
        {title}
      </label>
    );
  }
  return (
    <details className="memoryPicker">
      <summary>
        故事记忆 · 前 {value.recent} 章{value.search ? " · 自动检索" : ""}
      </summary>
      {!reader && (
        <>
          {check("book", "全书摘要（可能含后文）")}
          {check("volumes", "已结束的分卷摘要")}
        </>
      )}
      <label>
        前{" "}
        <input
          aria-label="前几章记忆"
          type="number"
          min="0"
          step="1"
          value={value.recent}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isSafeInteger(n) && n >= 0)
              update({ ...value, recent: n });
          }}
        />{" "}
        章摘要
      </label>
      {check("search", "检索相关历史事件")}
      {!reader && check("privateNotes", "附带作者设定、推测和构思")}
      <small>
        {reader
          ? "仅用已读前章的事实，排除作者笔记。"
          : "在工具箱的「记忆」中确认。过期记忆自动跳过。"}
      </small>
    </details>
  );
}
