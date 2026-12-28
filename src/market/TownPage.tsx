import { HelpTip } from "../tutorial/HelpTip";
import { CardHall } from "../leisure/CardHall";
import { useState, useEffect, useMemo } from "react";
import {
  Anchor,
  Trees,
  BookOpen,
  Store,
  Armchair,
  FlaskConical,
  Bird,
  Ship,
  Flower2,
  ChevronRight,
  ChevronLeft,
  Droplet,
  Clock3,
  ArrowRight,
  Check,
  ScrollText,
} from "lucide-react";
import { balance, type AuthorView, type Author } from "../author/author";
import {
  clock,
  quote,
  news,
  weather,
  tickMs,
  dayMs,
  eventMs,
  board,
  stage,
  issue,
  departure,
  resolveFirm,
  label,
  listedAt,
  comparable,
  canOpen,
  exitNames,
  type Firm,
} from "./listings";
import { ListingNotice } from "./ListingBoard";
import {
  goods,
  owned,
  portfolio,
  receipt,
  revision,
  type Product,
  type Side,
  type TownAction,
} from "./town";
import "./town.css";
import { MountainExchange } from "../bitcoin/MountainExchange";
import { BTC } from "../bitcoin/mountain";
import { WealthView } from "./WealthView";
import { ContractsView } from "./ContractsView";
import { townTime } from "./market";
import { MarketOverview, MarketPanel, DividendPanel } from "./MarketView";
import { effect } from "./world";
const fmt = (v: number) =>
  v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const signed = (v: number) => (v > 0 ? "+" : "") + fmt(v);
const value = (n: number) => (n / 100).toFixed(2);
const remaining = (t: number) => {
  const n = Math.ceil(t / 1000);
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};
const categories = [
  "小镇日报",
  "每日商店",
  "股票交易",
  "我的资产",
  "市场总览",
  "杠杆合约",
  "数字资产",
  "夜航牌馆",
] as const;
const icons = {
  MT: Anchor,
  QZ: Trees,
  YX: Ship,
  QY: BookOpen,
  SM: Armchair,
  XH: FlaskConical,
  BY: Store,
  GG: Bird,
};
function townClock() {
  return Math.floor(Date.now() / 1000) * 1000;
}
function TownArt() {
  return (
    <svg
      className="townArt"
      aria-hidden="true"
      viewBox="0 0 600 202"
      preserveAspectRatio="xMaxYMax meet"
    >
      <defs>
        <linearGradient id="townSea" x2="0" y2="1">
          <stop stopColor="#87cabb" />
          <stop offset="1" stopColor="#418d85" />
        </linearGradient>
        <g id="townFir">
          <path d="M0 0v-22" stroke="#6e5841" strokeWidth="6" />
          <path
            d="M0 -70L-12 -44H-6L-17 -26H-10L-22 -8H22L10 -26H17L6 -44H12Z"
            fill="#2e7460"
          />
          <path d="M0 -70L-12 -44H-6L-17 -26H-10L-22 -8H0Z" fill="#51865e" />
        </g>
      </defs>
      <circle cx="405" cy="58" r="34" fill="#ffdb93" />
      <path
        d="M0 155L108 112 142 118 240 61 298 90 340 78 394 112 445 106 534 57 577 70 600 47V164H0"
        fill="#9bbca6"
      />
      <path
        d="M15 152L120 139 197 97 277 133 340 101 454 153 545 93 600 113V166H15Z"
        fill="#609b84"
      />
      <path d="M0 161H600V202H0Z" fill="url(#townSea)" />
      <path
        d="M59 167L155 136 253 127 343 149 373 143 490 160 516 171H59M499 167L570 125 600 144V174Z"
        fill="#39785d"
      />
      {[130, 167, 212, 248, 357, 386, 489, 561, 590].map((x, i) => (
        <use
          key={x}
          href="#townFir"
          transform={`translate(${x} ${160 - (i % 3) * 4}) scale(${0.63 + (i % 4) * 0.17})`}
        />
      ))}
      {[196, 244, 298, 354, 398].map((x, i) => (
        <g key={i} transform={`translate(${x} ${165 - (i % 2) * 6})`}>
          <rect
            x="-27"
            y={-42 - (i % 3) * 10}
            width="57"
            height={42 + (i % 3) * 10}
            fill={i % 2 ? "#f4c284" : "#ffe6b9"}
          />
          <path
            d={`M-34 ${-42 - (i % 3) * 10}l33 -29 39 29Z`}
            fill={i % 2 ? "#6f5351" : "#bb6441"}
          />
          <path
            d="M-19 -30h11v12h-11ZM11 -30h11v12H11ZM-4 0v-18h10V0"
            fill="#805a47"
          />
          {i === 2 && (
            <>
              <path d="M-12 -76v-37H11V-76Z" fill="#f7d698" />
              <path d="M-18 -112L0 -145L18 -112Z" fill="#354e45" />
              <circle
                cy="-99"
                r="9"
                fill="#fff0bf"
                stroke="#594034"
                strokeWidth="2"
              />
              <path
                d="M0 -106v7l5 3"
                stroke="#754b34"
                strokeWidth="2"
                fill="none"
              />
            </>
          )}
        </g>
      ))}
      <path d="M160 165H464L478 174H141Z" fill="#ab754c" />
      <path
        d="M170 174v14m33-14v10m224-10v12M265 175v13"
        stroke="#795538"
        strokeWidth="6"
      />
      <path d="M504 179h54l-14 9h-31Z" fill="#513d3a" />
      <path d="M527 176v-42l-20 42ZM531 176v-30l20 30Z" fill="#fff5db" />
      {Array.from({ length: 33 }, (_, i) => (
        <path
          key={i}
          d={`M${(i * 103) % 580} ${176 + ((i * 7) % 26)}h${(i % 4) * 9 + 11}`}
          stroke="#e6f2cb"
          strokeWidth="2"
          opacity=".65"
        />
      ))}
      <path
        d="M178 45q8 0 13 6q4 -9 14 -10M222 30q7 -1 11 4q4 -7 12 -7M245 48q6 1 9 5q1 -5 8 -7"
        fill="none"
        stroke="#326854"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
function Change({ firm, tick }: { firm: Firm; tick: number }) {
  const start = quote(firm, comparable(firm, tick)),
    pct = (100 * (quote(firm, tick) - start)) / start;
  return (
    <span className="townChange" data-up={pct >= 0}>
      {pct > 0 ? "+" : ""}
      {pct.toFixed(2)}%
    </span>
  );
}
type Send = (a: TownAction, message: string) => boolean;
function Exchange({
  data,
  tick,
  firm,
  pick,
  send,
}: {
  data: Author;
  tick: number;
  firm: Firm;
  pick: (f: Firm) => void;
  send: Send;
}) {
  const [side, select] = useState<Side>("buy"),
    [amount, input] = useState("1"),
    [days, range] = useState(1);
  const ink = balance(data).ink,
    hold = useMemo(
      () => portfolio(data.town?.orders ?? []).holdings.get(firm.id),
      [data.town, firm],
    ),
    n = Number(amount),
    r =
      Number.isInteger(n) && n > 0 && n <= 9999
        ? receipt(firm, tick, n, side)
        : null;
  const buy = side === "buy",
    verb = buy ? "买入" : "卖出",
    total = r ? r.gross + (buy ? r.fee : -r.fee) : 0,
    problem = !r
      ? "请输入 1～9999 的整数"
      : buy && !canOpen(issue(firm), tick)
        ? "整理期只能卖出"
        : buy && data.town?.contracts?.debt
          ? "请先还清合约欠款"
          : buy
            ? total > ink
              ? "可用墨水不足"
              : ""
            : n > (hold?.units ?? 0)
              ? "可卖股数不足"
              : "";
  function submit() {
    if (!r || problem) return;
    if (
      !window.confirm(
        `${verb}「${firm.name}」${n} 股？\n每股 ${value(r.price)} 墨水，手续费 ${r.fee} 墨水。\n合计${buy ? "支付" : "到账"} ${total} 墨水，成交后可用 ${ink + (buy ? -total : total)} 墨水。`,
      )
    )
      return;
    if (
      send(
        {
          kind: "town",
          op: "trade",
          revision: revision(data.town),
          tick,
          side,
          units: n,
          company: firm.id,
        },
        `已${verb}${firm.name} ${n} 股，${buy ? "支付" : "到账"} ${total} 墨水。`,
      )
    )
      input("1");
  }
  return (
    <div className="townExchange">
      <div className="hubPanel townQuotes">
        <div className="townBetween">
          <strong>上市企业</strong>
          <small>价格　 /　 24 小时</small>
        </div>
        {board(tick).map((f) => {
          const Icon = icons[f.lane.id];
          const status = stage(f, tick);
          return (
            <button
              key={f.id}
              data-company={f.id}
              aria-pressed={f.id === firm.id}
              onClick={() => {
                pick(f);
                input("1");
                select("buy");
              }}
            >
              {status === "正常" ? (
                <Icon />
              ) : (
                <span className="stockFlag" data-risk={status !== "新股"}>
                  {status === "整理期"
                    ? "退"
                    : status === "新股"
                      ? "新"
                      : status}
                </span>
              )}
              {f.name}
              <b>{value(quote(f, tick))}</b>
              <Change firm={f} tick={tick} />
            </button>
          );
        })}
      </div>
      <div className="hubPanel tradePanel">
        <div className="townBetween">
          <h3>
            {firm.name} <small>{firm.trade}</small>
          </h3>
          <div className="hubSwitch">
            {[1, 7, 30].map((k) => (
              <button
                key={k}
                aria-pressed={days === k}
                onClick={() => range(k)}
              >
                {k} 天
              </button>
            ))}
          </div>
        </div>
        <div className="townCurrent">
          {value(quote(firm, tick))} <Change firm={firm} tick={tick} />
          <small>
            每股墨水 ·{" "}
            {tick - issue(firm).since < 96 ? "上市以来" : "24 小时涨跌"} ·{" "}
            {["低", "中", "高", "极高"][firm.risk - 1]}
            波动
          </small>
        </div>
        <ListingNotice firm={firm} tick={tick} />
        <MarketPanel
          key={firm.id}
          firm={firm}
          tick={tick}
          days={days}
          orders={data.town?.orders ?? []}
          cost={hold?.units ? (hold.cost * 100) / hold.units : undefined}
        />
        <div className="townOrder">
          <div className="hubSwitch">
            <button
              data-side="buy"
              aria-pressed={buy}
              onClick={() => select("buy")}
            >
              买入
            </button>
            <button
              data-side="sell"
              aria-pressed={!buy}
              onClick={() => select("sell")}
            >
              卖出
            </button>
          </div>
          <label>
            <input
              type="number"
              min="1"
              max="9999"
              aria-label="交易股数"
              value={amount}
              onChange={(e) => input(e.target.value)}
            />
            股
          </label>
          <button
            className="primary tradeSubmit"
            disabled={!!problem}
            onClick={submit}
          >
            确认{verb}
          </button>
        </div>
        <div className="townBetween">
          <small>
            持有 {hold?.units ?? 0} 股 · 可用 {fmt(ink)} 墨水
          </small>
          <b>
            {problem ||
              `手续费 ${r?.fee} · ${buy ? "支付" : "到账"} ${fmt(total)} 墨水`}
          </b>
        </div>
        <p>
          现货每笔手续费 0.2%，向上取整，最低 1
          墨水。总价买入向上取整，卖出向下取整。
        </p>
      </div>
    </div>
  );
}
function Portfolio({
  now,
  data,
  tick,
  pick,
}: {
  data: Author;
  tick: number;
  pick: (f: Firm) => void;
  now: number;
}) {
  const [report, viewReport] = useState(false);
  const [page, flip] = useState(0);
  const credited = data.town?.dividends?.credited ?? 0;
  const orders = data.town?.orders ?? [],
    p = useMemo(() => portfolio(orders), [orders]),
    held = [...p.holdings]
      .filter(([, p]) => p.units)
      .map(([id]) => resolveFirm(id)!),
    market =
      held.reduce(
        (sum, f) => sum + quote(f, tick) * p.holdings.get(f.id)!.units,
        0,
      ) / 100;
  const metrics = [
    ["持仓市值", fmt(market)],
    ["现货累计盈亏", signed(market + p.sold - p.bought - p.fees + credited)],
    [
      "现货已实现盈亏",
      signed([...p.holdings.values()].reduce((s, h) => s + h.profit, credited)),
    ],
    ["现货手续费", fmt(p.fees)],
  ];
  return (
    <>
      <div className="hubSwitch assetModes">
        <button aria-pressed={!report} onClick={() => viewReport(false)}>
          现货与成交
        </button>
        <button aria-pressed={report} onClick={() => viewReport(true)}>
          财富报告
        </button>
      </div>
      {report ? (
        <WealthView {...{ data, tick, now }} />
      ) : (
        <>
          <div className="townMetrics">
            {metrics.map(([name, v]) => (
              <div className="hubPanel" key={name}>
                <small>{name} · 墨水</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="hubPanel townHold">
            <h3>现货持仓</h3>
            <p>
              持仓成本含买入手续费。累计和已实现盈亏包含已到账分红，浮动盈亏未扣未来卖出费。
            </p>
            {held.length ? (
              <>
                <div className="townLine">
                  <span>企业</span>
                  <span>股数</span>
                  <span>平均成本</span>
                  <span>市值</span>
                  <span>浮动盈亏</span>
                </div>
                {held.map((f) => {
                  const h = p.holdings.get(f.id)!,
                    v = (h.units * quote(f, tick)) / 100;
                  return (
                    <button
                      className="townLine"
                      key={f.id}
                      onClick={() => pick(f)}
                    >
                      <span>{label(f)}</span>
                      <span>{h.units}</span>
                      <span>{(h.cost / h.units).toFixed(2)}</span>
                      <span>{fmt(v)}</span>
                      <span>{signed(v - h.cost)}</span>
                    </button>
                  );
                })}
              </>
            ) : (
              <button onClick={() => pick(listedAt(0, tick))}>
                暂无持仓，查看行情 <ArrowRight />
              </button>
            )}
          </div>
          <DividendPanel town={data.town} tick={tick} />
          <div className="hubPanel townHold">
            <div className="townBetween">
              <h3>成交记录</h3>
              <small>共 {orders.length} 笔 · 本机时间</small>
            </div>
            <div className="townLine">
              <span>成交时间</span>
              <span>方向</span>
              <span>企业</span>
              <span>数量 × 单价</span>
              <span>手续费</span>
              <span>净收支</span>
            </div>
            {orders
              .slice()
              .reverse()
              .slice(10 * page, 10 * page + 10)
              .map((o, i) => (
                <div className="townLine" key={i}>
                  <span>{townTime(o.at, "full")}</span>
                  <span>
                    {o.exit
                      ? exitNames[o.exit]
                      : o.side === "buy"
                        ? "买入"
                        : "卖出"}
                  </span>
                  <span>{label(resolveFirm(o.company)!)}</span>
                  <span>
                    {o.units} × {value(o.price)}
                  </span>
                  <span>{o.fee}</span>
                  <span>
                    {signed((o.side === "buy" ? -o.gross : o.gross) - o.fee)}
                  </span>
                </div>
              ))}
            {orders.length > 10 && (
              <div className="ledgerPages">
                <button
                  aria-label="上一页"
                  disabled={!page}
                  onClick={() => flip(page - 1)}
                >
                  <ChevronLeft />
                </button>
                {page + 1} / {Math.ceil(orders.length / 10)}
                <button
                  aria-label="下一页"
                  disabled={(page + 1) * 10 >= orders.length}
                  onClick={() => flip(page + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
export function TownPage({
  openRights,
  view,
  show,
  author,
}: {
  openRights: boolean;
  view: AuthorView;
  show: (v: AuthorView) => void;
  author: () => void;
}) {
  const [now, tickClock] = useState(townClock),
    [tab, goto] = useState<(typeof categories)[number]>(
      openRights ? "数字资产" : "小镇日报",
    ),
    [selection, setFirm] = useState<Firm>(() => listedAt(0, clock(now).tick)),
    [notice, tell] = useState("");
  useEffect(() => {
    const refresh = () => tickClock(townClock());
    const handle = setInterval(refresh, 1000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(handle);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const { day, tick, period } = clock(now),
    current = news(period),
    selected = listedAt(issue(selection).seat, tick),
    data = view.data;
  const offers = useMemo(() => goods(day), [day]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => tell(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const send: Send = (action, message) => {
    const result = window.desk.author(action);
    show(result);
    tell(result.error ? "" : message);
    tickClock(townClock());
    return !result.error;
  };
  if (!data)
    return <div className="hubWarning">{view.error || "读取小镇存档中…"}</div>;
  const ink = balance(data).ink;
  function pick(f: Firm) {
    if (tick >= departure(issue(f)).at) {
      goto("市场总览");
      tell("该期股票已退市，详情见上市与退市记录。");
      return;
    }
    setFirm(f);
    goto("股票交易");
    tell("");
  }
  function buy(item: Product) {
    if (
      !window.confirm(
        `花费 ${item.price} 墨水永久解锁并使用「${item.name}」？\n按原价 ${item.cost} 扣款并同时返还 ${item.cost - item.price} 墨水，剩余 ${ink - item.price} 墨水。`,
      )
    )
      return;
    send(
      {
        kind: "town",
        op: "shop",
        revision: revision(data?.town),
        id: item.id,
        day,
      },
      `已解锁并使用「${item.name}」，实付 ${item.price} 墨水。`,
    );
  }
  return (
    <div className="townPage">
      <div className="hubTitle">
        <h1>
          墨汀小镇
          <HelpTip
            key={tab}
            topic={
              tab === "夜航牌馆"
                ? "cards"
                : tab === "数字资产"
                  ? "wallet"
                  : tab === "杠杆合约"
                    ? "contracts"
                    : "market"
            }
          />
        </h1>
        <small>本机时间 · {townTime(now, "full")}</small>
        <button className="townWallet" onClick={author}>
          <Droplet />
          {fmt(ink)} 墨水
          <ChevronRight />
        </button>
      </div>
      <div className="townNav">
        {[0, 4, 1, 2, 5, 6, 7, 3].map((i) => {
          const name = categories[i];
          return (
            <button
              key={name}
              aria-pressed={tab === name}
              data-town={i}
              onClick={() => {
                goto(name);
                tell("");
              }}
            >
              {name}
            </button>
          );
        })}
        <small>
          <Clock3 />
          {tab === "夜航牌馆"
            ? data.town?.cards?.active
              ? "牌局进行中"
              : "21 点"
            : tab === "数字资产"
              ? "每秒报价"
              : tab === "每日商店"
                ? "换货 " + remaining((day + 1) * dayMs - now)
                : "报价刷新 " + remaining((tick + 1) * tickMs - now)}
        </small>
      </div>
      {view.error && (
        <div className="hubWarning" role="alert">
          {view.error}
        </div>
      )}
      {notice && (
        <div role="status" className="hubNotice">
          {notice}
        </div>
      )}
      {tab !== "杠杆合约" && !!data.town?.contracts?.debt && (
        <button
          className="hubWarning"
          onClick={() => {
            goto("杠杆合约");
            tell("");
          }}
        >
          合约欠款 {fmt(data.town.contracts.debt)} 墨水 · 前往还款{" "}
          <ChevronRight />
        </button>
      )}
      {(tab === "我的资产" || tab === "杠杆合约") &&
        (data.town?.wallet ||
          data.town?.contracts?.positions.some((p) => p.company === BTC)) && (
          <button
            className="hubNotice"
            onClick={() => {
              goto("数字资产");
              tell("");
            }}
          >
            BTC 钱包与持仓 · 前往妖怪之山 <ChevronRight />
          </button>
        )}
      {tab === "我的资产" &&
        !!data.town?.contracts?.positions.some((p) => p.company !== BTC) &&
        !data.town.contracts.debt && (
          <button
            className="hubNotice"
            onClick={() => {
              goto("杠杆合约");
              tell("");
            }}
          >
            股票合约 ·{" "}
            {
              data.town.contracts.positions.filter((p) => p.company !== BTC)
                .length
            }{" "}
            笔持仓　查看合约明细 <ChevronRight />
          </button>
        )}
      {tab === "夜航牌馆" ? (
        <CardHall data={data} send={send} />
      ) : tab === "数字资产" ? (
        <MountainExchange {...{ data, now, send, openRights }} />
      ) : tab === "杠杆合约" ? (
        <ContractsView
          data={data}
          firm={selected}
          select={setFirm}
          tick={tick}
          now={now}
          send={send}
          inspect={() => pick(selected)}
        />
      ) : tab === "市场总览" ? (
        <MarketOverview tick={tick} pick={pick} />
      ) : tab === "小镇日报" ? (
        <>
          <div className="townHero">
            <TownArt />
            <div>
              <small>本期头条　·　{weather(Math.floor(tick / 4))}</small>
              <strong>{current.headline}</strong>
              <button onClick={() => pick(current.firm)}>
                {current.firm.name}　当前影响{" "}
                {signed(effect(period, tick) / 100)}% <ArrowRight />
              </button>
            </div>
          </div>
          <div className="townColumns">
            <div className="hubPanel">
              <div className="townBetween">
                <h3>
                  <ScrollText />
                  小镇消息
                </h3>
                <small>每 6 小时更新</small>
              </div>
              {[0, 1, 2, 3].map((i) => {
                const n = news(period - i);
                return (
                  <button
                    className="townBulletin"
                    key={i}
                    onClick={() => pick(n.firm)}
                  >
                    <small>
                      {townTime(n.period * eventMs)} · {n.firm.name} · 初始{" "}
                      {signed(n.impact / 100)}%
                    </small>
                    {n.headline}
                  </button>
                );
              })}
            </div>
            <div className="hubPanel">
              <div className="townBetween">
                <h3>
                  <Store />
                  今日特惠
                </h3>
                <button onClick={() => goto("每日商店")}>
                  逛商店
                  <ChevronRight />
                </button>
              </div>
              {offers.map((o) => (
                <button
                  className="dailyRow"
                  key={o.id}
                  onClick={() => goto("每日商店")}
                >
                  <span>
                    {o.name}
                    <small>
                      {o.category} · {o.rate} 折
                    </small>
                  </span>
                  <b>{owned(data, o) ? "已拥有" : o.price + " 墨水"}</b>
                </button>
              ))}
              <p>
                所有账号共享公共新闻、价格与折扣。个人买卖只改变自己的余额和持仓。
              </p>
            </div>
          </div>
        </>
      ) : tab === "每日商店" ? (
        <>
          <p className="hubHint">
            每天换货一次，下次换货 {townTime((day + 1) * dayMs)}
            。购买后立即使用，与书房和钓场共用解锁记录。优惠仅在本店结算。
          </p>
          <div className="townGoods">
            {offers.map((o) => {
              const isOwned = owned(data, o),
                Icon =
                  o.slot === "rod"
                    ? Anchor
                    : o.slot === "water"
                      ? Ship
                      : o.category === "水景"
                        ? Flower2
                        : Armchair;
              return (
                <div className="hubPanel" key={o.id}>
                  <div
                    className="dealArt"
                    style={
                      o.colors
                        ? {
                            background: `linear-gradient(130deg,${o.colors.join(",")})`,
                          }
                        : undefined
                    }
                  >
                    <Icon />
                    <b>{o.rate} 折</b>
                  </div>
                  <h3>
                    {o.name}
                    <small>{o.category}</small>
                  </h3>
                  <div className="townPrice">
                    {o.price} 墨水　<del>{o.cost} 墨水</del>
                  </div>
                  <button
                    className="primary"
                    data-deal={o.id}
                    disabled={
                      isOwned ||
                      ink < o.price ||
                      (!!data.fishing?.active && o.slot !== "decor")
                    }
                    onClick={() => buy(o)}
                  >
                    {isOwned ? (
                      <>
                        <Check />
                        已拥有
                      </>
                    ) : ink < o.price ? (
                      `还差 ${o.price - ink} 墨水`
                    ) : data.fishing?.active && o.slot !== "decor" ? (
                      "请先收竿"
                    ) : (
                      "购买并使用"
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      ) : tab === "股票交易" ? (
        <Exchange
          key={selected.id}
          data={data}
          tick={tick}
          firm={selected}
          pick={setFirm}
          send={send}
        />
      ) : (
        <Portfolio now={now} data={data} tick={tick} pick={pick} />
      )}
    </div>
  );
}
