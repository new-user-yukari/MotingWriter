import { useState } from "react";
import { batchLimit } from "./batchWriting";
import { chatLimits, type ChatView, type Action } from "./chatModel";

export function BatchScope({
  view,
  dispatch,
}: {
  view: ChatView;
  dispatch: (a: Action) => void;
}) {
  const [query, search] = useState("");
  const [page, setPage] = useState(0);
  const perPage = 60;
  const ids = view.batchIds ?? [];
  const locked = !!view.busy || !!view.writing;
  const select = (ids: string[]) =>
    dispatch({ op: "batchScope", ids, rough: view.rough });
  const list = view.chapters.map((c, i) => ({
    ...c,
    number: i + 1,
    length: view.rough ? (c.roughSize ?? 0) : c.size,
  }));
  const matching = list.filter((c) =>
    `${c.number} ${c.title}`.includes(query.trim()),
  );
  const eligible = matching.filter(
    (c) => !c.sealed && c.length && !ids.includes(c.id),
  );
  const last = Math.max(0, Math.ceil(matching.length / perPage) - 1),
    active = Math.min(page, last);
  return (
    <aside className="talkSide talkRefs batchScope">
      <div className="talkRow">
        <strong>改稿范围</strong>
        <small>
          {ids.length} / {batchLimit} 章 · {view.rough ? "粗稿" : "正文"}
        </small>
      </div>
      <input
        type="search"
        aria-label="搜索改稿章节"
        value={query}
        placeholder="搜卷名、章名或序号"
        onChange={(e) => {
          search(e.target.value);
          setPage(0);
        }}
      />
      <div className="writingLine">
        <button
          disabled={
            locked ||
            !eligible.length ||
            ids.length + eligible.length > batchLimit
          }
          onClick={() =>
            select(
              list
                .filter(
                  (c) =>
                    ids.includes(c.id) || eligible.some((e) => e.id === c.id),
                )
                .map((c) => c.id),
            )
          }
        >
          全选匹配章
        </button>
        <button disabled={locked || !ids.length} onClick={() => select([])}>
          清空
        </button>
      </div>
      <div className="batchChapters">
        {matching.slice(active * perPage, (active + 1) * perPage).map((c) => {
          const checked = ids.includes(c.id);
          return (
            <label key={c.id} data-checked={checked}>
              <input
                type="checkbox"
                checked={checked}
                disabled={
                  locked ||
                  (!checked &&
                    (!!c.sealed || !c.length || ids.length >= batchLimit))
                }
                onChange={() =>
                  select(
                    checked
                      ? ids.filter((id) => id !== c.id)
                      : list
                          .filter(
                            (row) => row.id === c.id || ids.includes(row.id),
                          )
                          .map((row) => row.id),
                  )
                }
              />
              <span>
                {c.title}
                <small>
                  第 {c.number} 章 ·{" "}
                  {c.sealed
                    ? "定稿保护"
                    : c.length
                      ? `${c.length.toLocaleString()} 字符`
                      : "空稿"}
                </small>
              </span>
            </label>
          );
        })}
        {!matching.length && <small>没有匹配章节</small>}
      </div>
      {last > 0 && (
        <div className="writingLine">
          <button disabled={!active} onClick={() => setPage(active - 1)}>
            上一页
          </button>
          <small>
            {active + 1} / {last + 1}
          </small>
          <button disabled={active >= last} onClick={() => setPage(active + 1)}>
            下一页
          </button>
        </div>
      )}
      <small>
        勾选的稿件与对话历史、提示词合并发送。提交前可查看发送预览。
      </small>
      <label>
        上下文预算
        <select
          aria-label="上下文预算"
          disabled={!!view.busy}
          value={view.thread.limit}
          onChange={(e) =>
            dispatch({
              op: "options",
              patch: { limit: Number(e.target.value) },
            })
          }
        >
          {chatLimits.map((n) => (
            <option key={n} value={n}>
              {n.toLocaleString()} 字符
            </option>
          ))}
        </select>
      </label>
    </aside>
  );
}
