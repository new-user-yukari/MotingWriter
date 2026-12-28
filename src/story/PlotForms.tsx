import { StageEditor } from "./StagePanel";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X, Trash2, Check } from "lucide-react";
import {
  eventKinds,
  sameEvent,
  hues,
  isStep,
  names,
  type PlotView,
  type PlotLine,
  type PlotEvent,
  type Seed,
  type PlotAction,
} from "./plot";
export const send = (e: PlotAction) => window.tool.send(e);
export function ChapterSelect({
  v,
  label,
  value,
  onChange,
  empty,
  disabled,
}: {
  v: PlotView;
  label: string;
  value: string;
  onChange: (id: string) => void;
  empty?: string;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {empty && <option value="">{empty}</option>}
      {value && !v.chapters.some((c) => c.id === value) && (
        <option disabled value={value}>
          原章节已移除
        </option>
      )}
      {v.chapters.map((c) => (
        <option key={c.id} value={c.id}>
          {c.volume} · {c.title}
        </option>
      ))}
    </select>
  );
}
export function Sheet({
  title,
  children,
  close,
  footer,
  issue,
  dirty,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  footer?: ReactNode;
  issue?: string;
  dirty?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className="plotSheet"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="pBetween sheetTop">
        <h3>{title}</h3>
        <button title="关闭面板" onClick={close}>
          <X />
        </button>
      </div>
      <div className="sheetContent" onChangeCapture={dirty}>
        {children}
      </div>
      {issue && (
        <div className="plotError" role="alert">
          {issue}
        </div>
      )}
      {footer && <div className="sheetFoot">{footer}</div>}
    </dialog>
  );
}
export type Panel = {
  v: PlotView;
  close: () => void;
  dirty: () => void;
  issue?: string;
};
export function LineEditor({
  v,
  close,
  dirty,
  issue,
  value,
}: { value: PlotLine } & Panel) {
  const [l, set] = useState(value);
  const existing = v.data.lines.some((x) => x.id === l.id);
  function save() {
    if (l.name.trim()) send({ type: "plot", op: "line", line: l });
  }
  return (
    <Sheet
      {...{ close, dirty, issue }}
      title={existing ? "编辑剧情线" : "新建剧情线"}
      footer={
        <>
          {existing && (
            <button
              className="dangerLink"
              onClick={() => {
                if (confirm("删除剧情线？关联事件会保留。"))
                  send({ type: "plot", op: "removeLine", id: l.id });
              }}
            >
              <Trash2 />
              删除线
            </button>
          )}
          <button onClick={close}>取消</button>
          <button
            disabled={!l.name.trim()}
            className="primary saveLine"
            onClick={save}
          >
            <Check />
            保存剧情线
          </button>
        </>
      }
    >
      <label>
        剧情线名称
        <input
          autoFocus
          aria-label="剧情线名称"
          maxLength={60}
          value={l.name}
          onChange={(e) => set({ ...l, name: e.target.value })}
          placeholder="例如，追查父亲的下落"
        />
      </label>
      <label>
        目标与走向
        <textarea
          aria-label="剧情线说明"
          rows={3}
          value={l.note}
          onChange={(e) => set({ ...l, note: e.target.value })}
        />
      </label>
      <div className="pWrap">
        {hues.map((color) => (
          <button
            className="pHue"
            key={color}
            data-hue={color}
            aria-pressed={l.color === color}
            onClick={() => {
              dirty();
              set({ ...l, color });
            }}
          >
            <i />
            {color}
          </button>
        ))}
      </div>
      <label className="pCheck">
        <input
          type="checkbox"
          checked={l.done}
          onChange={() => set({ ...l, done: !l.done })}
        />
        已完结，停止提醒
      </label>
      <StageEditor
        v={v}
        line={l}
        change={(stages) => {
          dirty();
          set({ ...l, stages });
        }}
      />
    </Sheet>
  );
}
export function EventEditor({
  v,
  close,
  dirty,
  issue,
  seed,
}: { seed: Seed } & Panel) {
  const { data } = v,
    existing = data.events.find((x) => x.id === seed.event.id);
  const [event, set] = useState<PlotEvent>(() => ({
    ...seed.event,
    lines: [
      ...new Set([
        ...seed.event.lines,
        ...data.lines
          .filter((l) => seed.suggested?.includes(l.name))
          .map((l) => l.id),
      ]),
    ],
  }));
  const [newLines, extra] = useState(
    (seed.suggested ?? [])
      .filter((name) => !data.lines.some((l) => l.name === name))
      .join("、"),
  );
  const [actors, people] = useState(event.actors.join("、"));
  function patch(values: Partial<PlotEvent>) {
    set((p) => ({ ...p, ...values }));
    dirty();
  }
  const suggestion = data.proposals.find(
    (p) => p.event.id === seed.candidate,
  )?.match;
  const items = event.items ?? [];
  const setup = event.kind === "埋设";
  const matches =
    !existing && (seed.candidate || event.origin)
      ? data.events.filter((x) => sameEvent(x, event))
      : [];
  const merging = matches.length === 1;
  function save() {
    send({
      type: "plot",
      op: "event",
      event: {
        ...event,
        ...(items.length && {
          items: items.map((item) => ({ ...item, name: item.name.trim() })),
        }),
        actors: names(actors),
      },
      newLines: names(newLines),
      candidate: seed.candidate,
      planLink: seed.planLink,
    });
  }
  const hooks = data.events.filter(
    (e) =>
      e.kind === "埋设" &&
      e.id !== event.id &&
      (!e.dropped || e.id === event.parent),
  );
  const changed = !v.chapters.some((c) => c.id === event.chapter);
  return (
    <Sheet
      {...{ close, issue, dirty }}
      title={
        seed.candidate
          ? "审核候选事件"
          : existing
            ? "编辑事件"
            : setup
              ? "埋设伏笔"
              : "记录事件"
      }
      footer={
        <>
          {existing && (
            <button
              className="dangerLink"
              onClick={() => {
                if (confirm("从全部视图删除本事件？正文不会改变。"))
                  send({ type: "plot", op: "delete", id: event.id });
              }}
            >
              <Trash2 />
              删除
            </button>
          )}
          <button onClick={close}>取消</button>
          <button
            disabled={
              !event.title.trim() || changed || (isStep(event) && !event.parent)
            }
            className="primary savePlotEvent"
            onClick={save}
          >
            <Check />
            {merging ? "确认合并" : seed.candidate ? "确认入库" : "保存事件"}
          </button>
        </>
      }
    >
      {merging && (
        <p className="pIntro">
          已有「{matches[0].title}
          」。确认后保留原记录并补充新信息。若是另一件事，请修改名称或详情。
        </p>
      )}
      <div className="eventName">
        <label>
          事件名称
          <input
            aria-label="事件名称"
            autoFocus
            maxLength={120}
            value={event.title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder="一句话概括发生了什么"
          />
        </label>
        <label>
          类型
          <select
            aria-label="事件类型"
            value={event.kind}
            onChange={(e) =>
              patch({ kind: e.target.value as PlotEvent["kind"] })
            }
          >
            {eventKinds.map((k) => (
              <option key={k} value={k}>
                {k === "事件" ? "普通事件" : k + "伏笔"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {seed.planLink && (
        <p className="pIntro">
          保存后会把此事件关联到计划节点。请核对实际章节和发生的内容。
        </p>
      )}
      {suggestion && (
        <div className="pIntro">
          建议{suggestion.action}「{suggestion.title}」 · {suggestion.reason}
          <button onClick={() => patch({ kind: "事件", parent: "" })}>
            视为独立事件
          </button>
        </div>
      )}
      {isStep(event) && (
        <label>
          关联伏笔
          <select
            aria-label="关联伏笔"
            value={event.parent}
            onChange={(e) => patch({ parent: e.target.value })}
          >
            <option value="">
              {hooks.length ? "请选择伏笔" : "请先创建一条伏笔"}
            </option>
            {hooks.map((h) => (
              <option value={h.id} key={h.id}>
                {h.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {merging && (
        <p className="pIntro">
          已有「{matches[0].title}
          」。确认后保留原记录并补充新信息。若是另一件事，请修改名称或详情。
        </p>
      )}
      <div className="eventName">
        <label>
          所在章节
          <ChapterSelect
            v={v}
            disabled={!!seed.candidate}
            label="所在章节"
            value={event.chapter}
            onChange={(chapter) => patch({ chapter, quote: "" })}
          />
        </label>
        <label>
          稿件
          <select
            aria-label="所在稿件"
            disabled={!!seed.candidate}
            value={event.rough ? "粗稿" : "正文"}
            onChange={(e) =>
              patch({ rough: e.target.value === "粗稿", quote: "" })
            }
          >
            <option>正文</option>
            <option>粗稿</option>
          </select>
        </label>
      </div>
      {event.quote && <blockquote>{event.quote}</blockquote>}
      <label>
        事件与后果
        <textarea
          aria-label="事件与后果"
          rows={2}
          value={event.detail}
          onChange={(e) => patch({ detail: e.target.value })}
          placeholder="记录本章已经发生的事，隐藏真相请另填。"
        />
      </label>
      {setup && (
        <div className="pSecrets">
          <div className="pBetween">
            <b>伏笔计划</b>
            <small>仅本地查看</small>
          </div>
          <div className="pPair">
            <label>
              类型
              <input
                aria-label="伏笔分类"
                placeholder="道具、身世、秘密…"
                value={event.category}
                onChange={(e) => patch({ category: e.target.value })}
              />
            </label>
            <label>
              计划回收章节
              <ChapterSelect
                v={v}
                label="计划回收章节"
                value={event.due}
                empty="待定或填未来章序"
                onChange={(due) => patch({ due, goal: "" })}
              />
            </label>
          </div>
          {!event.due && (
            <label>
              未来章序 <small>按全书目录从 1 起算，留空表示待定</small>
              <input
                aria-label="未来章序"
                type="number"
                min={1}
                max={999999999}
                value={event.goal}
                onChange={(e) => patch({ goal: e.target.value })}
              />
            </label>
          )}
          <label>
            隐藏真相
            <input
              aria-label="隐藏真相"
              value={event.truth}
              onChange={(e) => patch({ truth: e.target.value })}
            />
          </label>
          <label>
            回收计划
            <textarea
              rows={2}
              value={event.plan}
              onChange={(e) => patch({ plan: e.target.value })}
            />
          </label>
          <div className="pWrap">
            <label className="pCheck">
              <input
                type="checkbox"
                checked={event.important}
                onChange={() => patch({ important: !event.important })}
              />
              核心伏笔
            </label>
            <label className="pCheck">
              <input
                type="checkbox"
                checked={event.dropped}
                onChange={() => patch({ dropped: !event.dropped })}
              />
              已废弃
            </label>
          </div>
        </div>
      )}
      <div className="pPair">
        <label>
          关联人物
          <input
            aria-label="关联人物"
            placeholder="多个姓名用顿号分隔"
            value={actors}
            onChange={(e) => people(e.target.value)}
          />
        </label>
        <label>
          地点
          <input
            aria-label="事件地点"
            value={event.place}
            onChange={(e) => patch({ place: e.target.value })}
          />
        </label>
      </div>
      {v.people.length > 0 && (
        <details>
          <summary>从人物档案选择</summary>
          <div className="pWrap">
            {[...new Set(v.people)].map((n) => (
              <button
                key={n}
                aria-pressed={names(actors).includes(n)}
                onClick={() => {
                  const list = names(actors);
                  people(
                    (list.includes(n)
                      ? list.filter((s) => s !== n)
                      : [...list, n]
                    ).join("、"),
                  );
                  dirty();
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </details>
      )}
      <details open={!!event.day || !!event.when || !!event.clock || !setup}>
        <summary>故事时间</summary>
        <div className="pPair">
          <label>
            故事日序
            <input
              type="number"
              aria-label="故事日序"
              value={event.day}
              placeholder="第几天，回忆可用负数"
              onChange={(e) => patch({ day: e.target.value })}
            />
          </label>
          <label>
            时刻
            <input
              type="time"
              aria-label="事件时刻"
              value={event.clock}
              onChange={(e) => patch({ clock: e.target.value })}
            />
          </label>
        </div>
        <label>
          时间描述
          <input
            aria-label="时间描述"
            value={event.when}
            placeholder="例如，雾历三年 五月初二，十年前"
            onChange={(e) => patch({ when: e.target.value })}
          />
        </label>
        <div className="pPair">
          <label>
            结束日序
            <input
              type="number"
              aria-label="结束日序"
              value={event.endDay ?? ""}
              onChange={(e) => patch({ endDay: e.target.value })}
            />
          </label>
          <label>
            约定截止日序
            <input
              type="number"
              aria-label="截止日序"
              value={event.deadline ?? ""}
              onChange={(e) => patch({ deadline: e.target.value })}
            />
          </label>
        </div>
        {event.deadline && (
          <label className="pCheck">
            <input
              type="checkbox"
              checked={!!event.fulfilled}
              onChange={(e) => patch({ fulfilled: e.target.checked })}
            />
            约定已完成
          </label>
        )}
        <small>持续事件需填写起止日序。期限按故事日序计算，支持负数。</small>
      </details>
      <details className="itemFields" open={!!items.length}>
        <summary>重要物品 · {items.length}</summary>
        <small>
          记录这次事件之后的归属和状态。后续转交请在下一次事件中选用同名物品。
        </small>
        <datalist id="knownItems">
          {[
            ...new Set(
              data.events.flatMap((e) => e.items?.map((i) => i.name) ?? []),
            ),
          ].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        {items.map((item, i) => (
          <div key={i} className="pPair">
            {(
              [
                ["name", "物品名称"],
                ["holder", "持有者"],
                ["state", "物品状态"],
                ["place", "存放地点"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  aria-label={label}
                  value={item[key]}
                  list={key === "name" ? "knownItems" : undefined}
                  onChange={(e) =>
                    patch({
                      items: items.map((x, j) =>
                        j === i ? { ...x, [key]: e.target.value } : x,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <button
              onClick={() => patch({ items: items.filter((_, j) => j !== i) })}
            >
              移除此物品
            </button>
          </div>
        ))}
        <button
          className="addItem"
          onClick={() =>
            patch({
              items: [...items, { name: "", state: "", holder: "", place: "" }],
            })
          }
        >
          ＋ 添加物品
        </button>
      </details>
      <div className="pLines">
        <b>剧情线</b>
        <small>同一事件可推进多条线</small>
        <div className="pWrap">
          {data.lines.map((l) => (
            <button
              key={l.id}
              data-hue={l.color}
              aria-pressed={event.lines.includes(l.id)}
              onClick={() =>
                patch({
                  lines: event.lines.includes(l.id)
                    ? event.lines.filter((k) => k !== l.id)
                    : [...event.lines, l.id],
                })
              }
            >
              <i />
              {l.name}
            </button>
          ))}
        </div>
        <label>
          同时新建剧情线
          <input
            aria-label="新剧情线"
            placeholder="多个名称用顿号分隔"
            value={newLines}
            onChange={(e) => extra(e.target.value)}
          />
        </label>
      </div>
      <details>
        <summary>关联原句</summary>
        <textarea
          rows={3}
          aria-label="关联原句"
          value={event.quote}
          onChange={(e) => patch({ quote: e.target.value })}
        />
        <small>切换章节或稿件后需重新选择原句。</small>
      </details>
    </Sheet>
  );
}
