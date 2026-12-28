import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import {
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Settings2,
  X,
  RotateCcw,
} from "lucide-react";
import {
  actions,
  bindings,
  bindingIssue,
  defaultPrefs,
  defaultsForKeys,
  keyLabel,
  keyOf,
  type EditorAction,
  type EditorFlags,
  type EditorPrefs,
} from "./editorPrefs";
import {
  defaultTidy,
  previewTidy,
  type ParagraphAction,
  type TidyOptions,
  type TidyPreview,
} from "./editorOps";
import "./editorDialog.css";
import { LayoutPanel } from "../appearance/LayoutPanel";
import { AppearancePanel } from "../appearance/AppearancePanel";

export type EditingDesk = {
  editor: Editor;
  state: EditorState;
  label: string;
  page: "编辑习惯" | "整理排版";
};
const options: [keyof EditorFlags, string, string][] = [
  [
    "pairs",
    "中文标点配对",
    "输入 “「（《 等左标点自动补齐，退格可删除空标点对。",
  ],
  ["wrap", "包裹选中文字", "选中文字后输入左标点，在选段两端添加标点。"],
  ["plain", "始终粘贴为纯文本", "保留换行，去掉网页字体、颜色等外来格式。"],
  ["highlight", "高亮当前段落", "在编辑器聚焦时标出光标所在段。"],
  ["typewriter", "打字机模式", "输入或移动光标时，让当前行靠近编辑区中央。"],
  ["matches", "高亮查找结果", "查找窗口打开时，标出当前稿件中的全部匹配。"],
];
const buttons = [
  ["up", ArrowUp],
  ["down", ArrowDown],
  ["duplicate", Copy],
  ["remove", Trash2],
] as const;
const display = (line: string) =>
  line
    .replace(/ /g, "·")
    .replace(/　/g, "□")
    .replace(/\t/g, "⇥")
    .replace(/\n/g, "↵\n") || "〔空段〕";
export function EditorDialog({
  desk,
  preferences,
  close,
  commit,
  run,
  tidy,
  stale,
}: {
  desk: EditingDesk;
  preferences: EditorPrefs;
  close: () => void;
  commit: (next: EditorPrefs) => void;
  run: (action: ParagraphAction) => void;
  tidy: (preview: TidyPreview) => void;
  stale: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [page, show] = useState<
    "编辑习惯" | "整理排版" | "快捷键" | "外观主题" | "自定义布局"
  >(desk.page);
  const [prefs, set] = useState(preferences),
    [capture, record] = useState<EditorAction>();
  const [format, update] = useState<TidyOptions>({
    ...defaultTidy,
    all: desk.state.selection.empty,
  });
  const [error, report] = useState("");
  const preview = useMemo(
    () => (page === "整理排版" ? previewTidy(desk.state, format) : null),
    [desk, format, page],
  );
  const changed = JSON.stringify(preferences) !== JSON.stringify(prefs);
  const issue = bindingIssue(prefs.keys);
  const readonly = stale || desk.editor.isDestroyed || !desk.editor.isEditable;
  useLayoutEffect(() => {
    modal.current?.showModal();
  }, []);
  function leave() {
    if (!changed || confirm("放弃尚未保存的编辑设置？")) close();
  }
  function bind(action: EditorAction, key: string) {
    set({ ...prefs, keys: { ...prefs.keys, [action]: key } });
    record(undefined);
    report("");
  }
  function perform(fn: () => void) {
    try {
      fn();
    } catch (e) {
      report(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <dialog
      className="editorDesk"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        if (capture) record(undefined);
        else leave();
      }}
      onKeyDown={(e) => {
        if (!capture) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") {
          record(undefined);
          report("");
          return;
        }
        if (e.key === "Backspace" || e.key === "Delete") {
          bind(capture, "");
          return;
        }
        const key = keyOf(e.nativeEvent);
        if (!key || e.repeat) return;
        const problem = bindingIssue({ ...prefs.keys, [capture]: key });
        if (problem) return report(problem);
        bind(capture, key);
      }}
    >
      <div className="edHeading">
        <Settings2 />
        <strong>编辑设置</strong>
        <button title="关闭编辑设置" onClick={leave}>
          <X />
        </button>
      </div>
      <div className="edPages">
        {(
          ["编辑习惯", "整理排版", "快捷键", "外观主题", "自定义布局"] as const
        ).map((p) => (
          <button
            key={p}
            data-editor-page={p}
            aria-pressed={page === p}
            onClick={() => {
              show(p);
              record(undefined);
              report("");
            }}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="edContent" key={page}>
        {page === "自定义布局" ? (
          <LayoutPanel initial="tools" />
        ) : page === "外观主题" ? (
          <AppearancePanel />
        ) : page === "编辑习惯" ? (
          <>
            <div className="edOptions">
              {options.map(([id, name, hint]) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    data-pref={id}
                    checked={prefs[id]}
                    onChange={(e) => set({ ...prefs, [id]: e.target.checked })}
                  />
                  <div>
                    <b>{name}</b>
                    <small>{hint}</small>
                  </div>
                </label>
              ))}
            </div>
            <div className="edCaption">
              <b>段落操作</b>
              <small>{desk.label}</small>
            </div>
            <div className="edActions">
              {buttons.map(([id, Icon]) => (
                <button
                  key={id}
                  data-paragraph={id}
                  disabled={readonly || changed}
                  onClick={() => perform(() => run(id))}
                >
                  <Icon />
                  {bindings[id][0]}
                  <kbd>{keyLabel(prefs.keys[id])}</kbd>
                </button>
              ))}
            </div>
            <small>
              选择多段可一起处理。复制时保留文字格式，删除段落时批注和书签会进入待确认列表。
            </small>
          </>
        ) : page === "快捷键" ? (
          <>
            <div className="edCaption">
              <small>点键位后按新组合键。退格清除，Esc 取消录入。</small>
              <button
                className="restoreKeys"
                onClick={() => {
                  record(undefined);
                  report("");
                  set({ ...prefs, keys: { ...defaultsForKeys } });
                }}
              >
                <RotateCcw />
                恢复默认
              </button>
            </div>
            <div className="keyGrid">
              {actions.map((id) => (
                <div key={id}>
                  <span>{bindings[id][0]}</span>
                  <button
                    data-key={id}
                    aria-pressed={capture === id}
                    onClick={() => {
                      report("");
                      record(capture === id ? undefined : id);
                    }}
                    onBlur={() => {
                      if (capture === id) record(undefined);
                    }}
                  >
                    {capture === id ? "请按键…" : keyLabel(prefs.keys[id])}
                  </button>
                </div>
              ))}
            </div>
            <small>
              Ctrl+Alt+字母或数字用于快捷改稿。复制、粘贴、撤销和重做等基础按键保留。
            </small>
          </>
        ) : (
          preview && (
            <>
              <div className="edCaption">
                <b>{desk.label}</b>
                <select
                  aria-label="整理范围"
                  value={format.all ? "all" : "part"}
                  onChange={(e) =>
                    update({ ...format, all: e.target.value === "all" })
                  }
                >
                  <option value="all">整章</option>
                  <option value="part">
                    {desk.state.selection.empty ? "当前段落" : "所选段落"}
                  </option>
                </select>
              </div>
              <div className="tidyOptions">
                {(
                  [
                    ["trim", "去掉段首段尾空白"],
                    ["spaces", "合并连续空格"],
                    ["han", "去掉汉字之间的空格"],
                    ["breaks", "将段内换行转为分段"],
                  ] as const
                ).map(([k, t]) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      data-tidy={k}
                      checked={format[k]}
                      onChange={(e) =>
                        update({ ...format, [k]: e.target.checked })
                      }
                    />
                    {t}
                  </label>
                ))}
              </div>
              <div className="edCaption">
                <select
                  aria-label="空段处理"
                  value={format.blanks}
                  onChange={(e) =>
                    update({
                      ...format,
                      blanks: e.target.value as TidyOptions["blanks"],
                    })
                  }
                >
                  <option value="one">连续空段保留一段</option>
                  <option value="none">删除所有空段</option>
                  <option value="keep">保留原空段</option>
                </select>
                <small>
                  {preview.beforeCount} 段 → {preview.blocks.length} 段 · 跳过{" "}
                  {preview.skipped} 个标记段
                </small>
              </div>
              <small>
                预览前 8 处变化。点号表示空格，方框表示全角空格，↵
                表示换行。带批注或书签的段落原样保留。
              </small>
              {preview.examples.map((row) => (
                <div className="tidyExample" key={row.line}>
                  <small>第 {row.line} 段</small>
                  <div>{display(row.before)}</div>
                  <div>{display(row.after)}</div>
                </div>
              ))}
              {!preview.changed && (
                <p className="noTidy">当前范围没有需要整理的段落。</p>
              )}
            </>
          )
        )}
      </div>
      {((page !== "外观主题" && page !== "自定义布局") || changed) && (
        <div className="edFooter">
          <small
            role="status"
            className={error || issue || stale ? "edWarning" : ""}
          >
            {error ||
              issue ||
              (stale
                ? "目标稿件有变化，请重新打开。"
                : readonly
                  ? "当前稿件只读，可调整编辑偏好。"
                  : changed
                    ? "偏好有改动，请先保存设置。"
                    : page === "整理排版"
                      ? "写入前创建备份，支持整批撤销。"
                      : "偏好保存在本机，对所有作品生效。")}
          </small>
          {page === "整理排版" && !changed ? (
            <button
              className="applyTidy"
              disabled={readonly || !preview?.changed}
              onClick={() => preview && perform(() => tidy(preview))}
            >
              备份并整理 {preview?.changed} 段
            </button>
          ) : (
            <button
              className="saveEditorPrefs"
              disabled={!!issue || !!capture}
              onClick={() => perform(() => commit(prefs))}
            >
              保存设置
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}
