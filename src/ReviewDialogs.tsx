import { useState, useEffect } from "react";
import { X, RefreshCw } from "lucide-react";
import {
  reviewNameLimit,
  type ReviewScope,
  type ReviewView,
  type ReviewRound,
} from "./reviewDesk";
import type { ReviewDelta } from "./reviewOverview";
import "./roundDialogs.css";

const send = window.tool.send;
export function RoundEditor({
  data,
  rename,
  close,
}: {
  data: ReviewView;
  rename?: ReviewRound;
  close: () => void;
}) {
  const { chapters, volumes } = data;
  const [name, setName] = useState(rename?.name ?? ""),
    [mode, setMode] = useState("全书"),
    [volume, setVolume] = useState(volumes[0]?.id ?? ""),
    [first, setFirst] = useState(chapters[0]?.id ?? ""),
    [last, setLast] = useState(chapters.at(-1)?.id ?? ""),
    [picked, pick] = useState(new Set<string>()),
    [query, search] = useState("");
  const start = chapters.findIndex((c) => c.id === first),
    end = chapters.findIndex((c) => c.id === last);
  const list =
    mode === "分卷"
      ? chapters.filter((c) => c.volume === volume)
      : mode === "章节区间"
        ? start < 0 || end < start
          ? []
          : chapters.slice(start, end + 1)
        : mode === "手动勾选"
          ? chapters.filter((c) => picked.has(c.id))
          : chapters;
  const duplicate = data.desk.rounds.some(
    (r) => r.id !== rename?.id && r.name === name.trim(),
  );
  const options = () =>
    chapters.map((c, i) => (
      <option key={c.id} value={c.id}>
        {i + 1} · {c.title}
      </option>
    ));
  return (
    <dialog
      aria-label="设置修订轮次"
      className="roundDialog"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (duplicate || !name.trim() || !list.length) return;
          const scope: ReviewScope | undefined =
            mode === "分卷"
              ? { kind: "volume", volume }
              : mode === "全书"
                ? undefined
                : {
                    kind: mode === "章节区间" ? "range" : "manual",
                    ids: list.map((c) => c.id),
                  };
          send(
            rename
              ? { type: "review", op: "rename", id: rename.id, name }
              : { type: "review", op: "create", name, scope },
          );
          close();
        }}
      >
        <div className="rdLine">
          <b>{rename ? "重命名轮次" : "新建修订轮次"}</b>
          <button type="button" aria-label="关闭轮次设置" onClick={close}>
            <X />
          </button>
        </div>
        <input
          aria-label="轮次名称"
          placeholder="轮次名称，例如 第一轮 · 核对时间线"
          autoFocus
          value={name}
          maxLength={reviewNameLimit}
          onChange={(e) => setName(e.target.value)}
        />
        {!rename && (
          <>
            <div className="switches rdModes">
              {["全书", "分卷", "章节区间", "手动勾选"].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={mode === opt}
                  onClick={() => setMode(opt)}
                >
                  {opt}
                </button>
              ))}
            </div>
            {mode === "分卷" && (
              <select
                aria-label="选择修订卷"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
              >
                {volumes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title}
                  </option>
                ))}
              </select>
            )}
            {mode === "章节区间" && (
              <div className="rdLine">
                <select
                  aria-label="起始章节"
                  value={first}
                  onChange={(e) => setFirst(e.target.value)}
                >
                  {options()}
                </select>
                至
                <select
                  aria-label="结束章节"
                  value={last}
                  onChange={(e) => setLast(e.target.value)}
                >
                  {options()}
                </select>
              </div>
            )}
            {mode === "手动勾选" && (
              <>
                <input
                  type="search"
                  aria-label="筛选候选章节"
                  placeholder="按章名筛选"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="rdPick">
                  {chapters.map(
                    (c, i) =>
                      c.title
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()) && (
                        <label key={c.id}>
                          <input
                            type="checkbox"
                            checked={picked.has(c.id)}
                            onChange={(e) => {
                              const next = new Set(picked);
                              if (e.target.checked) next.add(c.id);
                              else next.delete(c.id);
                              pick(next);
                            }}
                          />
                          {i + 1} · {c.title || "未命名章节"}
                        </label>
                      ),
                  )}
                </div>
              </>
            )}
            <small>
              已选 {list.length} 章 ·{" "}
              {mode === "全书" || mode === "分卷"
                ? "随目录更新，包含范围内新建的章节。"
                : "固定为本次所选章节，移动后仍保留。"}
            </small>
          </>
        )}
        <div className="rdLine">
          <small>
            {duplicate
              ? "已有同名轮次。"
              : !list.length
                ? "请选择有效的章节范围。"
                : ""}
          </small>
          <button type="button" onClick={close}>
            取消
          </button>
          <button
            className="primary saveRound"
            disabled={duplicate || !name.trim() || !list.length}
          >
            保存轮次
          </button>
        </div>
      </form>
    </dialog>
  );
}
const number = (n: number) => n.toLocaleString();
const signed = (n: number) => (n > 0 ? "+" : "") + number(n);
export function OverviewDialog({
  data,
  round,
  rough,
  close,
  visit,
}: {
  data: ReviewView;
  round: ReviewRound;
  rough: boolean;
  close: () => void;
  visit: (id: string, rough: boolean) => void;
}) {
  const [draft, mode] = useState(rough),
    [token, refresh] = useState(() => crypto.randomUUID()),
    [filter, choose] = useState("全部"),
    [all, whole] = useState(false),
    [limit, more] = useState(80);
  const key = round.snapshot!;
  useEffect(() => {
    send({
      type: "review",
      op: "overview",
      id: round.id,
      rough: draft,
      key,
      token,
    });
    return () => send({ type: "review", op: "dismissOverview" });
  }, [token, round.id, key, draft]);
  const report = data.report?.token === token ? data.report : undefined;
  const rows =
    report?.rows.filter(
      (r) =>
        (all || r.inScope) &&
        (filter === "全部" ||
          (filter === "有变更" ? r.kind !== "未改" : r.kind === filter)),
    ) ?? [];
  const added = rows.reduce((sum, r) => sum + r.added, 0),
    removed = rows.reduce((sum, r) => sum + r.removed, 0);
  const done = new Set(round.done),
    stale = new Set(data.recheck);
  function inspect(row: ReviewDelta) {
    if (row.kind === "新增" || row.newDraft) {
      visit(row.id, draft);
      close();
      send({ type: "review", op: "go", chapter: row.id, rough: draft });
      return;
    }
    send({
      type: "review",
      op: "compare",
      chapter: row.id,
      id: round.id,
      key,
      rough: draft,
      previewOnly: row.kind === "删除",
    });
  }
  return (
    <dialog
      aria-label="修订变更总览"
      className="roundDialog rdOverview"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <div className="rdLine">
        <b>变更总览</b>
        <small>
          {round.name} · 快照{" "}
          {new Date(Number(key.slice(0, 13))).toLocaleString("zh-CN", {
            hour12: false,
          })}
        </small>
        <button aria-label="关闭变更总览" onClick={close}>
          <X />
        </button>
      </div>
      <div className="rdLine rdFilters">
        <div className="switches">
          {["正文", "粗稿"].map((label, i) => (
            <button
              key={label}
              aria-pressed={!!i === draft}
              onClick={() => {
                mode(!!i);
                more(80);
                refresh(crypto.randomUUID());
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {round.scope && (
          <select
            aria-label="总览范围"
            value={all ? "全书" : "本轮"}
            onChange={(e) => whole(e.target.value === "全书")}
          >
            <option>本轮</option>
            <option>全书</option>
          </select>
        )}
        <select
          aria-label="变更类型"
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            more(80);
          }}
        >
          {["全部", "有变更", "新增", "删除", "修改", "未改"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          className="refreshOverview"
          onClick={() => refresh(crypto.randomUUID())}
        >
          <RefreshCw />
          刷新
        </button>
      </div>
      {!report ? (
        <p>正在对照本轮快照…</p>
      ) : report.error ? (
        <p>{report.error}</p>
      ) : (
        <>
          <div className="rdTotals">
            {rows.length} 章 · 新增 {number(added)} 字 · 删除 {number(removed)}{" "}
            字 · 净变化 {signed(added - removed)} 字
          </div>
          <div className="rdTable">
            <table>
              <thead>
                <tr>
                  {[
                    "章节",
                    "变更",
                    "新增",
                    "删除",
                    "净变化",
                    "本轮进度",
                    "查看",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((row) => (
                  <tr key={row.id}>
                    <td
                      title={
                        row.oldTitle ? `快照时 · ${row.oldTitle}` : row.title
                      }
                    >
                      {row.title || "未命名章节"}
                    </td>
                    <td>{row.kind}</td>
                    <td>{row.error ? "—" : number(row.added)}</td>
                    <td>{row.error ? "—" : number(row.removed)}</td>
                    <td>{row.error ? "—" : signed(row.added - row.removed)}</td>
                    <td>
                      {row.kind === "删除" || !row.inScope
                        ? "—"
                        : stale.has(row.id)
                          ? "待复核"
                          : done.has(row.id)
                            ? "已完成"
                            : "未完成"}
                    </td>
                    <td>
                      <button onClick={() => inspect(row)}>
                        {row.kind === "删除"
                          ? "看原稿"
                          : row.kind === "新增" || row.newDraft
                            ? "打开"
                            : "对比"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p>没有符合条件的章节。</p>}
            {limit < rows.length && (
              <button onClick={() => more(limit + 80)}>再显示 80 章</button>
            )}
          </div>
          <small>
            {rows.some((r) => r.error) && "无法对比的章节未计入合计。"}
            按打开或刷新时的文字统计，忽略空白字数。改名、移卷也会标为修改。
          </small>
        </>
      )}
    </dialog>
  );
}
