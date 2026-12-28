import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  Bitcoin,
  Clock3,
  MountainSnow,
  Radio,
  ChevronDown,
  ArrowLeft,
} from "lucide-react";
import { balance, type Author } from "../author/author";
import {
  BTC,
  btcCandles,
  btcPrice,
  btcRange,
  intervals,
  nextFunding,
  secondOf,
  quoteAgeLimit,
  slippageBp,
} from "./mountain";
import {
  contractTerms,
  btcRules,
  mark,
  marginLimit,
  emptyBook,
  behind,
  type Contract,
  type Direction,
  type ContractRequest,
} from "../market/contracts";
import { History, LimitInputs, readPrice, problemFor } from "../market/ContractsView";
import { revision, type TownAction } from "../market/town";
import { priceText, townTime } from "../market/market";
import { clock } from "../market/world";
import { flashes, type MarketFlash } from "./mountainEvents";
import {
  SpotPanel,
  WalletLog,
  NightMarket,
  Auction,
  venues,
  type Venue,
  type WalletProps,
} from "./WalletView";
import { walletState, free, coinText, roundOf } from "./wallet";
import "./mountain.css";
const fmt = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);
const when = (t: number) =>
  townTime(t * 1000) +
  ":" +
  String(new Date(t * 1000).getSeconds()).padStart(2, "0");
const rate = (bp: number) => (bp > 0 ? "+" : "") + (bp / 100).toFixed(2) + "%";
const frames = ["5秒", "15秒", "1分", "5分", "15分", "1时", "1日"];
const steps = [1, 2, 5, 10, 20, 50, 100, 125, 150, 200];
const directionName = (d: Direction) => (d === "long" ? "做多" : "做空");
const limit = (v?: number) => (v ? priceText(v) : "未设");
type Submit = (request: ContractRequest, message: string) => boolean;
function Ridge() {
  return (
    <svg
      className="ridge"
      viewBox="0 0 560 100"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <circle cx="392" cy="42" r="32" fill="#e69772" />
      <path
        fill="#a2bba7"
        d="M0 86 68 67 120 71 183 39 207 52 241 29 300 62 355 43 418 67 500 30 560 64V100H0Z"
      />
      <path
        fill="#638e80"
        d="M0 96 89 67 152 78 216 57 274 15 296 32 304 31 337 56 374 63 414 81 503 45 560 51V100H0Z"
      />
      <path
        fill="#f5f3d9"
        d="M240 40 274 15 296 32 304 31 314 40 292 35 280 28 273 37 269 26 256 39 253 34Z"
      />
      <path
        fill="#37695d"
        d="M0 100 161 86 242 53 296 81 355 90 420 67 491 74 560 32V100Z"
      />
      <path
        stroke="#934736"
        fill="none"
        strokeWidth="4"
        d="M439 74V44 M464 76V44 M429 43Q451 46 474 43 M433 51H470"
      />
      <path
        stroke="#334f42"
        strokeWidth="4"
        fill="none"
        d="M426 38Q451 43 477 38"
      />
      {Array.from({ length: 20 }, (_, i) => (
        <path
          key={i}
          fill="#234e42"
          transform={`translate(${290 + i * 15} ${105 - Math.max(0, i - 6) * 3}) scale(${0.5 + ((i * 7) % 11) / 13})`}
          d="M0 -28 -7 -13 -3 -14 -11 1H11L3 -14 7 -13Z"
        />
      ))}
      <path
        d="M180 23q5 -2 9 3 4 -5 10 -4M206 15q4 -1 7 2 4 -4 8 -3M154 34q5 -1 8 3 4 -4 8 -3"
        stroke="#366353"
        fill="none"
        strokeWidth="1.7"
      />
    </svg>
  );
}
function EventMove({ event }: { event: MarketFlash }) {
  const change = 100 * (btcPrice(event.until) / btcPrice(event.start - 1) - 1);
  return (
    <b className={change < 0 ? "ctLoss" : "ctGain"}>
      {change > 0 ? "+" : ""}
      {change.toFixed(2)}%
    </b>
  );
}
function FlashTape({
  sec,
  review,
}: {
  sec: number;
  review: (f: MarketFlash) => void;
}) {
  const [expanded, toggle] = useState(false);
  const rows = flashes(sec - 86400, sec);
  const latest = rows[0];
  return (
    <div className="flashTape" data-active={latest?.live}>
      <button
        className="flashToggle"
        aria-expanded={expanded}
        onClick={() => toggle(!expanded)}
      >
        <Radio />
        <strong>市场异动</strong>
        {latest && (
          <>
            <em>{latest.live ? "进行中" : "最近"}</em>
            <span>{latest.title}</span>
            <EventMove event={latest} />
          </>
        )}
        <small>近 24 小时 · {rows.length} 条</small>
        <ChevronDown />
      </button>
      {latest?.live && !expanded && (
        <div className="flashBody">{latest.body}</div>
      )}
      {expanded && (
        <div className="flashList">
          {rows.map((e) => (
            <button
              className="flashRow"
              key={e.start}
              onClick={() => {
                toggle(false);
                review(e);
              }}
            >
              <span>
                <strong>{e.title}</strong>{" "}
                <small>
                  {when(e.start)}
                  {e.live ? " · 进行中" : ""}
                </small>
                <span>{e.body}</span>
              </span>
              <EventMove event={e} />
              <small>{e.live ? "查看" : "回看"}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Chart({
  sec,
  position,
  spot = false,
}: {
  sec: number;
  position?: Contract;
  spot?: boolean;
}) {
  const [index, choose] = useState(1),
    [hover, focus] = useState<number>();
  const rules = btcRules(position);
  const [reviewStart, review] = useState<number>();
  const reviewing =
    rules === 6 && reviewStart !== undefined && reviewStart <= sec;
  const selectedFlash = reviewing
    ? flashes(reviewStart, Math.min(sec, reviewStart + 360)).find(
        (r) => r.start === reviewStart,
      )
    : undefined;
  const chartEnd = selectedFlash
    ? Math.min(sec, selectedFlash.until + 75)
    : sec;
  function showEvent(f: MarketFlash) {
    review(f.start);
    choose(1);
    focus(undefined);
  }
  function live() {
    review(undefined);
    focus(undefined);
  }
  const candles = useMemo(
    () => btcCandles(chartEnd, intervals[index], 48, rules),
    [chartEnd, index, rules],
  );
  const daily = useMemo(() => btcRange(sec - 86400, sec, rules), [sec, rules]);
  const markers = useMemo(() => {
    const groups = new Map<number, MarketFlash[]>();
    if (rules === 6)
      for (const e of flashes(candles[0].from, chartEnd)) {
        const i = Math.max(
          0,
          Math.floor((e.start - candles[0].from) / intervals[index]),
        );
        const group = groups.get(i) ?? [];
        group.push(e);
        groups.set(i, group);
      }
    return groups;
  }, [candles, chartEnd, index, rules]);
  const highlighted = hover === undefined ? undefined : markers.get(hover);
  const detail = selectedFlash ?? highlighted?.[0];
  const selected = candles[hover ?? candles.length - 1],
    last = daily.close;
  const high = Math.max(...candles.map((c) => c.high)),
    low = Math.min(...candles.map((c) => c.low)),
    range = Math.max(1, high - low);
  const y = (v: number) => 177 - (158 * (v - low)) / range,
    x = (i: number) => 6 + i * 12;
  const pct = (last / daily.open - 1) * 100;
  const line = position ? mark(position, last, sec).liquidation : undefined;
  return (
    <section className="hubPanel btcChart">
      <div className="townBetween">
        <h3>
          <Bitcoin /> BTC / 墨水 <em>{spot ? "现货" : "永续"}</em>
        </h3>
        <small>本机时间 {when(sec)}</small>
      </div>
      <div className="btcLast">
        <strong data-btc-price={last}>{priceText(last)}</strong>
        <b className={pct >= 0 ? "ctGain" : "ctLoss"}>
          {pct > 0 ? "+" : ""}
          {pct.toFixed(2)}%
        </b>
        <small>24 小时</small>
      </div>
      <div className="btcExtremes">
        <small>24h 高 {priceText(daily.high)}</small>
        <small>24h 低 {priceText(daily.low)}</small>
      </div>
      {rules === 5 ? (
        <div className="legacyTape">
          此仓位沿用 0.14.6 行情，平仓后切换至新版市场。
        </div>
      ) : (
        <FlashTape sec={sec} review={showEvent} />
      )}
      {selectedFlash && (
        <div className="eventReview">
          <strong>事件回看 · {selectedFlash.title}</strong>
          <small>顶部报价与交易仍为实时</small>
          <button onClick={live}>
            <ArrowLeft />
            返回实时
          </button>
        </div>
      )}
      <div className="btcFrames">
        {frames.map((text, i) => (
          <button
            key={text}
            data-frame={intervals[i]}
            aria-pressed={index === i}
            onClick={() => {
              focus(undefined);
              choose(i);
              if (reviewing) review(undefined);
            }}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="btcOhlc">
        <span>{when(selected.from)}</span>
        <span>开 {priceText(selected.open)}</span>
        <span>高 {priceText(selected.high)}</span>
        <span>低 {priceText(selected.low)}</span>
        <span>收 {priceText(selected.close)}</span>
      </div>
      <svg
        viewBox="0 0 652 202"
        className="btcPlot"
        role="img"
        aria-label="BTC K 线，方向键查看报价"
        tabIndex={0}
        preserveAspectRatio="none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          focus(
            Math.min(
              candles.length - 1,
              Math.max(
                0,
                Math.floor((((e.clientX - r.left) / r.width) * 652) / 12),
              ),
            ),
          );
        }}
        onPointerLeave={() => focus(undefined)}
        onBlur={() => focus(undefined)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            focus(
              Math.min(
                candles.length - 1,
                Math.max(
                  0,
                  (hover ?? candles.length - 1) +
                    (e.key === "ArrowLeft" ? -1 : 1),
                ),
              ),
            );
          }
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <path
              d={`M0 ${19 + 39.5 * i}H576`}
              stroke="#dbe4d9"
              strokeDasharray="4 4"
            />
            <text x="584" y={23 + 39.5 * i} fill="#677769" fontSize="12">
              {priceText(Math.round(high - (i * range) / 4))}
            </text>
          </g>
        ))}
        {candles.map((c, i) => {
          const color = c.close >= c.open ? "#208462" : "#be5a40";
          return (
            <g key={c.from} className="btcBar">
              <path
                stroke={color}
                d={`M${x(i)} ${y(c.low)}V${y(c.high)}`}
                strokeWidth="1.3"
              />
              <rect
                x={x(i) - 3.8}
                y={y(Math.max(c.open, c.close))}
                width="7.6"
                height={Math.max(1.4, Math.abs(y(c.close) - y(c.open)))}
                fill={color}
                rx="0.6"
              />
            </g>
          );
        })}
        {hover !== undefined && (
          <path
            stroke="#648577"
            d={`M${x(hover)} 6V192`}
            strokeDasharray="4 3"
          />
        )}
        {[...markers].map(([i, list]) => (
          <g
            className="flashPin"
            key={i}
            onClick={() => showEvent(list[0])}
            transform={`translate(${x(i)} 191)`}
          >
            <title>
              {list.map((v) => when(v.start) + " " + v.title).join(" · ")}
            </title>
            <path
              d="M0 -6L5 0L0 6L-5 0Z"
              fill={list.some((e) => e.live) ? "#bb553c" : "#ae7720"}
            />
            <rect x={-6} y={-10} width={12} height={20} fill="transparent" />
          </g>
        ))}
        {!reviewing &&
          [position?.entry, line].map((p, i) =>
            p && p >= low && p <= high ? (
              <g key={i}>
                <path
                  stroke={i ? "#ac4234" : "#ae7a1a"}
                  d={`M0 ${y(p)}H576`}
                  strokeDasharray="5 3"
                />
                <text
                  x="2"
                  y={y(p) - 3}
                  fill={i ? "#ac4234" : "#88621d"}
                  fontSize="12"
                >
                  {i ? "强平" : "开仓"}
                </text>
              </g>
            ) : null,
          )}
      </svg>
      <div className="townBetween">
        <small>{when(candles[0].from)}</small>
        {markers.size > 0 && (
          <small className="pinLegend">◆ 异动 · 点击回看</small>
        )}
        <small>{when(chartEnd)}</small>
      </div>
      {detail && (
        <div className="eventReadout">
          <strong>{detail.title}</strong>
          <span>{when(detail.start)} 起</span>
          <EventMove event={detail} />
          {highlighted && highlighted.length > 1 && (
            <span>同一根共 {highlighted.length} 条</span>
          )}
          <div>{detail.body}</div>
        </div>
      )}
    </section>
  );
}
function NewOrder({
  ink,
  price,
  submit,
  blocked,
}: {
  ink: number;
  price: number;
  submit: Submit;
  blocked: string;
}) {
  const [direction, side] = useState<Direction>("long"),
    [gear, pick] = useState("5"),
    [amount, set] = useState("50"),
    [limits, edit] = useState({ take: "", stop: "" });
  const r = {
    company: BTC,
    type: "open" as const,
    margin: Number(amount),
    leverage: Number(gear),
    direction,
    take: readPrice(limits.take),
    stop: readPrice(limits.stop),
  };
  const { margin, leverage } = r;
  let terms: ReturnType<typeof contractTerms> | undefined,
    problem = blocked;
  try {
    terms = contractTerms(r, price);
    problem ||=
      problemFor(r, direction, price, terms.liquidation) ||
      (margin + terms.fee > ink ? "可用墨水不足。" : "");
  } catch (e) {
    problem ||= (e as Error).message;
  }
  function open() {
    if (problem || !terms) return;
    if (
      window.confirm(
        `BTC / 墨水 · ${leverage} 倍${directionName(direction)}\n当前报价 ${priceText(price)}，按确认时的报价成交。\n保证金 ${fmt(margin)}，开仓费 ${fmt(terms.fee)}，合计支付 ${fmt(margin + terms.fee)} 墨水。\n预计强平价 ${priceText(terms.liquidation)}，止盈 ${limit(r.take)}，止损 ${limit(r.stop)}。\n资金费会影响强平价。离线也会结算，跳价可能产生欠款。`,
      )
    )
      submit(r, "BTC 已开仓，实际成交价见持仓。");
  }
  return (
    <section className="hubPanel btcOrder">
      <div className="townBetween">
        <h3>开仓</h3>
        <small>可用 {fmt(ink)} 墨水</small>
      </div>
      <div className="hubSwitch contractSide">
        {(["long", "short"] as const).map((d) => (
          <button
            key={d}
            data-direction={d}
            aria-pressed={direction === d}
            onClick={() => {
              side(d);
              edit({ take: "", stop: "" });
            }}
          >
            {d === "long" ? <ArrowUpRight /> : <ArrowDownRight />}
            {directionName(d)}
          </button>
        ))}
      </div>
      <label className="marginField">
        杠杆
        <input
          type="number"
          min={1}
          max={200}
          value={gear}
          aria-label="BTC 杠杆"
          onChange={(e) => pick(e.target.value)}
        />
        倍
      </label>
      <div className="contractGears">
        {steps.map((l) => (
          <button
            data-btc-gear={l}
            key={l}
            aria-pressed={leverage === l}
            onClick={() => pick(String(l))}
          >
            {l}×
          </button>
        ))}
      </div>
      <label className="marginField">
        保证金
        <input
          aria-label="BTC 保证金"
          type="number"
          min={10}
          max={marginLimit}
          value={amount}
          onChange={(e) => set(e.target.value)}
        />
        墨水
      </label>
      <LimitInputs {...limits} change={(k, v) => edit({ ...limits, [k]: v })} />
      <div className="riskBox">
        <div>
          合约价值<b>{terms ? fmt(terms.exposure) : "—"}</b>
        </div>
        <div>
          单边手续费<b>{terms ? fmt(terms.fee) : "—"}</b>
        </div>
        <div>
          预估强平价<b>{terms ? priceText(terms.liquidation) : "—"}</b>
        </div>
      </div>
      <p className={problem ? "ctLoss" : ""}>
        {problem ||
          (leverage >= 100
            ? "高杠杆下，小幅逆向波动就可能强平。"
            : "按确认时的市场价成交。")}
      </p>
      <button
        className="primary openContract btcOpen"
        data-side={direction}
        disabled={!!problem}
        onClick={open}
      >
        确认{directionName(direction)}
        {terms && !problem && ` · ${fmt(margin + terms.fee)} 墨水`}
      </button>
    </section>
  );
}
function Holding({
  p,
  sec,
  submit,
  busy,
}: {
  p: Contract;
  sec: number;
  submit: Submit;
  busy: boolean;
}) {
  const [editing, edit] = useState(false),
    [draft, change] = useState({ take: "", stop: "" });
  const price = btcPrice(sec, btcRules(p)),
    m = mark(p, price, sec);
  const limits = { take: readPrice(draft.take), stop: readPrice(draft.stop) };
  const problem = problemFor(limits, p.direction, price, m.liquidation);
  function close() {
    if (
      window.confirm(
        `按确认时的市场价平掉 BTC ${p.leverage} 倍${directionName(p.direction)}仓位？\n当前报价 ${priceText(price)}，平仓费 ${fmt(m.fee)}，资金费收支 ${signed(0 - m.funding)}。\n预计到账 ${fmt(m.payout)} 墨水，净盈亏 ${signed(m.net)}。${m.shortfall ? `预计新增欠款 ${fmt(m.shortfall)} 墨水。` : ""}`,
      )
    )
      submit(
        { type: "close", company: BTC },
        "BTC 已平仓，实际结果见结算记录。",
      );
  }
  return (
    <section className="hubPanel btcHolding">
      <div className="townBetween">
        <h3>BTC 持仓</h3>
        <em data-side={p.direction}>
          {p.leverage}× {directionName(p.direction)}
        </em>
      </div>
      <div className="btcLast">
        <strong className={m.net < 0 ? "ctLoss" : "ctGain"}>
          {busy ? "…" : signed(m.net)}
        </strong>
        <small>净盈亏 · 墨水</small>
      </div>
      <small>{when(secondOf(p.at))} 开仓</small>
      <div className="ctFigures">
        {[
          ["开仓价", priceText(p.entry)],
          ["强平价", priceText(m.liquidation)],
          ["保证金", fmt(p.margin)],
          ["资金费收支", signed(0 - m.funding)],
          ["止盈价", limit(p.take)],
          ["止损价", limit(p.stop)],
        ].map(([key, v]) => (
          <div key={key}>
            <small>{key}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="townBetween">
        <small>平仓预计到账（含费用）</small>
        <b>{busy ? "…" : fmt(m.payout)}</b>
      </div>
      {editing ? (
        <>
          <LimitInputs
            {...draft}
            change={(k, v) => change({ ...draft, [k]: v })}
          />
          <small>{problem || "清空价格后保存可撤销条件。"}</small>
          <div className="ctActions">
            <button onClick={() => edit(false)}>取消</button>
            <button
              className="primary btcSave"
              disabled={busy || !!problem}
              onClick={() => {
                if (
                  submit(
                    { type: "limits", company: BTC, ...limits },
                    "已更新 BTC 止盈止损。",
                  )
                )
                  edit(false);
              }}
            >
              保存条件
            </button>
          </div>
        </>
      ) : (
        <div className="ctActions">
          <button
            className="btcEdit"
            disabled={busy}
            onClick={() => {
              change({
                take: p.take ? priceText(p.take) : "",
                stop: p.stop ? priceText(p.stop) : "",
              });
              edit(true);
            }}
          >
            修改止盈止损
          </button>
          <button className="primary btcClose" disabled={busy} onClick={close}>
            全部平仓
          </button>
        </div>
      )}
    </section>
  );
}
export function MountainExchange({
  data,
  now,
  send,
  openRights,
}: {
  openRights: boolean;
  data: Author;
  now: number;
  send: (a: TownAction, message: string) => boolean;
}) {
  const [venue, select] = useState<Venue>(openRights ? "拍卖行" : "永续合约");
  const purse = useMemo(
    () => walletState(data.town?.wallet),
    [data.town?.wallet],
  );
  const spot = venue === "现货钱包";
  const walletProps: WalletProps = {
    s: purse,
    now,
    ink: balance(data).ink,
    debt: data.town?.contracts?.debt ?? 0,
    select,
    send: (request, message) =>
      send(
        { kind: "town", op: "wallet", revision: revision(data.town), request },
        message,
      ),
  };
  const book = data.town?.contracts ?? emptyBook(),
    position = book.positions.find((p) => p.company === BTC);
  const sec = secondOf(now),
    price = btcPrice(sec, btcRules(position)),
    funding = nextFunding(sec),
    ink = balance(data).ink;
  const busy = behind(book, clock(now).tick, sec);
  const blocked = busy
    ? "正在补结离线行情。"
    : book.debt
      ? "请在杠杆合约页偿还欠款。"
      : book.blockedUntil > now
        ? `暂停开仓至 ${townTime(book.blockedUntil, "full")}。`
        : "";
  const submit: Submit = (request, message) =>
    send(
      {
        kind: "town",
        op: "contract",
        tick: sec,
        revision: revision(data.town),
        request,
      },
      message,
    );
  return (
    <div className="contractsView mountainExchange">
      <div className="btcBanner">
        <Ridge />
        <h2>
          <MountainSnow />
          妖怪之山数字资产交易所
        </h2>
      </div>
      <div role="group" className="summitNav" aria-label="交易所业务">
        {venues.map((v) => (
          <button
            key={v}
            data-venue={v}
            aria-pressed={venue === v}
            onClick={() => select(v)}
          >
            {v}
          </button>
        ))}
        {(venue === "永续合约" || spot) && (
          <span className="walletPill">可用 {coinText(free(purse))} BTC</span>
        )}
      </div>
      {busy && <div className="hubNotice">正在补结离线行情，请稍候。</div>}
      {venue === "夜市" ? (
        <NightMarket {...walletProps} />
      ) : venue === "拍卖行" ? (
        <Auction openRights={openRights} key={roundOf(now)} {...walletProps} />
      ) : (
        <>
          <div className="btcColumns">
            <div>
              <Chart
                sec={sec}
                position={spot ? undefined : position}
                spot={spot}
              />
              {!spot && (
                <div className="btcFunding">
                  <Clock3 />
                  <span>下次资金费 {when(funding.at)}</span>
                  <b>{rate(funding.bp)}</b>
                  <span>
                    {funding.bp === 0
                      ? "本期免收"
                      : funding.bp > 0
                        ? "多方支付空方"
                        : "空方支付多方"}
                  </span>
                </div>
              )}
            </div>
            {spot ? (
              <SpotPanel {...walletProps} />
            ) : position ? (
              <Holding p={position} sec={sec} submit={submit} busy={busy} />
            ) : (
              <NewOrder {...{ ink, price, submit, blocked }} />
            )}
          </div>
          {spot ? (
            <>
              <details className="btcNotes">
                <summary>现货兑换与钱包规则</summary>
                <p>
                  按确认时的报价兑换，每次 0.0001～100
                  BTC。墨水买入总价向上取整、卖出总价向下取整，手续费
                  0.1%，向上取整，最低 1 墨水。预览超过 10 秒或价格偏离超过
                  0.15% 时需重新确认。
                </p>
                <p>
                  冻结余额仍计入资产。夜市购买和拍卖成交以 BTC
                  结算，落槌后差额自动解冻。展示中的窗景需先取下才能委托。
                </p>
              </details>
              <WalletLog log={data.town?.wallet?.log ?? []} />
            </>
          ) : (
            <>
              <details className="btcNotes">
                <summary>交易规则与资金费</summary>
                <p>
                  所有账号共享市场异动。涨跌幅从事件前一秒算到当前或结束时，包含同时发生的其他波动。菱形标记异动所在的
                  K 线。回看只改变图表，开平仓仍按实时行情执行。
                </p>
                <p>
                  每秒报价，按确认时的价格成交。超过 {quoteAgeLimit}{" "}
                  秒或与预览价相差超过 {slippageBp / 100}%
                  需重新确认。每个账号同时限一笔 BTC 仓位，杠杆可填 1 至 200
                  的整数。开仓和平仓各收合约价值的 0.02%，向上取整，最低 1
                  墨水。
                </p>
                <p>
                  每 8
                  小时按合约价值计资金费。正费率由多方支付、空方收取，负费率相反。跨期累计后向零取整，计入持仓权益，平仓时一并入账。恰好在结算时刻开仓，从下一期开始计费。
                </p>
                <p>
                  计入资金费后的价格亏损达到保证金的 80%
                  时强平。触发止盈、止损或强平后，按首个命中条件的实际报价结算。跳价会造成穿仓，离线期间同样生效。欠款、还款和破产记录与股票合约共用。
                </p>
              </details>
              <History book={book} mountain />
            </>
          )}
        </>
      )}
    </div>
  );
}
