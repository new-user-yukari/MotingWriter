import { VersionLabel, VersionReview } from "./VersionReview";
import { ResourceSearch } from "../ai/chat/ResourceSearch";
import { useEffect, useState, useRef } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Star,
  Save,
  Trash2,
  RotateCcw,
  Search,
} from "lucide-react";
import type { ToolView } from "../tools/plugins";
import {
  pageSize,
  itemNames,
  reasons,
  type Query,
  type SearchView,
} from "./revisions";
import { ToolFrame } from "../tools/ToolFrame";
import "./revision.css";
const send = window.tool.send;
function Confirm({
  title,
  children,
  accept,
  close,
}: {
  title: string;
  children: React.ReactNode;
  accept: () => void;
  close: () => void;
}) {
  return (
    <dialog
      className="entryDialog revisionConfirm"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <h3>{title}</h3>
      <p>{children}</p>
      <div>
        <button autoFocus onClick={close}>
          取消
        </button>
        <button
          className="primary accept"
          onClick={() => {
            close();
            accept();
          }}
        >
          确认{title.split("？")[0].slice(0, 2)}
        </button>
      </div>
    </dialog>
  );
}
const date = (time: number) =>
  new Date(time).toLocaleString("zh-CN", { hour12: false });
export function HistoryWindow({ view }: { view: ToolView }) {
  const {
    list,
    comparison,
    key,
    chapterId,
    chapters,
    recycle,
    caption,
    text,
    roughText,
    rough,
    message,
    error,
  } = view.history!;
  const [mode, confirm] = useState<
    "book" | "chapter" | "recycle" | "rough" | null
  >(null);
  const [labeling, nameVersion] = useState<string>();
  const [onlyKept, filter] = useState(false);
  const [showRough, setRough] = useState(!!rough);
  useEffect(() => {
    setRough(comparison?.rough ?? !!rough);
  }, [rough, comparison?.rough]);
  const version = list.find((v) => v.key === key);
  const label = chapters?.find((c) => c.id === chapterId)?.label;
  const disabled = !version || !caption;
  const visible = onlyKept && !recycle ? list.filter((v) => v.label) : list;
  useEffect(() => {
    if (recycle || !version?.label) filter(false);
    nameVersion(undefined);
    confirm(null);
  }, [key, recycle, version?.label]);
  const compare = (against = "", r = showRough) => {
    if (key && chapterId)
      send({ type: "compareVersion", key, chapterId, rough: r, against });
  };
  function toggleRough(v: boolean) {
    setRough(v);
    if (comparison) compare(comparison.against, v);
  }
  function original() {
    send({ type: "history", recycle: false, key, chapterId });
  }
  return (
    <ToolFrame
      view={view}
      actions={
        <div className="collectionActions">
          <div className="switches">
            <button
              aria-pressed={!recycle}
              onClick={() => send({ type: "history", recycle: false })}
            >
              <Clock3 />
              历史版本
            </button>
            <button
              className="recycle"
              aria-pressed={recycle}
              onClick={() => send({ type: "history", recycle: true })}
            >
              <Trash2 />
              回收站
            </button>
          </div>
          <button
            className="primary makeVersion"
            onClick={() => send({ type: "checkpoint" })}
          >
            <Save />
            立即备份
          </button>
        </div>
      }
      footer={
        comparison ? null : (
          <div className="restoreActions">
            {recycle ? (
              <button
                disabled={disabled}
                className="primary recoverItem"
                onClick={() => confirm("recycle")}
              >
                <RotateCcw />
                恢复此项
              </button>
            ) : (
              <>
                <button
                  className="restoreBook"
                  disabled={disabled}
                  onClick={() => confirm("book")}
                >
                  恢复全书
                </button>
                {showRough && chapterId && (
                  <button
                    className="restoreRough"
                    disabled={disabled || roughText === undefined}
                    onClick={() => confirm("rough")}
                  >
                    仅恢复粗稿
                  </button>
                )}
                <button
                  className="primary restoreChapter"
                  disabled={!chapterId || disabled}
                  onClick={() => confirm("chapter")}
                >
                  <RotateCcw />
                  仅恢复此章
                </button>
              </>
            )}
          </div>
        )
      }
    >
      <div className="versionLayout">
        <div className="timeline">
          <div className="indexTitle">
            {recycle ? "已删除项目" : "本书版本"}{" "}
            {!recycle && (
              <button
                className="onlyKept"
                aria-pressed={onlyKept}
                title="只看星标版本"
                disabled={!list.some((v) => v.label)}
                onClick={() => {
                  if (!onlyKept && !version?.label)
                    send({
                      type: "history",
                      recycle: false,
                      key: list.find((v) => v.label)?.key,
                      chapterId,
                    });
                  filter(!onlyKept);
                }}
              >
                <Star />
                星标
              </button>
            )}
            <small>{visible.length} 项</small>
          </div>
          <div className="scroll entryList">
            {visible.map((v) => (
              <button
                key={v.key}
                className="entryItem version"
                aria-pressed={key === v.key}
                onClick={() =>
                  send({
                    type: "history",
                    recycle,
                    key: v.key,
                    chapterId,
                    keepComparison: !!comparison,
                  })
                }
              >
                <span>
                  <strong title={v.label}>
                    {v.label
                      ? `★ ${v.label}`
                      : v.target
                        ? `${recycle ? "" : "删除前 · "}${itemNames[v.target.kind]} · ${v.target.title || "未命名"}`
                        : reasons[v.reason]}
                  </strong>
                </span>
                <small>
                  {v.label ? `${reasons[v.reason]} · ` : ""}
                  {date(v.at)}
                </small>
              </button>
            ))}
          </div>
          <small className="retention">
            {list[0]?.labelsDamaged
              ? "星标文件异常，已暂停版本轮换。"
              : "常规与删除记录各保留 50 次，星标长期保留。"}
          </small>
        </div>
        <div className="snapshot" data-comparing={!!comparison}>
          {message && <div className="success">{message}</div>}
          {error && <div className="warning">{error}</div>}
          {version && caption ? (
            <>
              <div className="caption">
                <strong>{caption}</strong>
                {chapterId && (
                  <div className="switches">
                    <button
                      aria-pressed={!showRough}
                      onClick={() => toggleRough(false)}
                    >
                      正文
                    </button>
                    <button
                      aria-pressed={showRough}
                      onClick={() => toggleRough(true)}
                    >
                      粗稿
                    </button>
                  </div>
                )}
                {recycle ? (
                  <small>只读预览</small>
                ) : (
                  <button
                    className="keepVersion"
                    title={
                      version.label
                        ? "编辑名称或取消星标"
                        : "命名并长期保留版本"
                    }
                    aria-pressed={!!version.label}
                    disabled={!!version.labelsDamaged}
                    onClick={() => nameVersion(key)}
                  >
                    <Star />
                    {version.label ? "编辑星标" : "加星保留"}
                  </button>
                )}
              </div>
              <div className="historyChapter">
                {!!chapters?.length && (
                  <select
                    aria-label="预览章节"
                    value={chapterId}
                    onChange={(e) =>
                      send({
                        type: "history",
                        key,
                        recycle,
                        chapterId: e.target.value,
                        keepComparison: !!comparison,
                      })
                    }
                  >
                    {chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                )}
                {!recycle && chapterId && (
                  <button
                    className="compareVersion"
                    aria-pressed={!!comparison}
                    onClick={() => (comparison ? original() : compare())}
                  >
                    {comparison ? "查看原文" : "对比差异"}
                  </button>
                )}
              </div>
              {comparison ? (
                <VersionReview
                  key={comparison.token}
                  data={comparison}
                  source={version}
                  versions={list}
                  chapter={label ?? "当前章节"}
                  compare={compare}
                />
              ) : (
                <div
                  className="scroll oldText"
                  key={key + ":" + chapterId + showRough}
                >
                  {chapterId && showRough
                    ? roughText || "暂无粗稿"
                    : text || "暂无正文"}
                </div>
              )}
            </>
          ) : (
            !error && (
              <div className="empty">
                <Clock3 />
                <h3>{recycle ? "回收站是空的" : "暂无可用版本"}</h3>
              </div>
            )
          )}
        </div>
      </div>
      {labeling && version?.key === labeling && (
        <VersionLabel version={version} close={() => nameVersion(undefined)} />
      )}
      {mode && version && (
        <Confirm
          title={
            mode === "book"
              ? "恢复整本作品？"
              : mode === "rough"
                ? "恢复本章粗稿？"
                : mode === "chapter"
                  ? "恢复这个章节？"
                  : "恢复已删除的项目？"
          }
          close={() => confirm(null)}
          accept={() =>
            send({ type: "restore", mode, key: version.key, chapterId })
          }
        >
          {mode === "book"
            ? `将整本作品（包括设定和随笔）恢复到 ${date(version.at)} 的状态。`
            : mode === "rough"
              ? `仅恢复「${label}」的粗稿和粗稿批注。正文不变。`
              : mode === "chapter"
                ? `将恢复「${label}」的章名、正文、粗稿、批注和本章大纲。其他章节不变。`
                : `将「${version.target?.title || "未命名"}」放回当前书稿，保留现有内容。`}
          操作前会自动备份，并关闭其他工具窗口。
        </Confirm>
      )}
    </ToolFrame>
  );
}
const scopes = { chapter: "本章", volume: "本卷", book: "全书" };
function Results({
  view,
  data,
  value,
  ready,
}: {
  view: ToolView;
  data: SearchView;
  value: string;
  ready: boolean;
}) {
  const { rows, page, token, total, chapters, query } = data;
  const [except, skip] = useState(new Set<number>());
  const [allOff, uncheck] = useState(false);
  const [confirming, confirm] = useState(false);
  const writable = total - (data.locked ?? 0);
  const selected = allOff ? except.size : writable - except.size;
  const pages = Math.ceil(total / pageSize);
  return (
    <>
      <div className="resultLine">
        <label>
          <input
            type="checkbox"
            disabled={!writable}
            checked={!!writable && selected === writable}
            ref={(el) => {
              if (el) el.indeterminate = selected > 0 && selected < writable;
            }}
            onChange={(e) => {
              skip(new Set());
              uncheck(!e.target.checked);
            }}
          />
          {pages > 1 ? "全选所有页" : "全选"}
        </label>
        <strong>
          {chapters} 章 · {total} 处
          {data.locked ? ` · 保护 ${data.locked} 处` : ""}
        </strong>
        {pages > 1 && (
          <div className="paging">
            <button
              disabled={!page}
              title="上一页"
              onClick={() => send({ type: "page", page: page - 1, token })}
            >
              <ChevronLeft />
            </button>
            {page + 1} / {pages}
            <button
              disabled={page + 1 >= pages}
              title="下一页"
              onClick={() => send({ type: "page", page: page + 1, token })}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        <span>已选 {selected} 处</span>
        <button
          className="primary applyMatches"
          disabled={!selected || !ready}
          onClick={() => confirm(true)}
        >
          替换所选
        </button>
      </div>
      {data.error && <div className="warning">{data.error}</div>}
      {data.message && <div className="success">{data.message}</div>}
      <div className="scroll hitList" key={page}>
        {!rows.length && (
          <div className="empty">
            <Search />
            <h3>
              {query.term
                ? `没有找到匹配的${data.rough ? "粗稿" : "正文"}`
                : "输入要查找的文字"}
            </h3>
            <small>支持按章节、分卷或全书查找，勾选后逐项核对。</small>
          </div>
        )}
        {rows.map((row, i) => {
          const index = page * pageSize + i;
          const checked = !row.locked && except.has(index) === allOff;
          return (
            <div key={index} className="searchHit">
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={row.locked}
                  onChange={() => {
                    const next = new Set(except);
                    if (next.has(index)) next.delete(index);
                    else next.add(index);
                    skip(next);
                  }}
                />
                <div>
                  <small>
                    {row.label}
                    {row.note ? "　·　含批注" : ""}
                    {row.locked ? " · 定稿保护" : ""}
                  </small>
                  <div>
                    {row.before}
                    <mark>{row.hit}</mark>
                    {checked && value !== row.hit && (
                      <>
                        <span className="subArrow">→</span>
                        <ins>{value || "删除"}</ins>
                      </>
                    )}
                    {row.after}
                  </div>
                </div>
              </label>
              <button
                title={data.rough ? "返回粗稿定位" : "返回正文定位"}
                onClick={() => send({ type: "locate", token, index })}
              >
                定位
                <ArrowUpRight />
              </button>
            </div>
          );
        })}
      </div>
      {confirming && (
        <Confirm
          title={`替换所选的 ${selected} 处${data.rough ? "粗稿" : "正文"}？`}
          close={() => confirm(false)}
          accept={() =>
            send({
              type: "replace",
              token,
              value,
              indices: [...except],
              only: allOff,
            })
          }
        >
          在《{view.book}》的{scopes[query.scope]}范围内，
          {value
            ? `将「${query.term}」替换为「${value}」。`
            : `删除「${query.term}」。完全被删除的批注也会消失。`}
          替换前会自动备份，可以从版本历史恢复。
        </Confirm>
      )}
    </>
  );
}
export function FindWindow({ view }: { view: ToolView }) {
  const data = view.search!;
  const [query, change] = useState<Query>(data.query);
  const [value, replace] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const ready =
    query.term === data.query.term &&
    query.scope === data.query.scope &&
    query.exact === data.query.exact;
  useEffect(() => {
    first.current?.select();
  }, []);
  useEffect(() => {
    if (ready || data.lookup) return;
    const timer = setTimeout(() => send({ type: "search", query }), 150);
    return () => clearTimeout(timer);
  }, [query, ready, !!data.lookup]);
  return (
    <ToolFrame
      view={view}
      actions={
        <div className="switches">
          <button
            aria-pressed={!data.lookup}
            onClick={() => send({ type: "search", query })}
          >
            查找替换
          </button>
          <button
            className="switchResources"
            aria-pressed={!!data.lookup}
            onClick={() =>
              send({
                type: "lookup",
                q: { term: query.term, kind: "", scope: "" },
              })
            }
          >
            本书资料
          </button>
        </div>
      }
    >
      {data.lookup ? (
        <ResourceSearch
          key={data.lookup.selection}
          data={data.lookup}
          initial={query.term}
        />
      ) : (
        <div className="finder">
          <form
            className="findForm"
            onSubmit={(e) => {
              e.preventDefault();
              send({ type: "search", query });
            }}
          >
            <label>
              查找
              <input
                ref={first}
                type="search"
                autoFocus
                maxLength={500}
                aria-label="查找内容"
                placeholder="输入原文"
                value={query.term}
                onChange={(e) => change({ ...query, term: e.target.value })}
              />
            </label>
            <label>
              替换为
              <input
                value={value}
                aria-label="替换内容"
                placeholder="留空即删除"
                onChange={(e) => replace(e.target.value)}
              />
            </label>
            <button className="primary">
              <Search />
              查找
            </button>
          </form>
          <div className="findOptions">
            <div className="switches">
              {(Object.keys(scopes) as Query["scope"][]).map((scope) => (
                <button
                  key={scope}
                  data-scope={scope}
                  aria-pressed={query.scope === scope}
                  onClick={() => change({ ...query, scope })}
                >
                  {scopes[scope]}
                </button>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={query.exact}
                onChange={(e) => change({ ...query, exact: e.target.checked })}
              />
              区分大小写
            </label>
            <small>仅{data.rough ? "粗稿" : "正文"} · 替换留空会删除匹配文字</small>
          </div>
          <Results
            key={data.token}
            view={view}
            data={data}
            value={value}
            ready={ready}
          />
        </div>
      )}
    </ToolFrame>
  );
}
