import { combineEntries, sameName, entryStamp } from "../story/analysisReview";
import { LoreOptions } from "./LoreOptions";
import { useLayoutEffect, useRef, useState } from "react";
import { Globe2, UserRound, PenLine, Plus, Save, Search } from "lucide-react";
import type { ToolView, Entry, EntryKind, EntryText } from "./plugins";
import { ToolFrame } from "./ToolFrame";
import { EntryDelete, nouns } from "./EntryDelete";
import { count } from "../editor/counts";
import "./collection.css";

const sections = {
  world: {
    label: "世界观",
    icon: Globe2,
    title: "词条名称",
    hint: "记录这里的历史、地理、势力或规则…",
  },
  people: {
    label: "人物",
    icon: UserRound,
    title: "人物姓名",
    hint: "写下人物的身份、外貌、性格、经历和关系…",
  },
  ideas: {
    label: "随笔",
    icon: PenLine,
    title: "随笔标题",
    hint: "记下一个场景、一句对白，或下一章的灵感…",
  },
};
const send = window.tool.send;

function MergeEntries({
  entry,
  kind,
  matches,
}: {
  entry: Entry;
  kind: "people" | "world";
  matches: Entry[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id, choose] = useState("");
  const other = matches.find((x) => x.id === id) ?? matches[0];
  if (!other) return null;
  const merged = combineEntries(entry, other);
  return (
    <>
      <button
        className="mergeEntries"
        onClick={() => dialog.current?.showModal()}
      >
        合并同名
      </button>
      <dialog
        className="entryDialog mergeDialog"
        ref={dialog}
        aria-label="合并同名资料"
      >
        <h3>保留当前条目「{entry.title}」</h3>
        {matches.length > 1 && (
          <select
            aria-label="选择同名条目"
            value={other.id}
            onChange={(e) => choose(e.target.value)}
          >
            {matches.map((x, i) => (
              <option key={x.id} value={x.id}>
                {i + 1} · {x.content.slice(0, 45)}
              </option>
            ))}
          </select>
        )}
        <p>另一条记录</p>
        <pre>{other.content || "暂无正文"}</pre>
        {merged ? (
          <>
            <p>合并后的内容</p>
            <pre>{merged.content || "暂无正文"}</pre>
            <small>
              别名和触发词取并集，补齐空白字段。确认后另一条记录进入回收站，原有指定引用将指向合并后的条目。
            </small>
          </>
        ) : (
          <p>两条记录的分类、人物信息或引用设置有冲突，请先核对并调整。</p>
        )}
        <div>
          <button autoFocus onClick={() => dialog.current?.close()}>
            取消
          </button>
          <button
            className="primary confirmMerge"
            disabled={!merged}
            onClick={() => {
              dialog.current?.close();
              send({
                type: "mergeEntries",
                kind,
                id: entry.id,
                other: other.id,
                stamp: entryStamp(entry),
                otherStamp: entryStamp(other),
              });
            }}
          >
            确认合并
          </button>
        </div>
      </dialog>
    </>
  );
}
function EntryForm({
  kind,
  entry,
  categories,
  matches,
  reason,
}: {
  kind: EntryKind;
  entry: Entry;
  categories: string[];
  matches: Entry[];
  reason?: string;
}) {
  // Preserve the caret and IME composition when older views return over IPC.
  // A new key remounts the form only when the user selects another entry.
  const [value, setValue] = useState<EntryText>(
    entry.draft ?? { title: entry.title, content: entry.content },
  );
  function write(text: EntryText) {
    setValue(text);
    send({
      type: "writeEntry",
      kind,
      id: entry.id,
      text,
      mergeToken: entry.mergeToken,
    });
  }
  const { title, hint, icon: Icon } = sections[kind];
  return (
    <div className="entryForm">
      <div className="entryMeta">
        <label htmlFor="entryTitle">
          <Icon />
          {title}
        </label>
        <small>{count(value.content).toLocaleString()} 字</small>
        {kind !== "ideas" && (
          <MergeEntries entry={entry} kind={kind} matches={matches} />
        )}
        <EntryDelete
          kind={kind}
          entry={entry}
          remove={() => send({ type: "deleteEntry", kind, id: entry.id })}
        />
      </div>
      <input
        className="entryTitle"
        id="entryTitle"
        value={value.title}
        placeholder={`输入${title}`}
        autoFocus={!value.title && !value.content}
        onChange={(e) => write({ ...value, title: e.target.value })}
      />
      {kind !== "ideas" && (
        <LoreOptions
          entry={entry}
          kind={kind}
          categories={categories}
          reason={reason}
        />
      )}
      {kind === "ideas" && entry.bookmark && (
        <small className="ideaSource">
          {[
            "来自收藏",
            entry.bookmark.category,
            entry.bookmark.origin?.label,
            entry.bookmark.origin?.persona,
            entry.bookmark.origin?.model,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      )}
      <textarea
        className="entryContent"
        aria-label={`${nouns[kind]}内容`}
        placeholder={hint}
        value={value.content}
        onChange={(e) => write({ ...value, content: e.target.value })}
      />
    </div>
  );
}

export function CollectionEditor({ view }: { view: ToolView }) {
  const { focus, collections = {} } = view;
  const ideas = view.id === "ideas";
  const [kind, switchKind] = useState<EntryKind>(ideas ? "ideas" : "world");
  const [selected, select] = useState<Partial<Record<EntryKind, string>>>({});
  const [query, search] = useState("");
  const [category, filterCategory] = useState("");
  const [onlyMatches, limit] = useState(false);
  const current = useRef<HTMLButtonElement>(null);
  const list = collections[kind] ?? [];
  const entry = list.find((e) => e.id === selected[kind]) ?? list[0];
  const { label, icon: Icon } = sections[kind];
  const noun = nouns[kind];
  const filter = query.trim().toLowerCase();
  const categories = [
    ...new Set(
      list.map((e) => e.rules?.category?.trim() || "").filter(Boolean),
    ),
  ];
  const visible = list.filter((e) => {
    if (
      category &&
      categories.includes(category) &&
      e.rules?.category?.trim() !== category
    )
      return false;
    if (onlyMatches && !view.references?.[e.id]) return false;
    if (!filter) return true;

    const { title, content } = e.draft ?? e;
    return (
      title.toLowerCase().includes(filter) ||
      content.toLowerCase().includes(filter) ||
      Object.values(e.rules ?? {}).some(
        (v) => typeof v === "string" && v.toLowerCase().includes(filter),
      )
    );
  });
  if (onlyMatches)
    visible.sort(
      (a, b) => (b.rules?.priority ?? 50) - (a.rules?.priority ?? 50),
    );
  // A sidebar click also works when the window is already open and filtered.
  useLayoutEffect(() => {
    if (!focus) return;
    switchKind(focus.kind);
    limit(false);
    filterCategory("");
    select((prev) => ({ ...prev, [focus.kind]: focus.id }));
    search("");
  }, [focus?.token]);
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [kind, entry?.id, focus?.token, filter]);
  const create = () => send({ type: "newEntry", kind });
  const canSave = !!(entry?.draft?.title.trim() && entry.draft.content.trim());
  function saveIdea() {
    if (entry) send({ type: "saveIdea", kind: "ideas", id: entry.id });
    else send({ type: "save" });
  }
  return (
    <ToolFrame
      view={view}
      draft={!!entry?.draft}
      onSave={ideas ? saveIdea : undefined}
      actions={
        <div className="collectionActions">
          {!ideas && (
            <div className="switches">
              {(["world", "people"] as const).map((k) => {
                const { label, icon: TabIcon } = sections[k];
                return (
                  <button
                    key={k}
                    aria-pressed={kind === k}
                    onClick={() => {
                      switchKind(k);
                      filterCategory("");
                      limit(false);
                      search("");
                    }}
                  >
                    <TabIcon />
                    {label}
                    <span>{collections[k]?.length}</span>
                  </button>
                );
              })}
            </div>
          )}
          {kind === "people" && (
            <button
              className="openCast"
              onClick={() =>
                send({ type: "openCast", person: entry?.id ?? "" })
              }
            >
              人物动态
            </button>
          )}
          <button className="primary newEntry" onClick={create}>
            <Plus />
            新建{noun}
          </button>
        </div>
      }
      footer={
        !ideas ? (
          <small className="loreHint">
            本章参考仅在本机匹配。发送前请勾选资料类别或指定引用，并检查预览。
          </small>
        ) : (
          entry && (
            <div className="saveRow">
              <small>
                {entry.draft
                  ? canSave
                    ? "草稿已保留。保存随笔后，AI 引用才会更新。"
                    : "填写标题和内容后可保存"
                  : "随笔已保存"}
              </small>
              <button
                className="primary saveIdea"
                disabled={!canSave}
                title="保存随笔 (Ctrl+S)"
                onClick={saveIdea}
              >
                <Save />
                保存随笔
              </button>
            </div>
          )
        )
      }
    >
      <div className="collection">
        <div className="entryIndex">
          <label className="entrySearch">
            <Search />
            <input
              type="search"
              aria-label={`搜索${label}`}
              placeholder={ideas ? "搜索标题或内容" : "搜索名称、别名或内容"}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {!ideas && (
            <div className="loreFilters">
              <select
                aria-label="按分类筛选"
                value={categories.includes(category) ? category : ""}
                onChange={(e) => filterCategory(e.target.value)}
              >
                <option value="">全部分类</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                className="onlyMatches"
                title="仅显示本章参考，按优先级从高到低排序"
                aria-pressed={onlyMatches}
                onClick={() => limit(!onlyMatches)}
              >
                本章参考
              </button>
            </div>
          )}
          <div className="indexTitle">
            {kind === "world" ? "世界观词条" : `${label}列表`}{" "}
            <small>
              {visible.length}{" "}
              {kind === "ideas" ? "篇" : kind === "people" ? "人" : "条"}
            </small>
          </div>
          <div className="scroll entryList">
            {visible.map((item) => {
              const text = item.draft ?? item;
              return (
                <button
                  key={item.id}
                  ref={item === entry ? current : null}
                  className="entryItem"
                  aria-pressed={entry === item}
                  onClick={() => select({ ...selected, [kind]: item.id })}
                >
                  <span>
                    <strong>{text.title.trim() || `未命名${noun}`}</strong>
                    {item.draft && <em>草稿</em>}
                    {!ideas &&
                      (item.rules?.enabled === false ? (
                        <em>停用</em>
                      ) : (
                        view.references?.[item.id] && (
                          <em
                            className="matched"
                            title={view.references[item.id]}
                          >
                            参考
                          </em>
                        )
                      ))}
                  </span>
                  <small>
                    {item.rules?.category && <b>{item.rules.category} · </b>}
                    {text.content.slice(0, 180).trim() || "暂无内容"}
                  </small>
                </button>
              );
            })}
            {!visible.length && (
              <small className="noResults">
                {filter || category || onlyMatches
                  ? `没有匹配的${noun}`
                  : `暂无${noun}`}
              </small>
            )}
          </div>
        </div>
        {entry ? (
          <EntryForm
            key={JSON.stringify([entry.id, entry.mergeToken])}
            kind={kind}
            entry={entry}
            categories={categories}
            matches={ideas ? [] : list.filter((e) => sameName(entry, e))}
            reason={view.references?.[entry.id]}
          />
        ) : (
          <div className="empty collectionEmpty">
            <Icon />
            <h3>还没有{noun}</h3>
            <button onClick={create}>
              <Plus />
              新建{noun}
            </button>
          </div>
        )}
      </div>
    </ToolFrame>
  );
}
