import { useState } from "react";
import {
  MessagesSquare,
  Reply,
  UsersRound,
  MessageCirclePlus,
  Send,
  ChevronRight,
} from "lucide-react";
import { fans, impressions, type FanRequest, type FanPreview } from "./fanClub";
import type { Serial, Episode } from "./serials";
import type { AuthorView } from "../author/author";
import { townTime } from "../market/market";
import "./fans.css";
const fmt = (v: number) => v.toLocaleString("zh-CN");
function FanGuide({ series, episode }: { series: Serial; episode: Episode }) {
  const index = series.episodes.findIndex((e) => e.id === episode.id);
  const memories = impressions(series, index);
  return (
    <details className="fanGuide">
      <summary>
        <UsersRound /> 常驻读者 · {fans.length} 人 <span>阅读记忆</span>
      </summary>
      <div className="fanGrid">
        {fans.map((fan, i) => {
          const item = memories.get(i + 1);
          return (
            <div key={fan.name}>
              <b>{fan.name}</b>
              <em>{fan.tag}</em>
              <p>{fan.voice}</p>
              {item && (
                <small>
                  记到《{item.chapter}》　{item.memory}
                </small>
              )}
            </div>
          );
        })}
      </div>
      <small>
        每位读者保留最近一次发言时的印象。补看旧章时只显示截至这章的记忆。
      </small>
    </details>
  );
}
export function FanPanel({
  series,
  episode,
  unavailable,
  nudges,
  show,
}: {
  series: Serial;
  episode: Episode;
  unavailable: boolean;
  nudges: number;
  show: (v: AuthorView) => void;
}) {
  const [config, setConfig] = useState(() => window.desk.config());
  const options = config.profiles.filter((p) => p.model && p.url);
  const [profile, choose] = useState(
      config.routes.chat || config.routes.primary,
    ),
    [previous, include] = useState(true);
  const [preview, display] = useState<FanPreview>(),
    [error, warn] = useState(""),
    [saving, retry] = useState(false),
    [busy, wait] = useState(false);
  const [target, reply] = useState(0),
    [draft, write] = useState("");
  const ref = { book: series.book, chapter: episode.id },
    thread = episode.discussion;
  async function configure() {
    try {
      const next = await window.desk.openModelSettings("chat");
      if (!next) return;
      setConfig(next);
      if (!next.profiles.some((p) => p.id === profile && p.model && p.url))
        choose(next.routes.chat || next.routes.primary);
    } catch (error) {
      warn(String(error));
    }
  }
  async function handle(request: FanRequest) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const result = await window.desk.fanComments(request);
      display(result.preview);
      retry(!!result.retrySave);
      if (result.error) warn(result.error);
      if (result.updated) {
        show(window.desk.author());
        reply(0);
        write("");
      }
    } catch {
      warn("未收到评论区响应，请返回书架后查看。");
      display(undefined);
    } finally {
      wait(false);
    }
  }
  function cancel() {
    if (!preview) return;
    void window.desk.fanComments({
      ...ref,
      op: "cancel",
      ticket: preview.ticket,
    });
    if (!busy) display(undefined);
  }
  return (
    <div className="serialReactions">
      <div className="serialBetween">
        <h3>
          <MessagesSquare />
          读者留言{thread && <em>AI · {thread.posts.length} 条</em>}
        </h3>
        <small>{nudges} 人催更</small>
      </div>
      {thread ? (
        <>
          <div className="fanPosts">
            {thread.posts.map((p, i) => {
              const fan = fans[p.fan - 1],
                parent = thread.posts[p.replyTo - 1];
              return (
                <div
                  className={"fanPost" + (parent ? " fanChild" : "")}
                  key={i}
                >
                  <div className={`fanFace fanTone${p.fan % 3}`}>
                    {fan.name[0]}
                  </div>
                  <div className="fanBody">
                    <div className="fanByline">
                      <b>{fan.name}</b>
                      <small>{fan.tag}</small>
                      {parent && (
                        <small>回复 {fans[parent.fan - 1].name}</small>
                      )}
                      <button
                        className="replyFan"
                        disabled={busy || thread.replies.length >= 100}
                        onClick={() => {
                          reply(target === i + 1 ? 0 : i + 1);
                          write("");
                        }}
                      >
                        <Reply />
                        回复
                      </button>
                    </div>
                    <p>{p.text}</p>
                    {thread.replies
                      .filter((r) => r.to === i + 1)
                      .map((r, n) => (
                        <div className="writerComment" key={n}>
                          <b>{series.pen} · 作者</b>
                          <p>{r.text}</p>
                        </div>
                      ))}
                    {target === i + 1 && (
                      <form
                        className="fanReply"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (draft.trim())
                            void handle({
                              ...ref,
                              op: "reply",
                              to: i + 1,
                              text: draft,
                            });
                        }}
                      >
                        <textarea
                          aria-label="作者回复"
                          autoFocus
                          rows={3}
                          maxLength={600}
                          value={draft}
                          onChange={(e) => write(e.target.value)}
                          placeholder={`回复 ${fan.name}…`}
                        />
                        <div className="serialBetween">
                          <small>仅保存在本机，不传给模型。</small>
                          <button
                            className="primary"
                            disabled={!draft.trim() || busy}
                          >
                            保存回复
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <small className="fanUsage">
            {thread.model} · {townTime(thread.at, "full")} ·{" "}
            {thread.usage.total !== undefined
              ? `${fmt(thread.usage.total)} Token`
              : "接口未返回用量"}
            {thread.usage.cached !== undefined
              ? ` · 命中缓存 ${fmt(thread.usage.cached)}`
              : ""}
          </small>
        </>
      ) : saving ? (
        <button
          className="primary"
          disabled={busy}
          onClick={() => handle({ ...ref, op: "save" })}
        >
          重试保存 · 不调用模型
        </button>
      ) : unavailable ? (
        <p className="serialNote">
          无法核对发布时的正文，已暂停本章评论生成。阅读与订阅照常结算。
        </p>
      ) : !options.length ? (
        <p className="serialNote">
          添加模型后可手动生成读者评论。阅读、催更与订阅照常统计。
          <button type="button" onClick={configure}>
            模型设置
          </button>
        </p>
      ) : preview ? (
        <div className="fanPreview">
          <div className="serialBetween">
            <b>发送前确认</b>
            <small>
              {preview.model} · {preview.endpoint}
            </small>
          </div>
          <p>
            {preview.truncated ? "本章首尾各 12,000 字符" : "本章正文"} ·
            前文片段 {preview.previous} 章 · {preview.memories} 位读者的记忆
          </p>
          {preview.skipped > 0 && (
            <small>前文中有 {preview.skipped} 章已修改或缺失，已跳过。</small>
          )}
          <div className="fanEstimate">
            预计输入约 <b>{fmt(preview.input)} Token</b>　输出上限{" "}
            <b>{fmt(preview.output)} Token</b>
          </div>
          <details>
            <summary>查看完整发送内容</summary>
            <pre>{preview.prompt}</pre>
          </details>
          <small>
            确认后仅请求一次，接口可能收费。用量以服务商返回为准。成功后本章评论会保存，不再重复生成。
          </small>
          <div className="fanActions">
            <button onClick={cancel}>{busy ? "停止生成" : "返回"}</button>
            <button
              className="primary fanGenerate"
              disabled={busy}
              onClick={() =>
                handle({ ...ref, op: "generate", ticket: preview.ticket })
              }
            >
              <Send />
              {busy ? "读者正在阅读…" : "确认发送"}
            </button>
          </div>
        </div>
      ) : (
        <div className="fanCompose">
          <div className="serialBetween">
            <select
              aria-label="评论模型"
              value={profile}
              onChange={(e) => choose(e.target.value)}
            >
              {options.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.model}
                </option>
              ))}
            </select>
            <button type="button" disabled={busy} onClick={configure}>
              模型设置
            </button>
            <button
              className="primary fanPrepare"
              disabled={busy}
              onClick={() =>
                handle({ ...ref, op: "preview", previous, profile })
              }
            >
              <MessageCirclePlus />
              生成读者评论
              <ChevronRight />
            </button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={previous}
              onChange={(e) => include(e.target.checked)}
            />
            附上最近两章已发布正文的结尾，每章最多 1,500 字符
          </label>
          <small>
            先在本机预览内容和 Token
            估算。确认后才向所选模型发送本章、读者设定、过往印象和勾选的前文。
          </small>
        </div>
      )}
      {error && (
        <div role="alert" className="hubWarning">
          {error}
        </div>
      )}
      <FanGuide series={series} episode={episode} />
    </div>
  );
}
