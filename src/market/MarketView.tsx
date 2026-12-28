import { memo, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Coins,
  Landmark,
  Newspaper,
} from "lucide-react";
import {
  tickMs,
  resolveFirm,
  label,
  quote,
  financials,
  payoutPolicy,
  business,
  weekOf,
  monday,
  impactAt,
  type Firm,
} from "./listings";
import type { Town, Order } from "./town";
import {
  barsFor,
  eventsFor,
  lengths,
  marketTime,
  townTime,
  markerGroups,
  overview,
  priceText,
  signText,
  trendPath,
} from "./market";
import "./market.css";
import { ListingBoard } from "./ListingBoard";
const num = (v: number) =>
  v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
function Rate({ v }: { v: number }) {
  return (
    <span className="townChange" data-up={v >= 0}>
      {signText(v)}
    </span>
  );
}
export const MarketOverview = memo(function MarketOverview({
  tick,
  pick,
}: {
  tick: number;
  pick: (f: Firm) => void;
}) {
  const m = useMemo(() => overview(tick), [tick]);
  const path = trendPath(m.values, 540, 114);
  return (
    <div className="marketOverview">
      <div className="marketHero">
        <div>
          <h3>
            <Activity />
            墨汀综合指数
          </h3>
          <div className="indexNumber">
            {m.index.toFixed(2)} <Rate v={m.change} />
          </div>
          <div className="marketBreadth">
            <span>上涨 {m.up.length}</span>
            <span>平盘 {m.flat.length}</span>
            <span>下跌 {m.down.length}</span>
          </div>
        </div>
        <div className="indexPlot">
          <svg
            viewBox="0 -5 540 124"
            role="img"
            aria-label="墨汀综合指数过去24小时走势"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="indexFill" x2="0" y2="1">
                <stop stopColor="#439579" stopOpacity=".42" />
                <stop offset="1" stopColor="#439579" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <path d={path + "L540 119H0Z"} fill="url(#indexFill)" />
            <path
              d={path}
              fill="none"
              stroke="#1c7859"
              strokeWidth="2.6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div className="townBetween">
            <small>{marketTime(tick - 96)}</small>
            <small>近 24 小时</small>
            <small>{marketTime(tick)}</small>
          </div>
        </div>
      </div>
      <ListingBoard tick={tick} pick={pick} />
      <div className="rankColumns">
        {[m.up, m.down].map((rows, i) => (
          <div key={i} className="hubPanel">
            <div className="townBetween">
              <h3>
                {i ? <ArrowDownRight /> : <ArrowUpRight />}
                {i ? "跌幅榜" : "涨幅榜"}
              </h3>
              <small>报价　 /　 24 小时</small>
            </div>
            {rows.map((r, k) => (
              <button
                className="marketRank"
                key={r.firm.id}
                onClick={() => pick(r.firm)}
              >
                <em>{k + 1}</em>
                <span>
                  {r.firm.name}
                  <small>{r.firm.trade}</small>
                </span>
                <b>{priceText(r.price)}</b>
                <Rate v={r.change} />
                <ChevronRight />
              </button>
            ))}
            {!rows.length && <p>本期没有{i ? "下跌" : "上涨"}的企业。</p>}
          </div>
        ))}
      </div>
      {m.flat.length > 0 && (
        <div className="flatFirms">
          平盘
          {m.flat.map((r) => (
            <button key={r.firm.id} onClick={() => pick(r.firm)}>
              {r.firm.name} · {priceText(r.price)}
            </button>
          ))}
        </div>
      )}
      <p>
        指数以各企业基础价为基准，8 家企业的价格比值取平均后乘以 1,000。涨跌幅与
        24 小时前相比。上市不足一天的新股以发行价为基准。
      </p>
    </div>
  );
});
function Fundamentals({ firm, tick }: { firm: Firm; tick: number }) {
  const day = Math.floor(tick / 96),
    r = financials(firm, day),
    week = weekOf(tick),
    policy = payoutPolicy(firm, week),
    paid = policy.perShare,
    changes = business(firm, day).events;
  const rows = [
    ["经营参考价", priceText(r.reference)],
    [
      "行业景气",
      r.industry > 400 ? "活跃" : r.industry < -400 ? "低迷" : "平稳",
    ],
    ["负债率", num(r.debt / 100) + "%"],
    ["30 日营收", num(r.revenue)],
    ["30 日净利润", num(r.profit)],
    ["营收环比", signText(r.growth / 100)],
    ["销售净利率", num(r.margin / 100) + "%"],
    ["上周每股分红", priceText(paid)],
    ["周股息率", num((100 * paid) / quote(firm, monday(week) - 1)) + "%"],
  ];
  return (
    <div className="firmProfile">
      <div className="townBetween">
        <h3>
          <Landmark />
          {firm.trade}
        </h3>
        <small>更新于 {marketTime(day * 96)}</small>
      </div>
      <div className="firmGrid">
        {rows.map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="firmSpecial">
        {r.metrics.map((m) => (
          <div key={m.label}>
            <small>{m.label}</small>
            <b>
              {num(m.value)} {m.unit}
            </b>
          </div>
        ))}
      </div>
      <div className="firmPayout">
        <span>
          {policy.profit !== undefined
            ? "上周净利润 " + num(policy.profit) + " · "
            : "本期分红 · "}
          {policy.reason}
        </span>
        <span>
          {policy.profit !== undefined
            ? policy.rate
              ? "分配周利润的 " +
                policy.rate +
                "%" +
                (paid === 0 ? " · 每股不足 0.01" : "")
              : "本期未派息"
            : policy.rate === 0
              ? "首个结算日后更新"
              : "沿用原结算记录"}
        </span>
      </div>
      {changes.length > 0 && (
        <details className="firmShifts">
          <summary>经营变化 · {changes[0].headline}</summary>
          {changes.map((change) => (
            <div key={change.day}>
              <span>{townTime(change.day * 96 * tickMs, "full")}</span>{" "}
              {change.headline}
            </div>
          ))}
          <p>产能、渠道和成本的变化持续影响经营，直到对应条件再次变化。</p>
        </details>
      )}
      <p>
        按最近 30 个完整经营日与前 30
        日比较营收。经营数据每日更新，营收增速、利润率、负债和行业景气共同影响参考价。周股息率以分红前最后一笔报价为基准。
      </p>
    </div>
  );
}
function NewsPanel({ firm, tick }: { firm: Firm; tick: number }) {
  const rows = eventsFor(firm, tick - 96 * 30, tick);
  return (
    <div className="firmNews">
      <div className="townBetween">
        <h3>
          <Newspaper />近 30 天事件
        </h3>
        <small>
          当前合计影响 <Rate v={impactAt(firm, tick) / 100} />
        </small>
      </div>
      <p>
        新闻对报价的短期影响在 24
        小时内逐步减弱。同期涨跌由全部因素共同决定，事件结束后才显示结果。
      </p>
      <div className="newsScroll">
        {rows.map((r) => (
          <div key={r.period}>
            <small>
              {marketTime(r.start)} · {r.impact > 0 ? "利好" : "利空"}
            </small>
            <strong>{r.headline}</strong>
            <div>
              初始 <Rate v={r.impact / 100} /> ·{" "}
              {r.change === undefined ? (
                <span>
                  剩余影响 <Rate v={r.remaining / 100} /> · 还有{" "}
                  {num((r.end - tick) / 4)} 小时
                </span>
              ) : (
                <span>
                  已结束 · 同期涨跌 <Rate v={r.change} />
                </span>
              )}
            </div>
          </div>
        ))}
        {!rows.length && <p>近 30 天暂无相关事件。</p>}
      </div>
    </div>
  );
}
const maColors = ["#b4711b", "#7752b1", "#3778bd"];
const modes = ["分时", "K 线", "企业档案", "新闻影响"] as const;
export const MarketPanel = memo(function MarketPanel({
  firm,
  tick,
  days,
  orders,
  cost,
}: {
  firm: Firm;
  tick: number;
  days: number;
  orders: Order[];
  cost?: number;
}) {
  const [mode, select] = useState<(typeof modes)[number]>("分时"),
    [lines, setLines] = useState<number[]>([]),
    [showTrades, toggleTrades] = useState(false),
    [showNews, toggleNews] = useState(false),
    [showBasis, toggleBasis] = useState(false);
  const [hover, point] = useState<number>();
  const series = useMemo(() => barsFor(firm, tick, days), [firm, tick, days]);
  const { bars, first, span, stats, values, events } = series;
  const candles = mode === "K 线";
  const length = candles ? bars.length : values.length;
  const width = 520 / length;
  const x = (i: number) =>
    candles ? (i + 0.5) * width : (i * 520) / Math.max(1, length - 1);
  const index = (t: number) =>
    candles ? Math.floor(t / span) - Math.floor(first / span) : t - first;
  const grouped = useMemo(
    () => markerGroups(orders, firm, first, tick, candles ? span : 1),
    [orders, firm, first, tick, candles, span],
  );
  const extra = [
    ...(showBasis && cost ? [cost] : []),
    ...(candles ? bars.flatMap((b) => lines.map((k) => b.averages[k])) : []),
  ];
  const low = Math.min(series.low, ...extra),
    high = Math.max(series.high, ...extra),
    y = (v: number) => 140 - (123 * (v - low)) / Math.max(1, high - low);
  const i = Math.min(hover ?? length - 1, length - 1),
    bar = bars[candles ? i : 0];
  const path = useMemo(
    () =>
      values
        .map(
          (v, k) =>
            (k ? "L" : "M") +
            ((520 * k) / Math.max(1, values.length - 1)).toFixed(2) +
            " " +
            y(v).toFixed(2),
        )
        .join(" "),
    [values, low, high],
  );
  const from = candles ? bar.from : first + i,
    to = candles ? bar.to : from;
  const activeNews = events.filter((n) => n.start >= from && n.start <= to);
  const current = grouped.get(i) ?? [];
  function cycle(index: number) {
    setLines(
      lines.includes(index)
        ? lines.filter((k) => k !== index)
        : [...lines, index],
    );
  }
  return (
    <div className="marketAnalysis">
      <div className="marketModes">
        {modes.map((k, j) => (
          <button
            key={k}
            data-analysis={j}
            aria-pressed={mode === k}
            onClick={() => {
              select(k);
              point(undefined);
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {mode === "企业档案" ? (
        <Fundamentals {...{ firm, tick }} />
      ) : mode === "新闻影响" ? (
        <NewsPanel {...{ firm, tick }} />
      ) : (
        <>
          <div className="plotOptions">
            {candles && (
              <>
                <span>
                  {span === 96 ? "日" : span === 16 ? "4小时" : "1小时"}线
                </span>
                {lengths.map((n, j) => (
                  <label
                    key={n}
                    style={{ color: maColors[j] }}
                    title={
                      lines.includes(j)
                        ? `MA${n} ${priceText(bar.averages[j])}`
                        : undefined
                    }
                  >
                    <input
                      type="checkbox"
                      checked={lines.includes(j)}
                      onChange={() => cycle(j)}
                    />
                    MA{n}
                  </label>
                ))}
              </>
            )}
            <label>
              <input
                type="checkbox"
                checked={showBasis}
                onChange={() => toggleBasis(!showBasis)}
                disabled={!cost}
              />
              成本
            </label>
            <label>
              <input
                type="checkbox"
                checked={showTrades}
                onChange={() => toggleTrades(!showTrades)}
              />
              买卖
            </label>
            <label>
              <input
                type="checkbox"
                checked={showNews}
                onChange={() => toggleNews(!showNews)}
              />
              新闻
            </label>
          </div>
          <div className="townChart" data-plot={candles ? "candle" : "line"}>
            <div className="townBetween">
              <span>
                {candles && "起始 "}
                {marketTime(from)}
              </span>
              {candles ? (
                <span>
                  开 {priceText(bar.open)}　高 {priceText(bar.high)}　低{" "}
                  {priceText(bar.low)}　收 {priceText(bar.close)}
                </span>
              ) : (
                <>
                  <b>{priceText(values[i])}</b>
                  <span>
                    高 {priceText(series.high)}　低 {priceText(series.low)}
                  </span>
                </>
              )}
            </div>
            <svg
              viewBox="-51 0 579 164"
              preserveAspectRatio="none"
              role="img"
              aria-label={`${firm.name}近${days}天${mode}`}
              tabIndex={0}
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect(),
                  pos = (((e.clientX - r.left) * 579) / r.width - 51) / 520;
                point(
                  Math.max(
                    0,
                    Math.min(
                      length - 1,
                      candles
                        ? Math.floor(length * pos)
                        : Math.round((length - 1) * pos),
                    ),
                  ),
                );
              }}
              onPointerLeave={() => point(undefined)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  point(
                    Math.min(
                      length - 1,
                      Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1)),
                    ),
                  );
                }
              }}
            >
              <defs>
                <linearGradient id="townWash" x2="0" y2="1">
                  <stop stopColor="#67ba9b" stopOpacity=".42" />
                  <stop offset="1" stopColor="#67ba9b" stopOpacity=".02" />
                </linearGradient>
              </defs>
              {[17, 58, 99, 140].map((h, k) => (
                <text
                  key={"scale" + k}
                  x="-9"
                  y={h + 4}
                  fill="#62776b"
                  textAnchor="end"
                  fontSize="12"
                >
                  {priceText(high - ((high - low) * k) / 3)}
                </text>
              ))}
              {[17, 58, 99, 140].map((h) => (
                <path
                  key={h}
                  d={`M0 ${h}H520`}
                  stroke="#d3e1d6"
                  strokeDasharray="4 4"
                />
              ))}
              {candles ? (
                <>
                  {bars.map((b, k) => {
                    const c = b.close >= b.open ? "#247c60" : "#bd6048";
                    return (
                      <g key={b.from} className="marketCandle">
                        <path
                          stroke={c}
                          strokeWidth="1.45"
                          d={`M${x(k)} ${y(b.high)}V${y(b.low)}`}
                        />
                        <rect
                          fill={c}
                          x={x(k) - Math.min(9, width * 0.31)}
                          y={y(Math.max(b.close, b.open))}
                          width={Math.min(18, width * 0.62)}
                          height={Math.max(
                            1.4,
                            Math.abs(y(b.open) - y(b.close)),
                          )}
                        />
                      </g>
                    );
                  })}
                  {lines.map((k) => (
                    <polyline
                      key={k}
                      points={bars
                        .map((b, j) => `${x(j)},${y(b.averages[k])}`)
                        .join(" ")}
                      fill="none"
                      stroke={maColors[k]}
                      strokeWidth="1.65"
                    />
                  ))}
                </>
              ) : (
                <>
                  <path d={path + "L520 147H0Z"} fill="url(#townWash)" />
                  <path
                    d={path}
                    stroke="#287a63"
                    strokeWidth="2"
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
              {showBasis && !!cost && (
                <path
                  className="basisMark"
                  stroke="#a27225"
                  strokeDasharray="7 3"
                  strokeWidth="1.8"
                  d={`M0 ${y(cost)}H520`}
                />
              )}
              {showNews &&
                events.map((e) => (
                  <path
                    className="newsMark"
                    key={e.period}
                    d={`M${x(index(e.start))} 149l6 6 -6 6 -6 -6Z`}
                    fill={e.impact > 0 ? "#258769" : "#b1543d"}
                  >
                    <title>{e.headline}</title>
                  </path>
                ))}
              {showTrades &&
                [...grouped.entries()].map(([k, items]) => {
                  const buy = items.some((o) => o.side === "buy"),
                    sell = items.some((o) => o.side === "sell");
                  return (
                    <g
                      className="tradeMark"
                      key={k}
                      transform={`translate(${x(k)} 5)`}
                    >
                      <circle
                        r="8"
                        fill={
                          buy && sell ? "#6a558a" : buy ? "#24795e" : "#b0543c"
                        }
                      />
                      <text
                        y="3.6"
                        fill="white"
                        textAnchor="middle"
                        fontSize="10.5"
                      >
                        {buy && sell ? "双" : buy ? "买" : "卖"}
                      </text>
                    </g>
                  );
                })}
              <path
                d={`M${x(i)} 15V146`}
                stroke="#57816c"
                strokeDasharray="3 3"
              />
              {!candles && (
                <circle
                  r="4"
                  cx={x(i)}
                  cy={y(values[i])}
                  fill="#286955"
                  stroke="white"
                  strokeWidth="2"
                />
              )}
            </svg>
            <div className="townBetween">
              <span>{marketTime(first)}</span>
              <span>{marketTime(tick)}</span>
            </div>
            {((candles && lines.length > 0) ||
              (showBasis && cost !== undefined)) && (
              <div className="maReadout">
                {candles &&
                  lines.map((k) => (
                    <span key={k} style={{ color: maColors[k] }}>
                      MA{lengths[k]} {priceText(bar.averages[k])}
                    </span>
                  ))}
                {showBasis && !!cost && <span>成本 {priceText(cost)}</span>}
              </div>
            )}
            {showNews && activeNews.length > 0 && (
              <div className="plotNote">
                {activeNews.map((event) => (
                  <div key={event.period}>
                    {marketTime(event.start)} · {event.headline} ·{" "}
                    {signText(event.impact / 100)}
                  </div>
                ))}
              </div>
            )}
            {showTrades && current.length > 0 && (
              <div className="plotNote">
                {current
                  .map(
                    (o) =>
                      townTime(o.at) +
                      " " +
                      (o.side === "buy" ? "买入" : "卖出") +
                      o.units +
                      " 股 × " +
                      priceText(o.price),
                  )
                  .join(" · ")}
              </div>
            )}
          </div>
          <div className="marketStats">
            <span title="区间内 15 分钟收益率的总体标准差">
              波动率 <b>{stats.volatility.toFixed(2)}%</b>
            </span>
            <span title="区间内从此前峰值到低点的最大跌幅">
              最大回撤 <b>{stats.drawdown.toFixed(2)}%</b>
            </span>
            <span title="区间内低于现价的报价占比，相等的报价计一半">
              价格分位 <b>{stats.percentile.toFixed(1)}%</b>
            </span>
          </div>
        </>
      )}
    </div>
  );
});
export function DividendPanel({ town, tick }: { town?: Town; tick: number }) {
  const d = town?.dividends,
    nextWeek = Math.max(weekOf(tick), d?.through ?? -Infinity) + 1,
    lines = d?.lines ?? [],
    [count, more] = useState(6);
  return (
    <div className="hubPanel dividendPanel">
      <div className="townBetween">
        <h3>
          <Coins />
          每周分红
        </h3>
        <small>
          累计到账 {num(d?.credited ?? 0)} 墨水　余量{" "}
          {priceText(d?.remainder ?? 0)}
        </small>
      </div>
      <p>
        下次结算 {townTime(monday(nextWeek) * tickMs, "weekday")}
        。按结算前持仓分配，派息时股价同步除息。亏损或负债过高时停派。离线可补结，不足
        1 墨水的部分滚入下次。
      </p>
      {!!lines.length && (
        <>
          <div className="payoutLine">
            <span>结算时间（本机）</span>
            <span>企业</span>
            <span>股数</span>
            <span>每股分红</span>
            <span>应分墨水</span>
          </div>
          {lines
            .slice(-count)
            .reverse()
            .map((l) => (
              <div className="payoutLine" key={l.company + l.week}>
                <span>{townTime(monday(l.week) * tickMs, "full")}</span>
                <span>{label(resolveFirm(l.company)!)}</span>
                <span>{l.units}</span>
                <span>{priceText(l.perShare)}</span>
                <b>{priceText(l.units * l.perShare)}</b>
              </div>
            ))}
          {lines.length > count && (
            <button onClick={() => more(count + 12)}>查看更多</button>
          )}
        </>
      )}
    </div>
  );
}
