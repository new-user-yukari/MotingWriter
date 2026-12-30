import { TaskModel } from "../models/TaskModel";
import { HelpTip } from "../../tutorial/HelpTip";
import { KeepButton } from "./CaptureMenu";
import { MemoryPicker } from "../../story/MemoryPicker";
import { emptyOptions } from "../../story/memory";
import { useState } from "react";
import {
  BookOpen,
  MessageCircle,
  MessagesSquare,
  NotebookPen,
  Trash2,
  Square,
} from "lucide-react";
import { feedbackKinds, type Feedback } from "../../edition/reading";
import type { Action, ChatView } from "./chatModel";
import "../../edition/reading.css";

type Props = {
  view: ChatView;
  dispatch: (a: Action) => void;
  close: () => void;
};
export function ReadingScope({ view, dispatch, close }: Props) {
  const current = view.thread.reading?.at(-1);
  const [id, setId] = useState(
    (!view.readingInvalid && current) || view.chapterId,
  );
  const index = view.chapters.findIndex((c) => c.id === id);
  return (
    <div className="readerSheet">
      <div className="readerIntro">
        <BookOpen />
        <div>
          <strong>
            首次阅读
            <HelpTip topic="readers" />
          </strong>
          <p>
            读到指定章节为止，只看正文。切换编辑章节或打开粗稿，读者的进度都不会改变。
          </p>
        </div>
      </div>
      <label>
        阅读进度（含本章）
        <select
          aria-label="阅读进度"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          {view.chapters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      <small>
        默认带入截止章{index > 0 ? `和前 ${Math.min(index, 2)} 章` : ""}
        正文，可在「资料」调整前文和检索。不会带入大纲、批注、设定、随笔、自定义提示词或其他对话。仍会发送你的问题和所选人格的风格描述，请留意其中的剧透。
      </small>
      <div className="talkRow">
        <button
          disabled={!!view.busy || view.blocked}
          onClick={() => {
            dispatch({ op: "author" });
            close();
          }}
        >
          新建作者助手对话
        </button>
        <button
          className="talkGreen startReading"
          disabled={!!view.busy || view.blocked || index < 0}
          onClick={() => {
            dispatch({ op: "read", chapterId: id });
            close();
          }}
        >
          开启初读对话
        </button>
      </div>
      <small>
        两种选择都会开启空白对话。原记录和原来的阅读进度可从历史对话找回。
      </small>
    </div>
  );
}
function toggle<T>(items: T[], value: T) {
  return items.includes(value)
    ? items.filter((i) => i !== value)
    : [...items, value];
}
export function ReaderReviews({ view, dispatch, close }: Props) {
  const { thread, comments, chapters } = view;
  const chapterId = thread.reading?.at(-1) ?? view.chapterId;
  const index = chapters.findIndex((c) => c.id === chapterId);
  const chapter = chapters[index];
  const [readers, select] = useState([
    view.persona === "plain" ? "reader" : view.persona,
  ]);
  const [kinds, choose] = useState<Feedback[]>(["段落反应", "章末感想"]);
  const [memory, setMemory] = useState(emptyOptions);
  const [smart, setSmart] = useState(false);
  const [previous, count] = useState(0);
  const [hidden, hide] = useState(false);
  const [filter, filterBy] = useState("");
  const disabled = !!view.busy || view.blocked;
  const size = chapters
    .slice(Math.max(0, index - previous), index + 1)
    .reduce((n, c) => n + c.size, 0);
  const chosen = readers.filter((id) => view.personas.some((p) => p.id === id));
  const voices = new Map(comments.map((c) => [c.readerId, c.name]));
  const shown = comments
    .filter((c) => !filter || c.readerId === filter)
    .sort((a, b) => (a.paragraph || Infinity) - (b.paragraph || Infinity));
  return (
    <div className="readerSheet">
      <div className="readerIntro">
        <MessagesSquare />
        <div>
          <strong>
            {chapter?.title || "章节已删除"}
            <HelpTip topic="readers" />
          </strong>
          <p>
            每位读者独立试读正文，只附所选前文和各自的说话风格。不会读到其他人的评论。
          </p>
        </div>
      </div>
      {view.readingInvalid && (
        <small className="talkWarn">
          阅读进度已失效，请在「阅读视角」重新选择章节。
        </small>
      )}
      <TaskModel picker={view.chatPicker} disabled={!!view.busy} />
      <fieldset disabled={disabled || view.readingInvalid}>
        <legend>邀请读者</legend>
        <div className="readerChoices">
          {view.personas.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                value={p.id}
                checked={chosen.includes(p.id)}
                onChange={() => select(toggle(chosen, p.id))}
              />
              {p.name}
            </label>
          ))}
        </div>
        <strong>想听什么</strong>
        <div className="readerChoices">
          {feedbackKinds.map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                value={k}
                checked={kinds.includes(k)}
                onChange={() => choose(toggle(kinds, k))}
              />
              {k}
            </label>
          ))}
        </div>
        <div className="talkRow readerRange">
          <label>
            附带前{" "}
            <input
              type="number"
              aria-label="试读前文章数"
              min={0}
              max={index}
              step={1}
              value={previous}
              onChange={(e) =>
                count(Math.min(index, Math.max(0, Math.floor(+e.target.value))))
              }
            />{" "}
            章正文
          </label>
          <small>每位读者约 {size.toLocaleString()} 个正文字符</small>
        </div>
        <label className="smartReader">
          <input
            type="checkbox"
            checked={smart}
            onChange={(e) => setSmart(e.target.checked)}
          />
          智能分配前文 · {thread.limit.toLocaleString()} 字符
        </label>
        <MemoryPicker value={memory} reader update={setMemory} />
      </fieldset>
      <div className="talkRow readerRun">
        <small>
          {view.reviewing
            ? view.busy
            : !chapter?.size
              ? "请先写好本章正文。"
              : `共 ${chosen.length} 次模型请求，可能产生费用。`}
        </small>
        {view.reviewing ? (
          <button className="talkStop" onClick={() => dispatch({ op: "stop" })}>
            <Square />
            停止试读
          </button>
        ) : !view.model ? (
          <button
            className="talkGreen"
            onClick={() => dispatch({ op: "configure" })}
          >
            设置模型
          </button>
        ) : (
          <button
            className="talkGreen startReview"
            disabled={
              disabled ||
              !kinds.length ||
              !chosen.length ||
              !chapter?.size ||
              view.readingInvalid
            }
            onClick={() => {
              hide(false);
              filterBy("");
              dispatch({
                op: "review",
                request: {
                  chapterId,
                  kinds,
                  readers: chosen,
                  previous,
                  smart,
                  memory,
                },
              });
            }}
          >
            开始试读
          </button>
        )}
      </div>
      {view.error ? (
        <div className="talkWarn">{view.error}</div>
      ) : (
        view.notice && <small>{view.notice}</small>
      )}
      <div className="talkRow readerResults">
        <strong>本章段评 · {comments.length}</strong>
        {comments.length > 0 && (
          <>
            <select
              aria-label="筛选读者"
              value={filter}
              onChange={(e) => filterBy(e.target.value)}
            >
              <option value="">全部读者</option>
              {[...voices].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <button onClick={() => hide(!hidden)}>
              {hidden ? "显示" : "隐藏"}
            </button>
            <button
              title="清空本章段评"
              disabled={disabled}
              onClick={() => {
                if (
                  confirm("清空本章所有读者的段评？已保存的正文批注会保留。")
                ) {
                  filterBy("");
                  dispatch({ op: "clearComments", chapterId });
                }
              }}
            >
              清空
            </button>
          </>
        )}
      </div>
      {!comments.length && (
        <small>试读后可对照原段查看评论、追问读者，或转到正文填写批注。</small>
      )}
      {!hidden &&
        shown.map((c) => (
          <div className="readerComment" key={c.id}>
            <div className="talkRow">
              <b>{c.name}</b>
              <small>
                {c.kind} · {c.paragraph ? `第 ${c.paragraph} 段` : "全章"}
              </small>
            </div>
            {c.quote && <blockquote>{c.quote}</blockquote>}
            <div className="talkText">{c.text}</div>
            <div className="readerActions">
              {c.quote && (
                <>
                  <button
                    disabled={disabled}
                    onClick={() => {
                      close();
                      dispatch({ op: "findComment", id: c.id });
                    }}
                  >
                    <BookOpen />
                    定位
                  </button>
                  <button
                    disabled={disabled}
                    onClick={() => {
                      close();
                      dispatch({ op: "annotate", id: c.id });
                    }}
                  >
                    <NotebookPen />
                    转为批注
                  </button>
                </>
              )}
              <button
                disabled={disabled || view.readingInvalid}
                title="新开初读对话，切换到该读者并填入问题，发送前可修改"
                onClick={() => {
                  close();
                  dispatch({ op: "discuss", id: c.id });
                }}
              >
                <MessageCircle />
                追问
              </button>
              <KeepButton
                text={() => c.text}
                origin={{
                  label: chapter?.title ?? "试读",
                  chapter: chapterId,
                  quote: c.quote,
                  persona: c.name,
                }}
              />
              <button
                title="删除这条段评"
                disabled={disabled}
                onClick={() => {
                  if (confirm("删除这条段评？")) {
                    if (shown.length === 1) filterBy("");
                    dispatch({ op: "removeComment", id: c.id });
                  }
                }}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
    </div>
  );
}
