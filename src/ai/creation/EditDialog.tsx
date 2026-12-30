import { HelpTip } from "../../tutorial/HelpTip";
import { useState, useRef, useLayoutEffect, useMemo } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FilePenLine,
  Settings2,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import {
  editTransaction,
  differences,
  parseSuggestions,
  touches,
  type EditTarget,
  type Suggestion,
} from "./coedit";
import {
  builtins,
  freshCommand,
  importCommand,
  sources,
  checkCommands,
  type QuickEdit,
} from "./quickEdits";
import { editRequest } from "./editRequest";
import type { Book } from "../../library/shelf";
import type { ModelView } from "../models/profiles";
import "./coedit.css";
const api = window.desk;
export type EditSession = {
  whole: EditTarget;
  selection?: EditTarget;
  command: QuickEdit;
  useSelection: boolean;
};
function Sources({
  cmd,
  edit,
  models,
}: {
  cmd: QuickEdit;
  edit: (v: QuickEdit) => void;
  models: ModelView;
}) {
  return (
    <>
      <label className="ceModel">
        请求模型
        <select
          aria-label="改稿模型"
          value={cmd.model}
          onChange={(e) => edit({ ...cmd, model: e.target.value })}
        >
          <option value="">
            跟随创作 · {models.creationModel || "尚未配置"}
          </option>
          {cmd.model && !models.profiles.some((p) => p.id === cmd.model) && (
            <option value={cmd.model} disabled>
              原配置已移除
            </option>
          )}
          {models.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.model}
            </option>
          ))}
        </select>
      </label>
      <div className="ceSources">
        {sources.map((s) => (
          <label key={s}>
            <input
              type="checkbox"
              checked={cmd.refs.includes(s)}
              onChange={(e) =>
                edit({
                  ...cmd,
                  refs: e.target.checked
                    ? [...cmd.refs, s]
                    : cmd.refs.filter((r) => r !== s),
                })
              }
            />
            {s}
          </label>
        ))}
      </div>
      <small>
        前后文只用于选段或单处修改，各取约 400
        字符。近期记忆取最近三章有效事实。工坊可能含已启用的整章样本。
      </small>
    </>
  );
}
function QuickManager({
  commands,
  save,
  back,
  models,
  dirty,
}: {
  commands: QuickEdit[];
  save: (list: QuickEdit[]) => void;
  back: (cmd?: QuickEdit) => void;
  models: ModelView;
  dirty: (v: boolean) => void;
}) {
  const [item, set] = useState(() => commands[0] ?? freshCommand()),
    [msg, tell] = useState(""),
    [modified, mark] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const saved = commands.some((c) => c.id === item.id);
  const change = (cmd: QuickEdit) => {
    set(cmd);
    mark(true);
    dirty(true);
    tell("");
  };
  const leave = () => !modified || confirm("放弃尚未保存的指令修改？");
  function open(cmd: QuickEdit) {
    set(cmd);
    mark(false);
    dirty(false);
    tell("");
  }
  function write(remove = false) {
    const cmd = { ...item, name: item.name.trim(), prompt: item.prompt.trim() };
    const next = remove
      ? commands.filter((c) => c.id !== cmd.id)
      : saved
        ? commands.map((c) => (c.id === cmd.id ? cmd : c))
        : [...commands, cmd];
    try {
      const issue = checkCommands(next);
      if (issue) throw Error(issue);
      save(next);
      open(remove ? (next[0] ?? freshCommand()) : cmd);
      tell(remove ? "已删除。" : "已保存本书指令。");
    } catch (e) {
      tell(String(e));
    }
  }
  return (
    <div className="ceManage">
      <div className="ceRow">
        <button onClick={() => leave() && back()}>
          <ChevronLeft />
          返回改稿
        </button>
        <b>本书快捷指令</b>
        <button
          className="ceNew"
          onClick={() => leave() && open(freshCommand())}
        >
          ＋ 新建
        </button>
        <button onClick={() => leave() && file.current?.click()}>导入</button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 200000) throw Error("文件过大。");
              change(importCommand(await f.text(), commands));
              tell("已载入预览。请核对内容、快捷键及引用范围，保存后生效。");
            } catch (err) {
              tell(String(err));
            }
          }}
        />
        <button
          disabled={!saved || modified}
          onClick={async () => {
            try {
              if (await api.exportCommand(item))
                tell("已导出。模型绑定仅在本机保留。");
            } catch {
              tell("导出失败，请选择未使用的文件名和应用数据目录之外的位置。");
            }
          }}
        >
          导出
        </button>
      </div>
      <div className="ceManageGrid">
        <div className="ceLibrary">
          {commands.map((c) => (
            <button
              key={c.id}
              aria-pressed={item.id === c.id}
              onClick={() => leave() && open(c)}
            >
              {c.name}
              <small>{c.key && `Ctrl+Alt+${c.key}`}</small>
            </button>
          ))}
          {!commands.length && <small>保存后可在编辑器快捷调用。</small>}
        </div>
        <div className="ceFields">
          <div className="ceRow">
            <label>
              名称
              <input
                aria-label="指令名称"
                maxLength={50}
                placeholder="例如，保留潜台词"
                value={item.name}
                onChange={(e) => change({ ...item, name: e.target.value })}
              />
            </label>
            <label>
              写作台快捷键
              <select
                aria-label="指令快捷键"
                value={item.key}
                onChange={(e) => change({ ...item, key: e.target.value })}
              >
                <option value="">不绑定</option>
                {Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", (key) => (
                  <option key={key} value={key}>
                    Ctrl+Alt+{key}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            修改指令
            <textarea
              aria-label="修改指令"
              rows={5}
              value={item.prompt}
              maxLength={16000}
              placeholder="只删去对白后重复解释同一情绪的旁白。"
              onChange={(e) => change({ ...item, prompt: e.target.value })}
            />
          </label>
          <Sources cmd={item} edit={change} models={models} />
          <div className="ceRow">
            {saved && (
              <button
                onClick={() => confirm("删除这条快捷指令？") && write(true)}
              >
                删除
              </button>
            )}
            <span className="ceGrow" />
            <button className="ceSaveCommand" onClick={() => write()}>
              保存指令
            </button>
            <button
              className="cePrimary"
              disabled={!saved || modified}
              onClick={() => back(item)}
            >
              使用这条指令
            </button>
          </div>
          {msg && <p role="status">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
function Markup({ row }: { row: Suggestion }) {
  const changes = useMemo(
    () => differences(row.before, row.after),
    [row.before, row.after],
  );
  return (
    <div className="ceDiff">
      {changes.map((d, i) =>
        d.kind === "add" ? (
          <ins key={i}>{d.text}</ins>
        ) : d.kind === "remove" ? (
          <del key={i}>{d.text}</del>
        ) : (
          <span key={i}>{d.text}</span>
        ),
      )}
    </div>
  );
}
export function EditDialog({
  session,
  preset,
  configure,
  book,
  models,
  stale,
  close,
  write,
  saveCommands,
}: {
  session: EditSession;
  preset: import("../prompts/prompts").PromptPreset;
  configure: () => void;
  book: Book;
  models: ModelView;
  stale: boolean;
  close: () => void;
  write: (target: EditTarget, rows: Suggestion[]) => void;
  saveCommands: (list: QuickEdit[]) => void;
}) {
  const box = useRef<HTMLDialogElement>(null),
    job = useRef(""),
    dirty = useRef(false);
  const [reading, read] = useState(false);
  const [partial, scope] = useState(session.useSelection),
    [cmd, set] = useState(session.command),
    [management, manage] = useState(false),
    [rows, show] = useState<Suggestion[]>([]),
    [warnings, warn] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [error, report] = useState(""),
    [editing, focus] = useState(-1),
    [follow, ask] = useState(""),
    [page, move] = useState(0),
    [reviewed, stamp] = useState("");
  const target =
    partial && session.selection ? session.selection : session.whole;
  const commands =
    book.quickEdits && !checkCommands(book.quickEdits) ? book.quickEdits : [];
  const model = cmd.model
    ? models.profiles.find((p) => p.id === cmd.model)?.model
    : models.creationModel;
  const request = (item?: Suggestion, extra = "") =>
    editRequest(book, target, cmd, item, extra, preset);
  const payload = request();
  const signature = JSON.stringify(payload);
  const changed = stale || (!!reviewed && signature !== reviewed);
  const accepted = rows.filter(
    (r) => r.choice === "接受" && r.before !== r.after,
  );
  const noteCount = target.notes.filter((n) =>
    accepted.some((r) => touches(r, n)),
  ).length;
  useLayoutEffect(() => {
    box.current?.showModal();
    return () => {
      if (job.current) api.chatStop(job.current);
      job.current = "";
    };
  }, []);
  function leave() {
    if (
      (busy || dirty.current || rows.length) &&
      !confirm("关闭会停止当前请求并放弃未写入的修改，确定关闭？")
    )
      return;
    close();
  }
  function patch(i: number, p: Partial<Suggestion>) {
    show((current) => current.map((r, j) => (i === j ? { ...r, ...p } : r)));
  }
  function cancel() {
    if (job.current) api.chatStop(job.current);
    job.current = "";
    wait(false);
    report("已停止，原稿未改变。");
  }
  function setup() {
    if (rows.length && !confirm("返回设置会放弃本轮建议，继续吗？")) return;
    read(false);
    show([]);
    warn([]);
    stamp("");
    report("");
    focus(-1);
    move(0);
    ask("");
  }
  async function generate(i = -1) {
    if (
      busy ||
      job.current ||
      changed ||
      !model ||
      !cmd.prompt.trim() ||
      !target.lines.length
    )
      return;
    const row = rows[i],
      messages = row ? request(row, follow) : payload;
    if (messages.reduce((n, m) => n + m.content.length, 0) > 980000)
      return report("请求过长，请缩小改稿范围或减少参考资料。");
    const id = crypto.randomUUID();
    job.current = id;
    wait(true);
    report("");
    try {
      const raw = await api.chatAsk(id, messages, "协同改稿", cmd.model);
      if (job.current !== id) return;
      if (row) {
        const parsed = parseSuggestions(raw, [
          { number: row.number, start: row.from, text: row.before },
        ]);
        if (
          parsed.edits.length !== 1 ||
          parsed.edits[0].before !== row.before ||
          parsed.warnings.length
        )
          throw Error("模型未返回匹配这一处的建议，已保留当前改文。");
        patch(i, {
          after: parsed.edits[0].after,
          reason: parsed.edits[0].reason,
          choice: "待定",
        });
        ask("");
      } else {
        const parsed = parseSuggestions(raw, target.lines);
        show(parsed.edits);
        warn(parsed.warnings);
        stamp(parsed.edits.length ? signature : "");
        if (!parsed.edits.length)
          report(
            parsed.warnings.length
              ? "没有通过原文核对的建议，请查看跳过原因。"
              : "模型未提出需要修改的地方。",
          );
      }
    } catch (e) {
      if (job.current === id) report(String(e));
    } finally {
      if (job.current === id) {
        job.current = "";
        wait(false);
      }
    }
  }
  const problems = warnings.length ? (
    <details className="ceWarnings">
      <summary>跳过 {warnings.length} 条无法安全定位的建议</summary>
      {warnings.map((w, i) => (
        <div key={i}>{w}</div>
      ))}
    </details>
  ) : null;
  const apply = () => {
    if (!accepted.length || changed || busy) return;
    if (
      !confirm(
        `将 ${accepted.length} 处已接受的修改写入「${target.title}」${target.rough ? "粗稿" : "正文"}？其余建议不会写入。${noteCount ? `${noteCount} 条受影响的批注将移至待确认。` : ""}写入前会备份。`,
      )
    )
      return;
    try {
      write(target, rows);
    } catch (e) {
      report(String(e));
    }
  };
  const pages = Math.ceil(rows.length / 12);
  function manuscript() {
    try {
      const doc =
        accepted.length && !changed
          ? editTransaction(target, rows).doc
          : target.doc;
      return doc.textBetween(0, doc.content.size, "\n", "\n");
    } catch (err) {
      return String(err);
    }
  }
  return (
    <dialog
      ref={box}
      className="ceDialog"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="ceRow ceHead">
        <FilePenLine />
        <b>协同改稿</b>
        <HelpTip topic="editing" />
        <small>
          {target.title} · {target.rough ? "粗稿" : "正文"} ·{" "}
          {target.selection ? "选段" : "本章"}
        </small>
        <button
          type="button"
          disabled={busy}
          className="ceConfigure"
          onClick={configure}
        >
          模型设置
        </button>
        <button title="关闭协同改稿" onClick={leave}>
          <X />
        </button>
      </div>
      {management ? (
        <QuickManager
          commands={commands}
          models={models}
          save={saveCommands}
          dirty={(x) => (dirty.current = x)}
          back={(c) => {
            if (c) set(c);
            manage(false);
            dirty.current = false;
            report("");
          }}
        />
      ) : !rows.length ? (
        <div className="ceSetup">
          <div className="ceRow">
            <div className="ceSwitch">
              <button
                disabled={busy}
                aria-pressed={!partial}
                onClick={() => scope(false)}
              >
                本章
              </button>
              <button
                disabled={busy || !session.selection}
                aria-pressed={partial}
                onClick={() => scope(true)}
              >
                仅选段
              </button>
            </div>
            <small>{target.lines.length} 个非空段落</small>
            <button
              disabled={busy}
              className="ceManageButton"
              onClick={() => manage(true)}
            >
              <Settings2 />
              管理指令
            </button>
          </div>
          <fieldset disabled={busy}>
            <label>
              快捷指令
              <select
                aria-label="快捷指令"
                value={cmd.id}
                onChange={(e) => {
                  const c = [...builtins, ...commands].find(
                    (c) => c.id === e.target.value,
                  );
                  if (c) {
                    set(c);
                    report("");
                    warn([]);
                  }
                }}
              >
                <optgroup label="内置">
                  {builtins.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                {!!commands.length && (
                  <optgroup label="本书">
                    {commands.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.key && ` · Ctrl+Alt+${c.key}`}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label>
              希望改动哪些地方？
              <textarea
                className="cePrompt"
                aria-label="改稿要求"
                autoFocus
                rows={4}
                value={cmd.prompt}
                onChange={(e) => set({ ...cmd, prompt: e.target.value })}
                placeholder="例如，让两人的对白更自然，删掉重复的解释，保留其他段落和结尾。"
              />
            </label>
            <details>
              <summary>
                模型与参考资料 · {model || "未配置"} · {cmd.refs.length} 项
              </summary>
              <Sources cmd={cmd} edit={set} models={models} />
            </details>
            <details>
              <summary>
                查看完整发送内容 ·{" "}
                {payload
                  .reduce((n, m) => n + m.content.length, 0)
                  .toLocaleString()}{" "}
                字符
              </summary>
              <pre>{payload.map((m) => m.content).join("\n\n")}</pre>
            </details>
          </fieldset>
          {problems}
        </div>
      ) : (
        <>
          <div className="ceRow ceReviewTools">
            <b>{reading ? "通读本章" : "修改建议 · " + rows.length}</b>
            {!reading && (
              <small>
                <del>删除</del>　<ins>新增</ins>
              </small>
            )}
            <span className="ceGrow" />
            <button
              className="ceRead"
              disabled={busy || (changed && !reading)}
              onClick={() => read(!reading)}
            >
              {reading ? "返回逐处审核" : "通读已选"}
            </button>
            <button
              disabled={busy}
              className="ceAll"
              onClick={() => show(rows.map((r) => ({ ...r, choice: "接受" })))}
            >
              全部接受
            </button>
            <button
              disabled={busy}
              className="ceNone"
              onClick={() => show(rows.map((r) => ({ ...r, choice: "拒绝" })))}
            >
              全部拒绝
            </button>
          </div>
          {reading ? (
            <div className="ceReadBody">
              <small>
                {changed
                  ? "原稿已变动，显示当时原文"
                  : `预览已接受的 ${accepted.length} 处修改，其余保留原文。`}
              </small>
              <div>{manuscript()}</div>
            </div>
          ) : (
            <div className="ceList" key={page}>
              {problems}
              {rows.slice(page * 12, page * 12 + 12).map((row, k) => {
                const i = k + page * 12;
                return (
                  <div
                    key={row.from}
                    data-choice={row.choice}
                    className="ceChange"
                  >
                    <div className="ceRow">
                      <b>第 {row.number} 段</b>
                      <small>{row.reason}</small>
                      <span className="ceBadge">{row.choice}</span>
                    </div>
                    <Markup row={row} />
                    {editing === i && (
                      <div className="ceAdjust">
                        <label>
                          编辑改文 · 留空即删除原句
                          <textarea
                            aria-label="编辑改文"
                            disabled={busy}
                            value={row.after}
                            rows={3}
                            onChange={(e) =>
                              patch(i, {
                                after: e.target.value,
                                choice: "待定",
                              })
                            }
                          />
                        </label>
                        <div className="ceRow">
                          <input
                            aria-label="单处追加要求"
                            disabled={busy}
                            placeholder="可补充要求，如保留原来的称呼"
                            value={follow}
                            onChange={(e) => ask(e.target.value)}
                          />
                          <button
                            className="ceRetry"
                            disabled={busy || changed}
                            onClick={() => generate(i)}
                          >
                            {follow.trim() ? "继续修改" : "重新修改此处"}
                          </button>
                        </div>
                        <details>
                          <summary>核对本次单处请求</summary>
                          <pre>
                            {request(row, follow)
                              .map((m) => m.content)
                              .join("\n\n")}
                          </pre>
                        </details>
                      </div>
                    )}
                    <div className="ceRow ceActions">
                      <button
                        className="ceEdit"
                        disabled={busy}
                        onClick={() => {
                          focus(editing === i ? -1 : i);
                          ask("");
                        }}
                      >
                        {editing === i ? "收起编辑" : "编辑 / 继续修改"}
                      </button>
                      <button
                        className="ceReject"
                        disabled={busy}
                        aria-pressed={row.choice === "拒绝"}
                        onClick={() =>
                          patch(i, {
                            choice: row.choice === "拒绝" ? "待定" : "拒绝",
                          })
                        }
                      >
                        拒绝
                      </button>
                      <button
                        className="ceAccept"
                        disabled={busy || row.after === row.before}
                        aria-pressed={row.choice === "接受"}
                        onClick={() =>
                          patch(i, {
                            choice: row.choice === "接受" ? "待定" : "接受",
                          })
                        }
                      >
                        <Check />
                        接受
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      {!management && (
        <div className="ceFoot">
          <div className="ceStatus" role="status">
            {changed
              ? "稿件、批注或所选资料已变动，请关闭并重新改稿。"
              : error ||
                (busy
                  ? "正在请求模型…"
                  : !model
                    ? "请先配置模型，或在本页选择可用的模型。"
                    : !target.lines.length
                      ? "当前范围没有可修改的文字。"
                      : rows.length
                        ? `已接受 ${accepted.length} 处 · ${noteCount} 条批注需核对`
                        : "手动请求一次模型，可能产生费用。建议需确认后才会写入。")}
          </div>
          {busy ? (
            <button className="ceStop" onClick={cancel}>
              <Square />
              停止
            </button>
          ) : rows.length ? (
            <>
              {!reading && pages > 1 && (
                <div className="ceRow">
                  <button
                    title="上一页"
                    disabled={!page}
                    onClick={() => move(page - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  {page + 1}/{pages}
                  <button
                    title="下一页"
                    disabled={page + 1 >= pages}
                    onClick={() => move(page + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
              <button onClick={setup}>返回设置</button>
              <button
                className="cePrimary ceApply"
                disabled={changed || !accepted.length}
                onClick={apply}
              >
                写入已接受的修改
              </button>
            </>
          ) : (
            <button
              className="cePrimary ceRun"
              disabled={
                !cmd.prompt.trim() || !model || changed || !target.lines.length
              }
              onClick={() => generate()}
            >
              <Sparkles />
              生成修改建议
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}
