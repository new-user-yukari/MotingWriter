import { useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  ChevronRight,
  GripVertical,
  RotateCcw,
  Save,
  Trash2,
  PanelsTopLeft,
  PanelLeft,
  type LucideIcon,
} from "lucide-react";
import { plugins } from "../tools/plugins";
import { toolIcons } from "../tools/toolIcons";
import { shelfLinks } from "../library/shelfLinks";
import { saveLayouts, useLayouts } from "./layoutStore";
import {
  groupTitles,
  moveItem,
  normalizeLayout,
  setVisible,
  type LayoutItem,
  type LayoutState,
  type ShelfGroup,
  type WorkspaceLayout,
} from "./workspaceLayout";
import "./layoutPanel.css";

function Arrows({
  name,
  index,
  count,
  move,
}: {
  name: string;
  index: number;
  count: number;
  move: (to: number) => void;
}) {
  return (
    <div className="layoutMoves">
      {([-1, 1] as const).map((offset) => {
        const Icon = offset === -1 ? ArrowUp : ArrowDown;
        const label = (offset === -1 ? "上移" : "下移") + name;
        return (
          <button
            key={offset}
            type="button"
            title={label}
            aria-label={label}
            disabled={index + offset < 0 || index + offset >= count}
            onClick={() => move(index + offset)}
          >
            <Icon />
          </button>
        );
      })}
    </div>
  );
}
function OrderList<T extends LayoutItem>({
  ids,
  entry,
  hidden,
  visible,
  order,
}: {
  ids: T[];
  entry: (id: T) => readonly [string, LucideIcon];
  hidden: LayoutItem[];
  visible: (id: T, on: boolean) => void;
  order: (list: T[]) => void;
}) {
  const [drag, setDrag] = useState<number>(),
    [target, setTarget] = useState<number>();
  const end = () => {
    setDrag(undefined);
    setTarget(undefined);
  };
  return (
    <div className="layoutRows">
      {ids.map((id, i) => {
        const [name, Icon] = entry(id);
        const shown = !hidden.includes(id);
        return (
          <div
            key={id}
            className="layoutRow"
            data-item={id}
            data-hidden={!shown}
            data-drop-at={
              drag !== undefined && i === target && i !== drag
                ? i < drag
                  ? "before"
                  : "after"
                : undefined
            }
            onDragOver={(e) => {
              if (drag === undefined) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setTarget(i);
            }}
            onDrop={(e) => {
              if (drag === undefined) return;
              e.preventDefault();
              order(moveItem(ids, drag, i));
              end();
            }}
          >
            <span
              className="layoutGrip"
              title={"拖动调整" + name + "的位置"}
              aria-hidden="true"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("application/x-lw-layout", id);
                e.dataTransfer.setDragImage(
                  e.currentTarget.parentElement!,
                  14,
                  17,
                );
                setDrag(i);
              }}
              onDragEnd={end}
            >
              <GripVertical />
            </span>
            <label>
              <input
                type="checkbox"
                aria-label={"显示" + name}
                checked={shown}
                onChange={(e) => visible(id, e.target.checked)}
                disabled={id === "home"}
              />
              <Icon />
              <span>{name}</span>
            </label>
            {id === "home" ? (
              <small>常驻</small>
            ) : (
              !shown && <small>已隐藏</small>
            )}
            <Arrows
              name={name}
              index={i}
              count={ids.length}
              move={(to) => order(moveItem(ids, i, to))}
            />
          </div>
        );
      })}
    </div>
  );
}

export function LayoutPanel({
  initial,
  leisureEnabled,
}: {
  initial: "tools" | "shelf";
  leisureEnabled?: boolean;
}) {
  const state = useLayouts();
  const { current, saved, selected } = state;
  const [mode, show] = useState(initial);
  const [expanded, expand] = useState<ShelfGroup | null>("works");
  const [name, rename] = useState<string | null>(null);
  const [error, report] = useState("");
  const label = name?.trim();
  function commit(next: LayoutState) {
    const ok = saveLayouts(next);
    report(ok ? "" : "本机存储空间不足或不可用，布局未更改。");
    return ok;
  }
  function adjust(next: WorkspaceLayout) {
    commit({ ...state, current: next, selected: "" });
  }
  function store() {
    if (!label) return;
    const match = saved.some((s) => s.name === label);
    if (match && !confirm(`替换布局方案「${label}」？`)) return;
    const entry = { name: label, layout: current };
    if (
      commit({
        ...state,
        selected: label,
        saved: match
          ? saved.map((s) => (s.name === label ? entry : s))
          : [...saved, entry],
      })
    )
      rename(null);
  }
  function remove() {
    if (!selected || !confirm(`删除方案「${selected}」？当前布局会保留。`))
      return;
    commit({
      ...state,
      selected: "",
      saved: saved.filter((s) => s.name !== selected),
    });
  }
  function visibility(id: LayoutItem, on: boolean) {
    adjust(setVisible(current, [id], on));
  }
  function visibilityButton(items: LayoutItem[]) {
    const keys = items.filter((id) => id !== "home");
    const full = keys.every((id) => !current.hidden.includes(id));
    return (
      <button
        className="layoutBulk"
        onClick={() => adjust(setVisible(current, keys, !full))}
      >
        {full ? (items.includes("home") ? "仅留书架" : "全部隐藏") : "全部显示"}
      </button>
    );
  }
  return (
    <div className="layoutPanel">
      <div className="layoutProfiles">
        <div className="layoutBar">
          {name === null ? (
            <>
              <strong>布局方案</strong>
              <select
                aria-label="切换布局方案"
                value={selected}
                onChange={(e) => {
                  const entry = saved.find((s) => s.name === e.target.value);
                  if (entry)
                    commit({
                      ...state,
                      current: entry.layout,
                      selected: entry.name,
                    });
                }}
              >
                <option value="" disabled>
                  当前布局
                </option>
                {saved.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button className="layoutSave" onClick={() => rename("")}>
                <Save />
                保存方案
              </button>
              {selected && (
                <button
                  title="删除当前布局方案"
                  aria-label="删除当前布局方案"
                  onClick={remove}
                >
                  <Trash2 />
                </button>
              )}
              <button
                className="layoutReset"
                onClick={() => {
                  if (
                    confirm(
                      "恢复书架侧栏和写作工具箱的默认布局？已保存的方案会保留。",
                    )
                  )
                    adjust(normalizeLayout());
                }}
              >
                <RotateCcw />
                恢复默认
              </button>
            </>
          ) : (
            <>
              <input
                aria-label="布局方案名称"
                placeholder="输入方案名称"
                maxLength={32}
                autoFocus
                value={name}
                onChange={(e) => rename(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    store();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    rename(null);
                  }
                }}
              />
              <button
                className="layoutConfirm"
                disabled={!label}
                onClick={store}
              >
                保存
              </button>
              <button onClick={() => rename(null)}>取消</button>
            </>
          )}
        </div>
        <small>
          更改自动保存在当前账号。方案同时记录书架侧栏和写作工具箱，切换后会应用两处布局。
        </small>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
      </div>
      <div className="layoutNav">
        <button
          aria-pressed={mode === "shelf"}
          data-layout-tab="shelf"
          onClick={() => show("shelf")}
        >
          <PanelLeft />
          书架侧栏
        </button>
        <button
          aria-pressed={mode === "tools"}
          data-layout-tab="tools"
          onClick={() => show("tools")}
        >
          <PanelsTopLeft />
          写作工具箱
        </button>
        <small>拖动左侧手柄排序，取消勾选即可隐藏。</small>
      </div>
      {mode === "tools" ? (
        <>
          <div className="layoutExtras">
            <label>
              <input
                type="checkbox"
                checked={current.metrics}
                onChange={(e) =>
                  adjust({ ...current, metrics: e.target.checked })
                }
              />
              实时统计明细
            </label>
            <label>
              <input
                type="checkbox"
                checked={current.ideaList}
                onChange={(e) =>
                  adjust({ ...current, ideaList: e.target.checked })
                }
              />
              随笔列表
            </label>
          </div>
          <div className="layoutGroup">
            <div className="layoutHead">
              <strong>快捷入口</strong>
              <small>
                {
                  current.tools.filter((k) => !current.hidden.includes(k))
                    .length
                }{" "}
                / {current.tools.length}
              </small>
              {visibilityButton(current.tools)}
            </div>
            <OrderList
              ids={current.tools}
              entry={(id) => [plugins[id][1], toolIcons[id]]}
              hidden={current.hidden}
              visible={visibility}
              order={(tools) => adjust({ ...current, tools })}
            />
          </div>
        </>
      ) : (
        <>
          {current.groups.map((group, i) => {
            const ids = current.shelf[group];
            const open = expanded === group;
            return (
              <div key={group} className="layoutGroup" data-section={group}>
                <div className="layoutHead">
                  <button
                    className="layoutExpand"
                    aria-expanded={open}
                    onClick={() => expand(open ? null : group)}
                  >
                    <ChevronRight />
                    {groupTitles[group]}
                    <small>
                      {
                        ids.filter((key) => !current.hidden.includes(key))
                          .length
                      }{" "}
                      / {ids.length}
                    </small>
                  </button>
                  {visibilityButton(ids)}
                  <Arrows
                    name={groupTitles[group] + "分组"}
                    index={i}
                    count={current.groups.length}
                    move={(to) =>
                      adjust({
                        ...current,
                        groups: moveItem(current.groups, i, to),
                      })
                    }
                  />
                </div>
                {open && (
                  <OrderList
                    ids={ids}
                    entry={(id) => shelfLinks[id]}
                    hidden={current.hidden}
                    visible={visibility}
                    order={(items) =>
                      adjust({
                        ...current,
                        shelf: { ...current.shelf, [group]: items },
                      })
                    }
                  />
                )}
              </div>
            );
          })}
          <small>
            设置和账号入口始终保留。
            {leisureEnabled === false
              ? "休闲娱乐已在书架偏好中关闭，重新启用后将按这里的布局显示。"
              : "隐藏休闲娱乐入口不会暂停奖励。"}
          </small>
        </>
      )}
    </div>
  );
}
