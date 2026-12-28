import { HelpTip } from "../tutorial/HelpTip";
import { useState } from "react";
import {
  Feather,
  Droplet,
  Check,
  PenLine,
  Clock3,
  CalendarCheck,
  Gift,
  BookOpen,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { localDay } from "../editor/counts";
import { dayDate, monthDates } from "../editor/writingStats";
import {
  unreadBadges,
  type AuthorView,
  type Author,
  type AuthorAction,
  balance,
  rank,
  checkIns,
  minute,
  signInk,
  signSteps,
  titles,
  wordSteps,
  timeSteps,
  baseTime,
  baseWords,
  goalReward,
  validGoal,
} from "./author";
import { badges, earned, type ShelfFacts } from "./achievements";
import { BadgeGallery } from "./BadgeGallery";
import "./author.css";

const num = (v: number) => v.toLocaleString("zh-CN");
const api = window.desk;
type Action = (action: AuthorAction) => boolean;
function Landscape() {
  return (
    <svg
      className="authorHills"
      aria-hidden="true"
      viewBox="0 0 530 156"
      preserveAspectRatio="xMaxYMax meet"
    >
      <circle cx="436" cy="52" r="29" fill="#efc886" />
      <path
        fill="#c5d9c8"
        d="M0 156 Q85 148 140 125 T231 117 Q257 113 296 95 L314 96 355 78 371 81 407 70 420 72 455 59 479 62 514 40 530 44V156Z"
      />
      <path
        fill="#96b8a5"
        d="M110 156 Q136 150 159 146T202 131 L272 122 315 110 341 115 378 101 414 98 439 84 458 87 501 70 530 75V156Z"
      />
      <path
        fill="#5e927d"
        d="M224 156 Q273 146 302 139 T351 132 L400 116 445 112 462 105 477 106 502 97 530 93V156Z"
      />
      <path
        fill="#3a7061"
        d="M330 156 Q380 151 405 141T453 135L510 113 530 111V156Z"
      />
      <g fill="none" stroke="#51796a" strokeWidth="1.6" strokeLinecap="round">
        <path d="M339 47q6 -1 10 4q2 -6 9 -7m10 -12q5 0 7 3q3 -6 8 -6m-76 13q5 0 7 4q2 -4 7 -5" />
      </g>
    </svg>
  );
}
function Profile({ data, act }: { data: Author; act: Action }) {
  const [account] = useState(() => api.account());
  const owned = earned(data);
  const special = badges.filter((b) => b.title && owned.has(b.id));
  const { ink, xp } = balance(data);
  const { level, progress, need, name } = rank(xp);
  return (
    <div className="authorProfile">
      <Landscape />
      <div className="authorIdentity">
        <span>
          <Feather />
        </span>
        <div>
          <strong title={account.name}>{account.name}</strong>
          <select
            aria-label="佩戴称号"
            value={
              typeof data.title === "number"
                ? data.title
                : "badge:" + data.title
            }
            onChange={(e) =>
              act({
                kind: "title",
                value: e.target.value.startsWith("badge:")
                  ? e.target.value.slice(6)
                  : Number(e.target.value),
              })
            }
          >
            <option value={0}>{name} · 自动</option>
            {special.length > 0 && (
              <optgroup label="成就称号">
                {special.map((b) => (
                  <option key={b.id} value={"badge:" + b.id}>
                    {b.title}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="等级称号">
              {titles.map(([lv, label]) => (
                <option key={lv} value={lv} disabled={level < lv}>
                  {label}
                  {level < lv ? ` · Lv.${lv} 解锁` : ""}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </div>
      <div className="authorLevel">
        <div className="authorLine">
          <strong>Lv.{level}</strong>
          <span>
            {level === 100 ? "已满级" : `${num(progress)} / ${num(need)} 经验`}
          </span>
        </div>
        <progress
          aria-label="等级进度"
          value={level === 100 ? need : progress}
          max={need}
        />
        <small>累计经验 {num(xp)}</small>
      </div>
      <div className="inkTotal">
        <span>
          <Droplet />
          墨水余额
        </span>
        <strong>{num(ink)}</strong>
      </div>
    </div>
  );
}
function Steps({
  steps,
  amount,
  unit,
}: {
  steps: readonly (readonly number[])[];
  amount: number;
  unit: string;
}) {
  return (
    <div className="authorSteps">
      {steps.map(([n, ink, xp]) => (
        <div
          key={n}
          data-got={amount >= n}
          title={`${n} ${unit} · ${ink} 墨水${xp ? ` · ${xp} 经验` : ""}${amount >= n ? " · 已获得" : ""}`}
        >
          <span>
            {amount >= n && <Check />}
            {n} {unit}
          </span>
          <small>+{ink} 墨水</small>
        </div>
      ))}
    </div>
  );
}
function WritingPanel({
  data,
  day,
  act,
}: {
  data: Author;
  day: string;
  act: Action;
}) {
  const [goal, setGoal] = useState<string | null>(null);
  const d = data.days[day],
    words = d?.words ?? 0,
    ms = d?.ms ?? 0,
    minutes = Math.floor(ms / minute);
  const { ink, xp } = balance(data, day);
  return (
    <div className="hubPanel authorWriting">
      <div className="hubPanelTop">
        <h3>
          <PenLine />
          今日写作
        </h3>
        <button
          className="authorGoal"
          onClick={() => setGoal(goal !== null ? null : String(data.goal))}
        >
          {goal !== null ? "取消" : "调整目标"}
        </button>
      </div>
      {goal !== null && (
        <form
          className="authorGoalForm"
          onSubmit={(e) => {
            e.preventDefault();
            if (validGoal(+goal) && act({ kind: "goal", value: +goal }))
              setGoal(null);
          }}
        >
          <label>
            每天{" "}
            <input
              autoFocus
              aria-label="每日码字目标"
              type="number"
              required
              min={1}
              max={999999}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />{" "}
            字
          </label>
          <button className="primary" type="submit">
            保存
          </button>
          <small>当日已领的目标奖励会保留，每天只发一次。</small>
        </form>
      )}
      <div className="authorLine">
        <span>手动码字</span>
        <div>
          <strong>{num(words)}</strong> / {num(data.goal)} 字
        </div>
      </div>
      <progress
        aria-label="每日目标进度"
        value={Math.min(words, data.goal)}
        max={data.goal}
      />
      <small>
        {d?.entries.goal
          ? words < data.goal
            ? "调整前已达标，今日奖励已保留"
            : "今日目标奖励已到账"
          : `达标奖励　+${goalReward.ink} 墨水 · +${goalReward.xp} 经验`}
      </small>
      <Steps steps={wordSteps} unit="字" amount={words} />
      <div className="authorLine">
        <span>
          <Clock3 />
          有效写作
        </span>
        <div>
          <strong>{minutes}</strong> 分钟 {Math.floor(ms / 1000) % 60} 秒
        </div>
      </div>
      <Steps steps={timeSteps} unit="分钟" amount={minutes} />
      <div className="authorBottom">
        <span>今日收支</span>
        <b>
          {ink > 0 ? "+" : ""}
          {num(ink)} 墨水　+{num(xp)} 经验
        </b>
      </div>
    </div>
  );
}
function SignPanel({
  data,
  day,
  act,
}: {
  data: Author;
  day: string;
  act: Action;
}) {
  const date = dayDate(day),
    dates = monthDates(date);
  const { done, month, streak } = checkIns(data, day);
  const next = signSteps.find(([n]) => n === month + 1);
  const gain = signInk + (next?.[1] ?? 0);
  return (
    <div className="hubPanel authorSign">
      <div className="hubPanelTop">
        <h3>
          <CalendarCheck />
          {date.getMonth() + 1} 月签到
        </h3>
        <button
          className="primary signToday"
          disabled={done}
          onClick={() => act({ kind: "sign" })}
        >
          {done ? (
            <>
              <Check />
              今日已签
            </>
          ) : (
            <>
              <Gift />
              签到 +{gain} 墨水
            </>
          )}
        </button>
      </div>
      <small>
        本月累计 <b>{month}</b> 天　连续签到 <b>{streak}</b> 天
      </small>
      <div className="signGrid" aria-label="本月签到日历">
        {Array.from("一二三四五六日", (s) => (
          <small key={s}>{s}</small>
        ))}
        {dates.map((at, i) => {
          const dateKey = localDay(at),
            signed = !!data.days[dateKey]?.entries.sign;
          return (
            <div
              key={dateKey}
              style={
                i === 0
                  ? { gridColumnStart: ((at.getDay() + 6) % 7) + 1 }
                  : undefined
              }
              data-signed={signed}
              aria-current={day === dateKey ? "date" : undefined}
              title={`${dateKey} · ${signed ? "已签到" : "未签到"}`}
            >
              {at.getDate()}
              {signed && <Check />}
            </div>
          );
        })}
      </div>
      <div className="authorLine">
        <span>累计签到奖励</span>
        <small>断签不清零</small>
      </div>
      <Steps steps={signSteps} amount={month} unit="天" />
    </div>
  );
}
function Ledger({ data }: { data: Author }) {
  const [page, setPage] = useState(0);
  const entries = Object.keys(data.days)
    .sort((a, b) => +dayDate(b) - +dayDate(a))
    .flatMap((date) =>
      Object.entries(data.days[date].entries)
        .reverse()
        .map(([key, entry]) => ({ date, key, ...entry })),
    );
  const pages = Math.ceil(entries.length / 12);
  return (
    <div className="hubPanel authorLedger">
      <div className="hubPanelTop">
        <h3>
          <BookOpen />
          收支记录
        </h3>
        <small>按日期和来源合并 · 共 {entries.length} 条</small>
      </div>
      {entries.length ? (
        <>
          <div className="rewardRow">
            <span>日期</span>
            <span>来源</span>
            <span>墨水</span>
            <span>经验</span>
          </div>
          {entries
            .slice(page * 12, page * 12 + 12)
            .map(({ date, key, label, ink, xp }) => (
              <div className="rewardRow" key={date + key}>
                <span>{date}</span>
                <span>{label}</span>
                <b data-minus={ink < 0}>
                  {ink > 0 ? "+" : ""}
                  {num(ink)}
                </b>
                <b>{xp ? `+${num(xp)}` : "—"}</b>
              </div>
            ))}
          {pages > 1 && (
            <div className="ledgerPages">
              <button
                aria-label="上一页"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </button>
              {page + 1} / {pages}
              <button
                aria-label="下一页"
                disabled={page + 1 === pages}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      ) : (
        <p>还没有收支记录。签到或开始写作，就能获得墨水。</p>
      )}
    </div>
  );
}
function Rules() {
  const rows = [
    ["每手动码字 100 字", baseWords.ink, baseWords.xp],
    ["每有效写作 10 分钟", baseTime.ink, baseTime.xp],
    ["完成每日目标", goalReward.ink, goalReward.xp],
    ...wordSteps.map(([n, i, x]) => [`当日码字 ${n} 字`, i, x]),
    ...timeSteps.map(([n, i, x]) => [`当日写作 ${n} 分钟`, i, x]),
  ];
  return (
    <div className="authorColumns">
      <div className="hubPanel">
        <h3>写作奖励</h3>
        {rows.map(([label, i, x]) => (
          <div className="authorRule" key={label}>
            <span>{label}</span>
            <b>+{i} 墨水</b>
            <span>+{x} 经验</span>
          </div>
        ))}
      </div>
      <div className="hubPanel authorRules">
        <h3>如何结算</h3>
        <p>
          同一账号下，所有作品的正文和粗稿一起累计。每 100 字和每 10
          分钟的奖励不限次数，未凑满的部分可以带到下一天。每日各档奖励可以叠加，每档只发一次。
        </p>
        <p>
          手动码字统计键盘和输入法提交的非空白文字。粘贴、导入、AI
          采纳、撤销重做和版本恢复不增加手打字数。删稿不扣奖励，修改时照常计时。离开编辑器或停笔
          30 秒后暂停。
        </p>
        <p>
          每日签到获得 {signInk}{" "}
          墨水，本月累计签到达到指定天数还有额外奖励。连续天数跨月保留，累计奖励每月重新开始。
        </p>
        <p>
          返回书架后结算成就。每项成就只奖励一次，墨水自动到账，部分成就附带专属称号。点击账号名下的称号可切换。
        </p>
      </div>
    </div>
  );
}
export function AuthorCenter({
  day,
  facts,
  view,
  show,
}: {
  day: string;
  facts: ShelfFacts;
  view: AuthorView;
  show: (v: AuthorView) => void;
}) {
  const [tab, switchTab] = useState("总览");
  const [notice, tell] = useState("");
  const data = view.data;
  const fresh = unreadBadges(data);
  const [recent, setRecent] = useState<string[]>([]);
  function navigate(s: string) {
    switchTab(s);
    tell("");
    if (s === "成就图鉴" && fresh.length) {
      setRecent(fresh);
      act({ kind: "seen" });
    }
  }
  function act(action: AuthorAction) {
    const result = api.author(action);
    show(result);
    tell("");
    if (result.error || !result.data || !data) return false;
    const gain = balance(result.data).ink - balance(data).ink;
    if (gain > 0)
      tell(
        `${action.kind === "sign" ? "签到成功" : "今日达标"}，获得 ${gain} 墨水。`,
      );
    return true;
  }
  return (
    <div className="authorCenter">
      <div className="hubTitle">
        <h1>
          作者中心
          <HelpTip topic="author" />
        </h1>
        <div className="hubSwitch">
          {["总览", "成就图鉴", "收支记录", "奖励规则"].map((s) => (
            <button
              key={s}
              aria-pressed={tab === s}
              data-author-tab={s}
              onClick={() => navigate(s)}
            >
              {s}
              {s === "成就图鉴" && fresh.length > 0 && (
                <span className="badgeCount">{fresh.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      {view.error && (
        <div className="hubWarning" role="alert">
          {view.error}
        </div>
      )}
      {data && (
        <>
          <Profile data={data} act={act} />
          {!!data.town?.contracts?.debt && (
            <div className="hubWarning">
              合约欠款 {num(data.town.contracts.debt)} 墨水。请在「墨汀小镇 →
              杠杆合约」还款。
            </div>
          )}
          {notice && (
            <div className="hubNotice" role="status">
              {notice}
            </div>
          )}
          {tab === "总览" && fresh.length > 0 && (
            <button
              className="badgeNotice"
              onClick={() => navigate("成就图鉴")}
            >
              <Gift />
              新解锁 {fresh.length} 项成就，奖励已到账
              <span>
                查看图鉴 <ChevronRight />
              </span>
            </button>
          )}
          {tab === "成就图鉴" ? (
            <BadgeGallery
              data={data}
              facts={facts}
              recent={recent}
              wear={(value) => act({ kind: "title", value })}
            />
          ) : tab === "总览" ? (
            <div className="authorColumns">
              <WritingPanel data={data} day={day} act={act} />
              <SignPanel data={data} day={day} act={act} />
            </div>
          ) : tab === "收支记录" ? (
            <Ledger data={data} />
          ) : (
            <Rules />
          )}
        </>
      )}
    </div>
  );
}
