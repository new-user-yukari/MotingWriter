import { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { bookWords, localDay } from "./counts";
import {
  dayDate,
  modeKey,
  monthDates,
  streak,
  summarize,
  type Scope,
} from "./writingStats";
import type { Book } from "../library/shelf";
import "./writingCalendar.css";

const labels = { body: "正文", rough: "粗稿", both: "合计" };
const num = (n: number) => n.toLocaleString("zh-CN");
const signed = (n: number) => (n > 0 ? "+" : "") + num(n);
function duration(ms: number) {
  if (!ms) return "—";
  if (ms < 1000) return "不到 1 秒";
  const minutes = Math.floor(ms / 60000);
  if (minutes >= 60)
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  return minutes
    ? `${minutes} 分 ${Math.floor(ms / 1000) % 60} 秒`
    : `${Math.floor(ms / 1000)} 秒`;
}
function speed(v: ReturnType<typeof summarize>) {
  return v.ms < 60000
    ? "—"
    : signed(Math.round(((v.added - v.removed) * 3600000) / v.ms));
}
function BookTarget({ book, change }: { book: Book; change: () => void }) {
  const log = book.writing!;
  const [text, edit] = useState<string>();
  const total = bookWords(book),
    target = log.target;
  const valid = !text || /^[1-9]\d{0,8}$/.test(text);
  function apply() {
    if (!valid) return;
    if (text) log.target = Number(text);
    else delete log.target;
    edit(undefined);
    change();
  }
  return (
    <div className="bookTarget">
      <div className="wcRow">
        <b>全书进度</b>
        <span>
          已定稿 {book.chapters.filter((c) => c.stage === "已定稿").length} /{" "}
          {book.chapters.length} 章
        </span>
      </div>
      {text === undefined ? (
        <>
          <div className="wcRow">
            <span>
              正文 {num(total)}
              {target ? ` / ${num(target)}` : ""} 字
            </span>
            {!!target && (
              <b>{num(Math.floor((total * 1000) / target) / 10)}%</b>
            )}
          </div>
          {target && (
            <progress
              aria-label="全书正文进度"
              value={Math.min(total, target)}
              max={target}
            />
          )}
          <button
            className="setTarget"
            onClick={() => edit(String(target ?? ""))}
          >
            {target ? "修改目标" : "设置正文目标"}
          </button>
        </>
      ) : (
        <>
          <input
            autoFocus
            aria-label="全书正文目标字数"
            placeholder="目标字数，留空可清除"
            inputMode="numeric"
            maxLength={10}
            value={text}
            onChange={(e) => edit(e.target.value.trim())}
            onKeyDown={(e) => {
              if (e.key === "Enter") apply();
            }}
          />
          {!valid && <small role="alert">请填入 1 至 9 位正整数</small>}
          <div className="wcRow">
            <button onClick={() => edit(undefined)}>取消</button>
            <button className="saveTarget" disabled={!valid} onClick={apply}>
              保存目标
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export function WritingCalendar({
  book,
  today,
  rough,
  change,
  close,
}: {
  book: Book;
  today: string;
  rough: boolean;
  change: () => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [scope, choose] = useState<Scope>(modeKey(rough));
  const [picked, pick] = useState<string>();
  const key = picked ?? today,
    date = dayDate(key),
    now = dayDate(today);
  const month = date.getMonth(),
    year = date.getFullYear();
  const current = month === now.getMonth() && year === now.getFullYear();
  const log = book.writing!;
  const dates = monthDates(date);
  const totals = summarize(
    dates.map((d) => log.days[localDay(d)]),
    scope,
  );
  const selected = summarize([log.days[key]], scope);
  const series = streak(log, scope, date);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  function move(step: number) {
    const days = monthDates(new Date(year, month + step, 1));
    const day = days[Math.min(date.getDate(), days.length) - 1];
    pick(day >= now ? undefined : localDay(day));
  }
  return (
    <dialog
      ref={dialog}
      className="writingCalendar"
      aria-label="写作日历"
      onCancel={close}
    >
      <div className="wcRow wcHeading">
        <CalendarDays />
        <b>写作日历</b>
        <span title={book.title}>{book.title}</span>
        <div role="group" aria-label="统计稿件" className="wcScope">
          {(Object.keys(labels) as Scope[]).map((v) => (
            <button
              key={v}
              aria-pressed={scope === v}
              data-scope={v}
              onClick={() => choose(v)}
            >
              {labels[v]}
            </button>
          ))}
        </div>
        <button title="关闭写作日历" onClick={close}>
          <X />
        </button>
      </div>
      <div className="wcMain">
        <div className="wcMonth">
          <div className="wcRow wcMonthNav">
            <button title="上个月" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <b>
              {year} 年 {month + 1} 月
            </b>
            <button title="下个月" disabled={current} onClick={() => move(1)}>
              <ChevronRight />
            </button>
            <button className="wcToday" onClick={() => pick(undefined)}>
              回到今天
            </button>
          </div>
          <div className="wcSummary">
            <div
              title={`写入 ${num(totals.added)} 字，删除 ${num(totals.removed)} 字`}
            >
              <span>本月净增</span>
              <b className="wcMonthNet" data-negative={totals.net < 0}>
                {signed(totals.net)}
              </b>
            </div>
            <div>
              <span>写作天数</span>
              <b>{totals.days} 天</b>
            </div>
            <div>
              <span>码字时间</span>
              <b>{duration(totals.ms)}</b>
            </div>
            <div title="按章节去重，统计本月设为已定稿的章节">
              <span>本月定稿</span>
              <b>{totals.finalized} 章</b>
            </div>
          </div>
          <div className="wcDates">
            {Array.from("一二三四五六日").map((d) => (
              <span key={d}>{d}</span>
            ))}
            {dates.map((d, i) => {
              const day = localDay(d),
                item = summarize([log.days[day]], scope);
              const desc =
                `${month + 1} 月 ${i + 1} 日 · ` +
                (item.days ? `净增 ${signed(item.net)} 字` : "无码字记录") +
                (item.finalized ? ` · 定稿 ${item.finalized} 章` : "");
              return (
                <button
                  key={day}
                  data-day={day}
                  aria-pressed={key === day}
                  aria-current={day === today ? "date" : undefined}
                  aria-label={desc}
                  title={desc}
                  disabled={d > now}
                  data-negative={item.net < 0}
                  data-active={!!item.days}
                  style={
                    !i
                      ? { gridColumnStart: ((d.getDay() + 6) % 7) + 1 }
                      : undefined
                  }
                  onClick={() => pick(day === today ? undefined : day)}
                >
                  <span>
                    {i + 1}
                    {!!item.finalized && <em />}
                  </span>
                  {item.days > 0 && <b>{signed(item.net)}</b>}
                </button>
              );
            })}
          </div>
          <div className="wcRow wcLegend">
            <span>
              <em /> 当日定稿
            </span>
            <span>空白表示无记录，0 表示增删相抵</span>
          </div>
          <div className="wcRow wcTotals">
            <span>
              本月写入 <b>{num(totals.added)}</b>
            </span>
            <span>
              删除 <b>{num(totals.removed)}</b>
            </span>
            <span title="净增字数除以码字小时数，满一分钟后显示">
              净增 / 时 <b>{speed(totals)}</b>
            </span>
          </div>
          {totals.legacy !== undefined && (
            <small>
              本月净增含旧版记录 {signed(totals.legacy)} 字，旧记录仅保留净增。
            </small>
          )}
        </div>
        <div className="wcDetails">
          <div className="wcRow">
            <b>
              {month + 1} 月 {date.getDate()} 日
            </b>
            <span>
              {key === today
                ? "今天"
                : `星期${"日一二三四五六"[date.getDay()]}`}
            </span>
          </div>
          {selected.days ? (
            <>
              <div className="wcNet" data-negative={selected.net < 0}>
                <strong>{signed(selected.net)}</strong> 字
                <span>{labels[scope]}净增</span>
              </div>
              <dl>
                <dt>写入 / 删除</dt>
                <dd>
                  {num(selected.added)} / {num(selected.removed)}
                </dd>
                <dt title="只计从创作、改写和协同改稿确认写入的变更，撤销不抹去采纳记录">
                  其中 AI 采纳
                </dt>
                <dd>{num(selected.ai)} 字</dd>
                <dt>码字时间</dt>
                <dd>{duration(selected.ms)}</dd>
                <dt title="以当日净增计算，满一分钟后显示">净增 / 时</dt>
                <dd>{speed(selected)}</dd>
                <dt>连续写作</dt>
                <dd>{series} 天</dd>
              </dl>
              {selected.legacy !== undefined && (
                <small>
                  含旧版净增 {signed(selected.legacy)}{" "}
                  字。写入、删除和计时从升级后开始。
                </small>
              )}
            </>
          ) : (
            <div className="wcEmpty">
              当天没有{scope === "both" ? "" : labels[scope]}码字记录
            </div>
          )}
          {selected.finalized > 0 && (
            <div className="wcRow">
              <span>当日定稿</span>
              <b>{selected.finalized} 章</b>
            </div>
          )}
          <BookTarget book={book} change={change} />
        </div>
      </div>
      <div className="wcHint">
        按本机日期统计。删字、删章和撤销会扣回字数，净增可以为负。停笔 30
        秒或离开编辑器后暂停计时。
      </div>
    </dialog>
  );
}
