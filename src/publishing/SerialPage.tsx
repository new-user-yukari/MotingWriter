import { HelpTip } from "../tutorial/HelpTip";
import { useMemo, useState } from "react";
import {
  BookOpenText,
  ChevronRight,
  Droplet,
  Feather,
  MessagesSquare,
  Newspaper,
  Plus,
  Send,
  UsersRound,
} from "lucide-react";
import { balance, type AuthorView } from "../author/author";
import type { Book } from "../library/shelf";
import {
  chapterFacts,
  nudges,
  pulse,
  pulses,
  serialReport,
  serialTitleId,
  validPen,
  type Serial,
  type SerialRequest,
  type SerialRow,
} from "./serials";
import { groups, genres } from "./readerMarket";
import { townTime } from "../market/market";
import { revision } from "../market/town";
import { chapterWords } from "../editor/counts";
import type { Title } from "./press";
import "./serials.css";
import { FanPanel } from "./FanPanel";

const fmt = (n: number) => n.toLocaleString("zh-CN");
const date = (at: number) => townTime(at, "full");
const ratio = (a: number, b: number) =>
  b ? Math.round((a / b) * 100) + "%" : "—";
type SendAction = (r: SerialRequest) => boolean;
type Mode = "读者反馈" | "更新章节" | "原创出版";
const modes = [
  ["读者反馈", MessagesSquare],
  ["更新章节", Feather],
  ["原创出版", Newspaper],
] as const;
function Publisher({
  series,
  title,
  hasPress,
  send,
  openPress,
}: {
  series: Serial;
  title?: Title;
  hasPress: boolean;
  send: SendAction;
  openPress: (id?: string) => void;
}) {
  const r = serialReport(series),
    o = title?.original;
  function submit() {
    if (
      window.confirm(
        `将《${series.title}》已发布的 ${series.episodes.length} 章交给出版社？\n本次按 ${fmt(r.words)} 字、${r.followers} 人追更计算。每部连载可送交一次，后续更新不会补入这一版。\n送交免费，确认制作发行时再支付费用。`,
      )
    ) {
      if (send({ type: "submit", book: series.book }))
        openPress(serialTitleId(series.book));
    }
  }
  return (
    <section className="hubPanel serialTransfer">
      <h3>
        <Newspaper />
        {o ? "本社原创" : "交给我的出版社"}
      </h3>
      <p>
        《{series.title}》 · {series.pen} · {genres[series.genre]}
      </p>
      <div className="serialMetrics">
        {[
          ["收录章节", `${o?.count ?? r.rows.length} 章`],
          ["正文字数", fmt(o?.words ?? r.words)],
          ["追更人数", fmt(o?.followers ?? r.followers)],
          ["读者评分", ((o?.rating ?? r.rating) / 10).toFixed(1)],
        ].map(([k, n]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <p className="serialNote">
        {o
          ? `已于 ${date(title.signed)} 送交。出版社保留当时的连载数据，可以继续更新连载。`
          : "每部作品可送交一次。只计入已发布的章节，后续更新不会改变本版。读者评分和追更人数会影响发行表现。"}
      </p>
      <small>
        本社原创免预付和版税。首印、制作和宣传按制作室方案计费，发行后可以参与畅销榜、版权交易和文学奖。
      </small>
      <div className="serialActions">
        {title ? (
          <button
            className="primary serialToPress"
            onClick={() => openPress(title.id)}
          >
            {title.edition ? "查看发行记录" : "前往制作室"}
            <ChevronRight />
          </button>
        ) : hasPress ? (
          <button className="primary serialSubmit" onClick={submit}>
            确认送交
            <ChevronRight />
          </button>
        ) : (
          <button className="primary serialFound" onClick={() => openPress()}>
            先创办出版社
            <ChevronRight />
          </button>
        )}
      </div>
    </section>
  );
}
function PostForm({
  book,
  series,
  send,
}: {
  book: Book;
  series?: Serial;
  send: SendAction;
}) {
  const [pen, edit] = useState(series?.pen ?? "本书作者"),
    [genre, select] = useState(series?.genre ?? 0),
    [chosen, choose] = useState(""),
    [paid, pay] = useState(false);
  const used = new Set(series?.episodes.map((e) => e.id));
  const chapters = book.chapters.filter(
    (c) => c.id && !used.has(c.id) && chapterWords(c) > 0,
  );
  const chapter = chapters.find((c) => c.id === chosen) ?? chapters[0];
  const facts = useMemo(
    () => (chapter ? chapterFacts(chapter) : undefined),
    [chapter],
  );
  const duplicate =
    facts && series?.episodes.some((e) => e.signature === facts.signature);
  if (!facts)
    return (
      <div className="serialNote">
        {book.chapters.some((c) => !c.id && c.text.trim())
          ? "请先打开作品并保存，补全章节编号。"
          : "暂无可发布的正文。写好下一章并保存后，再回到这里。"}
      </div>
    );
  const episode = series ? series.episodes.length + 1 : 1;
  function post() {
    if (!facts || duplicate || !validPen(pen.trim())) return;
    if (
      window.confirm(
        `发布《${series?.title ?? book.title}》的第 ${episode} 次更新？\n${facts.title} · ${fmt(facts.words)} 字 · ${paid ? "订阅" : "免费"}\n笔名 ${pen.trim()} · ${genres[genre]}。发布后不能重复发布本章，修稿不会自动更新。\n只在本机生成阅读数据，不上传正文。`,
      )
    )
      send({
        type: "post",
        book: book.id,
        chapter: facts.id,
        signature: facts.signature,
        genre,
        pen: pen.trim(),
        paid,
      });
  }
  return (
    <>
      {!series && (
        <div className="serialPair">
          <label>
            连载笔名
            <input
              aria-label="连载笔名"
              value={pen}
              maxLength={20}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <label>
            作品题材
            <select
              aria-label="连载题材"
              value={genre}
              onChange={(e) => select(Number(e.target.value))}
            >
              {genres.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <label>
        选择章节正文
        <select
          aria-label="待发布章节"
          value={facts.id}
          onChange={(e) => choose(e.target.value)}
        >
          {chapters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title || "未命名章节"} · {fmt(chapterWords(c))} 字
            </option>
          ))}
        </select>
      </label>
      <div className="serialPreview">
        <b>{facts.title}</b>
        <small>
          {fmt(facts.words)} 字 · {facts.paragraphs} 段 · 对话约 {facts.speech}%
        </small>
        <p>
          {chapter.text.trim().slice(0, 110)}
          {chapter.text.trim().length > 110 ? "…" : ""}
        </p>
      </div>
      {series ? (
        <div className="serialAccess">
          <b>本章阅读方式</b>
          <div className="hubSwitch">
            {["免费", "订阅"].map((name, i) => (
              <button
                key={name}
                data-access={i}
                aria-pressed={!!i === paid}
                onClick={() => pay(!!i)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <small>
        {duplicate
          ? "同一部连载已有相同正文，请换一章。"
          : !series
            ? "首章免费，笔名和题材在首发后固定。"
            : paid
              ? "订阅会减少新读者，每累计 10 次订阅可获 1 墨水。"
              : "免费章节更容易吸引新读者，不产生订阅收入。"}
      </small>
      <div className="serialActions">
        <button
          className="primary serialPost"
          disabled={duplicate || !validPen(pen.trim())}
          onClick={post}
        >
          <Send />
          {series ? "发布本章" : "免费首发"}
        </button>
      </div>
    </>
  );
}
function Feedback({
  row,
  book,
  series,
  show,
}: {
  row: SerialRow;
  book?: Book;
  series: Serial;
  show: (v: AuthorView) => void;
}) {
  const e = row.episode,
    ch = book?.chapters.find((c) => c.id === e.id),
    changed = useMemo(
      () => ch && chapterFacts(ch).signature !== e.signature,
      [ch, e],
    );
  return (
    <>
      <div className="serialBetween">
        <h3>
          {e.title}
          <em>{e.paid ? "订阅" : "免费"}</em>
        </h3>
        <small>{date(e.at)} 发布</small>
      </div>
      <p>
        {fmt(e.words)} 字 · {e.paragraphs} 段 · 对话约 {e.speech}% · 发布时热度{" "}
        {row.heat}
      </p>
      {(!ch || changed) && (
        <p className="serialNote">
          {!ch ? "原章节不在当前书架中。" : "原章节正文已修改。"}{" "}
          以下数据保留发布时的记录。
        </p>
      )}
      <div className="serialMetrics">
        {[
          ["阅读人数", fmt(row.readers)],
          ["读完比例", ratio(row.finished, row.readers)],
          ["新增追更", "+" + fmt(row.added)],
          [
            "本章评分",
            row.readers ? (row.score / row.readers / 10).toFixed(1) : "—",
          ],
        ].map(([k, n]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="serialBetween">
        <small>
          老读者回访 {row.returning} 人　·　本章订阅 {row.paid} 次
        </small>
        <small>
          {e.through < pulses
            ? `下次更新 ${date(e.at + e.through * pulse)}`
            : "已完成 24 小时统计"}
        </small>
      </div>
      <FanPanel
        series={series}
        episode={e}
        unavailable={!ch || !!changed}
        nudges={nudges(row)}
        show={show}
      />
      <details>
        <summary>各类读者与反馈规则</summary>
        <div className="serialMix">
          {groups.map((g, i) => (
            <span key={g.name}>
              {g.name} {row.groups[i]} 人
            </span>
          ))}
        </div>
        <small>
          阅读、订阅、催更和评分按题材热度、更新间隔与正文特征在本机计算，生成评论不会改变这些数字。每章发布后立即统计一次，再每
          6 小时更新，24 小时结束。评分和追更人数会影响送交出版社时的发行表现。
        </small>
      </details>
    </>
  );
}
export function SerialPage({
  view,
  show,
  books,
  author,
  openPress,
}: {
  view: AuthorView;
  show: (v: AuthorView) => void;
  books: Book[];
  author: () => void;
  openPress: (id?: string) => void;
}) {
  const town = view.data?.town,
    all = town?.serials ?? [];
  const [current, choose] = useState(all[0]?.book ?? ""),
    [source, pickSource] = useState(""),
    [mode, tab] = useState<Mode>("读者反馈"),
    [chapter, select] = useState("");
  const s = all.find((x) => x.book === current),
    book = books.find((b) => !b.broken && b.id === (s?.book ?? source));
  const eligible = books.filter(
    (b) => !b.broken && !b.archived && !all.some((x) => x.book === b.id),
  );
  const r = useMemo(() => (s ? serialReport(s) : undefined), [s]);
  const selected =
    r?.rows.find((x) => x.episode.id === chapter) ?? r?.rows.at(-1);
  if (!view.data)
    return (
      <div className="hubWarning">{view.error || "正在读取连载记录…"}</div>
    );
  function switchSeries(id: string) {
    choose(id);
    tab("读者反馈");
    select("");
    pickSource("");
  }
  const send: SendAction = (request) => {
    const v = window.desk.author({
      kind: "town",
      op: "serial",
      revision: revision(town),
      request,
    });
    show(v);
    if (v.error) return false;
    if (request.type === "post") {
      switchSeries(request.book);
      select(request.chapter);
    }
    return true;
  };
  return (
    <div className="serialPage">
      <div className="hubTitle">
        <h1>
          作品连载
          <HelpTip topic="serial" />
        </h1>
        <small>本机读者 · 手动更新</small>
        <button className="townWallet" onClick={author}>
          <Droplet />
          {fmt(balance(view.data).ink)} 墨水
          <ChevronRight />
        </button>
      </div>
      {view.error && (
        <div role="alert" className="hubWarning">
          {view.error}
        </div>
      )}
      {all.length > 0 && (
        <div className="serialBar">
          <select
            aria-label="我的连载"
            value={s?.book ?? ""}
            onChange={(e) => switchSeries(e.target.value)}
          >
            {!s && <option value="">选择已有连载</option>}
            {all.map((t) => (
              <option key={t.book} value={t.book}>
                {t.title} · {t.episodes.length} 章
              </option>
            ))}
          </select>
          <button onClick={() => switchSeries("")}>
            <Plus />
            开新连载
          </button>
        </div>
      )}
      {!s || !r || !selected ? (
        <div className="serialStart">
          <section className="hubPanel">
            <h3>
              <Feather />
              发布第一章
            </h3>
            <label>
              从书架选择作品
              <select
                aria-label="连载作品"
                value={source}
                onChange={(e) => pickSource(e.target.value)}
              >
                <option value="">请选择作品</option>
                {eligible.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </label>
            {book ? (
              <PostForm key={book.id} book={book} send={send} />
            ) : (
              <p>
                {eligible.length
                  ? "选中作品后，选择要发布的章节。"
                  : "暂无未开连载的作品，请先在书架创建作品或移出归档。"}
              </p>
            )}
          </section>
          <section className="hubPanel serialGuide">
            <BookOpenText />
            <h3>从书架到读者</h3>
            <p>
              发布只在本机生效。另行确认生成 AI
              评论时，才会把预览中的内容发给所选模型。
            </p>
            <p>
              首章免费。后续每章可选择免费或订阅。读者会在 24
              小时内陆续到来，追更人数会影响下次更新。
            </p>
            <p>
              随时可将已发布的章节送交自己的出版社，每本限一次。继续修稿和连载不会改变出版记录。
            </p>
          </section>
        </div>
      ) : (
        <>
          <div className="serialHead">
            <div>
              <h3>
                {s.title}
                <em>{genres[s.genre]}</em>
              </h3>
              <small>
                {s.pen}　·　{r.rows.length} 章　·　{fmt(r.words)} 字
              </small>
            </div>
            <div className="serialFigures">
              {[
                ["追更人数", r.followers],
                ["累计阅读", r.readers],
                ["累计订阅", r.paid],
                ["到账墨水", r.income],
              ].map(([k, n]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{fmt(Number(n))}</b>
                </div>
              ))}
            </div>
          </div>
          <div className="townNav">
            {modes.map(([name, Icon]) => (
              <button
                key={name}
                data-serial={name}
                aria-pressed={name === mode}
                onClick={() => tab(name)}
              >
                <Icon />
                {name}
              </button>
            ))}
            <small>再获 {10 - (r.paid % 10)} 次订阅可得 1 墨水</small>
          </div>
          {mode === "更新章节" ? (
            <section className="hubPanel serialForm">
              <h3>
                <Feather />
                发布新章节
              </h3>
              {book ? (
                <PostForm key={book.id} book={book} series={s} send={send} />
              ) : (
                <p>原作品不在当前书架中，保留已有记录。</p>
              )}
            </section>
          ) : mode === "原创出版" ? (
            <Publisher
              series={s}
              title={town?.press?.books.find(
                (x) => x.id === serialTitleId(s.book),
              )}
              hasPress={!!town?.press}
              openPress={openPress}
              send={send}
            />
          ) : (
            <div className="serialGrid">
              <section className="hubPanel serialList">
                <h3>
                  <UsersRound />
                  已发布章节
                </h3>
                {[...r.rows].reverse().map((x) => (
                  <button
                    key={x.episode.id}
                    aria-pressed={selected === x}
                    onClick={() => select(x.episode.id)}
                  >
                    <b>{x.episode.title}</b>
                    <small>
                      {x.episode.paid ? "订阅" : "免费"} · {x.readers} 人阅读 ·
                      +{x.added} 追更
                    </small>
                  </button>
                ))}
              </section>
              <section className="hubPanel serialDetail">
                <Feedback
                  key={s.book + "/" + selected.episode.id}
                  series={s}
                  show={show}
                  row={selected}
                  book={book}
                />
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
