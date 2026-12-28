import { useState, useMemo } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Layers,
  ScrollText,
  Scale,
  TriangleAlert,
} from "lucide-react";
import { flashAt } from "../bitcoin/mountainEvents";
import { BTC, secondOf } from "../bitcoin/mountain";
import { walletState } from "../bitcoin/wallet";
import { assets } from "./wealth";
import { balance, type Author } from "../author/author";
import { priceText, townTime } from "./market";
import {
  board,
  quote,
  issue,
  label,
  stage,
  canOpen,
  type Firm,
} from "./listings";
import { portfolio, revision, type TownAction } from "./town";
import {
  behind,
  checkLimits,
  contractFirm,
  contractPrice,
  contractTerms,
  exitMark,
  emptyBook,
  leverages,
  marginLimit,
  mark,
  reasons,
  type Contract,
  type ContractBook,
  type ContractRequest,
  type Direction,
  type Limits,
} from "./contracts";
import "./contracts.css";
const fmt = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);
const dir = (d: Direction) => (d === "long" ? "做多" : "做空");
const limitText = (n?: number) => (n === undefined ? "未设" : priceText(n));
export const readPrice = (s: string) =>
  !s.trim()
    ? undefined
    : /^\d+(\.\d{1,2})?$/.test(s.trim())
      ? Math.round(Number(s) * 100)
      : NaN;
type Move = (request: ContractRequest, notice: string) => boolean;
export function LimitInputs({
  take,
  stop,
  change,
}: {
  take: string;
  stop: string;
  change: (k: keyof Limits, v: string) => void;
}) {
  return (
    <div className="limitInputs">
      {(["take", "stop"] as const).map((k) => (
        <label key={k}>
          {k === "take" ? "止盈价" : "止损价"}
          <input
            aria-label={k === "take" ? "止盈价" : "止损价"}
            inputMode="decimal"
            placeholder="可选"
            value={k === "take" ? take : stop}
            onChange={(e) => change(k, e.target.value)}
          />
        </label>
      ))}
    </div>
  );
}
export function problemFor(
  limits: Limits,
  direction: Direction,
  price: number,
  liquidation: number,
) {
  try {
    checkLimits(direction, price, liquidation, limits);
    return "";
  } catch (e) {
    return (e as Error).message;
  }
}
function NewContract({
  firm,
  select,
  tick,
  ink,
  blocked,
  move,
  inspect,
}: {
  firm: Firm;
  select: (f: Firm) => void;
  tick: number;
  ink: number;
  blocked: string;
  move: Move;
  inspect: () => void;
}) {
  const [direction, side] = useState<Direction>("long"),
    [leverage, gear] = useState(2),
    [amount, type] = useState("50"),
    [limits, edit] = useState({ take: "", stop: "" });
  const price = quote(firm, tick),
    margin = Number(amount),
    request = {
      type: "open" as const,
      company: firm.id,
      direction,
      leverage,
      margin,
      take: readPrice(limits.take),
      stop: readPrice(limits.stop),
    };
  const terms =
    Number.isInteger(margin) && margin >= 10 && margin <= marginLimit
      ? contractTerms(request, price)
      : undefined;
  const issue =
    blocked ||
    (!terms
      ? "保证金须为 10～100000 的整数。"
      : problemFor(request, direction, price, terms.liquidation) ||
        (margin + terms.fee > ink ? "可用墨水不足。" : ""));
  function open() {
    if (issue || !terms) return;
    if (
      !window.confirm(
        `${firm.name} · ${leverage} 倍${dir(direction)}，按 ${priceText(price)} 开仓？\n保证金 ${fmt(margin)}，开仓费 ${fmt(terms.fee)}，合计支付 ${fmt(margin + terms.fee)} 墨水。\n预估强平价 ${priceText(terms.liquidation)}，止盈 ${limitText(request.take)}，止损 ${limitText(request.stop)}。\n离线仍会结算。跳价可能穿仓并产生欠款。`,
      )
    )
      return;
    if (
      move(request, `已按 ${priceText(price)} ${dir(direction)}${firm.name}。`)
    )
      edit({ take: "", stop: "" });
  }
  return (
    <section className="hubPanel newContract">
      <div className="townBetween">
        <h3>开仓</h3>
        <button onClick={inspect}>
          <ChartNoAxesCombined />
          查看行情
        </button>
      </div>
      <div className="contractQuote">
        <select
          aria-label="合约企业"
          value={firm.id}
          onChange={(e) => {
            select(contractFirm(e.target.value));
            edit({ take: "", stop: "" });
          }}
        >
          {board(tick).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
              {stage(f, tick) === "正常" ? "" : " · " + stage(f, tick)}
            </option>
          ))}
        </select>
        <b>{priceText(price)}</b>
        <small>现价</small>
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
            {dir(d)}
          </button>
        ))}
      </div>
      <div className="contractGears">
        {leverages.map((l) => (
          <button
            key={l}
            aria-pressed={leverage === l}
            data-gear={l}
            onClick={() => gear(l)}
          >
            {l}×
          </button>
        ))}
      </div>
      <label className="marginField">
        保证金
        <input
          type="number"
          min={10}
          max={marginLimit}
          aria-label="合约保证金"
          value={amount}
          onChange={(e) => type(e.target.value)}
        />
        墨水
      </label>
      <LimitInputs {...limits} change={(k, v) => edit({ ...limits, [k]: v })} />
      <div className="riskBox">
        <div>
          合约价值 <b>{terms ? fmt(terms.exposure) : "—"}</b>
        </div>
        <div>
          单边手续费 <b>{terms ? fmt(terms.fee) : "—"}</b>
        </div>
        <div>
          预估强平价 <b>{terms ? priceText(terms.liquidation) : "—"}</b>
        </div>
      </div>
      {issue ? (
        <p className="ctLoss">{issue}</p>
      ) : (
        <p>离线仍会结算，跳价可能产生欠款。</p>
      )}
      <button
        className="primary openContract"
        data-side={direction}
        disabled={!!issue}
        onClick={open}
      >
        确认{dir(direction)}
        {!issue && terms ? ` · 支付 ${fmt(margin + terms.fee)} 墨水` : ""}
      </button>
    </section>
  );
}
function PositionRow({
  p,
  tick,
  move,
  busy,
}: {
  p: Contract;
  tick: number;
  move: Move;
  busy: boolean;
}) {
  const [editing, change] = useState(false),
    [draft, edit] = useState({ take: "", stop: "" });
  const f = contractFirm(p.company),
    price = contractPrice(p, tick),
    m = mark(p, price);
  const limits = { take: readPrice(draft.take), stop: readPrice(draft.stop) };
  const issue = problemFor(limits, p.direction, price, m.liquidation);
  function close() {
    if (
      !window.confirm(
        `按 ${priceText(price)} 平掉${f.name}的全部${dir(p.direction)}仓位？\n平仓费 ${fmt(m.fee)}，返还 ${fmt(m.payout)} 墨水，含双边费用净盈亏 ${signed(m.net)}。${m.shortfall ? `将新增 ${fmt(m.shortfall)} 墨水欠款。` : ""}`,
      )
    )
      return;
    move(
      { type: "close", company: p.company },
      `${f.name}已平仓，净盈亏 ${signed(m.net)} 墨水。`,
    );
  }
  return (
    <div className="ctPosition" data-position={p.company}>
      <div className="townBetween">
        <strong>
          {label(f)}{" "}
          <em data-side={p.direction}>
            {p.leverage}× {dir(p.direction)}
          </em>
        </strong>
        <b className={m.net < 0 ? "ctLoss" : "ctGain"}>{signed(m.net)} 墨水</b>
      </div>
      <small>
        {townTime(p.at, "full")} 开仓 · 保证金 {fmt(p.margin)}
        {!p.rules && " · 旧版行情结算"}
        {stage(f, tick) === "整理期" && " · 退市整理期"}
      </small>
      <div className="ctFigures">
        {[
          ["开仓价", priceText(p.entry)],
          ["现价", priceText(price)],
          ["强平价", priceText(m.liquidation)],
          ["止盈价", limitText(p.take)],
          ["止损价", limitText(p.stop)],
          ["平仓可收回", fmt(m.payout)],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {editing ? (
        <div className="ctEdit">
          <LimitInputs
            {...draft}
            change={(k, v) => edit({ ...draft, [k]: v })}
          />
          <small>{issue || "留空后保存可取消对应条件。"}</small>
          <div className="ctActions">
            <button onClick={() => change(false)}>取消</button>
            <button
              className="primary saveLimits"
              disabled={busy || !!issue}
              onClick={() => {
                if (
                  move(
                    { type: "limits", company: p.company, ...limits },
                    "已更新止盈止损。",
                  )
                )
                  change(false);
              }}
            >
              保存条件
            </button>
          </div>
        </div>
      ) : (
        <div className="ctActions">
          <button
            className="editLimits"
            disabled={busy}
            onClick={() => {
              edit({
                take: p.take ? priceText(p.take) : "",
                stop: p.stop ? priceText(p.stop) : "",
              });
              change(true);
            }}
          >
            修改止盈止损
          </button>
          <button className="closeContract" disabled={busy} onClick={close}>
            全部平仓
          </button>
        </div>
      )}
    </div>
  );
}
function Debt({
  book,
  ink,
  hasShares,
  atTable,
  move,
  busy,
}: {
  book: ContractBook;
  ink: number;
  hasShares: boolean;
  atTable: boolean;
  move: Move;
  busy: boolean;
}) {
  const [input, type] = useState("");
  const max = Math.min(book.debt, ink),
    amount = input ? Number(input) : max;
  const reason = atTable
    ? "请先完成夜航牌馆的牌局。"
    : book.positions.length || hasShares
      ? "申请破产前请先卖清股票与 BTC 现货，结束委托并平掉全部合约。"
      : ink >= book.debt
        ? "可用余额足够还清欠款。"
        : "";
  function bankrupt() {
    if (
      window.confirm(
        `确定要申请破产吗？\n将用全部 ${fmt(ink)} 墨水抵债，免除剩余 ${fmt(book.debt - ink)} 墨水欠款。\n7 天内无法新开合约，记录永久保留。书稿、等级和收藏不受影响。`,
      )
    )
      move(
        { type: "bankrupt", amount: ink },
        "已完成破产清算，暂停开仓 7 天。",
      );
  }
  return (
    <section className="hubPanel ctDebt">
      <div className="townBetween">
        <h3>
          <TriangleAlert />
          穿仓欠款 · {fmt(book.debt)} 墨水
        </h3>
        <small>还清前暂停开仓和买入现货，仍可卖出。</small>
      </div>
      <div className="ctRepay">
        <label>
          还款金额{" "}
          <input
            aria-label="还款金额"
            type="number"
            value={input}
            min={1}
            max={max}
            placeholder={String(max)}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <button
          className="primary ctPay"
          disabled={
            busy || !Number.isInteger(amount) || amount < 1 || amount > max
          }
          onClick={() => {
            if (
              window.confirm(`用 ${fmt(amount)} 墨水还款？`) &&
              move({ type: "repay", amount }, `已偿还 ${fmt(amount)} 墨水。`)
            )
              type("");
          }}
        >
          还款
        </button>
        <button
          className="ctBankrupt"
          disabled={busy || !!reason}
          onClick={bankrupt}
        >
          申请破产
        </button>
      </div>
      <small>
        {reason ||
          "破产会用尽可用墨水，免除余额不足以偿还的欠款，暂停新开合约 7 天。"}
      </small>
    </section>
  );
}
export function History({
  book,
  mountain = false,
}: {
  book: ContractBook;
  mountain?: boolean;
}) {
  const [count, more] = useState(6);
  const history = book.history.filter((e) =>
    e.kind === "exit" ? (e.position.company === BTC) === mountain : !mountain,
  );
  if (!history.length) return null;
  return (
    <section className="hubPanel ctHistory">
      <div className="townBetween">
        <h3>
          <ScrollText />
          {mountain ? "BTC 结算记录" : "结算与还款记录"}
        </h3>
        <small>共 {history.length} 笔 · 本机时间</small>
      </div>
      {history
        .slice(-count)
        .reverse()
        .map((e, i) => {
          if (e.kind !== "exit")
            return (
              <div className="ctRecord" key={i}>
                <div className="townBetween">
                  <b>{e.kind === "bankrupt" ? "破产清算" : "还款"}</b>
                  <span>
                    偿还 {fmt(e.amount)}
                    {e.forgiven > 0 && ` · 免除 ${fmt(e.forgiven)}`} 墨水
                  </span>
                </div>
                <small>{townTime(e.at, "full")}</small>
              </div>
            );
          const p = e.position,
            m = exitMark(e),
            flash =
              mountain && p.rules === 6 ? flashAt(secondOf(e.at)) : undefined;
          return (
            <div className="ctRecord" key={i}>
              <div className="townBetween">
                <strong>
                  {mountain ? "BTC" : label(contractFirm(p.company))} ·{" "}
                  {p.leverage}× {dir(p.direction)}　
                  <em data-side={e.reason === "liquidated" ? "short" : "long"}>
                    {reasons[e.reason]}
                  </em>
                </strong>
                <b className={m.net < 0 ? "ctLoss" : "ctGain"}>
                  {signed(m.net)} 墨水
                </b>
              </div>
              <small>
                {townTime(e.at, "full")}
                {mountain
                  ? ":" + String(new Date(e.at).getSeconds()).padStart(2, "0")
                  : ""}{" "}
                平仓 · {priceText(p.entry)} → {priceText(e.price)} · 保证金{" "}
                {fmt(p.margin)} · 双边费用 {fmt(2 * m.fee)}
                {mountain && ` · 资金费收支 ${signed(0 - m.funding)}`} · 到账{" "}
                {fmt(m.payout)}
                {flash && (
                  <span className="flashCoincidence">
                    {" "}
                    · 同期异动 {flash.title}
                  </span>
                )}
                {mountain && p.rules === 5 && " · 旧版行情"}
                {m.shortfall > 0 && (
                  <b className="ctLoss"> · 穿仓欠款 {fmt(m.shortfall)}</b>
                )}
              </small>
            </div>
          );
        })}
      {history.length > count && (
        <button onClick={() => more(count + 12)}>查看更多</button>
      )}
    </section>
  );
}
export function ContractsView({
  data,
  firm,
  select,
  tick,
  now,
  send,
  inspect,
}: {
  data: Author;
  firm: Firm;
  select: (f: Firm) => void;
  tick: number;
  now: number;
  send: (a: TownAction, message: string) => boolean;
  inspect: () => void;
}) {
  const book = data.town?.contracts ?? emptyBook(),
    ink = balance(data).ink;
  const holdings = useMemo(
    () => portfolio(data.town?.orders ?? []).holdings,
    [data.town?.orders],
  );
  const wallet = useMemo(
    () => walletState(data.town?.wallet),
    [data.town?.wallet],
  );
  const stocks = book.positions.filter((p) => p.company !== BTC);
  const { spot, equity, net } = assets(
    ink,
    holdings,
    data.town,
    tick,
    secondOf(now),
  );
  const busy = behind(book, tick, secondOf(now));
  const suspended = book.debt > 0 || book.blockedUntil > now;
  const blocked = busy
    ? "正在逐段补结离线行情…"
    : !canOpen(issue(firm), tick)
      ? "退市整理期暂停开仓。"
      : book.positions.some((p) => p.company === firm.id)
        ? "本企业已有持仓，请先平仓。"
        : "";
  const move: Move = (request, notice) =>
    send(
      {
        kind: "town",
        op: "contract",
        tick,
        revision: revision(data.town),
        request,
      },
      notice,
    );
  return (
    <div className="contractsView">
      <div className="ctSummary">
        {(
          [
            ["可用墨水", ink],
            ["合约权益", equity],
            ["穿仓欠款", book.debt],
            ["净资产（含现货）", net],
          ] as const
        ).map(([label, v]) => (
          <div key={label}>
            <small>{label}</small>
            <strong
              className={v < 0 || (label === "穿仓欠款" && v) ? "ctLoss" : ""}
            >
              {busy ? "…" : fmt(v)}
            </strong>
          </div>
        ))}
      </div>
      {busy && (
        <div className="hubNotice" role="status">
          正在按各市场的报价补结离线持仓，完成后可继续操作。
        </div>
      )}
      {book.debt > 0 && (
        <Debt
          {...{ book, ink, move, busy }}
          atTable={!!data.town?.cards?.active}
          hasShares={spot > 0 || wallet.units > 0 || !!wallet.list}
        />
      )}
      {book.blockedUntil > now && (
        <div className="hubWarning">
          破产保护期内暂停开仓至 {townTime(book.blockedUntil, "full")}
          。码字和签到奖励仍会正常到账。
        </div>
      )}
      <div className={suspended ? "" : "ctColumns"}>
        {!suspended && (
          <NewContract
            key={firm.id}
            {...{ firm, select, ink, tick, move, blocked, inspect }}
          />
        )}
        <div className="ctRight">
          {(!suspended || stocks.length > 0) && (
            <section className="hubPanel">
              <div className="townBetween">
                <h3>
                  <Layers />
                  股票合约 · {stocks.length}
                </h3>
                <small>净盈亏含双边费用</small>
              </div>
              {stocks.length ? (
                stocks.map((p) => (
                  <PositionRow key={p.company} {...{ p, tick, move, busy }} />
                ))
              ) : (
                <div className="ctEmpty">
                  <Scale />
                  <strong>暂无股票合约持仓</strong>
                  <small>
                    做多时上涨获利，做空时下跌获利。
                    <br />
                    每家企业可持有一笔独立合约。
                  </small>
                </div>
              )}
            </section>
          )}
          {suspended && <History book={book} />}
          <section className="hubPanel ctRules">
            <h3>
              <TriangleAlert />
              强平与穿仓
            </h3>
            <p>
              保证金亏损达到 80% 触发强平。每 15
              分钟检查一次报价，跳价越过止损和强平线时优先强平，按实际报价结算。亏损和费用超出保证金的部分记为欠款。
            </p>
            <details>
              <summary>费用、离线结算和破产规则</summary>
              <p>
                开仓和平仓各收合约价值的
                0.1%，向上取整。盈亏按开仓价值乘以方向涨跌幅，向下取整。合约权益是按现价平仓可收回的金额，已扣平仓费。净资产为可用墨水、合约权益与现货市值之和减去欠款。
              </p>
              <p>
                合约不参与分红。离线后按每个报价依次检查，在首次触发时整笔平仓。欠款可分次偿还。无持仓且可用墨水不足以还清时，可用全部余额抵债并申请破产，免除剩余欠款，暂停开仓
                7 天。
              </p>
            </details>
          </section>
        </div>
      </div>
      {!suspended && <History book={book} />}
    </div>
  );
}
