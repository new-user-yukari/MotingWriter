import { TaskModel } from "../models/TaskModel";
import { HelpTip } from "../../tutorial/HelpTip";
import { BatchScope } from "./BatchScope";
import { CompositionPreview } from "./CompositionPreview";
import { WritingReview } from "./WritingReview";
import {
  WorkBar,
  WorkReview,
  WorkHistory,
  WorkSteps,
  ScopePicker,
} from "./WorkReview";
import { TokenAnalysis } from "../models/TokenAnalysis";
import { SourcePicker } from "./SourcePicker";
import { useLayoutEffect, useState, useRef, type ReactNode } from "react";
import {
  ArrowUp,
  ChevronDown,
  GitBranch,
  SlidersHorizontal,
  AtSign,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Drama,
  FileText,
  History,
  MessageCircle,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X,
  Library,
  NotebookPen,
} from "lucide-react";
import {
  chatLimits,
  chosen,
  type Action,
  type ChatView,
  type Post,
} from "./chatModel";
import { chatFixed, fixedLabel, type ChatSource } from "./chatSources";
import "./chat.css";
import { CaptureMenu, type Take } from "./CaptureMenu";
import { SamplingPanel, ReplyUsage } from "../models/SamplingPanel";
import { parameterText } from "../models/sampling";
import { ReadingScope, ReaderReviews } from "./ReaderPanels";
import { MemoryPicker } from "../../story/MemoryPicker";
import { MessagesSquare } from "lucide-react";

type Props = {
  view: ChatView;
  dispatch: (action: Action) => void;
  wide?: boolean;
};
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className="talkModal"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="talkRow">
        <strong>{title}</strong>
        <button title="关闭" onClick={close}>
          <X />
        </button>
      </div>
      <div className="talkBody">{children}</div>
    </dialog>
  );
}
function SourceButton({
  source,
  position,
  dispatch,
  inline = false,
  editPrompt,
}: {
  source: ChatSource;
  position: number;
  dispatch: Props["dispatch"];
  inline?: boolean;
  editPrompt?: string;
}) {
  const [opened, show] = useState(false);
  const number = "[" + position + "]";
  const title =
    number +
    " " +
    (source.kind === "章节"
      ? source.title
      : source.kind + " · " + source.title);
  const locate = () => {
    show(false);
    if (source.resourceId) {
      window.tool.send({
        type: "goSource",
        row: {
          id: source.resourceId,
          kind: source.kind as import("./lookup").Kind,
          key: source.id,
          title: source.title,
          excerpt: source.sample ?? "",
        },
      });
      return;
    }
    dispatch({ op: "locate", source });
  };
  if (!inline && source.chapterId)
    return (
      <button
        title={"定位原文 · " + (source.excerpt || source.title)}
        onClick={locate}
      >
        <BookOpen />
        <span>{title}</span>
      </button>
    );
  if (!source.sample && !source.excerpt)
    return <span title={title}>{inline ? number : title}</span>;
  return (
    <>
      <button
        className={inline ? "talkCitation" : "talkCard"}
        title={title}
        onClick={() => show(true)}
      >
        {inline ? number : <span>{title}</span>}
      </button>
      {opened && (
        <Modal title={title} close={() => show(false)}>
          <small>本轮发送的资料节选 · 最多 320 字符</small>
          <div className="talkText talkSample">
            {source.sample || source.excerpt}
          </div>
          {(source.chapterId || source.resourceId) && (
            <button className="talkGreen" onClick={locate}>
              <BookOpen />
              {source.resourceId ? "打开资料" : "定位原文"}
            </button>
          )}
          {source.chapterId && editPrompt && (
            <button
              className="workEdit"
              onClick={() => {
                show(false);
                dispatch({ op: "workEdit", source, text: editPrompt });
              }}
            >
              转交本章协同改稿
            </button>
          )}
        </Modal>
      )}
    </>
  );
}
function SourceList({
  sources,
  dispatch,
}: {
  sources: ChatSource[];
  dispatch: Props["dispatch"];
}) {
  return (
    <div className="talkSources">
      {sources.map((source, i) => (
        <SourceButton
          key={source.id}
          source={source}
          position={i + 1}
          dispatch={dispatch}
        />
      ))}
    </div>
  );
}
function ReplyText({
  text,
  sources,
  dispatch,
}: {
  text: string;
  sources: ChatSource[];
  dispatch: Props["dispatch"];
}) {
  // Only link numbers backed by this exact reply version. Render all other model output as plain text.
  return text.split(/(\[[1-9]\d{0,4}\])/g).map((piece, i) => {
    if (i % 2 === 0) return piece;
    const position = Number(piece.slice(1, -1)),
      source = sources[position - 1];
    return source ? (
      <SourceButton
        key={i}
        source={source}
        position={position}
        dispatch={dispatch}
        editPrompt={
          source.id.startsWith("work:") && source.kind !== "批注"
            ? text
            : undefined
        }
        inline
      />
    ) : (
      piece
    );
  });
}
function HistoryList({
  view,
  dispatch,
  close,
}: {
  view: ChatView;
  dispatch: Props["dispatch"];
  close: () => void;
}) {
  const [filter, search] = useState("");
  const [editing, edit] = useState(""),
    [name, rename] = useState("");
  return (
    <div className="talkSide talkHistory">
      <div className="talkRow">
        <strong>本书对话</strong>
        <button
          className="talkGreen"
          title="新建对话"
          disabled={!!view.busy}
          onClick={() => {
            dispatch({ op: "new" });
            close();
          }}
        >
          <Plus />
          新建
        </button>
      </div>
      <input
        type="search"
        placeholder="搜索对话标题"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      <div className="talkScroll">
        {view.others
          .filter((t) => t.title.includes(filter.trim()))
          .map((t) => (
            <div
              key={t.id}
              className={
                "talkTitle " + (t.id === view.thread.id ? "isHere" : "")
              }
            >
              {editing === t.id ? (
                <>
                  <input
                    aria-label="对话名称"
                    autoFocus
                    maxLength={80}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.nativeEvent.isComposing &&
                        name.trim()
                      ) {
                        dispatch({ op: "rename", id: t.id, text: name });
                        edit("");
                      }
                    }}
                  />
                  <button
                    title="确认名称"
                    disabled={!name.trim()}
                    onClick={() => {
                      dispatch({ op: "rename", id: t.id, text: name });
                      edit("");
                    }}
                  >
                    <Check />
                  </button>
                  <button title="取消重命名" onClick={() => edit("")}>
                    <X />
                  </button>
                </>
              ) : (
                <>
                  <button
                    title={t.title}
                    disabled={!!view.busy}
                    onClick={() => {
                      dispatch({ op: "open", id: t.id });
                      close();
                    }}
                  >
                    {t.branchOf ? <GitBranch /> : <MessageCircle />}
                    <span>
                      {t.pending && "待审核 · "}
                      {t.title}
                    </span>
                  </button>
                  <button
                    title="重命名"
                    disabled={!!view.busy}
                    onClick={() => {
                      edit(t.id);
                      rename(t.title);
                    }}
                  >
                    <PenLine />
                  </button>
                  <button
                    title="删除对话"
                    disabled={!!view.busy}
                    onClick={() => {
                      if (
                        confirm(
                          `删除「${t.title}」及全部消息？此操作无法撤销。`,
                        )
                      )
                        dispatch({ op: "remove", id: t.id });
                    }}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
function References({
  view,
  dispatch,
  inspect,
}: {
  view: ChatView;
  dispatch: Props["dispatch"];
  inspect?: () => void;
}) {
  const t = view.thread,
    plan = view.preview;
  const toggle = (key: "picked" | "fixed", id: string) =>
    dispatch({
      op: "options",
      patch: {
        [key]: t[key].includes(id)
          ? t[key].filter((v) => v !== id)
          : [...t[key], id],
      },
    });
  return (
    <div className="talkSide talkRefs">
      <div className="talkRow">
        <strong>
          参考资料
          <HelpTip topic={t.reading ? "readers" : "sources"} />
        </strong>
        {inspect && (
          <button onClick={inspect} disabled={!plan} title="查看完整发送内容">
            <FileText />
            发送预览
          </button>
        )}
      </div>
      <fieldset disabled={!!view.busy}>
        {t.reading ? (
          <small>
            初读截止章 · {view.chapters[view.chapterIndex]?.title}
            。固定引用该章正文，其他资料只可选取此前正文。
          </small>
        ) : (
          <div className="talkChecks">
            {chatFixed.map((k) => {
              const covered =
                (k === "上一章结尾" && t.previous > 0) ||
                (view.work?.mode === "对话写作" && k === "本章内容");
              return (
                <label
                  key={k}
                  data-fixed={k}
                  title={
                    covered
                      ? k === "本章内容"
                        ? "对话写作需要读取当前稿件全文"
                        : "已包含在前文章节中"
                      : undefined
                  }
                >
                  <input
                    type="checkbox"
                    disabled={covered}
                    checked={covered || t.fixed.includes(k)}
                    onChange={() => toggle("fixed", k)}
                  />
                  {fixedLabel(k, view.rough)}
                </label>
              );
            })}
          </div>
        )}
        <div className="talkPrevious">
          <label>
            带入前
            <input
              aria-label="带入前几章"
              type="number"
              min={0}
              step={1}
              value={t.previous}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const previous = Number(e.target.value);
                if (Number.isSafeInteger(previous) && previous >= 0)
                  dispatch({ op: "options", patch: { previous } });
              }}
            />
            章正文
          </label>
          {t.reading && t.previous < view.chapterIndex && (
            <button
              onClick={() =>
                dispatch({
                  op: "options",
                  patch: { previous: view.chapterIndex },
                })
              }
            >
              带入全部已读正文
            </button>
          )}
          <small>
            {t.previous === 0
              ? t.reading
                ? "填 0 只带截止章和选取的资料。"
                : "填 0 关闭。编辑粗稿时，前文仍用正文。"
              : (view.chapterIndex < t.previous
                  ? `当前章之前只有 ${view.chapterIndex} 章。`
                  : "按目录顺序向前取整章。") + "空白正文会跳过。"}
          </small>
        </div>
        <label className="talkSmart">
          <input
            type="checkbox"
            aria-label="智能分配前文"
            checked={!!t.smart}
            onChange={() =>
              dispatch({ op: "options", patch: { smart: !t.smart } })
            }
          />
          智能分配前文
        </label>
        {t.smart && (
          <small>
            仅在所选前章内使用近期正文和有效事实摘要。无需生成新摘要。分配明细见发送预览。
          </small>
        )}
        <MemoryPicker
          value={t.memory}
          reader={!!t.reading}
          update={(memory) => dispatch({ op: "options", patch: { memory } })}
        />
        {view.work && ["作品查询", "作品管理"].includes(view.work.mode) ? (
          <small>
            当前检索范围　{view.work.scope?.join("、") || "不检索"}
            。未授权的固定资料和指定引用将跳过。
          </small>
        ) : (
          <>
            {" "}
            <label className="talkAuto">
              <input
                type="checkbox"
                checked={t.auto}
                onChange={() =>
                  dispatch({ op: "options", patch: { auto: !t.auto } })
                }
              />
              {t.reading ? "自动检索已读正文" : "自动检索全书和设定"}
            </label>
            <small>
              {t.reading
                ? "只检索阅读进度以内的正文。初读对话不使用作者预设和人格示例。"
                : "可匹配全书片段，包括后文。前文只查正文。关闭后只带入所选资料和对话记录。"}
            </small>
          </>
        )}
        <div className="talkRow">
          <b>指定引用 · {t.picked.length}</b>
          {t.picked.length > 0 && (
            <button
              onClick={() => dispatch({ op: "options", patch: { picked: [] } })}
            >
              全部清除
            </button>
          )}
        </div>
        <SourcePicker
          catalog={view.catalog}
          picked={t.picked}
          reader={!!t.reading}
          change={(picked) => dispatch({ op: "options", patch: { picked } })}
        />
        <div className="talkRow">
          <b>本轮资料 · {plan?.sources.length ?? "…"}</b>
        </div>
        {plan && <SourceList sources={plan.sources} dispatch={dispatch} />}
        <label className="talkRow">
          上下文预算
          <select
            aria-label="上下文预算"
            value={t.limit}
            onChange={(e) =>
              dispatch({ op: "options", patch: { limit: +e.target.value } })
            }
          >
            {chatLimits.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()} 字符
              </option>
            ))}
          </select>
        </label>
        <small>按字符估算。模型的 token 上限和费用请以服务商为准。</small>
        <TaskModel picker={view.summaryPicker} disabled={!!view.busy} />
        <button
          className="summarize"
          disabled={!t.posts.length}
          onClick={() => {
            if (
              confirm(
                "将未整理的对话记录发送给摘要模型生成摘要？摘要将用于后续对话，原消息会保留。",
              )
            )
              dispatch({ op: "summary" });
          }}
        >
          <History />
          整理历史摘要
        </button>
        {t.summary && (
          <details>
            <summary>已整理前 {t.summary.through} 条消息</summary>
            <div className="talkText">{t.summary.text}</div>
            <button onClick={() => dispatch({ op: "forget" })}>
              停用并删除摘要
            </button>
          </details>
        )}
      </fieldset>
    </div>
  );
}
function Turn({
  p,
  view,
  dispatch,
}: {
  p: Post;
  view: ChatView;
  dispatch: Props["dispatch"];
}) {
  const [editing, edit] = useState(false),
    [value, write] = useState("");
  const [copied, copy] = useState("");
  const v = chosen(p),
    assistant = p.role === "assistant";
  const [part, take] = useState("");
  const bubble = useRef<HTMLDivElement>(null);
  function selection() {
    const range = window.getSelection();
    if (
      !range ||
      range.isCollapsed ||
      !bubble.current?.contains(range.anchorNode) ||
      !bubble.current?.contains(range.focusNode)
    )
      return "";
    return range.toString().trim();
  }
  const useReply = (target: Take, excerpt?: string, title?: string) => {
    if (
      target === "细纲" &&
      !confirm(
        `将${excerpt && excerpt !== v.text ? "选段" : "这条回复"}追加到「${view.chapter}」的细纲末尾？已有内容将保留。`,
      )
    )
      return;
    dispatch({
      op: "use",
      excerpt,
      title,
      target,
      id: p.id,
      at: p.at,
      chapterId: view.chapterId,
    });
  };
  return (
    <div data-message={p.id} className={"talkPost " + p.role}>
      {part && (
        <CaptureMenu
          text={part}
          origin={{
            label: view.thread.title,
            thread: view.thread.id,
            post: p.id,
            at: p.at,
            ...(v.model && { model: v.model }),
            ...(v.persona && { persona: v.persona }),
          }}
          close={() => take("")}
          adopt={(target, title) => useReply(target, part, title)}
          whole={part === v.text}
        />
      )}
      <div className="talkAuthor">
        {assistant ? (
          <>
            <Sparkles />
            <span title={v.persona}>{v.persona || "AI 助手"}</span>
          </>
        ) : (
          "我"
        )}
        {v.incomplete && <small>回复未完成</small>}
        {p.versions.length > 1 && (
          <div className="talkVersions">
            <button
              title="上一版"
              disabled={!!view.busy || p.at === 0}
              onClick={() =>
                dispatch({ op: "version", id: p.id, at: p.at - 1 })
              }
            >
              <ChevronLeft />
            </button>
            {p.at + 1} / {p.versions.length}
            <button
              title="下一版"
              disabled={!!view.busy || p.at === p.versions.length - 1}
              onClick={() =>
                dispatch({ op: "version", id: p.id, at: p.at + 1 })
              }
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      {editing ? (
        <>
          <textarea
            aria-label="编辑消息"
            autoFocus
            value={value}
            onChange={(e) => write(e.target.value)}
          />
          <div className="talkActions">
            <button onClick={() => edit(false)}>取消</button>
            <button
              disabled={
                !value.trim() || value.trim() === v.text.trim() || !!view.busy
              }
              onClick={() => {
                dispatch({ op: "edit", id: p.id, text: value });
                edit(false);
              }}
            >
              保存为新版
            </button>
          </div>
        </>
      ) : (
        <>
          <div
            className="talkText"
            ref={bubble}
            onContextMenu={(e) => {
              if (assistant && !v.incomplete && !view.busy) {
                e.preventDefault();
                take(selection() || v.text);
              }
            }}
          >
            {assistant && v.sources?.length ? (
              <ReplyText
                text={v.text}
                sources={v.sources}
                dispatch={dispatch}
              />
            ) : (
              v.text
            )}
          </div>
          {assistant &&
            (view.demo ? (
              <small className="replyUsage">教学演示 · 不消耗 Token</small>
            ) : (
              <ReplyUsage version={v} />
            ))}
          {!!v.sources?.length && (
            <details className="talkCites" open={v.sources.length < 5}>
              <summary>本轮参考 · {v.sources.length} 项</summary>
              <SourceList sources={v.sources} dispatch={dispatch} />
            </details>
          )}
          {v.workTrace ? (
            <WorkSteps trace={v.workTrace} summary={v.warning ?? "作品查询"} />
          ) : (
            v.warning && <small className="talkWarn">{v.warning}</small>
          )}
          <div className="talkActions">
            <button
              title="复制"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(v.text);
                  copy("已复制");
                } catch {
                  copy("请手动复制");
                }
                setTimeout(() => copy(""), 1800);
              }}
            >
              <Copy />
              {copied}
            </button>
            <button
              title="编辑消息"
              disabled={!!view.busy}
              onClick={() => {
                edit(true);
                write(v.text);
              }}
            >
              <PenLine />
            </button>
            {view.work?.mode !== "对话写作" &&
              (assistant || p.id === view.thread.posts.at(-1)?.id) && (
                <button
                  title={assistant ? "重新生成" : "重试"}
                  disabled={!!view.busy}
                  onClick={() => dispatch({ op: "retry", id: p.id })}
                >
                  <RefreshCw />
                  {!assistant && "重试"}
                </button>
              )}
            <button
              title="从此处分支"
              aria-label="从此处分支"
              disabled={!!view.busy || view.blocked}
              onClick={() => dispatch({ op: "branch", id: p.id, at: p.at })}
            >
              <GitBranch />
              分支
            </button>
            <button
              title="删除消息"
              disabled={!!view.busy}
              onClick={() => {
                if (confirm("删除这条消息和它的所有版本？"))
                  dispatch({ op: "delete", id: p.id });
              }}
            >
              <Trash2 />
            </button>
            {assistant && !v.incomplete && (
              <button
                className="adoptReply"
                title="采纳或收藏，优先使用选中文字"
                disabled={!!view.busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => take(selection() || v.text)}
              >
                <NotebookPen /> 采纳 <ChevronDown />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
export function Chat({ view, dispatch, wide = false }: Props) {
  const t = view.thread,
    p = view.preview;
  const [panel, show] = useState<
    | "检索范围"
    | "通读已选"
    | "审核修改方案"
    | "管理记录"
    | "历史对话"
    | "参考资料"
    | "发送预览"
    | "阅读视角"
    | "模拟读者与段评"
    | "生成参数"
    | ""
  >("");
  const [refsOpen, setRefsOpen] = useState(true);
  useLayoutEffect(() => {
    if (wide && panel === "参考资料") {
      setRefsOpen(true);
      show("");
    }
  }, [wide, panel]);
  const writing = view.work?.mode === "对话写作";
  const batch = writing && view.writingTask === "跨章改稿";
  const composing = writing && !batch && view.writingTask !== "改稿";
  useLayoutEffect(() => {
    if (batch) setRefsOpen(true);
  }, [batch]);
  const purpose =
    view.writingTask === "新章"
      ? `在「${view.chapter}」之后新建一章`
      : view.writingTask === "续写"
        ? "从当前稿件的章末续写"
        : "从空白章节起稿";
  const special = !!view.work && view.work.mode !== "普通对话";
  useLayoutEffect(() => {
    if (
      (panel === "通读已选" &&
        (!writing || view.writingPreview === undefined)) ||
      (panel === "审核修改方案" && !view.pending) ||
      (panel === "管理记录" && t.reading)
    )
      show("");
  }, [view.pending, panel, t.reading, writing, view.writingPreview]);
  const [text, set] = useState(view.draft);
  const [mention, at] = useState<number | null>(null);
  const input = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  function type(s: string) {
    set(s);
    dispatch({ op: "input", text: s });
  }
  const choose = (s: ChatSource) => {
    const pos = mention ?? text.length;
    const value =
      text.slice(0, pos) +
      "@" +
      s.title +
      " " +
      text.slice(input.current?.selectionStart ?? text.length);
    if (!t.picked.includes(s.id))
      dispatch({ op: "options", patch: { picked: [...t.picked, s.id] } });
    type(value);
    at(null);
    input.current?.focus();
  };
  function send() {
    if (text.trim() && !view.busy) {
      at(null);
      follow.current = true;
      if (writing) {
        if (view.writingIssue || p?.blocked || view.blocked) return;
        dispatch({
          op: "writingSend",
          text,
          chapter: view.chapterId,
          rough: view.rough,
          task: view.writingTask ?? "改稿",
          plan: view.composition?.id ?? view.writing?.id,
          chapterIds: view.batchIds,
        });
      } else dispatch({ op: "send", text });
    }
  }
  useLayoutEffect(() => {
    set(view.draft);
    at(null);
    follow.current = true;
    if (document.hasFocus() && !view.busy) input.current?.focus();
  }, [view.serial, t.id]);
  useLayoutEffect(() => {
    if (!document.hasFocus() || document.activeElement !== input.current)
      set(view.draft);
  }, [view.draft]);
  useLayoutEffect(() => {
    const el = log.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [
    view.stream,
    view.busy,
    t.posts.length,
    t.id,
    writing,
    view.writing?.id,
    view.composition?.id,
  ]);
  useLayoutEffect(() => {
    if (!view.point) return;
    const node = Array.from(
      log.current?.querySelectorAll<HTMLElement>("[data-message]") ?? [],
    ).find((el) => el.dataset.message === view.point?.id);
    if (!node) return;
    follow.current = false;
    show("");
    node.scrollIntoView({ block: "center" });
    node.classList.add("fromCollection");
    const timer = window.setTimeout(
      () => node.classList.remove("fromCollection"),
      2800,
    );
    return () => {
      clearTimeout(timer);
      node.classList.remove("fromCollection");
    };
  }, [view.point?.token]);
  const close = () => show("");
  const history = <HistoryList view={view} dispatch={dispatch} close={close} />;
  const refs = batch ? (
    <BatchScope view={view} dispatch={dispatch} />
  ) : (
    <References
      view={view}
      dispatch={(action) => {
        if (action.op === "locate") close();
        dispatch(action);
      }}
      inspect={wide ? undefined : () => show("发送预览")}
    />
  );
  const mentionQuery =
    mention === null
      ? ""
      : text.slice(mention + 1, input.current?.selectionStart);
  const picks =
    mention === null
      ? []
      : view.catalog
          .filter((s) => (s.kind + s.title).includes(mentionQuery))
          .slice(0, 25);
  const disabled = !!view.busy || view.blocked;
  const cutoff = t.reading && view.chapters[view.chapterIndex];
  const readTitle = view.readingInvalid ? "进度已失效" : cutoff?.title;
  const personaPicker = (
    <div className="talkPersona">
      <label htmlFor="chatPersona">说话人格</label>
      <select
        id="chatPersona"
        aria-label="说话人格"
        value={view.persona}
        title={view.personas.find((p) => p.id === view.persona)?.name}
        disabled={view.personaLocked || !!view.busy}
        onChange={(e) => dispatch({ op: "persona", id: e.target.value })}
      >
        {view.personas.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <button
        title="管理说话人格"
        onClick={() => dispatch({ op: "managePersonas" })}
      >
        <Drama />
        {!wide && "管理"}
      </button>
    </div>
  );
  return (
    <div
      className={wide ? "talk talkWide" : "talk talkCompact"}
      data-refs-open={refsOpen}
    >
      {wide && history}
      <div className="talkCenter">
        {!wide && personaPicker}
        <div className="talkBar">
          {wide ? (
            <strong title={t.title}>{t.title}</strong>
          ) : (
            <>
              <button
                className="talkOpen"
                title="历史对话"
                onClick={() => show("历史对话")}
              >
                <History />
                <span>{t.title}</span>
              </button>
              <button
                title="新建对话"
                disabled={disabled}
                onClick={() => dispatch({ op: "new" })}
              >
                <Plus />
              </button>
            </>
          )}
          {!t.reading && (
            <>
              <select
                aria-label="对话预设"
                value={view.preset}
                onChange={(e) => dispatch({ op: "preset", id: e.target.value })}
              >
                {view.presets.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name}
                  </option>
                ))}
              </select>
              <button
                title="管理提示词预设"
                onClick={() => dispatch({ op: "manage" })}
              >
                <Settings2 />
              </button>
            </>
          )}
          {wide && personaPicker}
        </div>
        {t.branchOf && (
          <div className="branchInfo">
            <GitBranch />
            {view.others.some((item) => item.id === t.branchOf) ? (
              <button
                title="返回原对话"
                disabled={disabled}
                onClick={() => dispatch({ op: "open", id: t.branchOf! })}
              >
                返回原对话 ·{" "}
                {view.others.find((item) => item.id === t.branchOf)?.title}
              </button>
            ) : (
              <small>原对话已删除，分支记录仍可使用</small>
            )}
          </div>
        )}
        <div className="readerBar">
          <button
            title="阅读视角"
            className={t.reading ? "isReading" : ""}
            onClick={() => show("阅读视角")}
          >
            <BookOpen />
            <span>
              {t.reading ? "初读 · " + readTitle : "阅读视角 · 作者助手"}
            </span>
          </button>
          <button
            title="生成参数"
            className={
              "samplingToggle" +
              (Object.keys(t.sampling ?? {}).length ? " isSet" : "")
            }
            disabled={disabled}
            onClick={() => show("生成参数")}
          >
            <SlidersHorizontal />
            生成参数
            {t.sampling?.temperature !== undefined
              ? ` · ${t.sampling.temperature}`
              : ""}
          </button>
          <button title="模拟读者与段评" onClick={() => show("模拟读者与段评")}>
            <MessagesSquare />
            模拟读者{view.comments.length ? ` · ${view.comments.length}` : ""}
          </button>
        </div>
        <div
          className="talkLog"
          ref={log}
          onScroll={(e) => {
            const el = e.currentTarget;
            follow.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          }}
        >
          {!t.posts.length && !view.blocked && (
            <div className="talkStart">
              <div className="talkMark">
                <Sparkles />
              </div>
              <strong>
                {batch
                  ? "哪些章节需要一起改？"
                  : writing
                    ? composing
                      ? purpose
                      : "这一章，你想改哪里？"
                    : t.reading
                      ? "读到这里，你怎么看？"
                      : "想聊聊哪段故事？"}
              </strong>
              <small>
                {batch ? (
                  "先选章节，再说要改什么。核对每章的建议后，一次写入已选内容。"
                ) : writing ? (
                  composing ? (
                    `先说说你想写的情节，确认后才写入${view.rough ? "粗稿" : "正文"}。`
                  ) : (
                    "只修改当前稿件。先看原文和改文，确认后才写入。"
                  )
                ) : t.reading ? (
                  `只读到「${readTitle}」。可用 @ 引用已读正文。`
                ) : (
                  <>
                    从「{view.chapter || "当前章节"}」开始，或用 @
                    引用其他资料。
                  </>
                )}
              </small>
              {(batch
                ? [
                    "统一这几章里对同一个人物的称呼，保留对白中的昵称",
                    "检查前后重复的描写，只精简后文重复的部分",
                  ]
                : composing
                  ? [
                      "按刚才讨论的情节写一场戏，保留关键对白",
                      "用人物的动作开场，把悬念留到最后一句",
                    ]
                  : writing
                    ? [
                        "把重复的解释删掉，保留人物动作",
                        "把对白改得自然一点，别改变原意",
                        "在结尾补一处环境描写",
                      ]
                    : t.reading
                      ? [
                          "哪一段最吸引你？",
                          "你现在最怀疑谁？为什么？",
                          "停在这里，你想接着读吗？",
                        ]
                      : [
                          "检查本章和已有设定是否矛盾",
                          "分析人物的动机和转折",
                          "梳理伏笔，给出后续剧情建议",
                        ]
              ).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    type(text ? text + "\n" + s : s);
                    input.current?.focus();
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {t.posts.map((m) => (
            <Turn key={m.id} p={m} view={view} dispatch={dispatch} />
          ))}
          {writing && view.composition && (
            <CompositionPreview
              key={view.composition.id}
              view={view}
              dispatch={dispatch}
            />
          )}
          {writing && view.writing && (
            <WritingReview
              key={view.writing.id}
              view={view}
              dispatch={dispatch}
              preview={() => show("通读已选")}
              focusInput={() => input.current?.focus()}
            />
          )}
          {view.busy && (
            <div className="talkPost assistant">
              <div className="talkAuthor">
                <Sparkles />
                {view.busy}…
              </div>
              <div className="talkText">{view.stream}</div>
            </div>
          )}
        </div>
        <div className="talkFoot">
          {view.error ? (
            <div className="talkWarn" role="alert">
              {view.error}
              {view.error.includes("对话保存失败") && (
                <button onClick={() => dispatch({ op: "save" })}>
                  重试保存
                </button>
              )}
            </div>
          ) : (
            view.notice && <small>{view.notice}</small>
          )}
          {(view.writingIssue || p?.warning) && (
            <small className="talkWarn">
              {view.writingIssue || p?.warning}
            </small>
          )}
          <div className="talkRow talkUsage">
            <button
              className="talkRefsToggle"
              title={
                batch
                  ? "选择改稿章节"
                  : wide
                    ? refsOpen
                      ? "收起参考资料"
                      : "展开参考资料"
                    : "参考资料"
              }
              aria-expanded={wide ? refsOpen : panel === "参考资料"}
              onClick={() => (wide ? setRefsOpen((v) => !v) : show("参考资料"))}
            >
              <Library />
              {batch
                ? `选章 ${view.batchIds?.length ?? 0}`
                : `资料 ${p?.sources.length ?? "…"}`}
              {wide && (refsOpen ? <ChevronRight /> : <ChevronLeft />)}
            </button>
            <button
              title="查看完整发送内容"
              disabled={!p}
              onClick={() => show("发送预览")}
            >
              <FileText />
              发送预览
              <span>
                {p
                  ? `${p.used.toLocaleString()} / ${t.limit.toLocaleString()} 字符`
                  : "准备中…"}
              </span>
            </button>
          </div>
          <WorkBar
            view={view}
            dispatch={dispatch}
            history={() => show("管理记录")}
            scope={() => show("检索范围")}
            review={() => show("审核修改方案")}
          />
          {view.terms && <small>AI 检索词 · {view.terms}</small>}
          <div className="talkComposer">
            {!batch && mention !== null && (
              <div className="talkPopup">
                {picks.map((s) => (
                  <button
                    key={s.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(s)}
                  >
                    <small>{s.kind}</small>
                    <span>{s.title}</span>
                  </button>
                ))}
                {!picks.length && <small>没有匹配项，可按 Esc 收起</small>}
              </div>
            )}
            <textarea
              ref={input}
              className="talkInput"
              aria-label="对话消息"
              placeholder={
                batch && !view.writing
                  ? "描述多章需要一起调整的地方…"
                  : composing
                    ? view.composition
                      ? "继续调整候选稿，例如保留对白，把结尾写得更含蓄…"
                      : `${purpose}，告诉 AI 想写的情节…`
                    : writing
                      ? view.writing
                        ? view.writing.focus === null
                          ? "继续调整，例如第 2 处更含蓄些，其余保留…"
                          : `只调整建议 ${view.writing.focus + 1}，输入新的要求…`
                        : `描述要如何修改本章${view.rough ? "粗稿" : "正文"}，审核后写入…`
                      : view.work?.mode === "作品管理"
                        ? view.pending
                          ? "按编号继续调整，如第 3 条不要，补充第 5 条…"
                          : "整理刚才确定的设定，列出修改方案…"
                        : special
                          ? "查找人物、事件，或分析改设定的影响…"
                          : "输入问题，@ 引用资料…"
              }
              disabled={disabled}
              value={text}
              onChange={(e) => {
                const value = e.target.value,
                  pos = e.target.selectionStart;
                const hit = /@[^@\s]{0,36}$/.exec(value.slice(0, pos));
                at(!batch && hit ? hit.index : null);
                type(value);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape") {
                  at(null);
                  e.stopPropagation();
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (picks.length) choose(picks[0]);
                  else send();
                }
              }}
            />
            <div className="talkRow">
              {!batch && (
                <button
                  title="引用作品资料"
                  disabled={disabled}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    input.current?.focus();
                    const pos = input.current?.selectionStart ?? text.length;
                    type(text.slice(0, pos) + "@" + text.slice(pos));
                    at(pos);
                    requestAnimationFrame(() =>
                      input.current?.setSelectionRange(pos + 1, pos + 1),
                    );
                  }}
                >
                  <AtSign />
                </button>
              )}
              {t.auto && !special && (
                <button
                  title="额外向模型发送输入框中的问题，提取检索词并在本书补查"
                  disabled={!text.trim() || disabled}
                  onClick={() => {
                    if (
                      confirm(
                        "将输入框中的问题单独发给模型提取检索词？这会多用一次请求，补查后你可以先核对资料。",
                      )
                    )
                      dispatch({ op: "research", text });
                  }}
                >
                  <Search />
                  AI 补查
                </button>
              )}
              {!t.reading && !special && (
                <button
                  className="requestEdits"
                  title="只带输入框的要求去写作台，不带聊天记录或引用。要沿用讨论，请选对话写作。"
                  disabled={disabled || !text.trim()}
                  onClick={() =>
                    dispatch({
                      op: "coedit",
                      text,
                      chapterId: view.chapterId,
                      rough: view.rough,
                    })
                  }
                >
                  协同改稿
                </button>
              )}
              {!t.reading && !special && <HelpTip topic="editing" />}
              <div style={{ flex: 1 }} />
              {view.busy ? (
                <button
                  className="talkStop"
                  onClick={() => dispatch({ op: "stop" })}
                >
                  <Square />
                  停止
                </button>
              ) : (
                <button
                  className="talkGreen talkSend"
                  title="Enter 发送，Shift + Enter 换行"
                  disabled={
                    !text.trim() ||
                    !!p?.blocked ||
                    view.blocked ||
                    !!view.writingIssue
                  }
                  onClick={send}
                >
                  <ArrowUp />
                  {composing
                    ? view.composition
                      ? "调整候选稿"
                      : "生成候选稿"
                    : writing
                      ? view.writing
                        ? "调整建议"
                        : "生成建议"
                      : special
                        ? view.work?.mode === "作品管理"
                          ? view.pending
                            ? "调整方案"
                            : "生成方案"
                          : "查询"
                        : "发送"}
                </button>
              )}
            </div>
          </div>
          <div className="talkRow talkModel">
            <button
              title="模型设置"
              onClick={() => dispatch({ op: "configure" })}
            >
              <span>{view.model || "设置模型"}</span>
            </button>
            <small>Shift + Enter 换行</small>
          </div>
        </div>
      </div>
      {wide && panel !== "参考资料" && refs}
      {panel && (
        <Modal
          title={batch && panel === "参考资料" ? "选择章节" : panel}
          close={close}
        >
          {panel === "通读已选" ? (
            <div className="writingDocument">
              {view.writingPreview || "（空章）"}
            </div>
          ) : panel === "检索范围" ? (
            <ScopePicker view={view} dispatch={dispatch} close={close} />
          ) : panel === "审核修改方案" ? (
            view.pending && (
              <WorkReview
                key={view.pending.id}
                view={view}
                dispatch={dispatch}
              />
            )
          ) : panel === "管理记录" ? (
            <WorkHistory view={view} dispatch={dispatch} />
          ) : panel === "生成参数" ? (
            <SamplingPanel
              key={t.id}
              value={t.sampling}
              apply={(sampling) => {
                dispatch({ op: "options", patch: { sampling } });
                close();
              }}
            />
          ) : panel === "阅读视角" ? (
            <ReadingScope {...{ view, dispatch, close }} />
          ) : panel === "模拟读者与段评" ? (
            <ReaderReviews
              key={t.id + (t.reading?.at(-1) ?? view.chapterId)}
              {...{ view, dispatch, close }}
            />
          ) : panel === "历史对话" ? (
            history
          ) : panel === "参考资料" ? (
            refs
          ) : (
            <>
              <small>
                {batch
                  ? "本次包含下列对话、提示词和勾选的章节。所有章节合并请求，超出预算时请缩小范围。"
                  : writing
                    ? composing
                      ? "本轮包含当前稿件、待审候选稿和下列对话资料。确认后才写入。"
                      : "本轮包含当前稿件的完整段落、待审建议以及下列对话和资料。确认后只写入已接受的建议。"
                    : special
                      ? "以下是首次请求。后续仅在所选检索范围内追加匹配摘录，每次受上下文预算限制。"
                      : "按当前问题和资料设置组装，发送前会重新读取书稿。仅包含下面列出的对话和资料。"}
              </small>
              <small className="samplePreview">
                生成参数　{parameterText(view.effectiveSampling)}
              </small>
              {p?.tokens && <TokenAnalysis report={p.tokens} scope="对话" />}
              {p?.warning && <div className="talkWarn">{p.warning}</div>}
              {!!p?.allocation?.length && (
                <details open className="budgetDetails">
                  <summary>智能分配 · 前文与取舍</summary>
                  {p.allocation.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </details>
              )}
              {p?.messages.map((m, i) => (
                <div key={i} className="talkPayload">
                  <b>
                    {
                      {
                        system: "系统提示词",
                        user: "作者",
                        assistant: "AI 助手",
                      }[m.role]
                    }
                  </b>
                  <div className="talkText">{m.content}</div>
                </div>
              ))}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
