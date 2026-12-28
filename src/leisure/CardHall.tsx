import { useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  X,
  ChartNoAxesCombined,
} from "lucide-react";
import { balance, type Author } from "../author/author";
import { revision, type TownAction } from "../market/town";
import {
  tables,
  plays,
  allowed,
  points,
  rankNames,
  suits,
  playRound,
  extra2,
  emptyCards,
  cut,
  shoeSize,
  type CardRoom,
  type CardRequest,
  type Frame,
  type Play,
  type Record21,
} from "./blackjack";
import "./cardHall.css";
const fmt = (n: number) => n.toLocaleString("zh-CN");
const money = (n: number) => (n > 0 ? "+" : "") + fmt(n / 2);
const clock = (n: number) =>
  new Date(n).toLocaleString("zh-CN", { hour12: false });
function Face({ id, index }: { id: number; index: number }) {
  if (id < 0)
    return (
      <span className="bjCard bjBack" aria-label="庄家暗牌">
        ✦
      </span>
    );
  const suit = suits[Math.floor((id % 52) / 13)],
    rank = rankNames[id % 13];
  return (
    <span
      className="bjCard"
      data-red={suit === "♥" || suit === "♦"}
      style={{ animationDelay: `${index * 55}ms` }}
      aria-label={suit + rank}
    >
      <b>
        {rank}
        <small>{suit}</small>
      </b>
      <i>{suit}</i>
      <b>
        {rank}
        <small>{suit}</small>
      </b>
    </span>
  );
}
function Cards({ cards }: { cards: number[] }) {
  return (
    <div className="bjCards">
      {cards.map((id, i) => (
        <Face id={id} index={i} key={id} />
      ))}
    </div>
  );
}
function value(cards: number[]) {
  const p = points(cards);
  return (p.soft && p.value !== 21 ? "软 " : "") + p.value;
}
function Felt({ frame: f, table }: { frame?: Frame; table: number }) {
  const over = f?.phase === "end";
  const dealer = f ? (over ? f.dealer : [f.dealer[0], -1]) : [];
  const net = f ? f.paid2 - f.stake2 : 0;
  return (
    <div className="bjFelt" data-table={table} data-revealed={!!over}>
      <svg className="bjHarbor" viewBox="0 0 180 118" aria-hidden="true">
        <circle cx="78" cy="35" r="19" fill="currentColor" opacity=".86" />
        <path
          d="M13 65 34 41 46 47 59 38 79 58 101 43 115 55 144 33 172 64"
          stroke="currentColor"
          fill="none"
          opacity=".64"
        />
        <path
          d="M20 69h83m27 0h33M41 78h44m-17 7h13m-5 6h17m20-2h19m-29 7h17m-15 5h9"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M83 79h57l-8 6H91ZM111 42v33H94Zm4 6 14 27h-14Z"
          fill="currentColor"
        />
        <path
          d="M26 23h8m-4-4v8m77-6h6m-3-3v6m18 4h4m-2-2v4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <div className="bjDeck" aria-hidden="true">
        <span>✦</span>
      </div>
      <div className="bjDealer">
        {f ? (
          <>
            <span>
              庄家　{value(dealer.filter((c) => c >= 0))}
              {over ? (f.dealerNatural ? " · 天生 21 点" : "") : " + ?"}
            </span>
            <Cards cards={dealer} />
          </>
        ) : (
          <div className="bjIdle">
            <div>✦　墨 汀 小 镇　✦</div>
            <strong>夜航牌馆</strong>
            <span>BLACKJACK　·　21</span>
          </div>
        )}
      </div>
      <div className="bjRibbon" aria-live="polite">
        {!f ? (
          "天生 21 点赔 3 比 2　 · 　庄家 17 点停牌"
        ) : over ? (
          <>
            <b className="bjPay" data-net={Math.sign(net)}>
              <i className="bjCoin" aria-hidden="true" />
              本局 {net === 0 ? "持平" : money(net) + " 墨水"}
            </b>
            <span>
              共押 {fmt(f.stake2 / 2)} · 返还 {fmt(f.paid2 / 2)}
            </span>
          </>
        ) : f.phase === "insurance" ? (
          "庄家明牌为 A，请决定是否买保险"
        ) : (
          `轮到你${f.hands.length > 1 ? ` · 第 ${f.turn + 1} 手` : ""}　已押 ${fmt(f.stake2 / 2)} 墨水`
        )}
      </div>
      {!f ? (
        <div className="bjFan" aria-hidden="true">
          <Face id={12} index={0} />
          <Face id={13} index={1} />
        </div>
      ) : (
        <div className="bjHands" data-many={f.hands.length > 2}>
          {f.hands.map((h, i) => (
            <div
              className="bjHand"
              key={i}
              data-playing={!over && f.turn === i}
            >
              <Cards cards={h.cards} />
              <span>
                {f.hands.length > 1 ? `第 ${i + 1} 手 · ` : "你 · "}
                <b>{value(h.cards)} 点</b>
                {h.doubled ? " · 加倍" : ""}　底注 {fmt(h.bet)}
              </span>
              {over && (
                <strong>
                  {h.outcome}　{money(h.net2!)}
                </strong>
              )}
            </div>
          ))}
        </div>
      )}
      {!!f?.insurance2 && (
        <small className="bjInsurance">
          保险 {fmt(f.insurance2 / 2)}
          {over
            ? ` · 净${money(f.dealerNatural ? 2 * f.insurance2 : -f.insurance2)}`
            : ""}
        </small>
      )}
    </div>
  );
}
function HistoryPanel({ room }: { room: CardRoom }) {
  const [item, select] = useState<Record21>(),
    [step, seek] = useState(0);
  if (item) {
    const r = item.round,
      last = r.moves.length;
    return (
      <div className="bjReplay">
        <div className="bjFlex">
          <button onClick={() => select(undefined)}>
            <ChevronLeft />
            返回记录
          </button>
          <small>
            {clock(r.at)} · {tables[r.table].name}
          </small>
        </div>
        <Felt
          key={`${r.at}:${step}`}
          frame={playRound(r, step)}
          table={r.table}
        />
        <div className="bjFlex">
          <button disabled={!step} onClick={() => seek(step - 1)}>
            上一步
          </button>
          <b>
            {step ? plays[r.moves[step - 1]] : "起手发牌"} · {step + 1} /{" "}
            {last + 1}
          </b>
          <button disabled={step === last} onClick={() => seek(step + 1)}>
            下一步
          </button>
        </div>
      </div>
    );
  }
  const s = room.stats;
  const values = room.recent.map((x) => x.balance2).reverse(),
    lo = Math.min(...values),
    hi = Math.max(...values);
  return (
    <>
      <div className="bjStats">
        {[
          ["总场次", fmt(s.rounds)],
          [
            "胜率",
            s.rounds ? `${((s.wins / s.rounds) * 100).toFixed(1)}%` : "—",
          ],
          ["累计净盈亏", money(s.profit2)],
          ["胜 / 平 / 负", `${s.wins} / ${s.ties} / ${s.losses}`],
          ["最大单局盈利", money(s.best2)],
          ["最大单局亏损", money(s.worst2)],
          ["最长连胜 / 连败", `${s.winRun} / ${s.lossRun}`],
          ["天生 21 点 / 爆牌", `${s.naturals} / ${s.busts}`],
          ["分牌次数 · 净额", `${s.splits} · ${money(s.splitNet2)}`],
          ["加倍次数 · 净额", `${s.doubles} · ${money(s.doubleNet2)}`],
          ["保险次数 · 净额", `${s.insurance} · ${money(s.insuranceNet2)}`],
          ["投降次数", String(s.surrenders)],
        ].map(([title, text]) => (
          <div key={title}>
            <small>{title}</small>
            <b>{text}</b>
          </div>
        ))}
      </div>
      <small>
        按整局净额统计胜负，平局中断连胜或连败。分牌和加倍可重叠，保险另计。
      </small>
      {values.length > 1 && (
        <div className="bjChart">
          <div className="bjFlex">
            <b>局后余额 · 不含当局成就奖励</b>
            <small>
              最近 {values.length} 局 · {fmt(lo / 2)} 至 {fmt(hi / 2)}
            </small>
          </div>
          <svg
            viewBox="0 0 600 96"
            preserveAspectRatio="none"
            aria-label="历史余额曲线"
          >
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              points={values
                .map(
                  (n, i) =>
                    `${(i * 594) / (values.length - 1) + 3},${hi === lo ? 48 : 90 - (84 * (n - lo)) / (hi - lo)}`,
                )
                .join(" ")}
            />
          </svg>
        </div>
      )}
      <h3>最近牌局 · 选一局回放</h3>
      {!room.recent.length && <p>暂无已结算牌局。</p>}
      {room.recent.map((entry, i) => (
        <button
          key={i}
          className="bjRecord"
          onClick={() => {
            seek(0);
            select(entry);
          }}
        >
          <small>{clock(entry.round.at)}</small>
          <span>
            {tables[entry.round.table].name} · 底注 {fmt(entry.round.bet)}
          </span>
          <b>{money(entry.net2)}</b>
          <ChevronRight />
        </button>
      ))}
    </>
  );
}
export function CardHall({
  data,
  send,
}: {
  data: Author;
  send: (a: TownAction, message: string) => boolean;
}) {
  const ink = balance(data).ink,
    room = data.town?.cards ?? emptyCards(),
    session = room.session;
  const [chosen, choose] = useState(session?.table ?? 0),
    [budget, setBudget] = useState(
      String(session?.budget ?? Math.min(100, ink)),
    ),
    [wager, bet] = useState(
      String(room.active?.bet ?? (session && room.recent[0]?.round.bet) ?? 1),
    );
  const [panel, open] = useState<"rules" | "history">();
  const table = session?.table ?? chosen,
    spec = tables[table];
  const r = room.active ?? (session ? room.recent[0]?.round : undefined);
  const f = r ? playRound(r) : undefined;
  const moneyIn = session?.budget ?? Number(budget),
    n = Number(wager),
    debt = data.town?.contracts?.debt ?? 0;
  const available2 = Math.min(
    ink * 2 + room.half,
    session?.remaining2 ?? moneyIn * 2,
  );
  const reason = debt
    ? "请先结清合约欠款。"
    : !session &&
        (!Number.isSafeInteger(moneyIn) || moneyIn > ink || moneyIn < spec.min)
      ? "请填写不超过余额且满足本桌最低下注的带入额度。"
      : !Number.isSafeInteger(n) ||
          n < spec.min ||
          n > spec.max ||
          !Number.isSafeInteger(n * 32)
        ? "请输入本桌限额内的整数底注。"
        : n * 2 > available2
          ? "剩余额度或可用墨水不足。"
          : "";
  function dispatch(request: CardRequest) {
    return send(
      { kind: "town", op: "cards", revision: revision(data.town), request },
      "",
    );
  }
  function sit(i: number) {
    choose(i);
    bet(String(tables[i].min));
    setBudget(String(Math.min(ink, tables[i].max, tables[i].min * 100)));
  }
  const allowedNow = f ? allowed(f) : [];
  const ended = !!f && f.phase === "end";
  return (
    <section className="cardHall">
      <div className="bjFlex bjTitle">
        <div>
          <h2>夜航牌馆</h2>
          <small>
            六副牌 ·{" "}
            {room.shoe.length < cut && !room.active
              ? "下局洗牌"
              : `牌靴余 ${room.shoe.length} / ${shoeSize} 张`}
            {room.half ? " · 另存半滴墨水" : ""}
          </small>
        </div>
        <div>
          <button className="bjRuleButton" onClick={() => open("rules")}>
            <BookOpen />
            规则
          </button>
          <button className="bjHistory" onClick={() => open("history")}>
            <ChartNoAxesCombined />
            战绩与回放
          </button>
        </div>
      </div>
      <div className="bjBoard" data-table={table}>
        <Felt key={r?.at ?? "idle"} frame={f} table={table} />
        <div className="bjControls">
          {session ? (
            <>
              <div className="bjFlex">
                <h3>{spec.name}</h3>
                <button
                  className="bjLeave"
                  disabled={!!room.active}
                  onClick={() => {
                    if (dispatch({ type: "leave" })) sit(table);
                  }}
                >
                  离桌
                </button>
              </div>
              <div className="bjMoney">
                <small>本桌剩余额度</small>
                <strong>{fmt(session.remaining2 / 2)}</strong>
                <small>
                  带入 {fmt(session.budget)} · 当前可用 {fmt(available2 / 2)}
                </small>
              </div>
            </>
          ) : (
            <>
              <label>
                选择牌桌
                <select
                  aria-label="选择牌桌"
                  value={table}
                  onChange={(e) => sit(+e.target.value)}
                >
                  {tables.map((t, i) => (
                    <option key={t.name} value={i}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                本次带入额度
                <input
                  aria-label="本次带入额度"
                  type="number"
                  min={spec.min}
                  max={ink}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </label>
              <small>按实际下注扣款，额度跟随输赢，离桌后可重新设置。</small>
            </>
          )}
          {!room.active ? (
            <>
              <label>
                本局下注
                <input
                  type="number"
                  aria-label="本局下注"
                  value={wager}
                  min={spec.min}
                  max={Math.min(spec.max, Math.floor(available2 / 2))}
                  onChange={(e) => bet(e.target.value)}
                />
              </label>
              <div className="bjChips">
                {[1, 5, 10, 25].map((k) => (
                  <button
                    key={k}
                    disabled={
                      k * spec.chip * 2 > available2 || k * spec.chip > spec.max
                    }
                    title={`设为 ${fmt(k * spec.chip)} 墨水`}
                    onClick={() => bet(String(k * spec.chip))}
                  >
                    {k * spec.chip >= 10000
                      ? (k * spec.chip) / 10000 + "万"
                      : fmt(k * spec.chip)}
                  </button>
                ))}
              </div>
              <small>
                底注 {fmt(spec.min)} 至{" "}
                {isFinite(spec.max) ? fmt(spec.max) : "可用余额"} 墨水
              </small>
              {reason && <small className="bjWarning">{reason}</small>}
              <button
                className="bjDeal"
                disabled={!!reason}
                onClick={() =>
                  dispatch({ type: "deal", table, bet: n, budget: moneyIn })
                }
              >
                {ended ? "再发一局" : "下注发牌"} · {fmt(n)} 墨水
              </button>
            </>
          ) : (
            f && (
              <>
                {f.phase === "insurance" ? (
                  <p>
                    保险费为 {fmt(f.hands[0].bet / 2)} 墨水。若庄家起手 21
                    点，保险净赔 2 倍。
                  </p>
                ) : (
                  <div className="bjFlex">
                    <b>第 {f.turn + 1} 手</b>
                    <span>已押 {fmt(f.stake2 / 2)}</span>
                  </div>
                )}
                <div className="bjMoves">
                  {(f.phase === "insurance"
                    ? (["decline", "insurance"] as Play[])
                    : ([
                        "hit",
                        "stand",
                        "double",
                        "split",
                        "surrender",
                      ] as Play[])
                  ).map((move) => {
                    const extra = extra2(f, move);
                    const disabled =
                      !allowedNow.includes(move) ||
                      extra > available2 ||
                      (extra > 0 && !!debt);
                    return (
                      <button
                        key={move}
                        data-move={move}
                        disabled={disabled}
                        onClick={() => dispatch({ type: move })}
                      >
                        {plays[move]}
                        {extra > 0 && allowedNow.includes(move) && (
                          <small>另押 {fmt(extra / 2)}</small>
                        )}
                      </button>
                    );
                  })}
                </div>
                <small>每步自动保存，离开小镇后可继续本局。</small>
              </>
            )
          )}
        </div>
      </div>
      <div className="bjSummary">
        <span>累计 {fmt(room.stats.rounds)} 局</span>
        <span>净盈亏 {money(room.stats.profit2)}</span>
        {room.recent.length > 0 && (
          <span>最近一局 {money(room.recent[0].net2)}</span>
        )}
      </div>
      {panel && (
        <dialog
          className="bjDialog"
          aria-label={panel === "rules" ? "牌馆规则" : "战绩与回放"}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => open(undefined)}
        >
          <div className="bjFlex">
            <h2>{panel === "rules" ? "牌馆规则" : "战绩与回放"}</h2>
            <button aria-label="关闭牌馆弹窗" onClick={() => open(undefined)}>
              <X />
            </button>
          </div>
          {panel === "history" ? (
            <HistoryPanel room={room} />
          ) : (
            <div className="bjRules">
              <p>
                目标是比庄家更接近 21 点，超过 21 点爆牌。A 算 1 或 11
                点，花牌算 10 点。庄家不足 17 点补牌，软 17 停牌。
              </p>
              <p>
                起手 A 配 10 点牌净赢底注的 1.5 倍，双方天生 21
                点打平。普通胜局净赢一倍，同点退注。庄家明牌为 A
                时先决定是否购买半注保险，再查底牌。明牌为 10 点时直接查牌。
              </p>
              <p>
                首次行动可以投降取回半注。两张牌可加倍，只补一张。同点数可分牌，最多四手。分
                A 各补一张，其余分牌可加倍、不可投降。分牌后 21
                点按普通胜局结算。
              </p>
              <p>
                六副牌共用一个牌靴，余牌少于 {cut}{" "}
                张时下局重洗。各桌仅底注限额和装饰不同。筹码按钮直接设置底注，分牌、加倍和保险另占额度。半滴留在牌馆，可抵保险费，凑整自动入账。
              </p>
              <p>
                仅用可用墨水，带入额度不会冻结余额。合约欠款期间不能开新局或增加下注。牌局与成就分别记账。保留最近{" "}
                {room.recent.length} 局记录，最多 50 局。
              </p>
            </div>
          )}
        </dialog>
      )}
    </section>
  );
}
