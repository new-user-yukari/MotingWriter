import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Download, X } from "lucide-react";
import type { Schema } from "@tiptap/pm/model";
import type { Book } from "../library/shelf";
import {
  formats,
  initialOutput,
  initialRange,
  publication,
  progressKey,
  rangeInfo,
  restoreSpot,
  type ReadingRange,
  type OutputSettings,
  type ReadingSpot,
} from "./edition";
import { ContinuousReader, type ReaderActions } from "./ContinuousReader";
import "./edition.css";

const scopes = {
  book: "全书",
  volume: "分卷",
  range: "指定范围",
  chapter: "单章",
} as const;
function initialSelection(book: Book, rough: boolean, read: boolean) {
  const base = initialRange(book, rough);
  if (read)
    try {
      const last = JSON.parse(
        localStorage.getItem("loreweaver.lastRead." + book.id) ?? "null",
      );
      if (
        last &&
        Object.hasOwn(scopes, last.scope) &&
        typeof last.rough === "boolean" &&
        typeof last.finals === "boolean" &&
        book.chapters.some((c) => c.id === last.first) &&
        book.chapters.some((c) => c.id === last.last) &&
        book.volumes?.some((v) => v.id === last.volume) &&
        rangeInfo(book, last).selected.length
      )
        return last as ReadingRange;
    } catch {}
  return base;
}
export function EditionDialog({
  book,
  exportProject,
  picked,
  rough,
  reading,
  close,
  schema,
  revision,
  annotate,
  edit,
}: ReaderActions & {
  book: Book;
  exportProject: (includePreset: boolean) => Promise<string>;
  picked?: string[];
  rough: boolean;
  reading: boolean;
  close: () => void;
  schema: Schema;
  revision: number;
}) {
  const [range, choose] = useState(() => ({
      ...initialSelection(book, rough, reading),
      picked,
    })),
    [settings, configure] = useState<OutputSettings>(initialOutput);
  const [includePreset, attachPreset] = useState(false);
  const [project, setProject] = useState(false);
  const [start, begin] = useState<ReadingSpot>(),
    [busy, wait] = useState(false),
    [error, tell] = useState(""),
    [saved, path] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (!start) ref.current?.showModal();
  }, [start]);
  const { selected, words, empty } = useMemo(
    () => rangeInfo(book, range),
    [book, revision, range],
  );
  const key = progressKey(book.id, range);
  let resume: ReadingSpot | undefined;
  if (reading && !start)
    try {
      resume = restoreSpot(localStorage.getItem(key), selected);
    } catch {}
  const current = book.chapters[book.index];
  const chapterChoices = () =>
    book.chapters.map((c, i) => (
      <option key={c.id} value={c.id}>
        {i + 1} · {c.title || "未命名章节"}
      </option>
    ));
  const patch = (p: Partial<ReadingRange>) => {
    choose({ ...range, ...p });
    path("");
    tell("");
  };
  const output = (p: Partial<OutputSettings>) => {
    configure({ ...settings, ...p });
    path("");
    tell("");
  };
  function read(spot: ReadingSpot) {
    try {
      localStorage.setItem(
        "loreweaver.lastRead." + book.id,
        JSON.stringify(range),
      );
    } catch {}
    begin(spot);
  }
  async function publish() {
    if ((!project && !selected.length) || busy) return;
    tell("");
    path("");
    wait(true);
    try {
      const result = project
        ? await exportProject(includePreset)
        : await window.desk.exportEdition(
            publication(book, range, settings, schema),
          );
      if (result) path(result);
    } catch (e) {
      tell(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  }
  if (start)
    return (
      <ContinuousReader
        book={book}
        range={range}
        chapters={selected}
        initial={start}
        schema={schema}
        annotate={annotate}
        edit={edit}
        close={close}
        options={() => begin(undefined)}
      />
    );
  return (
    <dialog
      className="editionDialog"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="ednTop">
        {reading ? <BookOpen /> : <Download />}
        <b>{reading ? "连续阅读" : "导出作品"}</b>
        <button aria-label="关闭范围设置" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <fieldset disabled={busy}>
        {!reading && (
          <div className="ednLine">
            <strong>格式</strong>
            <select
              aria-label="导出格式"
              value={project ? "mtw" : settings.format}
              onChange={(e) => {
                const value = e.target.value;
                setProject(value === "mtw");
                attachPreset(false);
                output(
                  value === "mtw"
                    ? {}
                    : { format: value as OutputSettings["format"] },
                );
              }}
            >
              {!picked && <option value="mtw">墨汀完整作品（.mtw）</option>}
              {Object.entries(formats).map(([ext, name]) => (
                <option key={ext} value={ext}>
                  {name}（.{ext}）
                </option>
              ))}
            </select>
          </div>
        )}
        {project ? (
          <>
            <div className="ednSummary projectSummary">
              <b>
                《{book.title}》 · 全书 {book.chapters.length} 章
              </b>
              <span>正文、粗稿、批注与书签、封面和章节进度</span>
              <span>大纲、人物与认知、世界观、剧情线、伏笔、时间轴和摘要</span>
              <span>AI 对话、创作草稿和说话人格</span>
              <span>写作统计、版本历史和回收站</span>
            </div>
            <div className="projectPreset">
              <label>
                <input
                  type="checkbox"
                  checked={includePreset}
                  onChange={(e) => {
                    attachPreset(e.target.checked);
                    path("");
                    tell("");
                  }}
                />
                附带本书的自定义提示词预设
              </label>
              <small className={includePreset ? "ednWarn" : ""}>
                {includePreset
                  ? "包含当前预设的私人项和关闭项，也保留各版草稿生成时的提示词。"
                  : "导出副本使用内置默认预设，创作草稿保留文字并改用默认提示词。"}
              </small>
            </div>
            <div className="projectHint">
              导出前会保存当前进度。请等待生成结束再导出，可从书架「导入
              MTW」继续写作。
            </div>
            <small className="ednWarn">
              文件未加密，含私人对话和历史内容。不会打包模型配置、API
              密钥或其他作品。
            </small>
          </>
        ) : (
          <>
            <div className="ednLine">
              <strong>稿件</strong>
              <div className="ednSwitch">
                {["正文", "粗稿"].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={range.rough === !!i}
                    onClick={() => patch({ rough: !!i })}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <label>
                <input
                  className="onlyFinals"
                  type="checkbox"
                  checked={range.finals}
                  onChange={(e) => patch({ finals: e.target.checked })}
                />
                仅已定稿
              </label>
            </div>
            {picked ? (
              <div className="ednLine">
                <strong>范围</strong>
                <span>已勾选 {picked.length} 章 · 按目录顺序导出</span>
              </div>
            ) : (
              <div className="ednLine">
                <strong>范围</strong>
                <div className="ednSwitch">
                  {(Object.keys(scopes) as ReadingRange["scope"][]).map(
                    (scope) => (
                      <button
                        key={scope}
                        data-scope={scope}
                        aria-pressed={range.scope === scope}
                        onClick={() => patch({ scope })}
                      >
                        {scopes[scope]}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}
            {range.scope === "volume" && (
              <select
                aria-label="选择分卷"
                value={range.volume}
                onChange={(e) => patch({ volume: e.target.value })}
              >
                {book.volumes?.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title || "未命名卷"}
                  </option>
                ))}
              </select>
            )}
            {(range.scope === "chapter" || range.scope === "range") && (
              <div className="ednBounds">
                <select
                  aria-label="起始章节"
                  value={range.first}
                  onChange={(e) => patch({ first: e.target.value })}
                >
                  {chapterChoices()}
                </select>
                {range.scope === "range" && (
                  <>
                    至
                    <select
                      aria-label="结束章节"
                      value={range.last}
                      onChange={(e) => patch({ last: e.target.value })}
                    >
                      {chapterChoices()}
                    </select>
                  </>
                )}
              </div>
            )}
            {!reading && (
              <>
                <div className="ednChecks">
                  {(
                    [
                      ["volumes", "包含卷名"],
                      ["headings", "包含章名"],
                      ["split", "每章单独导出"],
                      ["notes", "附带章末批注与书签"],
                    ] as const
                  ).map(([k, t]) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        data-option={k}
                        checked={settings[k]}
                        onChange={(e) => output({ [k]: e.target.checked })}
                      />
                      {t}
                    </label>
                  ))}
                </div>
                {settings.notes && (
                  <small className="ednWarn">
                    会包含已关联的原句、书签和批注内容，包括已处理的记录。分享前请核对。
                  </small>
                )}
              </>
            )}
            <div className="ednSummary">
              {selected.length ? (
                <>
                  <b>
                    {range.rough ? "粗稿" : "正文"} · {selected.length} 章　
                    {words.toLocaleString()} 字
                  </b>
                  <span>
                    {selected[0].title}
                    {selected.length > 1 ? " — " + selected.at(-1)!.title : ""}
                  </span>
                  {empty > 0 && (
                    <small>
                      包含 {empty} 个空章{range.rough ? "，不会用正文补齐" : ""}
                      。
                    </small>
                  )}
                  {reading && resume && (
                    <small>
                      上次读到《
                      {selected.find((c) => c.id === resume!.chapter)?.title}》
                    </small>
                  )}
                  {!reading && (
                    <small>
                      {settings.split
                        ? `将在所选目录中新建文件夹，写入 ${selected.length} 个文件。`
                        : "合并为一个文件，按目录顺序排列。"}
                      不包含大纲、设定或对话。
                    </small>
                  )}
                </>
              ) : (
                <span>所选范围没有章节，请核对起止顺序和定稿筛选。</span>
              )}
            </div>
          </>
        )}
        {error && (
          <div className="ednWarn" role="alert">
            {error}
          </div>
        )}
        {saved && (
          <div className="ednSaved" role="status">
            已保存至 {saved}
          </div>
        )}
        <div className="ednFoot">
          {reading ? (
            <>
              {selected.includes(current) && current !== selected[0] && (
                <button
                  onClick={() =>
                    read({ chapter: current.id!, paragraph: -1, fraction: 0 })
                  }
                >
                  从当前章读
                </button>
              )}
              <button
                className={resume ? "readStart" : "readStart primaryEdition"}
                disabled={!selected.length}
                onClick={() =>
                  read({ chapter: selected[0].id!, paragraph: -1, fraction: 0 })
                }
              >
                从头通读
              </button>
              {resume && (
                <button
                  className="readResume primaryEdition"
                  onClick={() => read(resume!)}
                >
                  继续阅读
                </button>
              )}
            </>
          ) : (
            <>
              <button onClick={close}>{saved ? "完成" : "取消"}</button>
              <button
                className="primaryEdition publishNow"
                disabled={!project && !selected.length}
                onClick={publish}
              >
                {busy
                  ? "正在导出…"
                  : project
                    ? "保存并导出 MTW"
                    : settings.split
                      ? "选择导出目录"
                      : "选择保存位置"}
              </button>
            </>
          )}
        </div>
      </fieldset>
    </dialog>
  );
}
