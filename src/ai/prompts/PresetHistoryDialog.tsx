import { useMemo, useState, useLayoutEffect } from "react";
import { History, X, Camera, RotateCcw, Trash2 } from "lucide-react";
import { differences } from "../creation/coedit";
import {
  autoPresetLimit,
  snapshotLabelLimit,
  type HistoryRequest,
  type PresetRevision,
  type PromptPreset,
} from "./prompts";
import {
  restoreRevision,
  revisionDiff,
  type RevisionDiff,
  type RestoreTarget,
} from "./presetHistory";
import "./presetVersions.css";

function title(r: PresetRevision, index: number) {
  return `${r.label || `自动版本 ${index}`} · ${new Date(r.at).toLocaleString("zh-CN", { hour12: false })}`;
}
function SideBySide({ row }: { row: RevisionDiff }) {
  const a = row.left?.text ?? "",
    b = row.right?.text ?? "";
  const bits = useMemo(
    () =>
      a !== b && a.length + b.length < 50000 ? differences(a, b) : undefined,
    [a, b],
  );
  return (
    <div className="revisionSides">
      {[row.left, row.right].map((item, i) => (
        <div key={i}>
          {item ? (
            <>
              {item.name !== row.title && <b>{item.name}</b>}
              {item.meta && <small>{item.meta}</small>}
              {item.text !== undefined && (
                <pre>
                  {!item.text
                    ? "（空）"
                    : bits
                      ? bits.map(({ kind, text }, j) =>
                          kind === "same" ? (
                            text
                          ) : kind === (i ? "add" : "remove") ? (
                            <mark key={j}>{text}</mark>
                          ) : null,
                        )
                      : item.text}
                </pre>
              )}
            </>
          ) : (
            <small>此版本没有此项</small>
          )}
        </div>
      ))}
    </div>
  );
}
export function PresetHistoryDialog({
  draft,
  dirty,
  history,
  busy,
  error,
  issue,
  request,
  apply,
  close,
}: {
  draft: PromptPreset;
  dirty: boolean;
  history: PresetRevision[];
  busy: boolean;
  error?: string;
  issue: string;
  request: (change: HistoryRequest) => void;
  apply: (next: PromptPreset, target?: RestoreTarget) => void;
  close: () => void;
}) {
  const [source, choose] = useState("");
  const [other, compare] = useState("");
  const [label, rename] = useState("");
  const [pending, ask] = useState<{ message: string; confirm: () => void }>();
  const [saving, setSaving] = useState(false);
  useLayoutEffect(() => {
    if (saving && !busy) {
      setSaving(false);
      if (!error) {
        rename("");
        choose("");
        compare("");
      }
    }
  }, [busy, saving, error]);
  const selected = history.find((r) => r.key === source) ?? history[0];
  const against = history.find((r) => r.key === other);
  const right = against?.preset ?? draft;
  const rows = useMemo(
    () => (selected ? revisionDiff(selected.preset, right) : []),
    [selected, right],
  );
  const [expanded, expand] = useState<string>();
  function rollback(target?: RestoreTarget) {
    const { preset, note } = restoreRevision(draft, selected.preset, target);
    const message = [
      target
        ? "将左侧版本的这一项恢复到当前编辑稿？"
        : "将左侧版本整份恢复到编辑稿？",
      note,
      dirty ? "当前有未保存的修改，可以先创建命名快照。" : "",
      "私人标记也会随版本恢复。保存预设后才会生效。",
    ]
      .filter(Boolean)
      .join(" ");
    ask({ message, confirm: () => apply(preset, target) });
  }
  const options = history.map((r, i) => (
    <option key={r.key} value={r.key}>
      {title(r, history.length - i)}
    </option>
  ));
  const ids = { action: "history", id: draft.id } as const;
  return (
    <dialog
      className="presetVersions"
      aria-label="预设历史"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          if (pending) ask(undefined);
          else close();
        }
      }}
    >
      <div className="revisionTitle">
        <History />
        <b>预设历史</b>
        <span>{draft.name}</span>
        <button aria-label="关闭预设历史" onClick={close} disabled={busy}>
          <X />
        </button>
      </div>
      <div className="revisionTools" inert={busy || !!pending}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || !label.trim() || issue) return;
            setSaving(true);
            request({
              ...ids,
              op: "snapshot",
              label: label.trim(),
              preset: draft,
            });
          }}
        >
          <input
            aria-label="快照名称"
            value={label}
            maxLength={snapshotLabelLimit}
            placeholder={
              dirty ? "为当前未保存的编辑稿命名" : "快照名称，例如 改写文风前"
            }
            onChange={(e) => rename(e.target.value)}
          />
          <button
            className="takeSnapshot"
            disabled={!label.trim() || !!issue}
            title={issue || "保留当前编辑稿，不改变正在使用的版本"}
          >
            <Camera />
            创建快照
          </button>
        </form>
        <small>
          {issue ||
            `保留最近 ${autoPresetLimit} 个自动版本。命名快照单独保留，随整库书稿备份迁移。`}
        </small>
        {selected && (
          <div className="revisionSelectors">
            <label>
              恢复来源
              <select
                aria-label="恢复来源"
                value={selected.key}
                onChange={(e) => {
                  choose(e.target.value);
                  expand(undefined);
                }}
              >
                {options}
              </select>
            </label>
            <label>
              对比版本
              <select
                aria-label="对比版本"
                value={against?.key ?? ""}
                onChange={(e) => {
                  compare(e.target.value);
                  expand(undefined);
                }}
              >
                <option value="">
                  {dirty ? "当前编辑稿（未保存）" : "当前版本"}
                </option>
                {options}
              </select>
            </label>
          </div>
        )}
      </div>
      <div
        className="revisionRows"
        inert={busy || !!pending}
        key={`${selected?.key}:${other}`}
      >
        {error && <p className="revisionWarning">{error}</p>}
        {!selected ? (
          <p>
            {busy
              ? "正在读取历史…"
              : "尚无历史版本。修改并保存预设时，会自动保留修改前的版本。"}
          </p>
        ) : !rows.length ? (
          <p>这两个版本的内容相同。</p>
        ) : (
          rows.map((row, index) => {
            const open =
              expanded === undefined ? index === 0 : expanded === row.key;
            return (
              <div className="revisionRow" key={row.key}>
                <div className="revisionHead">
                  <button
                    aria-expanded={open}
                    onClick={() => expand(open ? "" : row.key)}
                  >
                    <span>
                      {!row.left ? "新增" : !row.right ? "移除" : "修改"}
                    </span>
                    <b>{row.title}</b>
                  </button>
                  {row.target && !against && (
                    <button
                      className="restorePart"
                      onClick={() => rollback(row.target)}
                    >
                      {row.left ? "恢复此项" : "移除此项"}
                    </button>
                  )}
                </div>
                {open && <SideBySide row={row} />}
              </div>
            );
          })
        )}
      </div>
      {pending ? (
        <div className="revisionConfirm">
          <small>{pending.message}</small>
          <button onClick={() => ask(undefined)}>取消</button>
          <button
            className="primary applyRevision"
            onClick={() => {
              ask(undefined);
              pending.confirm();
            }}
          >
            确认
          </button>
        </div>
      ) : (
        <div className="revisionBottom">
          <small>
            {selected
              ? `${rows.length} 项差异 · ${against ? "选择当前版本可回退单项" : "回退后需手动保存"}`
              : ""}
          </small>
          {selected && (
            <>
              <button
                className="dropRevision"
                disabled={busy}
                onClick={() =>
                  ask({
                    message: `永久删除左侧的「${title(selected, history.length - history.indexOf(selected))}」？当前预设保持不变。`,
                    confirm: () =>
                      request({ ...ids, op: "remove", key: selected.key }),
                  })
                }
              >
                <Trash2 />
                删除版本
              </button>
              <button
                className="primary restoreAll"
                disabled={busy || (!against && !rows.length)}
                onClick={() => rollback()}
              >
                <RotateCcw />
                恢复左侧整份
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
