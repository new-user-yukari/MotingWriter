import { ModelLink } from "../ai/models/TaskModel";
import { useState, useRef, useLayoutEffect, useEffectEvent } from "react";
import { ArrowUpRight, Check, Plus, Trash2, X } from "lucide-react";
import { ToolFrame } from "../tools/ToolFrame";
import type { ToolView } from "../tools/plugins";
import { fingerprint } from "./memory";
import {
  aliases,
  kinds,
  ways,
  peopleIndex,
  snapshot,
  emptyChange,
  atLocation,
  sourceStamp,
  outdated,
  type CastView,
  type Change,
  type CastAction,
} from "./cast";
import "./cast.css";
const send = (event: CastAction) => window.tool.send(event);
const tabs = [
  "人物概览",
  "认知账本",
  "关系图",
  "变化历史",
  "提取与审核",
] as const;
type Tab = (typeof tabs)[number];
function Chapters({
  v,
  value,
  set,
  label,
  disabled,
}: {
  v: CastView;
  value: string;
  set: (id: string) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <select
      disabled={disabled}
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {!v.chapters.some((c) => c.id === value) && (
        <option value={value}>来源章节已移除</option>
      )}
      {v.chapters.map((c) => (
        <option value={c.id} key={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
function Editor({
  v,
  item,
  close,
  dirty,
}: {
  v: CastView;
  item: Change;
  close: () => void;
  dirty: () => void;
}) {
  const [c, set] = useState(item),
    dialog = useRef<HTMLDialogElement>(null);
  const candidate = v.data.pending.find((p) => p.id === item.id),
    existing = v.data.changes.find((p) => p.id === item.id);
  const source = v.chapters.find((x) => x.id === c.chapter);
  const stale =
    !!(candidate || existing) && outdated(item, v.chapters, v.people);
  const update = (patch: Partial<Change>) => {
    dirty();
    set({ ...c, ...patch });
  };
  const people = peopleIndex(v.people);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  function picker(target: boolean) {
    const id = people.get(target ? c.target : c.person)?.id ?? "";
    return (
      <select
        aria-label={target ? "关系对象" : "记录人物"}
        value={id}
        onChange={(e) =>
          update(
            target ? { target: e.target.value } : { person: e.target.value },
          )
        }
      >
        <option value="">选择人物</option>
        {v.people
          .filter((p) => p.title.trim() && (!target || p.id !== c.person))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
              {p.rules?.identity ? " · " + p.rules.identity : ""}
            </option>
          ))}
      </select>
    );
  }
  function save() {
    if (!source) return;
    if (
      existing &&
      stale &&
      !confirm("确认已经对照修改后的正文？保存后这条记录将重新生效。")
    )
      return;
    const origin = existing && stale ? "手动" : c.origin;
    const change: Change = {
      ...c,
      origin,
      person: people.get(c.person)?.id ?? "",
      target: c.kind === "关系" ? (people.get(c.target)?.id ?? "") : "",
      key: c.kind === "关系" ? "" : c.key,
      stamp: sourceStamp(source, origin),
    };
    send({
      type: "cast",
      op: "save",
      change,
      candidate: candidate?.id,
      previous: existing ? fingerprint(JSON.stringify(item)) : undefined,
    });
  }
  return (
    <dialog
      ref={dialog}
      className="castDialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="castRow dialogTop">
        <h2>
          {candidate
            ? "审核人物变化"
            : existing
              ? "编辑人物变化"
              : "记录人物变化"}
        </h2>
        <button title="关闭记录" onClick={close}>
          <X />
        </button>
      </div>
      <div className="castFields scroll">
        {stale && (
          <p className="castWarn">
            来源或人物已变化。
            {candidate ? "请重新提取。" : "核对章节和依据后重新保存。"}
          </p>
        )}
        <div className="castPair">
          <label>人物{picker(false)}</label>
          <label>
            记录类型
            <select
              aria-label="记录类型"
              value={c.kind}
              onChange={(e) =>
                update({
                  kind: e.target.value as Change["kind"],
                  target: "",
                  key: e.target.value === "状态" ? "身份" : "",
                })
              }
            >
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          读者获知章节
          <Chapters
            disabled={!!candidate}
            label="记录章节"
            v={v}
            value={c.chapter}
            set={(chapter) => {
              if (!candidate) update({ chapter, origin: "手动", quote: "" });
            }}
          />
        </label>
        <div className="castPair">
          <label>
            章内顺序
            <input
              type="number"
              aria-label="章内顺序"
              min={1}
              max={99999}
              value={c.scene || ""}
              onChange={(e) => update({ scene: +e.target.value })}
            />
          </label>
          <label>
            故事日序 · 选填
            <input
              aria-label="人物故事日序"
              type="number"
              value={c.day}
              placeholder="回忆可用负数"
              onChange={(e) => update({ day: e.target.value })}
            />
          </label>
        </div>
        {c.kind === "关系" ? (
          <label>关系对象 · 只记录上方人物对对方的态度{picker(true)}</label>
        ) : (
          <div className={c.kind === "认知" ? "castPair" : ""}>
            <label>
              {c.kind === "认知" ? "知情主题" : "变化项目"}
              <input
                list="castKeys"
                aria-label="变化项目"
                placeholder={
                  c.kind === "认知"
                    ? "例如，父亲的生死"
                    : "身份、立场、目标、伤势…"
                }
                value={c.key}
                onChange={(e) => update({ key: e.target.value })}
              />
            </label>
            <datalist id="castKeys">
              {[
                ...new Set([
                  ...(c.kind === "状态"
                    ? ["身份", "立场", "目标", "伤势", "性格", "行为习惯"]
                    : []),
                  ...v.data.changes
                    .filter((r) => r.kind === c.kind)
                    .map((r) => r.key),
                ]),
              ].map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            {c.kind === "认知" && (
              <label>
                认知类型
                <select
                  aria-label="认知类型"
                  value={c.way}
                  onChange={(e) =>
                    update({ way: e.target.value as Change["way"] })
                  }
                >
                  {ways.map((w) => (
                    <option key={w}>{w}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        <label>
          {c.kind === "状态"
            ? "变化后的状态"
            : c.kind === "关系"
              ? "对对方的态度"
              : "人物此时的认知"}
          <textarea
            rows={3}
            aria-label="人物变化内容"
            value={c.value}
            onChange={(e) => update({ value: e.target.value })}
          />
        </label>
        <label>
          消息来源与变化依据
          <input
            aria-label="消息来源"
            value={c.source}
            placeholder="例如，第三声钟后独自读信"
            onChange={(e) => update({ source: e.target.value })}
          />
        </label>
        <label>
          正文原句 · 选填
          <textarea
            aria-label="人物变化原句"
            rows={2}
            value={c.quote}
            onChange={(e) => update({ quote: e.target.value })}
          />
        </label>
        <small>
          同一人物的同一主题按章内顺序更新，历史保留。故事日序仅用于时间回看。
        </small>
        {v.notice.startsWith("Error:") && (
          <p role="alert" className="castWarn">
            {v.notice.slice(6)}
          </p>
        )}
      </div>
      <div className="castRow dialogFoot">
        {(candidate || existing) && (
          <button
            className="castRemove"
            onClick={() =>
              confirm("移除此条记录？其他章节的记录会保留。") &&
              send({
                type: "cast",
                op: candidate ? "reject" : "delete",
                id: item.id,
              })
            }
          >
            <Trash2 />
            {candidate ? "忽略" : "删除"}
          </button>
        )}
        <button onClick={close}>取消</button>
        <button
          className="primary saveCast"
          disabled={
            !source ||
            (!!candidate && stale) ||
            !c.value.trim() ||
            !c.scene ||
            !c.person ||
            (c.kind === "关系"
              ? !c.target || c.target === c.person
              : !c.key.trim())
          }
          onClick={save}
        >
          <Check />
          {candidate ? "确认入账" : "保存变化"}
        </button>
      </div>
    </dialog>
  );
}
function Extraction({
  v,
  render,
}: {
  v: CastView;
  render: (c: Change) => React.ReactNode;
}) {
  const [start, from] = useState(v.current),
    [end, to] = useState(v.current),
    [source, choose] = useState<"正文" | "记忆">("正文");
  const a = v.chapters.findIndex((c) => c.id === start),
    b = v.chapters.findIndex((c) => c.id === end);
  const count =
    a < 0 || b < a
      ? 0
      : v.chapters
          .slice(a, b + 1)
          .filter((c) => (source === "正文" ? c.size : c.memory)).length;
  const names = v.people.filter(
    (p) =>
      p.title.trim() &&
      p.rules?.enabled !== false &&
      p.rules?.mode !== "manual",
  );
  return (
    <>
      <div className="castCard">
        <div className="castRow">
          <h3>提取人物变化</h3>
          <select
            aria-label="提取人物来源"
            value={source}
            onChange={(e) => choose(e.target.value as typeof source)}
          >
            <option value="正文">章节正文</option>
            <option value="记忆">已确认记忆</option>
          </select>
        </div>
        <div className="castPair">
          <label>
            从<Chapters label="人物起始章节" v={v} value={start} set={from} />
          </label>
          <label>
            到<Chapters label="人物结束章节" v={v} value={end} set={to} />
          </label>
        </div>
        <p>
          逐章读取所选材料，并附带已启用的非手动人物姓名与别名。仅提取名册中的人物，候选不参与创作。
          {source === "记忆" ? "缺少有效确认事实的章节将跳过。" : ""}
        </p>
        <div className="castRow">
          <small>
            <ModelLink task="summary" model={v.model} disabled={!!v.busy} /> ·
            名册 {names.length} 人
          </small>
          {v.busy ? (
            <button onClick={() => send({ type: "cast", op: "stop" })}>
              停止提取
            </button>
          ) : (
            <button
              className="primary scanCast"
              disabled={!count || !names.length || !v.model}
              onClick={() =>
                confirm(
                  `发送 ${count} 章${source}和人物名册，向摘要模型请求 ${count} 次，可能产生费用。继续吗？`,
                ) && send({ type: "cast", op: "extract", start, end, source })
              }
            >
              开始提取 · {count} 次
            </button>
          )}
        </div>
      </div>
      <h3>全书待审核 · {v.data.pending.length}</h3>
      {v.data.pending.map(render)}
      {!v.data.pending.length && <p>暂无候选。你也可以手动记录变化。</p>}
    </>
  );
}
export function CastWindow({ view }: { view: ToolView }) {
  const v = view.cast!,
    [person, choose] = useState(v.request?.person ?? ""),
    [tab, open] = useState<Tab>("人物概览"),
    [at, cut] = useState(""),
    [day, when] = useState(""),
    [query, search] = useState(""),
    [secret, topic] = useState(""),
    [global, all] = useState(false),
    [item, edit] = useState<Change>();
  const dirty = useRef(false),
    ack = useRef(v.ack);
  const roster = peopleIndex(v.people),
    p = roster.get(person) ?? v.people[0];
  const cutoff = at || v.current,
    chapter = new Map(v.chapters.map((c) => [c.id, c.name]));
  const state = snapshot(v.data, v.people, v.chapters, cutoff, day);
  const own = state.latest.filter((c) => c.person === p?.id);
  const log = state.history.filter(
    (c) => c.person === p?.id || c.target === p?.id,
  );
  const track = atLocation(v.events, v.chapters, cutoff, p?.id ?? "", day);
  const links = state.latest.filter(
    (c) => c.kind === "关系" && (c.person === p?.id || c.target === p?.id),
  );
  const leave = () => !dirty.current || confirm("放弃尚未保存的人物修改？");
  function close() {
    if (leave()) {
      dirty.current = false;
      edit(undefined);
    }
  }
  const requestClose = useEffectEvent(() => {
    if (leave() && (!v.busy || confirm("停止提取并关闭？已完成的候选保留。")))
      window.tool.confirmClose();
  });
  useLayoutEffect(() => window.tool.onCloseRequest(requestClose), []);
  useLayoutEffect(() => {
    if (v.ack !== ack.current) {
      ack.current = v.ack;
      dirty.current = false;
      edit(undefined);
    }
  }, [v.ack]);
  useLayoutEffect(() => {
    if (v.request && leave()) {
      dirty.current = false;
      edit(undefined);
      choose(v.request.person);
      search("");
      open("人物概览");
      cut("");
      when("");
    }
  }, [v.request?.token]);
  const name = (id: string) => roster.get(id)?.title || "原人物已移除";
  function render(c: Change) {
    const stale = outdated(c, v.chapters, v.people);
    const pending = v.data.pending.some((x) => x.id === c.id);
    return (
      <div className="castCard changeCard" key={c.id}>
        <div className="castRow">
          <strong>
            {c.kind === "关系"
              ? `${name(c.person)} → ${name(c.target)}`
              : `${name(c.person)} · ${c.key}`}
          </strong>
          <span className="castBadge">
            {c.kind === "认知" ? c.way : c.kind}
          </span>
        </div>
        <p>{c.value}</p>
        {c.source && <small>依据　{c.source}</small>}
        {c.quote && <blockquote>{c.quote}</blockquote>}
        <div className="castRow">
          <small>
            {chapter.get(c.chapter) ?? "原章节已移除"} · 顺序 {c.scene}
            {c.day ? ` · 第 ${c.day} 天` : ""}
            {stale ? " · 需重新核对" : ""}
          </small>
          <div>
            {c.quote && chapter.has(c.chapter) && (
              <button
                className="castLocate"
                onClick={() => send({ type: "cast", op: "locate", id: c.id })}
              >
                原文
                <ArrowUpRight />
              </button>
            )}
            <button
              className="editChange"
              onClick={() =>
                edit(v.data.changes.find((x) => x.id === c.id) ?? c)
              }
            >
              {pending ? "审核" : "编辑"}
            </button>
          </div>
        </div>
      </div>
    );
  }
  function record() {
    if (!p) return;
    const next = emptyChange(
      p.id,
      cutoff,
      tab === "关系图" ? "关系" : tab === "认知账本" ? "认知" : "状态",
    );
    next.scene = Math.min(
      99999,
      1 +
        Math.max(
          0,
          ...v.data.changes
            .filter((c) => c.chapter === cutoff)
            .map((c) => c.scene),
        ),
    );
    edit(next);
  }
  const cognition = state.latest.filter(
    (c) =>
      c.kind === "认知" &&
      (global || c.person === p?.id) &&
      [c.key, c.value, c.source, name(c.person)]
        .join(" ")
        .toLowerCase()
        .includes(secret.trim().toLowerCase()),
  );
  const peers = [
    ...new Set(links.map((c) => (c.person === p?.id ? c.target : c.person))),
  ];
  return (
    <ToolFrame
      view={view}
      onClose={() => window.close()}
      actions={
        <button
          className="primary newChange"
          disabled={v.blocked || !p?.title.trim() || !chapter.has(cutoff)}
          onClick={record}
        >
          <Plus />
          记录变化
        </button>
      }
    >
      <div className="castDesk" inert={v.blocked}>
        <div className="castNav">
          <input
            aria-label="搜索档案人物"
            placeholder="姓名或别名"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="scroll">
            {v.people
              .filter((x) =>
                aliases(x)
                  .join(" ")
                  .toLowerCase()
                  .includes(query.trim().toLowerCase()),
              )
              .map((x) => (
                <button
                  key={x.id}
                  aria-pressed={x.id === p?.id}
                  onClick={() => {
                    choose(x.id);
                    all(false);
                    topic("");
                  }}
                >
                  <b>{x.title || "未命名人物"}</b>
                  <small>
                    {x.rules?.identity || x.rules?.category || "人物"}
                  </small>
                </button>
              ))}
          </div>
        </div>
        <div className="castMain">
          <div className="castTabs">
            {tabs.map((t) => (
              <button
                data-cast={t}
                key={t}
                aria-pressed={tab === t}
                onClick={() => open(t)}
              >
                {t}
                {t === "提取与审核" &&
                  !!v.data.pending.length &&
                  ` · ${v.data.pending.length}`}
              </button>
            ))}
          </div>
          <div className="scroll castScroll" key={tab}>
            <div className="castContent">
              {tab !== "提取与审核" && (
                <>
                  <div className="castRow castCut">
                    <label>
                      截至
                      <Chapters
                        v={v}
                        value={cutoff}
                        set={cut}
                        label="回看章节"
                      />
                    </label>
                    <button
                      className="followCast"
                      onClick={() => {
                        cut("");
                        when("");
                      }}
                    >
                      {at ? "跟随写作台" : "跟随中"}
                    </button>
                    <label>
                      故事日序
                      <input
                        type="number"
                        placeholder="不限"
                        aria-label="回看日序"
                        value={day}
                        onChange={(e) => when(e.target.value)}
                      />
                    </label>
                  </div>
                  {day && (
                    <small>
                      仅看已披露且有明确日序的记录，按故事日序排列。
                    </small>
                  )}
                  {!!state.invalid.length && (
                    <details className="castInvalid">
                      <summary>
                        需核对 · {state.invalid.length} 条未计入快照
                      </summary>
                      {state.invalid.map(render)}
                    </details>
                  )}
                </>
              )}
              {!p && tab !== "提取与审核" && (
                <p>请先在「设定 → 人物」中创建人物。</p>
              )}
              {p && tab === "人物概览" && (
                <>
                  <div className="castCard castHero">
                    <small>基础档案 · 固定资料不随章节回退</small>
                    <h2>{p.title}</h2>
                    {p.rules?.aliases && <small>别名　{p.rules.aliases}</small>}
                    <div className="castFacts">
                      {[
                        ["身份", p.rules?.identity],
                        ["动机", p.rules?.goal],
                        ["关系", p.rules?.relations],
                        ["外貌与年龄", p.rules?.appearance],
                        ["言行习惯", p.rules?.habits],
                        ["语言风格", p.rules?.voice],
                        ["内在性格", p.rules?.inner],
                      ].map(
                        ([label, value]) =>
                          value && (
                            <div key={label}>
                              <small>{label}</small>
                              <b>{value}</b>
                            </div>
                          ),
                      )}
                    </div>
                    {p.content && (
                      <details>
                        <summary>查看基础说明</summary>
                        <p>{p.content}</p>
                      </details>
                    )}
                  </div>
                  <h3>当前状态</h3>
                  {own.filter((c) => c.kind === "状态").map(render)}
                  {!own.some((c) => c.kind === "状态") && (
                    <p>未记录状态变化。</p>
                  )}
                  <div className="castFacts">
                    <button onClick={() => open("认知账本")}>
                      认知主题 · {own.filter((c) => c.kind === "认知").length}
                    </button>
                    <button onClick={() => open("关系图")}>
                      关联人物 · {peers.length}
                    </button>
                    <button onClick={() => open("变化历史")}>
                      历史变化 · {log.length}
                    </button>
                  </div>
                  <h3>剧情中的行踪与持有物</h3>
                  <div className="castCard">
                    <small>按剧情事件的姓名或唯一别名匹配</small>
                    <p>
                      持有　
                      {track.items
                        .map((t) =>
                          [t.name, t.state, t.place]
                            .filter(Boolean)
                            .join(" · "),
                        )
                        .join("、") || "未记录"}
                    </p>
                    {track.places.length ? (
                      track.places
                        .slice()
                        .reverse()
                        .map((e) => (
                          <p key={e.id}>
                            {e.time}　{e.place} · {e.title}
                          </p>
                        ))
                    ) : (
                      <small>暂无行踪记录</small>
                    )}
                  </div>
                </>
              )}
              {p && tab === "认知账本" && (
                <>
                  <div className="castRow castQuery">
                    <input
                      type="search"
                      aria-label="查询认知主题"
                      value={secret}
                      onChange={(e) => topic(e.target.value)}
                      placeholder="搜索秘密、消息来源或人物"
                    />
                    <label>
                      <input
                        type="checkbox"
                        checked={global}
                        onChange={() => all(!global)}
                      />
                      查询所有人物
                    </label>
                  </div>
                  <p>
                    同一主题显示最后一次记录。没有记录时，人物是否知情仍待确认。
                  </p>
                  {cognition.map(render)}
                  {!cognition.length && <div className="castBlank">未记录</div>}
                </>
              )}
              {p && tab === "关系图" && (
                <>
                  <h2>{p.title} 的关系图</h2>
                  <p>箭头从持有该态度的人指向对方。点击对方姓名可切换视角。</p>
                  <div className="castNetwork">
                    {peers.map((id) => {
                      const out = links.find(
                          (c) => c.person === p.id && c.target === id,
                        ),
                        back = links.find(
                          (c) => c.person === id && c.target === p.id,
                        );
                      return (
                        <div key={id} className="castEdge">
                          <b>{p.title}</b>
                          <div>
                            <span>{out?.value ?? "未记录"} ⟶</span>
                            <span>⟵ {back?.value ?? "未记录"}</span>
                          </div>
                          <button onClick={() => choose(id)}>{name(id)}</button>
                        </div>
                      );
                    })}
                  </div>
                  {!peers.length && (
                    <div className="castBlank">尚未记录关系</div>
                  )}
                  {links.map(render)}
                </>
              )}
              {p && tab === "变化历史" && (
                <>
                  <h2>{p.title} 的变化历史</h2>
                  <p>按所选章节回看。填写故事日序可查看回忆发生时的状态。</p>
                  {log.slice().reverse().map(render)}
                  {!log.length && <div className="castBlank">暂无变化</div>}
                </>
              )}
              {tab === "提取与审核" && <Extraction v={v} render={render} />}
            </div>
          </div>
        </div>
        {item && (
          <Editor
            key={item.id}
            item={item}
            v={v}
            close={close}
            dirty={() => (dirty.current = true)}
          />
        )}
      </div>
    </ToolFrame>
  );
}
