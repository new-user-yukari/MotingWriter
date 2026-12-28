import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { noteKinds, type NoteItem, type NoteKind } from "./notesData";
import type { ToolView } from "../tools/plugins";
import "./noteBoard.css";
const send = window.tool.send;
function NoteCard({ item, single }: { item: NoteItem; single: boolean }) {
  const [value, setValue] = useState(item.memo),
    [kind, choose] = useState<NoteKind>(item.kind ?? "批注"),
    [done, toggle] = useState(!!item.done),
    [expanded, expand] = useState(false);
  const dirty = value !== item.memo || kind !== item.kind || done !== item.done;
  const editing = !item.loose && (expanded || single || dirty);
  const jump = () => send({ type: "annotation", op: "locate", item });
  return (
    <div className="card" data-kind={item.kind} data-done={!!item.done}>
      <div className="noteSource">
        <strong>{item.title || "未命名章节"}</strong>
        <small>
          {item.volume} · {item.rough ? "粗稿" : "正文"}
        </small>
        <span>
          {item.kind}
          {item.done ? " · 已处理" : ""}
          {item.loose ? " · 待关联" : ""}
        </span>
      </div>
      {!editing ? (
        <div className="briefNote">
          <button title="定位标记" onClick={jump}>
            <span>{item.memo || item.text}</span>
            {item.memo && <small>{item.text}</small>}
          </button>
          {!item.loose && <button onClick={() => expand(true)}>编辑</button>}
          <button onClick={jump}>
            {item.loose ? "回到章节" : "定位"}
            <ArrowUpRight />
          </button>
        </div>
      ) : (
        <>
          <blockquote>{item.text}</blockquote>
          <div className="noteLabels">
            <select
              aria-label="修改批注类型"
              value={kind}
              onChange={(e) => choose(e.target.value as NoteKind)}
            >
              {noteKinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={done}
                onChange={(e) => toggle(e.target.checked)}
              />
              已处理
            </label>
          </div>
          <textarea
            aria-label="批注内容"
            rows={2}
            placeholder={kind === "书签" ? "可选的书签说明" : "写下批注"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <div className="actions">
            <button disabled={dirty} onClick={jump}>
              定位原文
              <ArrowUpRight />
            </button>
            {dirty ? (
              <>
                <button
                  onClick={() => {
                    setValue(item.memo);
                    choose(item.kind ?? "批注");
                    toggle(!!item.done);
                  }}
                >
                  取消修改
                </button>
                <button
                  className="primary"
                  disabled={!value.trim() && kind !== "书签"}
                  onClick={() =>
                    send({
                      type: "annotation",
                      op: "save",
                      item,
                      memo: value,
                      kind,
                      done,
                    })
                  }
                >
                  保存批注
                </button>
              </>
            ) : (
              <>
                <button
                  className="removeAnnotation"
                  onClick={() => {
                    if (confirm("移除这处标记？原文会保留。"))
                      send({ type: "annotation", op: "remove", item });
                  }}
                >
                  移除
                </button>
                {!single && <button onClick={() => expand(false)}>收起</button>}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
export function Notes({ annotations: items = [], chapterId, rough }: ToolView) {
  const [filter, set] = useState(""),
    [scope, locate] = useState("全书"),
    [kind, choose] = useState("全部类型"),
    [mode, draft] = useState("全部稿件"),
    [state, status] = useState("全部状态"),
    [max, more] = useState(60);
  const q = filter.trim().toLowerCase();
  const volumes = new Map(items.map((i) => ["vol:" + i.volumeId, i.volume]));
  const list = items.filter(
    (n) =>
      (scope === "全书" ||
        (scope === "本章"
          ? n.chapterId === chapterId
          : scope === "vol:" + n.volumeId)) &&
      (mode === "全部稿件" || n.rough === (mode === "粗稿")) &&
      (kind === "全部类型" || kind === n.kind) &&
      (state === "全部状态" ||
        (state === "待关联" ? n.loose : n.done === (state === "已处理"))) &&
      [n.memo, n.text, n.title, n.volume].join("\n").toLowerCase().includes(q),
  );
  const filters: [string, string, (x: string) => void, readonly string[]][] = [
    ["稿件筛选", mode, draft, ["全部稿件", "正文", "粗稿"]],
    ["类型筛选", kind, choose, ["全部类型", ...noteKinds]],
    ["处理状态", state, status, ["全部状态", "未处理", "已处理", "待关联"]],
  ];
  return (
    <div className="notes board">
      <div className="subnav">
        <h3>
          批注与书签 · {list.length} / {items.length}
        </h3>
        <input
          type="search"
          aria-label="搜索批注或原文"
          placeholder="搜索卷章、批注或原文"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="noteFilters">
        <select
          aria-label="批注范围"
          value={scope}
          onChange={(e) => locate(e.target.value)}
        >
          <option>全书</option>
          <option>本章</option>
          {[...volumes].map(([v, title]) => (
            <option key={v} value={v}>
              {title || "未命名卷"}
            </option>
          ))}
        </select>
        {filters.map(([title, val, change, options]) => (
          <select
            key={title}
            aria-label={title}
            value={val}
            onChange={(e) => change(e.target.value)}
          >
            {options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ))}
      </div>
      <div className="scroll">
        {list.slice(0, max).map((n, i) => (
          <NoteCard
            key={JSON.stringify([
              n.chapterId,
              n.rough,
              n.uid,
              n.from,
              n.memo,
              n.kind,
              n.done,
              n.loose ? i : 0,
            ])}
            item={n}
            single={list.length === 1}
          />
        ))}
        {list.length > max && (
          <button onClick={() => more(max + 60)}>再显示 60 条</button>
        )}
        {!list.length && (
          <div className="empty">
            {items.length
              ? "没有符合条件的标记。"
              : `在${rough ? "粗稿" : "正文"}中选中文字，右键添加批注或书签。`}
          </div>
        )}
      </div>
    </div>
  );
}
