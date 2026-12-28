import { useState } from "react";
import {
  Gavel,
  Image as Picture,
  Store,
  Wallet,
  ChevronRight,
  Clock3,
} from "lucide-react";
import { rightsId } from "../storage/manuscripts";
import { PressCover } from "../publishing/PressCover";
import { WindowPrint } from "../edition/WindowPrint";
import {
  auctionState,
  coinText,
  free,
  hammer,
  auctionItem,
  nightOffers,
  opening,
  parseCoins,
  printOf,
  prints,
  roundOf,
  spotBill,
  valueCents,
  type Entry,
  type Purse,
  type WalletRequest,
} from "./wallet";
import { dayMs } from "../market/world";
import { secondOf } from "./mountain";
import { priceText, townTime } from "../market/market";
import "./wallet.css";
export const venues = ["永续合约", "现货钱包", "夜市", "拍卖行"] as const;
export type Venue = (typeof venues)[number];
export type WalletProps = {
  s: Purse;
  now: number;
  ink: number;
  debt: number;
  send: (r: WalletRequest, message: string) => boolean;
  select: (v: Venue) => void;
};
const fmt = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const signed = (v: number) => (v > 0 ? "+" : "") + fmt(v);
function amount(v: number) {
  return coinText(v) + " BTC";
}
export function SpotPanel({ s, now, ink, debt, send, select }: WalletProps) {
  const [buy, direction] = useState(true),
    [text, edit] = useState("0.0010");
  const sec = secondOf(now),
    units = parseCoins(text),
    available = free(s);
  const bill =
    Number.isInteger(units) && units > 0 && units <= 1000000
      ? spotBill(units, buy, sec)
      : undefined;
  const issue = !bill
    ? "请输入 0.0001～100 BTC，最多四位小数。"
    : buy && debt
      ? "有合约欠款，暂时只能卖出。"
      : buy && -bill.net > ink
        ? "可用墨水不足。"
        : !buy && units > available
          ? "可用 BTC 不足。"
          : "";
  const verb = buy ? "买入" : "卖出";
  const market = valueCents(s.units, sec),
    floating = market - s.basis;
  function submit() {
    if (issue || !bill) return;
    if (
      window.confirm(
        `${verb} ${amount(units)}？\n报价 ${priceText(bill.price)} 墨水，手续费 ${bill.fee} 墨水。\n预计${buy ? "支付" : "到账"} ${fmt(Math.abs(bill.net))} 墨水。按确认时的报价成交。`,
      )
    )
      send(
        { type: buy ? "buy" : "sell", sec, units },
        `已${verb} ${amount(units)}，实际收支见钱包流水。`,
      );
  }
  return (
    <section className="hubPanel spotPanel">
      <div className="townBetween">
        <h3>
          <Wallet />
          现货钱包
        </h3>
        <small>{fmt(ink)} 墨水</small>
      </div>
      <strong className="coinBalance">{amount(s.units)}</strong>
      <small>
        可用 {coinText(available)}　冻结 {coinText(s.units - available)}
      </small>
      <div className="riskBox">
        <div>
          市值 · 墨水<b>{fmt(market / 100)}</b>
        </div>
        <div>
          平均成本 / BTC<b>{s.units ? fmt((s.basis * 100) / s.units) : "—"}</b>
        </div>
        <div>
          浮动盈亏
          <b className={floating >= 0 ? "ctGain" : "ctLoss"}>
            {signed(floating / 100)}
          </b>
        </div>
      </div>
      <div className="hubSwitch contractSide">
        {[true, false].map((b) => (
          <button
            key={String(b)}
            data-spot={b ? "buy" : "sell"}
            aria-pressed={buy === b}
            onClick={() => direction(b)}
          >
            {b ? "买入" : "卖出"}
          </button>
        ))}
      </div>
      <label className="marginField">
        数量
        <input
          aria-label="BTC 现货数量"
          inputMode="decimal"
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        BTC
      </label>
      <div className="quickCoins">
        {[1, 10, 50, 100].map((n) => (
          <button key={n} onClick={() => edit(coinText(n))}>
            {coinText(n)}
          </button>
        ))}
        {!buy && (
          <button onClick={() => edit(coinText(Math.min(1000000, available)))}>
            全部
          </button>
        )}
      </div>
      <p className={issue ? "ctLoss" : ""}>
        {issue || `手续费 ${bill?.fee} 墨水 · 单边 0.1%，最低 1 墨水`}
      </p>
      <button
        onClick={submit}
        disabled={!!issue}
        className="primary spotSubmit"
      >
        确认{verb}
        {!issue && bill ? ` · ${fmt(Math.abs(bill.net))} 墨水` : ""}
      </button>
      <div className="townBetween">
        <button onClick={() => select("夜市")}>
          逛夜市 <ChevronRight />
        </button>
        <button onClick={() => select("拍卖行")}>
          去竞拍 <ChevronRight />
        </button>
      </div>
    </section>
  );
}
export function WalletLog({ log }: { log: Entry[] }) {
  const [count, more] = useState(8);
  if (!log.length) return null;
  const descriptions = new Map<string, string>();
  for (const { request: r } of log)
    if (r.type === "bid" || r.type === "list")
      descriptions.set(
        r.round + r.type,
        r.type === "bid"
          ? auctionItem(r.round, r.item).name
          : printOf(r.item).name,
      );
  return (
    <section className="hubPanel walletLog">
      <div className="townBetween">
        <h3>钱包流水</h3>
        <small>共 {log.length} 笔 · 本机时间</small>
      </div>
      {log
        .slice(-count)
        .reverse()
        .map((e, i) => {
          const r = e.request;
          let title = "",
            note = "";
          if (r.type === "buy" || r.type === "sell") {
            title = r.type === "buy" ? "买入 BTC" : "卖出 BTC";
            note = `单价 ${priceText(spotBill(r.units, r.type === "buy", secondOf(e.at)).price)} · 手续费 ${e.fee} 墨水`;
          } else if (r.type === "shop")
            title = "夜市 · " + printOf(r.item).name;
          else if (r.type === "display")
            title = r.item ? "展示 · " + printOf(r.item).name : "恢复原窗景";
          else if (r.type === "bid" || r.type === "list") {
            title =
              (r.type === "bid" ? "竞拍 · " : "委托 · ") +
              descriptions.get(r.round + r.type);
            note =
              (r.type === "bid" ? "出价上限 " : "保留价 ") + amount(r.amount);
          } else if (r.type === "hammer") {
            title =
              (r.side === "bid"
                ? e.units
                  ? "竞得"
                  : "未竞得"
                : e.units
                  ? "售出"
                  : "流拍") +
              " · " +
              descriptions.get(r.round + r.side);
            note =
              (e.winner === "流拍" ? "藏品已退回" : "得主 " + e.winner) +
              (e.commission
                ? ` · 佣金 ${amount(e.commission)}`
                : r.side === "bid"
                  ? " · 冻结已解除"
                  : "");
          }
          return (
            <div className="coinLine" key={log.length - i}>
              <span>
                {title}
                <small>
                  {townTime(e.at, "full")}:
                  {String(new Date(e.at).getSeconds()).padStart(2, "0")}　{note}
                </small>
              </span>
              <span>
                {e.units !== 0 && (
                  <b className={e.units > 0 ? "ctGain" : "ctLoss"}>
                    {e.units > 0 ? "+" : ""}
                    {amount(e.units)}
                  </b>
                )}
                {!!e.ink && <small>{signed(e.ink - e.fee)} 墨水</small>}
              </span>
            </div>
          );
        })}
      {count < log.length && (
        <button onClick={() => more(count + 12)}>查看更多</button>
      )}
    </section>
  );
}
function WalletStrip({ s, select }: Pick<WalletProps, "s" | "select">) {
  return (
    <button className="coinLink" onClick={() => select("现货钱包")}>
      <Wallet />
      可用 {amount(free(s))}
      {s.bid && `　冻结 ${coinText(s.bid.amount)}`}
      <ChevronRight />
    </button>
  );
}
export function NightMarket({ s, now, debt, send, select }: WalletProps) {
  const day = Math.floor(now / dayMs),
    available = free(s);
  return (
    <div className="bazaar">
      <div className="townBetween venueTitle">
        <h3>
          <Store />
          妖怪之山夜市
        </h3>
        <WalletStrip s={s} select={select} />
      </div>
      <div className="bazaarOffers">
        {nightOffers(day).map((p) => {
          const owned = s.owned.has(p.id),
            sold = s.bought.has(day + "/" + p.id),
            low = available < p.price;
          return (
            <div className="hubPanel printCard" key={p.id}>
              <WindowPrint item={p} />
              <div className="townBetween">
                <h3>{p.name}</h3>
                <em>{p.series}</em>
              </div>
              <div className="townBetween">
                <strong>{amount(p.price)}</strong>
                <button
                  data-print-buy={p.id}
                  className="primary"
                  disabled={owned || sold || !!debt || low}
                  onClick={() => {
                    if (
                      window.confirm(
                        `花费 ${amount(p.price)} 收藏「${p.name}」？\n购买后可在书房展示或委托拍卖。`,
                      )
                    )
                      send(
                        { type: "shop", day, item: p.id },
                        `已收藏「${p.name}」，可在下方设为书房窗景。`,
                      );
                  }}
                >
                  {owned
                    ? "已收藏"
                    : sold
                      ? "已售罄"
                      : debt
                        ? "请先还款"
                        : low
                          ? "余额不足"
                          : "购买"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="nightHint">
        <Clock3 />
        下次换货 {townTime((day + 1) * dayMs)}　·　窗景按 BTC
        定价，每款每日限购一次。
      </div>
      <section className="hubPanel printGallery">
        <div className="townBetween">
          <h3>
            <Picture />
            我的窗景 · {s.owned.size} / {prints.length}
          </h3>
          <button onClick={() => select("拍卖行")}>
            委托拍卖 <ChevronRight />
          </button>
        </div>
        {!s.owned.size ? (
          <p>
            收藏后可在这里更换书房窗外的景色。每个系列的珍藏款只在拍卖行出现。
          </p>
        ) : (
          <div className="printGrid">
            {[...s.owned].map((id) => {
              const p = printOf(id),
                shown = s.display === id,
                listed = s.list?.item === id;
              return (
                <button
                  key={id}
                  data-show-print={id}
                  aria-pressed={shown}
                  disabled={listed}
                  onClick={() =>
                    send(
                      { type: "display", item: shown ? "" : id },
                      shown
                        ? "已恢复书房原窗景。"
                        : `「${p.name}」已在我的书房展示。`,
                    )
                  }
                >
                  <WindowPrint item={p} />
                  <b>{p.name}</b>
                  <small>
                    {listed
                      ? "委托中"
                      : shown
                        ? "展示中 · 取下"
                        : "设为书房窗景"}
                  </small>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
export function Auction({
  s,
  now,
  debt,
  send,
  select,
  openRights,
}: WalletProps & { openRights: boolean }) {
  const round = roundOf(now);
  const [rights, selectRights] = useState(
    s.bid ? s.bid.item === rightsId(round) : openRights,
  );
  const lot = auctionItem(round, rights ? rightsId(round) : undefined),
    state = auctionState(round, now, s.bid, false, lot.id);
  const [cap, limit] = useState(""),
    [choice, choose] = useState(""),
    [floor, reserve] = useState("");
  const min = Math.max(
      state.price + (state.winner ? 1 : 0),
      (s.bid?.amount ?? 0) + 1,
    ),
    units = cap ? parseCoins(cap) : min;
  const issue = debt
    ? "请先还清欠款。"
    : s.owned.has(lot.id)
      ? "已收藏本场拍品。"
      : s.bids.has(round)
        ? "本场已结算。"
        : s.bid && s.bid.round !== round
          ? "此前的出价仍在等待落槌。"
          : s.bid && s.bid.item !== lot.id
            ? "本场已选择另一件拍品。"
            : !Number.isInteger(units) || units < min
              ? "出价上限过低或格式有误。"
              : units > s.units
                ? "钱包余额不足。"
                : "";
  function bid() {
    if (
      !issue &&
      window.confirm(
        `为「${lot.name}」出价，上限 ${amount(units)}？\n每场限拍一件。将冻结该额度至本场结束。可以提高上限，不能撤回。成交后只扣落槌价。`,
      )
    ) {
      if (
        send(
          { type: "bid", round, item: lot.id, amount: units },
          "已提交竞拍上限。",
        )
      )
        limit("");
    }
  }
  const available = [...s.owned].filter((k) => k !== s.display),
    id = available.includes(choice) ? choice : available[0],
    item = id ? printOf(id) : null;
  const ask = floor ? parseCoins(floor) : item ? opening(item) : 0;
  function list() {
    if (
      item &&
      window.confirm(
        `以 ${amount(ask)} 为保留价委托「${item.name}」？\n成交后扣除 5% 佣金，向上取整到 0.0001 BTC。流拍自动退回。委托无法撤销。`,
      )
    ) {
      if (
        send(
          { type: "list", round, item: item.id, amount: ask },
          "已委托，落槌后自动结算。",
        )
      )
        reserve("");
    }
  }
  const remaining = Math.max(0, Math.ceil((hammer(round) - now) / 1000));
  const countdown = [
    Math.floor(remaining / 3600),
    Math.floor(remaining / 60) % 60,
    remaining % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const selling = s.list && auctionState(s.list.round, now, s.list, true);
  return (
    <div className="auctionHall">
      <div className="townBetween venueTitle">
        <h3>
          <Gavel />
          地下拍卖行
        </h3>
        <WalletStrip s={s} select={select} />
      </div>
      <div className="auctionGrid">
        <section className="hubPanel auctionLot">
          <div className="hubSwitch auctionTypes" aria-label="选择拍品">
            {["珍藏窗景", "独家手稿"].map((name, i) => (
              <button
                key={name}
                aria-pressed={rights === !!i}
                onClick={() => {
                  selectRights(!!i);
                  limit("");
                }}
              >
                {name}
              </button>
            ))}
          </div>
          {"manuscript" in lot ? (
            <div className="auctionRights">
              <PressCover manuscript={lot.manuscript} />
              <div>
                <b>
                  {lot.manuscript.author.name} · {lot.manuscript.category} ·{" "}
                  {lot.manuscript.length} 万字
                </b>
                <p>{lot.manuscript.intro}</p>
                <small>
                  竞得后在「出版社 → 制作室」发行，免预付及版税。制作费另计。
                </small>
              </div>
            </div>
          ) : (
            <WindowPrint item={lot} />
          )}
          <div className="townBetween">
            <h3>
              {lot.name}{" "}
              <em>
                {lot.series}
                {rights ? "" : " · 珍藏"}
              </em>
            </h3>
            <small>{townTime(hammer(round), "full")} 落槌</small>
          </div>
          <div className="auctionQuote">
            <div>
              <small>{state.winner ? "当前价" : "起拍价"}</small>
              <strong>{amount(state.price)}</strong>
            </div>
            <div>
              <small>距离落槌</small>
              <strong>{countdown}</strong>
            </div>
          </div>
          <div className="townBetween">
            <span>
              领先者　<b>{state.winner ?? "暂无"}</b>
            </span>
            <small>{state.participants.length} 位竞拍者</small>
          </div>
          <div className="bidPeople">
            {state.participants.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
        </section>
        <div>
          <section className="hubPanel bidPanel">
            <h3>参与竞拍</h3>
            <p>
              {s.bid && s.bid.item === lot.id
                ? `我的上限 ${amount(s.bid.amount)} · 已冻结`
                : `最低出价 ${amount(min)}`}
            </p>
            <label className="marginField">
              上限
              <input
                aria-label="竞拍上限"
                inputMode="decimal"
                placeholder={coinText(min)}
                value={cap}
                onChange={(e) => limit(e.target.value)}
              />
              BTC
            </label>
            <button
              className="primary bidSubmit"
              disabled={!!issue}
              onClick={bid}
            >
              {s.bid?.item === lot.id ? "提高上限" : "确认竞拍"}
            </button>
            <p>
              {issue ||
                "系统按需代为加价，步长 0.0001 BTC。同价先出者优先。落槌后自动解冻差额。"}
            </p>
          </section>
          <section className="hubPanel consignPanel">
            <h3>委托拍卖</h3>
            {s.list && selling ? (
              <>
                <p>
                  {selling.item.name} · 保留价 {amount(s.list.amount)}
                </p>
                <p>
                  {selling.winner
                    ? `${selling.winner} 领先 · ${amount(selling.price)}`
                    : "等待竞拍者"}
                  <br />
                  {townTime(hammer(s.list.round), "full")} 结束
                </p>
              </>
            ) : s.sales.has(round) ? (
              <p>本场委托已结算。</p>
            ) : item ? (
              <>
                <select
                  aria-label="委托藏品"
                  value={id}
                  onChange={(e) => {
                    choose(e.target.value);
                    reserve("");
                  }}
                >
                  {available.map((k) => (
                    <option key={k} value={k}>
                      {printOf(k).name}
                    </option>
                  ))}
                </select>
                <label className="marginField">
                  保留价
                  <input
                    aria-label="委托保留价"
                    inputMode="decimal"
                    value={floor}
                    placeholder={coinText(opening(item))}
                    onChange={(e) => reserve(e.target.value)}
                  />
                  BTC
                </label>
                <button
                  className="primary listSubmit"
                  disabled={!Number.isInteger(ask) || ask < 1 || ask > 1000000}
                  onClick={list}
                >
                  确认委托
                </button>
                <p>每场限一件。成交收取 5% 佣金，流拍原物退回。</p>
              </>
            ) : (
              <>
                <p>暂时没有可委托的藏品。在书房展示中的窗景需先取下。</p>
                <button onClick={() => select("夜市")}>
                  查看我的窗景 <ChevronRight />
                </button>
              </>
            )}
          </section>
        </div>
      </div>
      <p className="auctionNote">
        每 6
        小时开一场。每场可竞拍一件，可另委托一幅窗景。出价和委托确认后不可撤回，关闭软件后仍会结算。可在现货钱包查看流水。
      </p>
    </div>
  );
}
