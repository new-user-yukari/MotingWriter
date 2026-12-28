import { useState } from "react";
import { RefreshCw, Star, Check, RotateCcw } from "lucide-react";
import { reasons, type Version } from "./revisions";
import type { ComparisonView, DiffBit } from "./versionDiff";
import "./versionReview.css";
const send = window.tool.send;
export function VersionLabel({
  version,
  close,
}: {
  version: Version;
  close: () => void;
}) {
  const [name, edit] = useState(version.label ?? "");
  function save(label: string | null) {
    send({ type: "keepVersion", key: version.key, label });
    close();
  }
  return (
    <dialog
      className="entryDialog keepDialog"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <h3>
        <Star /> {version.label ? "编辑星标版本" : "命名并保留这个版本"}
      </h3>
      <p>
        {new Date(version.at).toLocaleString("zh-CN")} ·{" "}
        {reasons[version.reason]}
      </p>
      <input
        autoFocus
        aria-label="版本名称"
        value={name}
        placeholder="例如，第一版完稿"
        maxLength={60}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && name.trim())
            save(name.trim());
        }}
      />
      <p>星标版本不参与自动清理。取消星标后重新按时间轮换。</p>
      <div>
        {version.label && (
          <button className="unkeep" onClick={() => save(null)}>
            取消星标
          </button>
        )}
        <button onClick={close}>返回</button>
        <button
          className="primary saveKeep"
          disabled={!name.trim()}
          onClick={() => save(name.trim())}
        >
          保存星标
        </button>
      </div>
    </dialog>
  );
}
const size = 40;
type Change = Exclude<DiffBit, { same: string }>;
function changes(bits: DiffBit[]) {
  return bits.filter((b): b is Change => "id" in b);
}
export function VersionReview({
  data,
  versions,
  source,
  chapter,
  compare,
}: {
  data: ComparisonView;
  versions: Version[];
  source: Version;
  chapter: string;
  compare: (key: string) => void;
}) {
  const [picked, pick] = useState(new Set<number>()),
    [confirm, ask] = useState(false),
    [page, turn] = useState(0);
  const { rows, against, locked, issue, rough } = data;
  const start = page * size;
  const current = rows.slice(start, start + size);
  const selection = rows
    .flatMap((r) => changes(r.bits))
    .filter((bit) => picked.has(bit.id));
  const affected = selection.some((bit) => bit.notes > 0);
  const target = against ? "对照版" : "当前稿";
  const flip = (bits: Change[]) => {
    if (locked) return;
    const set = new Set(picked),
      clear = bits.every((b) => set.has(b.id));
    for (const bit of bits)
      if (clear) set.delete(bit.id);
      else set.add(bit.id);
    pick(set);
  };
  return (
    <div className="versionReview">
      <div className="diffTools">
        <span>对比对象</span>
        <select
          aria-label="对照目标"
          value={against}
          onChange={(e) => compare(e.target.value)}
        >
          <option value="">当前稿件</option>
          {versions
            .filter((v) => v.key !== source.key)
            .map((v) => (
              <option key={v.key} value={v.key}>
                {v.label ? `★ ${v.label}` : reasons[v.reason]} ·{" "}
                {new Date(v.at).toLocaleString("zh-CN")}
              </option>
            ))}
        </select>
        <button title="刷新对比" onClick={() => compare(against)}>
          <RefreshCw />
        </button>
      </div>
      {issue ? (
        <p className="warning">{issue}</p>
      ) : (
        <>
          <div className="diffLegend">
            <b>{rows.length} 段有变化</b>
            <span>所选版 → {target}</span>
            <span className="plusCount">新增 {data.added} 字</span>
            <span className="minusCount">删除 {data.removed} 字</span>
          </div>
          {locked && (
            <small className="diffLock">
              {against
                ? "两个历史版本仅供对照。选择「当前稿件」可局部恢复。"
                : "此章已启用定稿保护，解除后刷新对比即可恢复。"}
            </small>
          )}
          <div className="scroll diffRows" key={page}>
            {!rows.length && (
              <div className="diffEmpty">
                <Check />
                两份{rough ? "粗稿" : "正文"}的文字相同
              </div>
            )}
            {current.map(({ oldLine, nowLine, bits, context }, index) => {
              const pieces = changes(bits),
                all = pieces.every((b) => picked.has(b.id)),
                some = pieces.some((b) => picked.has(b.id));
              const type = !oldLine ? "add" : !nowLine ? "remove" : "edit";
              return (
                <div
                  className="diffRow"
                  key={start + index}
                  data-kind={type}
                  data-picked={some}
                >
                  <label className="diffHead">
                    {!locked && (
                      <input
                        aria-label={`选择第 ${start + index + 1} 项差异`}
                        type="checkbox"
                        checked={all}
                        ref={(el) => {
                          if (el) el.indeterminate = some && !all;
                        }}
                        onChange={() => flip(pieces)}
                      />
                    )}
                    <b>{{ add: "新增", remove: "删除", edit: "改写" }[type]}</b>
                    <span>
                      {oldLine ? `所选版第 ${oldLine} 段` : ""}
                      {oldLine && nowLine ? " → " : ""}
                      {nowLine ? `${target}第 ${nowLine} 段` : ""}
                    </span>
                    {pieces.some((b) => b.notes > 0) && !locked && (
                      <em>涉及标记</em>
                    )}
                  </label>
                  <div className="diffText">
                    {bits.map((bit, i) => {
                      if ("same" in bit) return <span key={i}>{bit.same}</span>;
                      const content = (
                        <>
                          {(bit.old || type === "remove") && (
                            <del>{bit.old || "〔空段〕"}</del>
                          )}
                          {(bit.now || type === "add") && (
                            <ins>{bit.now || "〔空段〕"}</ins>
                          )}
                        </>
                      );
                      return locked ? (
                        <span key={i}>{content}</span>
                      ) : (
                        <button
                          key={i}
                          type="button"
                          className="diffPiece"
                          title="单独选择这处改动"
                          aria-pressed={picked.has(bit.id)}
                          onClick={() => flip([bit])}
                        >
                          {content}
                        </button>
                      );
                    })}
                  </div>
                  {type === "remove" && (
                    <small>
                      {context
                        ? `位于「${context}」之前`
                        : context === ""
                          ? "位于空段之前"
                          : "位于章末"}
                    </small>
                  )}
                </div>
              );
            })}
          </div>
          {rows.length > size && (
            <div className="diffPages">
              <button disabled={!page} onClick={() => turn(page - 1)}>
                上一页
              </button>
              {page + 1} / {Math.ceil(rows.length / size)}
              <button
                disabled={start + size >= rows.length}
                onClick={() => turn(page + 1)}
              >
                下一页
              </button>
            </div>
          )}
          {!locked && !!rows.length && (
            <div className="diffBottom">
              <small>
                {picked.size
                  ? `已选 ${picked.size} 处`
                  : "勾选整段差异，或点击高亮文字单独选择"}
              </small>
              {!!picked.size && (
                <button onClick={() => pick(new Set())}>清空</button>
              )}
              <button
                className="primary recoverParts"
                disabled={!picked.size}
                onClick={() => ask(true)}
              >
                <RotateCcw />
                恢复所选
              </button>
            </div>
          )}
        </>
      )}
      {confirm && (
        <dialog
          className="entryDialog revisionConfirm"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => ask(false)}
        >
          <h3>恢复选中的 {picked.size} 处改动？</h3>
          <p>
            将《{chapter}》的{rough ? "粗稿" : "正文"}选中部分恢复到
            {source.label
              ? `「${source.label}」`
              : new Date(source.at).toLocaleString("zh-CN")}
            。红色内容会放回，绿色内容会移除。其余修改保留。
          </p>
          <p className={affected ? "warning" : ""}>
            {affected ? "受影响的批注和书签将移至「待确认」。" : ""}
            不导入旧版批注。写入前会自动备份。
          </p>
          <div>
            <button autoFocus onClick={() => ask(false)}>
              取消
            </button>
            <button
              className="primary acceptParts"
              onClick={() => {
                ask(false);
                send({
                  type: "restoreParts",
                  token: data.token,
                  ids: [...picked],
                });
              }}
            >
              确认恢复
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
