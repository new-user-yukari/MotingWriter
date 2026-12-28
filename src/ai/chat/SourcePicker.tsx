import { useState } from "react";
import type { ChatSource } from "./chatSources";
export function SourcePicker({
  catalog,
  picked,
  change,
  creation = false,
  reader = false,
}: {
  catalog: ChatSource[];
  picked: string[];
  change: (ids: string[]) => void;
  creation?: boolean;
  reader?: boolean;
}) {
  const [q, search] = useState(""),
    [shown, more] = useState(80);
  const needle = q.trim().toLowerCase();
  const matches = catalog.filter((s) =>
    (s.kind + s.title + " " + (s.aliases ?? "")).toLowerCase().includes(needle),
  );
  const hint = reader ? "搜索已读章节" : "搜索章节、人物、世界观、随笔";
  return (
    <>
      <input
        type="search"
        aria-label={creation ? "搜索创作资料" : hint}
        placeholder={hint}
        value={q}
        onChange={(e) => {
          search(e.target.value);
          more(80);
        }}
      />
      <div className={creation ? "creationCatalog" : "talkMatches"}>
        {matches.slice(0, shown).map((s) => (
          <label key={s.id} title={s.title}>
            <input
              type="checkbox"
              aria-label={`${s.kind} · ${s.title}`}
              checked={picked.includes(s.id)}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? [...picked, s.id]
                    : picked.filter((id) => id !== s.id),
                )
              }
            />
            {!creation && <small>{s.kind}</small>}
            <span>{s.title}</span>
            {creation && <small>{s.kind}</small>}
          </label>
        ))}
        {shown < matches.length && (
          <button onClick={() => more(shown + 80)}>
            显示更多 · 还有 {matches.length - shown} 项
          </button>
        )}
        {!matches.length && <small>没有匹配的资料</small>}
      </div>
    </>
  );
}
