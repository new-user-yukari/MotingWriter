import { useState } from "react";
import {
  Armchair,
  Building2,
  Store,
  BookOpenText,
  Printer,
  Megaphone,
  UsersRound,
  UserPlus,
  History,
  Check,
  RotateCcw,
} from "lucide-react";
import { townTime } from "../market/market";
import { genres } from "./readerMarket";
import { dayMs } from "../market/worldV2";
import {
  applicants,
  employee,
  offices,
  departments,
  duties,
  charges,
  quoteTeam,
  totalBill,
  recruitmentDay,
  currentPlan,
  officeTotals,
  sameTeam,
  effect,
  type Office,
  type TeamPlan,
  type TeamRequest,
  type Shift,
  type Crew,
} from "./pressOffice";
import "./pressOffice.css";

const placeIcons = [Armchair, Store, Building2],
  unitIcons = [BookOpenText, Printer, Megaphone];
const modes = [
  ["部门与员工", UsersRound],
  ["今日招聘", UserPlus],
  ["开支记录", History],
] as const;
const reasons = {
  plan: "调整方案",
  renew: "自动续费",
  short: "余额不足 · 暂停",
  debt: "合约欠款 · 暂停",
  end: "本期结束 · 暂停",
};
const date = (at: number) => townTime(at, "full");
const displayBonus = (d: number, n: number) =>
  ["质量 +" + n, `首印费 −${2 * n}%`, `需求 +${2 * n}%`][d];
export function teamSummary(c: Crew) {
  return [`质量 +${c.quality}`, `首印费 −${c.discount}%`, `需求 +${c.reach}%`]
    .filter((_, i) => [c.quality, c.discount, c.reach][i])
    .join(" · ");
}
export function OfficeRecord({ office }: { office?: Office }) {
  const paid = officeTotals(office);
  const [limit, more] = useState(10);
  return (
    <div className="officeRecords">
      <div className="pressLine">
        <h3>经营开支</h3>
        <b>累计 {totalBill(paid)} 墨水</b>
      </div>
      <p>
        工资 {paid.wages} 墨水 · 租金 {paid.rent} 墨水
      </p>
      {office?.log
        .slice(-limit)
        .reverse()
        .map((entry, i) => (
          <div className="officeRecord" key={i}>
            <div>
              <b>{reasons[entry.kind]}</b>
              <small>{date(entry.at)}</small>
            </div>
            <div>
              {offices[entry.room].name} · {entry.staff.length} 人
              <small>
                工资 {entry.wages} · 租金 {entry.rent}
              </small>
            </div>
            <b>{totalBill(entry) ? `−${totalBill(entry)}` : "0"}</b>
          </div>
        ))}
      {!office && (
        <p className="pressNote">
          确认团队方案后，这里会保留每次调配和到期结算的记录。
        </p>
      )}
      {office && office.log.length > limit && (
        <button onClick={() => more(limit + 10)}>查看更多</button>
      )}
    </div>
  );
}
function Portrait({ id }: { id: number }) {
  const person = employee(id);
  return (
    <span className={`officeAvatar tone${person.specialty}`} aria-hidden="true">
      {person.name[0]}
    </span>
  );
}
function TeamStatus({ last, now }: { last?: Shift; now: number }) {
  if (!last || (last.kind === "plan" && !last.until))
    return <>单人经营 · 无固定开支</>;
  if (last.at > now) return <>本机时间早于最近记录，团队暂不生效</>;
  if (!last.until) return <>{reasons[last.kind]} · 保留人员配置</>;
  return (
    <>
      {offices[last.room].name} · 在岗 {last.staff.length} 人 ·{" "}
      {date(last.until)}{" "}
      {last.repeat ? `续费 · 剩 ${last.repeat} 次` : "到期暂停"}
    </>
  );
}
export function PressOffice({
  office,
  now,
  ink,
  debt,
  send,
}: {
  office?: Office;
  now: number;
  ink: number;
  debt: boolean;
  send: (r: TeamRequest) => boolean;
}) {
  const last = office?.log.at(-1),
    saved = currentPlan(office),
    day = recruitmentDay(now);
  const [plan, change] = useState<TeamPlan>(saved),
    [mode, view] = useState(saved.staff.length ? 0 : 1),
    [genre, preview] = useState(0);
  const count = (d: number) => plan.staff.filter((a) => a.dept === d).length;
  const { room, staff, repeat } = plan,
    daily = charges(plan),
    full = staff.length >= offices[room].seats;
  const unchanged = sameTeam(plan, saved),
    restarting = !!last && !last.until && totalBill(daily) > 0;
  const waiting = unchanged && !restarting;
  let quote: Shift | undefined,
    issue = "";
  if (!waiting) {
    try {
      quote = quoteTeam(last, plan, now);
      if (totalBill(quote) > ink) issue = `还差 ${totalBill(quote) - ink} 墨水`;
      if (debt && (totalBill(quote) || repeat))
        issue = "请先还清合约欠款。仍可关闭续费。";
    } catch (err) {
      issue = (err as Error).message;
    }
  }
  const payment = quote ? totalBill(quote) : 0;
  function adjust(patch: Partial<TeamPlan>) {
    const next = { ...plan, ...patch };
    if (!next.room && !next.staff.length) next.repeat = 0;
    change(next);
  }
  function submit() {
    if (!quote || issue) return;
    const message = [
      `确认采用${offices[room].name} · ${staff.length} 名员工？`,
      `现在支付 ${payment} 墨水（工资 ${quote.wages}，租金 ${quote.rent}），剩余 ${ink - payment} 墨水。`,
      quote.until
        ? `本期至 ${date(quote.until)}。${repeat ? `之后每 24 小时续费 ${totalBill(daily)} 墨水，最多再扣 ${repeat} 次，共 ${repeat * totalBill(daily)} 墨水。离线期间照常结算。` : "到期自动暂停。"}`
        : "恢复单人经营，不再续费。",
      "本期已支付的费用不退，人员变动仅影响之后确认发行的书。",
    ];
    if (window.confirm(message.join("\n")))
      send({ type: "team", day, ...plan });
  }
  return (
    <div className="officeArea">
      <div className="officeState">
        <b>
          <UsersRound />
          当前团队
        </b>
        <span>
          <TeamStatus last={last} now={now} />
        </span>
        {!unchanged && <em>方案未保存</em>}
      </div>
      <div className="officeDesk">
        <section className="hubPanel officePlan">
          <div className="pressLine">
            <h3>办公场所</h3>
            <small>
              工位 {staff.length} / {offices[room].seats}
            </small>
          </div>
          <div className="officePlaces">
            {offices.map((o, i) => {
              const Icon = placeIcons[i];
              const disabled = staff.length > o.seats;
              return (
                <button
                  key={i}
                  data-office={i}
                  aria-pressed={room === i}
                  disabled={disabled}
                  title={disabled ? "请先减少在岗人数" : o.name}
                  onClick={() => adjust({ room: i })}
                >
                  <Icon />
                  <div>
                    <b>{o.name}</b>
                    <small>
                      {o.seats} 个工位 ·{" "}
                      {o.rent ? `租金 ${o.rent} 墨水 / 天` : "免租金"}
                    </small>
                  </div>
                  {room === i && <Check />}
                </button>
              );
            })}
          </div>
          <div className="officeBudget">
            <div className="pressLine">
              <b>每日开支</b>
              <strong>{totalBill(daily)} 墨水</strong>
            </div>
            <small>
              工资 {daily.wages} · 租金 {daily.rent}　每期 24 小时
            </small>
          </div>
          <label>
            到期安排
            <select
              aria-label="团队续费"
              value={repeat}
              disabled={!totalBill(daily)}
              onChange={(e) => adjust({ repeat: Number(e.target.value) })}
            >
              <option value={0}>到期暂停</option>
              {[...new Set([3, 7, saved.repeat])]
                .filter(Boolean)
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    再续 {n} 天 · 共 {totalBill(daily) * n} 墨水
                  </option>
                ))}
            </select>
          </label>
          <small>
            余额不足或有合约欠款时暂停。已付费用不退。调岗免费，期内增员收一期工资，搬迁只补租金差额。
          </small>
          <div className="officePay">
            <div className="pressLine">
              <b>本次支付</b>
              <b>{payment} 墨水</b>
            </div>
            <small className={issue ? "pressLoss" : ""}>
              {issue ||
                (waiting
                  ? "选择场所或员工后，可在这里确认费用。"
                  : `工资 ${quote?.wages} · 租金 ${quote?.rent} · 余额将为 ${ink - payment}`)}
            </small>
            <div>
              <button
                className="primary officeSubmit"
                disabled={!!issue || !quote}
                onClick={submit}
              >
                {restarting ? "恢复团队" : "确认方案"}
              </button>
              <button
                aria-label="还原方案"
                title="还原方案"
                disabled={unchanged}
                onClick={() => change(saved)}
              >
                <RotateCcw />
              </button>
            </div>
          </div>
        </section>
        <section className="hubPanel officePeople">
          <div className="hubSwitch officeModes">
            {modes.map(([label, Icon], i) => (
              <button
                key={label}
                data-office-tab={i}
                aria-pressed={mode === i}
                onClick={() => view(i)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
          {mode === 2 ? (
            <OfficeRecord office={office} />
          ) : mode === 1 ? (
            <>
              <div className="pressLine">
                <h3>今日应聘</h3>
                <small>{townTime((day + 1) * dayMs)} 换一批</small>
              </div>
              <p className="officeTip">
                {full
                  ? "工位已满。可更换办公场所，或先在部门页调整人员。"
                  : "先加入方案，再到部门页调岗。确认方案后才会扣款。"}
              </p>
              <div className="officeCandidates">
                {applicants(day).map((person) => {
                  const selected = staff.some((a) => a.id === person.id),
                    already = saved.staff.some((a) => a.id === person.id);
                  const dept =
                    count(person.specialty) < 2
                      ? person.specialty
                      : departments.findIndex((_, i) => count(i) < 2);
                  return (
                    <div className="officeCandidate" key={person.id}>
                      <div className="officeName">
                        <Portrait id={person.id} />
                        <div>
                          <b>{person.name}</b>
                          <small>
                            {["助理", "资深", "首席"][person.level]} · 擅长
                            {genres[person.genre]}
                          </small>
                        </div>
                      </div>
                      <div className="officeSkills">
                        {person.points.map((v, i) => (
                          <span
                            key={i}
                            className={
                              i === person.specialty ? "mainSkill" : ""
                            }
                          >
                            {departments[i].slice(0, 2)} {v}
                          </span>
                        ))}
                      </div>
                      <div className="pressLine">
                        <span>{person.wage} 墨水 / 天</span>
                        <button
                          data-candidate={person.id}
                          disabled={!selected && full}
                          aria-pressed={selected}
                          onClick={() =>
                            adjust({
                              staff: selected
                                ? staff.filter((a) => a.id !== person.id)
                                : [...staff, { id: person.id, dept }],
                            })
                          }
                        >
                          {selected
                            ? already
                              ? "移出方案"
                              : "撤回"
                            : "加入方案"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <small>
                每个部门最多 2 人。遇到擅长的题材，岗位能力额外加 2 点。
              </small>
            </>
          ) : (
            <>
              <div className="pressLine officePreview">
                <b>题材效果预览</b>
                <select
                  aria-label="部门预览题材"
                  value={genre}
                  onChange={(e) => preview(Number(e.target.value))}
                >
                  {genres.map((g, i) => (
                    <option key={g} value={i}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              {departments.map((dept, i) => {
                const Icon = unitIcons[i],
                  crew = effect(staff, genre, 0),
                  bonus = [crew.quality, crew.discount / 2, crew.reach / 2][i];
                return (
                  <div className="officeUnit" key={dept}>
                    <div className="pressLine">
                      <b>
                        <Icon />
                        {dept}　{count(i)} / 2
                      </b>
                      <small>
                        {bonus ? displayBonus(i, bonus) : duties[i]}
                      </small>
                    </div>
                    {staff
                      .filter((a) => a.dept === i)
                      .map((a) => {
                        const person = employee(a.id);
                        return (
                          <div key={a.id} className="officeMember">
                            <Portrait id={a.id} />
                            <div>
                              <b>
                                {person.name} · {person.wage} 墨水 / 天
                              </b>
                              <small>
                                擅长{genres[person.genre]}
                                {person.genre === genre ? " · 能力 +2" : ""}
                              </small>
                            </div>
                            <select
                              aria-label={`调岗 ${person.name}`}
                              data-transfer={person.id}
                              value={i}
                              onChange={(e) => {
                                const selected = e.target.value;
                                const swap = staff.find(
                                  (b) => selected === "swap-" + b.id,
                                );
                                const target = swap?.dept ?? Number(selected);
                                adjust({
                                  staff: staff.map((b) =>
                                    b === a
                                      ? { ...b, dept: target }
                                      : b === swap
                                        ? { ...b, dept: i }
                                        : b,
                                  ),
                                });
                              }}
                            >
                              {departments.map((name, k) => (
                                <option
                                  key={name}
                                  disabled={i !== k && count(k) >= 2}
                                  value={k}
                                >
                                  {name} · {person.points[k]}
                                </option>
                              ))}
                              {staff
                                .filter(
                                  (b) => b.dept !== i && count(b.dept) === 2,
                                )
                                .map((b) => (
                                  <option
                                    key={"swap-" + b.id}
                                    value={"swap-" + b.id}
                                  >
                                    {departments[b.dept]} · 与
                                    {employee(b.id).name}换岗
                                  </option>
                                ))}
                            </select>
                            <button
                              data-dismiss={person.id}
                              onClick={() =>
                                adjust({
                                  staff: staff.filter((x) => x.id !== a.id),
                                })
                              }
                            >
                              移出
                            </button>
                          </div>
                        );
                      })}
                    {!count(i) && (
                      <button className="officeVacancy" onClick={() => view(1)}>
                        暂无员工，去招聘
                      </button>
                    )}
                  </div>
                );
              })}
              <small>
                编辑能力每点提高 1 点稿件质量，上限
                100。印务和发行能力每点分别降低 2% 首印费、提高 2%
                纸书和电子版需求。效果按确认发行时的团队保留。
              </small>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
