import { useState } from "react";
import { resourceKinds, renderResources, type LookupView } from "./lookup";
const categories = [
  ["人物", "人物动态"],
  ["伏笔", "事件", "剧情线"],
  ["记忆", "大纲", "细纲"],
  ["正文", "粗稿", "批注"],
  ["世界观", "随笔", "收藏", "对话"],
];
const filters = ["人物", "剧情与伏笔", "记忆与大纲", "书稿", "其他"];
export function ResourceSearch({
  data,
  initial,
}: {
  data: LookupView;
  initial: string;
}) {
  const [q, set] = useState(data.q ?? { term: initial, kind: "", scope: "" }),
    [picked, select] = useState<string[]>([]),
    [max, more] = useState(60),
    [group, filter] = useState(-1);
  const active =
    data.q &&
    q.term === data.q.term &&
    q.scope === data.q.scope &&
    q.kind === data.q.kind;
  const rows = active ? data.hits : [];
  const counts = categories.map(
    (list) => rows.filter((r) => list.includes(r.kind)).length,
  );
  const grouped = group >= 0 && counts[group] > 0;
  const visible = grouped
    ? rows.filter((r) => categories[group].includes(r.kind))
    : rows;
  const selected = rows.filter((r) => picked.includes(r.key));
  const send = window.tool.send;
  return (
    <div className="finder resources">
      <form
        className="resourceBar"
        onSubmit={(e) => {
          e.preventDefault();
          select([]);
          more(60);
          filter(-1);
          send({ type: "lookup", q });
        }}
      >
        <input
          aria-label="搜索本书资料"
          placeholder="输入名称、别名或关键词"
          autoFocus
          type="search"
          maxLength={200}
          value={q.term}
          onChange={(e) => set({ ...q, term: e.target.value })}
        />
        <select
          value={q.scope}
          aria-label="资料范围"
          onChange={(e) => set({ ...q, scope: e.target.value })}
        >
          {data.scopes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <select
          value={q.kind}
          aria-label="资料类型"
          onChange={(e) => set({ ...q, kind: e.target.value })}
        >
          <option value="">全部类型</option>
          {resourceKinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button className="primary searchBook" disabled={!q.term.trim()}>
          搜索
        </button>
      </form>
      <small>
        {active
          ? `匹配 ${rows.length} 项 · 点击查看来源，每条显示命中附近的摘录`
          : "本机只读搜索 · 限定卷章时只查有关联的资料。记忆仅查有效确认事实。"}
      </small>
      {data.error && <small className="warning">{data.error}</small>}
      {active && counts.filter(Boolean).length > 1 && (
        <div className="resourceGroups" aria-label="按关联资料筛选">
          <button
            aria-pressed={!grouped}
            onClick={() => {
              filter(-1);
              more(60);
            }}
          >
            全部 {rows.length}
          </button>
          {filters.map(
            (name, i) =>
              counts[i] > 0 && (
                <button
                  key={name}
                  aria-pressed={group === i}
                  onClick={() => {
                    filter(i);
                    more(60);
                  }}
                >
                  {name} {counts[i]}
                </button>
              ),
          )}
        </div>
      )}
      <div className="scroll resourceList" key={group}>
        {visible.slice(0, max).map((r) => (
          <div className="resourceHit" key={r.key}>
            <input
              type="checkbox"
              aria-label={"选取 " + r.title}
              checked={picked.includes(r.key)}
              disabled={r.disabled}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...picked, r.key]
                    : picked.filter((k) => k !== r.key),
                )
              }
            />
            <button onClick={() => send({ type: "goSource", row: r })}>
              <b>
                {r.kind}　{r.title}
                {r.via && <small> · {r.via}</small>}
                {r.disabled ? " · 引用已停用" : ""}
              </b>
              <span>{r.excerpt}</span>
            </button>
          </div>
        ))}
        {visible.length > max && (
          <button onClick={() => more(max + 60)}>显示更多</button>
        )}
        {active && !rows.length && (
          <p>没有匹配的资料。请试试其他名称或扩大范围。</p>
        )}
      </div>
      <div className="resourceFoot">
        <span>已选 {selected.length} 项</span>
        {(["对话", "创作"] as const).map((target) => (
          <button
            className="primary"
            key={target}
            data-transfer={target}
            disabled={!selected.length}
            onClick={() => {
              if (
                confirm(
                  `将以下摘录填入${target}，请核对剧透与作者计划。不会直接发送。\n\n${renderResources(selected)}`,
                )
              )
                send({ type: "takeSources", q, keys: picked, target });
            }}
          >
            送入{target}
          </button>
        ))}
      </div>
    </div>
  );
}
