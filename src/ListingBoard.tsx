import { useState } from "react";
import { ChevronRight, Landmark } from "lucide-react";
import {
  board,
  companies,
  departure,
  exitNames,
  issue,
  label,
  listing,
  stage,
  tickMs,
  type Firm,
  type Listing,
} from "./listings";
import { priceText, townTime } from "./market";
import "./listings.css";
const time = (t: number) => townTime(t * tickMs, "full");
function notice(l: Listing) {
  const end = departure(l);
  return `${exitNames[end.cause]} · ${time(end.at)} 退市。仅可卖出或平仓，届时自动结算。`;
}
export function ListingNotice({ firm, tick }: { firm: Firm; tick: number }) {
  const f = issue(firm),
    s = stage(f, tick);
  if (s === "正常" && !f.serial) return null;
  return (
    <div className="listingNotice" data-warn={s === "ST" || s === "整理期"}>
      {s === "整理期"
        ? notice(f)
        : s === "ST"
          ? "ST 风险警示 · 低价、负债或亏损触发。经营改善后可解除，持续恶化可能退市。"
          : `${s === "新股" ? "新股 · " : ""}${time(f.since)} 上市　发行价 ${priceText(f.base * 100)}　上市编号 ${f.id}`}
    </div>
  );
}
export function ListingBoard({
  tick,
  pick,
}: {
  tick: number;
  pick: (f: Firm) => void;
}) {
  const [tab, view] = useState("在市企业");
  const current = board(tick);
  const clearing = current.filter((f) => stage(f, tick) === "整理期");
  const warning = current.filter((f) => stage(f, tick) === "ST");
  const past = current
    .flatMap((f) =>
      Array.from({ length: Math.min(f.serial, 5) }, (_, i) =>
        listing(f.seat, f.serial - i - 1),
      ),
    )
    .sort((a, b) => departure(b).at - departure(a).at);
  return (
    <details className="hubPanel listingBoard">
      <summary>
        <Landmark />
        上市与退市{" "}
        <small>
          在市 8 / 40　ST {warning.length}　整理期 {clearing.length}
        </small>
        <ChevronRight />
      </summary>
      <div className="hubSwitch assetModes">
        {["在市企业", "企业池", "退市记录"].map((s) => (
          <button key={s} aria-pressed={s === tab} onClick={() => view(s)}>
            {s}
          </button>
        ))}
      </div>
      {tab === "在市企业" ? (
        <div className="listingRows">
          {current.map((f) => {
            const state = stage(f, tick);
            return (
              <button key={f.id} onClick={() => pick(f)}>
                <strong>{label(f)}</strong>
                <span>{f.trade}</span>
                <em data-risk={state === "ST" || state === "整理期"}>
                  {state}
                </em>
                <small>
                  {state === "整理期"
                    ? time(departure(f).at) + " 退市"
                    : f.serial
                      ? time(f.since) + " 上市"
                      : "首批上市"}
                </small>
                <ChevronRight />
              </button>
            );
          })}
        </div>
      ) : tab === "企业池" ? (
        <>
          <div className="poolRows">
            {current.map((f) => (
              <div key={f.id}>
                <strong>{f.trade}</strong>
                {companies[f.seat].map((name, k) => {
                  const distance = (f.serial - k + 5) % 5;
                  const last = f.serial - distance;
                  const state =
                    distance === 0
                      ? "在市"
                      : last >= 0 &&
                          tick - departure(listing(f.seat, last)).at < 120 * 96
                        ? "重组中"
                        : "待上市";
                  return (
                    <span key={name} data-current={distance === 0}>
                      {name}
                      <small>{state}</small>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <p>
            每个行业保留一家在市企业。退市后先重组 120
            天，再等待新的上市机会。重新发行时使用独立上市编号，原有股票已清算。
          </p>
        </>
      ) : (
        <>
          {!past.length && <p>暂时没有企业退市。</p>}
          {past.map((f) => {
            const e = departure(f);
            return (
              <div className="pastListing" key={f.id}>
                <span>
                  {label(f)}
                  <small>{f.id}</small>
                </span>
                <span>{exitNames[e.cause]}</span>
                <span>每股 {priceText(e.price)}</span>
                <small>{time(e.at)}</small>
              </div>
            );
          })}
          <p>
            每个行业展示最近 5
            次退市。收购按末价溢价结算，强制退市按末价折价清算，破产时股权归零。转板或私有化按末价结算。
          </p>
        </>
      )}
    </details>
  );
}
