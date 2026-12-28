import { useState } from "react";
import { Download, Eye, LockKeyhole, LockKeyholeOpen, X } from "lucide-react";
import { presetFile, type PromptPreset } from "./prompts";
import {
  eligible,
  initialShare,
  sharePreset,
  type ShareOptions,
} from "./promptShare";

export function PrivacyButton({
  active,
  toggle,
}: {
  active: boolean;
  toggle: () => void;
}) {
  return (
    <button
      className="promptPrivacy"
      title={
        active
          ? "私人条目，分享时默认排除。点击取消标记"
          : "标为私人条目，分享时默认排除"
      }
      aria-label="私人条目"
      aria-pressed={active}
      onClick={toggle}
    >
      {active ? <LockKeyhole /> : <LockKeyholeOpen />}
    </button>
  );
}

export function PromptExport({
  preset,
  close,
}: {
  preset: PromptPreset;
  close: () => void;
}) {
  const [options, setOptions] = useState(initialShare);
  const [preview, showPreview] = useState(false);
  const [busy, wait] = useState(false);
  const summary = sharePreset(preset, options);
  const { sections, selected, copy, count, personal, disabled, partialLink } =
    summary;
  const all = sections.flatMap((section) => section.rows);
  const privateCount = all.filter((r) => r.personal).length;
  const patch = (value: Partial<ShareOptions>) =>
    setOptions({ ...options, ...value });
  function choose(rows: typeof all, on: boolean) {
    const skipped = new Set(options.skipped);
    for (const row of rows) {
      if (!on) skipped.add(row.key);
      else if (eligible(row, options)) skipped.delete(row.key);
    }
    patch({ skipped });
  }
  async function save() {
    if (!selected.size || busy) return;
    wait(true);
    try {
      if (await window.tool.exportPreset(copy)) close();
    } catch {
      alert("无法导出预设，请检查保存位置。");
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      className="promptGroupDialog promptExport"
      aria-label="导出提示词预设"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="groupTop">
        <b>导出预设</b>
        <span title={preset.name}>{preset.name}</span>
        <button aria-label="关闭导出" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <div className="shareChoices" inert={busy} hidden={preview}>
        <div className="shareFilters">
          <label>
            <input
              type="checkbox"
              checked={options.onlyEnabled}
              onChange={(e) => patch({ onlyEnabled: e.target.checked })}
            />
            仅导出启用项
          </label>
          <label>
            <input
              type="checkbox"
              checked={options.template}
              onChange={(e) => patch({ template: e.target.checked })}
            />
            空白模板
          </label>
          {!!privateCount && (
            <label>
              <input
                type="checkbox"
                checked={options.includePrivate}
                onChange={(e) => patch({ includePrivate: e.target.checked })}
              />
              包含私人项（{privateCount}）
            </label>
          )}
          {!!preset.userName && (
            <label>
              <input
                type="checkbox"
                disabled={options.template}
                checked={!options.template && options.includeAuthor}
                onChange={(e) => patch({ includeAuthor: e.target.checked })}
              />
              附带作者称呼
            </label>
          )}
        </div>
        <div className="shareTools">
          <small>
            {options.template
              ? "清空所有提示词和称呼，保留名称与分组规则。填好后再启用。"
              : "保留所选条目的开关和顺序。未选的基础提示词会留空并关闭。"}
          </small>
          <button onClick={() => choose(all, true)}>全选</button>
          <button onClick={() => choose(all, false)}>清空</button>
        </div>
        {sections.map(({ key, name, mode, rows }) => {
          const available = rows.filter((row) => eligible(row, options)).length;
          const picked = rows.filter((row) => selected.has(row.key)).length;
          const empty = rows[0].emptyGroup;
          return (
            <details
              className="shareSection"
              key={key}
              open={!empty && (key !== "base" || sections.length === 1)}
            >
              <summary>
                <input
                  type="checkbox"
                  aria-label={"选择分组「" + name + "」"}
                  disabled={!available}
                  checked={!!available && available === picked}
                  ref={(el) => {
                    if (el) el.indeterminate = !!picked && picked < available;
                  }}
                  onChange={(e) => choose(rows, e.target.checked)}
                />
                <b>{name}</b>
                <small>
                  {mode} {empty ? "空组" : `${picked} / ${rows.length}`}
                </small>
              </summary>
              {!empty &&
                rows.map((row) => (
                  <label key={row.key}>
                    <input
                      type="checkbox"
                      aria-label={"导出「" + row.name + "」"}
                      checked={selected.has(row.key)}
                      disabled={!eligible(row, options)}
                      onChange={(e) => choose([row], e.target.checked)}
                    />
                    <span>{row.name}</span>
                    {row.personal && <em>私人</em>}
                    {!row.enabled && <small>已关闭</small>}
                  </label>
                ))}
            </details>
          );
        })}
      </div>
      {preview && (
        <pre className="shareFile" tabIndex={0}>
          {presetFile(copy)}
        </pre>
      )}
      <div className="shareStatus" aria-live="polite">
        {selected.size ? (
          <>
            <b>
              {copy.groups?.length ?? 0} 组 · {count} 项
            </b>
            {options.template
              ? " · 正文留空"
              : !!disabled && ` · 含 ${disabled} 项已关闭`}
            {!!personal && <em>含 {personal} 项私人内容</em>}
            {partialLink && <em>联动组只选了部分条目</em>}
          </>
        ) : (
          "请选择条目或空组。"
        )}
      </div>
      <div className="groupBottom">
        <button
          className="previewShare"
          aria-pressed={preview}
          disabled={busy || !selected.size}
          onClick={() => showPreview(!preview)}
        >
          <Eye />
          {preview ? "返回选择" : "预览 JSON"}
        </button>
        <button disabled={busy} onClick={close}>
          取消
        </button>
        <button
          className="primary saveShare"
          disabled={busy || !selected.size}
          onClick={save}
        >
          <Download />
          {busy ? "正在保存…" : "保存 JSON"}
        </button>
      </div>
    </dialog>
  );
}
