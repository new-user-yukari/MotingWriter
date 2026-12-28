import { useMemo, useState } from "react";
import { ChartNoAxesCombined, Wallet, Trophy, ChartPie } from "lucide-react";
import { balance, type Author } from "../author/author";
import { contractFirm, behind } from "./contracts";
import { townTime } from "./market";
import { BTC, secondOf } from "../bitcoin/mountain";
import { label } from "./listings";
import { portfolio } from "./town";
import {
  assets,
  wealthReport,
  periodReport,
  reportRanges,
  type Range,
  type Point,
} from "./wealth";
import { localDay } from "../editor/counts";
import "./wealth.css";
const fmt = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const dayLabel = (n: number) => townTime(n, "full").slice(0, 10);
function Delta({ v }: { v: number }) {
  return (
    <b className={v < 0 ? "ctLoss" : v > 0 ? "ctGain" : ""}>
      {v > 0 ? "+" : ""}
      {fmt(v)}
    </b>
  );
}
function Curve({ points }: { points: Point[] }) {
  const [hover, set] = useState<number>();
  const n = points.length,
    last = n - 1,
    i = Math.min(hover ?? last, last);
  const path = useMemo(() => {
    let low = Infinity,
      high = -Infinity;
    for (const p of points) {
      low = Math.min(low, p.net);
      high = Math.max(high, p.net);
    }
    const x = (index: number) => (last ? (index * 800) / last : 400);
    const y = (net: number) =>
      low === high ? 70 : 132 - (124 * (net - low)) / (high - low);
    const line = points
      .map(
        (p, k) => `${k ? "L" : "M"}${x(k).toFixed(2)} ${y(p.net).toFixed(2)}`,
      )
      .join(" ");
    return { line, x, y, low, high };
  }, [points]);
  const { line, x, y, low, high } = path;
  return (
    <div className="wealthCurve">
      <div className="townBetween">
        <strong>
          <ChartNoAxesCombined />
          净资产走势
        </strong>
        <span>
          {dayLabel(points[i].day)}　<b>{fmt(points[i].net)} 墨水</b>
        </span>
      </div>
      {n === 1 ? (
        <div className="curveSingle">
          所选时段只有一天的记录，净资产为 {fmt(points[0].net)} 墨水
        </div>
      ) : (
        <>
          <svg
            role="img"
            aria-label="每日净资产曲线，按左右方向键查看"
            viewBox="0 0 800 140"
            preserveAspectRatio="none"
            tabIndex={0}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              set(
                Math.max(
                  0,
                  Math.min(
                    last,
                    Math.round(((e.clientX - r.left) * last) / r.width),
                  ),
                ),
              );
            }}
            onPointerLeave={() => set(undefined)}
            onBlur={() => set(undefined)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                set(
                  Math.max(
                    0,
                    Math.min(last, i + (e.key === "ArrowLeft" ? -1 : 1)),
                  ),
                );
              }
            }}
          >
            <defs>
              <linearGradient id="wealthFill" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#499571" stopOpacity=".34" />
                <stop offset="1" stopColor="#499571" stopOpacity=".02" />
              </linearGradient>
            </defs>
            {[8, 70, 132].map((v) => (
              <path
                key={v}
                d={`M0 ${v}H800`}
                stroke="#ccdcd1"
                strokeDasharray="4 5"
              />
            ))}
            <path d={line + " L800 140 L0 140Z"} fill="url(#wealthFill)" />
            {low < 0 && high >= 0 && (
              <path
                d={`M0 ${y(0)} H800`}
                stroke="#b55f44"
                strokeDasharray="6 3"
              />
            )}
            <path
              d={line}
              stroke="#287b5a"
              strokeWidth="2.4"
              strokeLinejoin="round"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            <path d={`M${x(i)} 0V140`} stroke="#537667" strokeDasharray="3 3" />
            <circle
              cx={x(i)}
              cy={y(points[i].net)}
              r="4.5"
              stroke="#fff"
              strokeWidth="2"
              fill="#257052"
            />
          </svg>
          <div className="townBetween">
            <small>{dayLabel(points[0].day)}</small>
            <small>
              低 {fmt(low)}　高 {fmt(high)}
            </small>
            <small>{dayLabel(points[last].day)}</small>
          </div>
        </>
      )}
    </div>
  );
}
function Breakdown({ period }: { period: ReturnType<typeof periodReport> }) {
  const f = period.flow;
  const rows = (
    [
      ["写作奖励", f.writing],
      ["每日签到", f.sign],
      ["成就奖励", f.badges],
      ["出售渔获", f.fishing],
      ["出版收支", f.press],
      ["连载订阅", f.serial],
      ["夜航牌馆净收支", f.cards],
      ["其他收入", f.other],
      ["现金分红", f.dividends],
      ["股票已实现", f.spot],
      ["BTC 现货已实现", f.btc],
      ["藏品收支", f.collections],
      ["合约已实现", f.contracts],
      ["浮动盈亏变化", period.floating],
      ["消费（折扣后）", -f.spending],
      ["破产减免", f.forgiven],
    ] as const
  ).filter(([, v]) => v !== 0);
  const peak = Math.max(1, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="hubPanel wealthFlows">
      <h3>
        <ChartPie />
        财富变动来源
      </h3>
      {rows.length ? (
        rows.map(([label, v]) => (
          <div className="flowLine" key={label}>
            <span>{label}</span>
            <div>
              <i
                style={{ width: `${(100 * Math.abs(v)) / peak}%` }}
                data-minus={v < 0}
              />
            </div>
            <Delta v={v} />
          </div>
        ))
      ) : (
        <p>这段时间还没有收支或持仓变化。</p>
      )}
      <div className="townBetween wealthTotal">
        <span>净资产变动</span>
        <Delta v={period.change} />
      </div>
    </div>
  );
}
function Performance({ period }: { period: ReturnType<typeof periodReport> }) {
  const { best, worst, count, wins, forced, drawdown } = period;
  const record = (trade: typeof best) =>
    trade ? (
      <span>
        {trade.company === BTC ? "BTC" : label(contractFirm(trade.company))} ·{" "}
        {{ spot: "现货", btc: "现货", long: "做多", short: "做空" }[trade.kind]}
        　
        <Delta v={trade.net} />
      </span>
    ) : (
      <b>—</b>
    );
  return (
    <div className="hubPanel wealthStats">
      <h3>
        <ChartNoAxesCombined />
        交易表现
      </h3>
      <div>
        盈利笔数 / 已结交易
        <b>
          {wins} / {count}
        </b>
      </div>
      <div>
        胜率<b>{count ? ((100 * wins) / count).toFixed(1) + "%" : "—"}</b>
      </div>
      <div>单笔最大盈利{record(best)}</div>
      <div>单笔最大亏损{record(worst)}</div>
      <div>
        合约强平<b>{forced} 次</b>
      </div>
      <div>
        净资产最大回撤<b>{drawdown.toFixed(2)}%</b>
      </div>
    </div>
  );
}
export function WealthView({
  data,
  now,
  tick,
}: {
  data: Author;
  now: number;
  tick: number;
}) {
  const [range, select] = useState<Range>("累计");
  const today = localDay(new Date(now));
  const liveSecond =
    data.town?.wallet ||
    data.town?.contracts?.positions.some((p) => p.company === BTC)
      ? secondOf(now)
      : undefined;
  const model = useMemo(() => {
    if (behind(data.town?.contracts, tick, liveSecond)) return;
    const summary = assets(
      balance(data).ink,
      portfolio(data.town?.orders ?? []).holdings,
      data.town,
      tick,
      liveSecond,
    );
    return { summary, report: wealthReport(data, now) };
  }, [data, tick, today, liveSecond]);
  const period = useMemo(
    () => model && periodReport(model.report, range),
    [model, range],
  );
  if (!model || !period)
    return (
      <div className="hubNotice">正在补结离线行情，完成后将更新报告。</div>
    );
  const { summary, report } = model;
  return (
    <div className="wealthView">
      <section className="hubPanel wealthHero">
        <div className="townBetween">
          <h3>
            <Wallet />
            个人投资报告
          </h3>
          <div className="hubSwitch">
            {reportRanges.map((r) => (
              <button
                key={r}
                data-period={r}
                aria-pressed={range === r}
                onClick={() => select(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <div className="wealthNumbers">
          <div>
            <small>当前净资产 · 墨水</small>
            <b className={summary.net < 0 ? "ctLoss" : ""}>
              {fmt(summary.net)}
            </b>
          </div>
          <div>
            <small>{range}投资盈亏</small>
            <Delta v={period.profit} />
          </div>
          <div>
            <small>已实现（含分红）</small>
            <Delta v={period.realized} />
          </div>
          <div>
            <small>浮动盈亏变化</small>
            <Delta v={period.floating} />
          </div>
        </div>
        <div className="wealthParts">
          可用 {fmt(summary.ink)}　·　股票 {fmt(summary.spot)}　·　BTC 现货{" "}
          {fmt(summary.btc)}　·　合约权益 {fmt(summary.equity)}　·　欠款{" "}
          {fmt(summary.debt)}
        </div>
        <Curve points={period.rows} key={range} />
      </section>
      {report.rolledBack && (
        <div className="hubWarning">
          检测到时间回拨。晚于当前时间的记录合并到今天，分期数据为估算。
        </div>
      )}
      {report.sparse && (
        <div className="hubHint">跨度超过十年，早期仅展示有记录的日期。</div>
      )}
      <div className="wealthColumns">
        <Breakdown period={period} />
        <Performance period={period} />
      </div>
      <div className="hubPanel wealthRecords">
        <h3>
          <Trophy />
          历史纪录
        </h3>
        <div className="wealthNumbers">
          {(
            [
              ["最高净资产", report.peak],
              ["最高欠款", report.peakDebt],
              ["累计强平", report.forced + " 次"],
              ["破产清算", report.bankruptcies + " 次"],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{typeof v === "number" ? fmt(v) : v}</b>
            </div>
          ))}
        </div>
      </div>
      <details className="wealthNotes">
        <summary>统计说明</summary>
        <p>
          按本机日期统计，本周从周一开始。每天用当天最后一个报价估算净资产，今天用当前报价。日内高低点未计入纪录。最大回撤按期初及期内正数高点到后续低点计算，包含消费，净资产为负时可能超过
          100%。
        </p>
        <p>
          每次卖出现货和每笔合约平仓各算一笔。BTC
          现货含冻结金额，按实时市价估值。藏品买卖按结算当时的 BTC
          价折算，持有的窗景不计入净资产。交易持平计入总笔数。现货采用含买入费的平均成本，未售现货不预扣卖出费。合约浮动盈亏含双边手续费。分红按到账日计入投资收益，止盈、止损和强平按实际触发日计算。
        </p>
        <p>
          投资盈亏为已实现收益加浮动盈亏变化。买卖本金、保证金和还款只改变资产构成。破产免除的欠款计入净资产变动，单独列示。
        </p>
      </details>
    </div>
  );
}
