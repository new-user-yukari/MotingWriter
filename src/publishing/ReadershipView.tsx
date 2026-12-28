import { useMemo, useState } from "react";
import {
  ChevronRight,
  TrendingUp,
  Clock3,
  Star,
  BookOpen,
  UsersRound,
  LibraryBig,
} from "lucide-react";
import { townTime } from "../market/market";
import {
  marketSlot,
  marketInterval,
  readerMarket,
  genres,
  groups,
  heatLabel,
  readerShare,
  reputation,
  ratingOf,
  type Market,
  type Feedback,
} from "./readerMarket";
import { chartRows, ranked, units, type Format } from "./pressCharts";
import type { Press, Title } from "./press";
import "./readership.css";

const delta = (n: number) => (n > 0 ? "+" : "") + n;
const score = (v?: number) => (v === undefined ? "暂无" : v.toFixed(1));
function Spark({ market: m }: { market: Market }) {
  const values = Array.from(
    { length: 29 },
    (_, i) => readerMarket(m.slot - 28 + i)[m.genre].heat,
  );
  const path = values
    .map((v, i) => `${i * 4},${38 - (v - 45) * 0.3}`)
    .join(" ");
  return (
    <svg
      className="readerSpark"
      aria-label="近七天题材热度"
      viewBox="0 0 112 40"
      preserveAspectRatio="none"
    >
      <line
        x1="0"
        x2="112"
        y1="21.5"
        y2="21.5"
        stroke="#bcccbf"
        strokeDasharray="3 3"
      />
      <polygon
        fill="currentColor"
        opacity=".1"
        points={`0,40 ${path} 112,40`}
      />
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        points={path}
      />
    </svg>
  );
}
export function MarketHint({
  genre,
  now,
  delay = 0,
  studio = false,
}: {
  genre: number;
  now: number;
  delay?: number;
  studio?: boolean;
}) {
  const m = readerMarket(marketSlot(now + delay * 3600000))[genre];
  return (
    <details className="readerHint">
      <summary>
        {studio ? "上市时预计" : "当前市场"}　{m.name}热度 <b>{m.heat}</b> ·{" "}
        {groups[m.lead].name}最多 · 同行在售 {m.rivals.length} 本
      </summary>
      <p>
        {groups[m.lead].preference}。{m.name}读者中约 {m.paper}%
        偏好纸书。同题材竞争预计分流 {m.pressure}% 的需求。热度以 100 为常态。
      </p>
      {studio && (
        <div className="readerDates">
          {[0, 6, 24].map((n) => {
            const frame = readerMarket(marketSlot(now + n * 3600000))[genre];
            return (
              <div key={n} className={n === delay ? "selected" : ""}>
                <b>{n ? `${n} 小时后` : "立即上市"}</b>
                <span>热度 {frame.heat}</span>
                <span>分流 {frame.pressure}%</span>
              </div>
            );
          })}
        </div>
      )}
    </details>
  );
}
export function ReaderReviews({
  reviews,
  ended,
}: {
  reviews?: Feedback;
  ended: boolean;
}) {
  if (!reviews)
    return (
      <small className="legacyEdition">
        本书沿用 0.15.0 发行规则，销量计入榜单，未采集读者评分。
      </small>
    );
  const boost = reputation(reviews) - 100;
  return (
    <details className="readerFeedback">
      <summary>
        <Star />
        读者口碑　
        <b>
          {reviews.votes ? `${score(ratingOf(reviews))} 分` : "暂无评分"}
        </b> · {reviews.votes} 条
        {!ended && reviews.votes > 0 ? ` · 下期需求 ${delta(boost)}%` : ""}
      </summary>
      {reviews.byGroup.map((g, i) => {
        const band = groups[i],
          rating = ratingOf(g);
        return (
          <div className="readerVoice" key={band.name}>
            <b>{band.name}</b>
            <span>
              {rating ? `${score(rating)} 分 · ${g.votes} 条` : "暂无评分"}
            </span>
            <span>
              {rating === undefined
                ? band.preference
                : rating >= 7.5
                  ? band.voice[0]
                  : rating < 6.5
                    ? band.voice[1]
                    : "整体符合预期，还有些地方可以改进。"}
            </span>
          </div>
        );
      })}
      <small>
        满分 10
        分。评分来自已售出的纸书和电子版，按人数汇总。口碑从下一期开始影响销量，评价较少时影响较小。
      </small>
    </details>
  );
}
function Trends({
  now,
  showCharts,
}: {
  now: number;
  showCharts: (genre: number) => void;
}) {
  const slot = marketSlot(now),
    market = readerMarket(slot),
    prev = readerMarket(slot - 4);
  const sorted = market
    .slice()
    .sort((a, b) => b.heat - a.heat || a.genre - b.genre);
  const [genre, select] = useState(sorted[0].genre);
  const m = market[genre],
    change = m.heat - prev[genre].heat;
  return (
    <div className="readerGrid">
      <section className="hubPanel readerTrends">
        <div className="pressLine">
          <h3>
            <TrendingUp />
            题材热度
          </h3>
          <small>近 7 天走势</small>
        </div>
        <div className="readerTrendsList">
          {sorted.map((row) => {
            const diff = row.heat - prev[row.genre].heat;
            return (
              <button
                key={row.name}
                data-genre={row.genre}
                aria-pressed={row.genre === genre}
                onClick={() => select(row.genre)}
              >
                <b>{row.name}</b>
                <Spark market={row} />
                <strong>{row.heat}</strong>
                <span className={diff >= 0 ? "readerRise" : "readerDrop"}>
                  {delta(diff)}
                </span>
              </button>
            );
          })}
        </div>
        <small>
          热度 100 为常态。右栏数字为相较 24 小时前的变化。每 6 小时更新。
        </small>
      </section>
      <div>
        <section className="hubPanel readerFocus">
          <div className="pressLine">
            <h3>
              {m.name} <em>{heatLabel(m.heat)}</em>
            </h3>
            <button onClick={() => showCharts(genre)}>
              查看{m.name}榜 <ChevronRight />
            </button>
          </div>
          <div className="readerMetrics">
            <div>
              <small>当前热度</small>
              <strong>{m.heat}</strong>
            </div>
            <div>
              <small>较昨日</small>
              <strong>{delta(change)}</strong>
            </div>
            <div>
              <small>纸书偏好</small>
              <strong>{m.paper}%</strong>
            </div>
            <div>
              <small>同行分流</small>
              <strong>{m.pressure}%</strong>
            </div>
          </div>
          <h3>
            <UsersRound />
            读者构成
          </h3>
          {groups.map((g, i) => {
            const share = readerShare(m, i);
            return (
              <div className="readerMix" key={g.name}>
                <b>{g.name}</b>
                <div>
                  <span style={{ width: share + "%" }} />
                </div>
                <strong>{share}%</strong>
                <small>{g.preference}</small>
              </div>
            );
          })}
        </section>
        <section className="hubPanel readerRivals">
          <div className="pressLine">
            <h3>
              <LibraryBig />
              同题材在售
            </h3>
            <small>同行共 {m.rivals.length} 本</small>
          </div>
          {m.rivals.length === 0 ? (
            <p>目前没有同行在售，新书上市时竞争较小。</p>
          ) : (
            <div className="readerOffers">
              {m.rivals.map((r) => (
                <div className="readerOffer" key={r.id}>
                  <b>{r.title}</b>
                  <span>{r.house}</span>
                  <small>{townTime(r.at)} 上市</small>
                </div>
              ))}
            </div>
          )}
          <small>新书上市初期分流较多，接近销售期末时逐步减弱。</small>
        </section>
      </div>
    </div>
  );
}
function Charts({
  press,
  now,
  initial,
  openBook,
}: {
  press: Press;
  now: number;
  initial: number;
  openBook: (b: Title) => void;
}) {
  const [genre, select] = useState(initial),
    [days, windowSize] = useState<1 | 7>(7),
    [format, change] = useState<Format>("综合"),
    [mine, onlyMine] = useState(false);
  const rows = useMemo(() => chartRows(press, now, days), [press, now, days]);
  const list = ranked(rows, format, genre),
    best = list.findIndex((r) => r.own);
  const shown = list
    .map((r, i) => ({ r, rank: i + 1 }))
    .filter(({ r }) => !mine || r.own);
  const publishers = new Map<string, number>();
  for (const r of list)
    publishers.set(
      r.own ? "本社" : r.publisher,
      (publishers.get(r.own ? "本社" : r.publisher) ?? 0) + units(r, format),
    );
  const leaders = [...publishers].sort((a, b) => b[1] - a[1]);
  const total = list.reduce((s, r) => s + units(r, format), 0);
  return (
    <section className="hubPanel readerCharts">
      <div className="readerFilters">
        <div className="hubSwitch">
          {([7, 1] as const).map((d) => (
            <button
              key={d}
              data-days={d}
              aria-pressed={days === d}
              onClick={() => windowSize(d)}
            >
              {d === 1 ? "近 24 小时" : "近 7 天"}
            </button>
          ))}
        </div>
        <select
          aria-label="榜单题材"
          value={genre}
          onChange={(e) => select(Number(e.target.value))}
        >
          <option value={-1}>全部题材</option>
          {genres.map((g, i) => (
            <option value={i} key={g}>
              {g}
            </option>
          ))}
        </select>
        <div className="hubSwitch">
          {(["综合", "纸书", "电子版"] as const).map((f) => (
            <button
              key={f}
              data-format={f}
              aria-pressed={f === format}
              onClick={() => change(f)}
            >
              {f}
            </button>
          ))}
        </div>
        <button
          className="readerOwn"
          aria-pressed={mine}
          onClick={() => onlyMine(!mine)}
        >
          只看本社
        </button>
      </div>
      <div className="readerChartSummary">
        <div>
          <b>本社最佳　{best < 0 ? "暂未上榜" : `第 ${best + 1} 名`}</b>
          <small>
            {best >= 0 ? `《${list[best].title}》 · ` : ""}共 {list.length}{" "}
            本上榜
          </small>
        </div>
        <div>
          <b>本社销量　{publishers.get("本社") ?? 0}</b>
          <small>市场总销量 {total}</small>
        </div>
        <div>
          <b>出版销量领先　{leaders[0]?.[0] ?? "—"}</b>
          <small>{leaders.length} 家出版社</small>
        </div>
      </div>
      <details className="readerHouses">
        <summary>各出版社销量与份额</summary>
        {leaders.map(([name, count], i) => (
          <div key={name}>
            <b>
              {i + 1}　{name}
            </b>
            <span>{count} 册 / 份</span>
            <span>{((count / total) * 100).toFixed(1)}%</span>
          </div>
        ))}
      </details>
      <div className="readerRank readerHead">
        <span>排名</span>
        <span>书名 / 题材</span>
        <span>出版社</span>
        <span>口碑</span>
        <span>销量</span>
      </div>
      {shown.map(({ r, rank }) => {
        const entry = (
          <>
            <strong>{String(rank).padStart(2, "0")}</strong>
            <span>
              <b>{r.title}</b>
              <small>
                {genres[r.genre]} · {townTime(r.at)} 上市
              </small>
            </span>
            <span>
              {r.publisher}
              {r.own && <em>本社</em>}
            </span>
            <span>{score(r.score)}</span>
            <b>{units(r, format)}</b>
          </>
        );
        return r.own ? (
          <button
            key={r.id}
            className="readerRank readerMyBook"
            onClick={() => openBook(r.own!)}
          >
            {entry}
          </button>
        ) : (
          <div key={r.id} className="readerRank">
            {entry}
          </div>
        );
      })}
      {!shown.length && (
        <p>{mine ? "本社在所选范围内暂无销量。" : "所选范围内暂无销量。"}</p>
      )}
      <small>
        榜单按所选时段已结算的销量排名，同销量按上市时间、稿件编号排序。口碑为累计评分。点击本社书名可查看发行记录。
      </small>
    </section>
  );
}
export function ReadershipView({
  press,
  now,
  openBook,
}: {
  press: Press;
  now: number;
  openBook: (b: Title) => void;
}) {
  const [genre, view] = useState<number | null>(null);
  return (
    <div className="readership">
      <div className="readerModes">
        <div className="hubSwitch">
          <button
            data-reader="trends"
            aria-pressed={genre === null}
            onClick={() => view(null)}
          >
            <TrendingUp />
            市场风向
          </button>
          <button
            data-reader="charts"
            aria-pressed={genre !== null}
            onClick={() => view(-1)}
          >
            <BookOpen />
            畅销榜
          </button>
        </div>
        <small>
          <Clock3 />
          下次更新 {townTime((marketSlot(now) + 1) * marketInterval, "full")}
        </small>
      </div>
      {genre === null ? (
        <Trends now={now} showCharts={view} />
      ) : (
        <Charts press={press} now={now} openBook={openBook} initial={genre} />
      )}
    </div>
  );
}
