import { HelpTip } from "../tutorial/HelpTip";
import { useState, useEffect, useMemo } from "react";
import {
  ChevronRight,
  Droplet,
  BookOpenText,
  ScrollText,
  Printer,
  ChartNoAxesCombined,
  MailOpen,
  UsersRound,
  Building2,
  Stamp,
} from "lucide-react";
import { balance, type AuthorView } from "../author/author";
import { revision } from "../market/town";
import { coinText, walletState, type Purse } from "../bitcoin/wallet";
import { dayMs } from "../market/worldV2";
import { townTime } from "../market/market";
import {
  manuscript,
  dailyIds,
  postingDay,
  termsFor,
  type Manuscript,
} from "../storage/manuscripts";
import {
  pendingRights,
  validImprint,
  production,
  firstRun,
  printing,
  printRuns,
  editingFees,
  coverFees,
  campaigns,
  schedules,
  startingPlan,
  launch,
  dueAt,
  periods,
  sales,
  type Plan,
  type PressRequest,
  type Title,
} from "./press";
import { titleManuscript } from "./serials";
import { PressCover } from "./PressCover";
import "./press.css";
import { RightsDesk, rightsStatus } from "./RightsDesk";
import { rightsTotals } from "./pressRights";
import { crewAt, officeTotals, totalBill, type Office } from "./pressOffice";
import { PressOffice, teamSummary } from "./PressOfficeView";
import { MarketHint, ReaderReviews, ReadershipView } from "./ReadershipView";

const fmt = (v: number) =>
  v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const signed = (v: number) => (v > 0 ? "+" : "") + fmt(v);
const tabs = [
  ["来稿箱", MailOpen],
  ["制作室", Printer],
  ["发行与库存", BookOpenText],
  ["经营报表", ChartNoAxesCombined],
  ["读者市场", UsersRound],
  ["社务管理", Building2],
  ["版权中心", Stamp],
] as const;
type Tab = (typeof tabs)[number][0];
type Send = (r: PressRequest) => boolean;
type StageProps = { m: Manuscript; ink: number; send: Send; debt: boolean };
type BookProps = StageProps & {
  book: Title;
  now: number;
  right?: { units: number; cents: number };
};
function status(b: Title, now: number) {
  const e = b.edition;
  return !e
    ? "待制作"
    : e.through === periods
      ? "销售结束"
      : now < launch(e) && !e.through
        ? "待上市"
        : "在售";
}
function Funds({
  cost,
  ink,
  debt,
}: {
  cost: number;
  ink: number;
  debt: boolean;
}) {
  return (
    <span className={debt || cost > ink ? "pressLoss" : ""}>
      {debt
        ? "请先还清合约欠款"
        : cost > ink
          ? `还差 ${fmt(cost - ink)} 墨水`
          : `付款后剩余 ${fmt(ink - cost)} 墨水`}
    </span>
  );
}
function Intro({ m, brief = false }: { m: Manuscript; brief?: boolean }) {
  return (
    <div className="pressIntro">
      <PressCover manuscript={m} />
      <div>
        <h3>
          {m.title}
          <em>{m.category}</em>
        </h3>
        <small>
          {m.author.name} ·{" "}
          {m.id.startsWith("own-")
            ? m.intro
            : `${m.length} 万字 · ${["新人来稿", "常驻作者", "人气作者", "拍卖行独家"][m.tier]}`}
        </small>
        {!brief && <p>{m.intro}</p>}
      </div>
    </div>
  );
}
function Review({ m, ink, send, debt, now }: StageProps & { now: number }) {
  const [term, select] = useState(0);
  const options = termsFor(m),
    c = options[term],
    a = m.author;
  function sign() {
    if (
      window.confirm(
        `签下${a.name}的《${m.title}》？\n现在支付 ${c.advance} 墨水，上市后另付销售额的 ${c.royalty}% 作为版税。预付款不退，也不抵扣版税。`,
      )
    )
      send({ type: "sign", id: m.id, term });
  }
  return (
    <section className="hubPanel pressReview">
      <Intro m={m} />
      <MarketHint genre={m.genre} now={now} />
      <div className="pressLine">
        <b>作者档案</b>
        <small>
          {a.trait}型　·　擅长{m.specialty}
        </small>
      </div>
      <div className="pressTraits">
        {(
          [
            ["文笔", a.craft],
            ["创意", a.idea],
            ["知名度", a.fame],
            ["稳定性", a.steady],
          ] as const
        ).map(([k, n]) => (
          <div key={k}>
            <span>
              {k} <b>{n}</b>
            </span>
            <div>
              <i style={{ width: n + "%" }} />
            </div>
          </div>
        ))}
      </div>
      <p className="pressNote">
        <b>编辑初评</b>　{m.note}
      </p>
      <div className="pressLine">
        <b>签约条件</b>
        <small>预付稿费另计，不抵版税</small>
      </div>
      <div className="pressTerms">
        {options.map((c, i) => (
          <button
            key={c.label}
            aria-pressed={i === term}
            onClick={() => select(i)}
          >
            <b>{c.label}</b>
            <span>
              {c.advance} 墨水 · {c.royalty}% 版税
            </span>
          </button>
        ))}
      </div>
      <div className="pressLine pressAction">
        <Funds cost={c.advance} ink={ink} debt={debt} />
        <button
          className="primary pressSign"
          onClick={sign}
          disabled={c.advance > ink || debt}
        >
          <ScrollText />
          签约 · {c.advance} 墨水
        </button>
      </div>
    </section>
  );
}
function Choice({
  label,
  options,
  value,
  update,
  describe,
}: {
  label: string;
  options: number[];
  value: number;
  update: (v: number) => void;
  describe: (v: number, i: number) => string;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => update(Number(e.target.value))}
      >
        {options.map((n, i) => (
          <option key={n} value={n}>
            {describe(n, i)}
          </option>
        ))}
      </select>
    </label>
  );
}
const range = (lo: number, hi: number) =>
  Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
function Studio({
  book,
  m,
  ink,
  send,
  now,
  right,
  debt,
  office,
}: BookProps & { office?: Office }) {
  const [p, edit] = useState<Plan>(startingPlan);
  const crew = crewAt(office, now, m.genre),
    bill = production(m, p, crew),
    c = termsFor(m)[book.term];
  const field = (key: keyof Plan) => ({
    value: p[key],
    update: (v: number) =>
      edit({
        ...p,
        [key]: v,
        ...(key === "paper" ? { digital: Math.min(p.digital, v - 1) } : {}),
      }),
  });
  function publish() {
    if (
      window.confirm(
        `确定发行《${m.title}》？\n${p.delay ? p.delay + " 小时后" : "立即"}上市，首印 ${p.copies} 册。纸书 ${p.paper / 10}、电子版 ${p.digital / 10} 墨水。\n本次支付 ${bill.total} 墨水。提交后无法更改定价和排期，库存过剩可能亏损。`,
      )
    )
      send({ type: "publish", id: m.id, plan: p });
  }
  return (
    <section className="hubPanel pressStudio">
      <Intro m={m} brief />
      <p className="pressNote">
        {book.original
          ? `本社原创 · ${book.original.followers} 人追更 · 免预付及版税。送交后的连载更新不会改变本版。`
          : right
            ? `独家出版权已支付 ${coinText(right.units)} BTC，折合 ${fmt(right.cents / 100)} 墨水，免预付和版税。`
            : `已付 ${c.advance} 墨水稿费，销售额的 ${c.royalty}% 支付给作者。`}
      </p>
      {crew && (
        <div className="officeApplied">
          <b>本书团队</b>　{teamSummary(crew)}
          <small>
            首印节省 {production(m, p).print - bill.print}{" "}
            墨水，费用向上取整。团队效果在确认发行时锁定。
          </small>
        </div>
      )}
      <MarketHint genre={m.genre} now={now} studio delay={p.delay} />
      <div className="pressFields">
        <Choice
          label="编辑校对"
          {...field("editing")}
          options={[0, 1, 2]}
          describe={(v) =>
            ["基础校对", "深度编辑", "精修全稿"][v] +
            ` · ${editingFees[v]} 墨水`
          }
        />
        <Choice
          label="封面设计"
          {...field("cover")}
          options={[0, 1, 2]}
          describe={(v) =>
            ["简装", "插画", "典藏"][v] + ` · ${coverFees[v]} 墨水`
          }
        />
        <Choice
          label="首印数量"
          {...field("copies")}
          options={printRuns}
          describe={(n) => `${n} 册 · ${firstRun(m, n, crew)} 墨水`}
        />
        <Choice
          label="宣传预算"
          {...field("promo")}
          options={campaigns}
          describe={(v, i) =>
            ["自然上架", "书店陈列", "专题推广", "全城宣传"][i] + ` · ${v} 墨水`
          }
        />
        <Choice
          label="纸书定价"
          {...field("paper")}
          options={range(6, 24)}
          describe={(n) => `${(n / 10).toFixed(1)} 墨水 / 册`}
        />
        <Choice
          label="电子版定价"
          {...field("digital")}
          options={range(2, Math.min(12, p.paper - 1))}
          describe={(n) => `${(n / 10).toFixed(1)} 墨水 / 份`}
        />
        <Choice
          label="上市时间"
          {...field("delay")}
          options={schedules}
          describe={(n) =>
            n ? `${n} 小时后 · ${townTime(now + n * 3600000)}` : "立即上市"
          }
        />
        <div className="pressTotal">
          本次制作发行费<strong>{bill.total} 墨水</strong>
        </div>
      </div>
      <small>
        定价过高会影响销量。上市 15 分钟后出首报，之后在上市满 6、12、18
        小时等时点结算，共 7 天。
      </small>
      <div className="pressLine pressAction">
        <Funds cost={bill.total} ink={ink} debt={debt} />
        <button
          className="primary pressPublish"
          disabled={ink < bill.total || debt}
          onClick={publish}
        >
          <Printer />
          确认发行
        </button>
      </div>
    </section>
  );
}
function Numbers({ items }: { items: [string, string | number][] }) {
  return (
    <div className="pressNumbers">
      {items.map(([k, n]) => (
        <div key={k}>
          <small>{k}</small>
          <strong className={String(n).startsWith("-") ? "pressLoss" : ""}>
            {n}
          </strong>
        </div>
      ))}
    </div>
  );
}
function Circulation({
  book,
  m,
  now,
  ink,
  send,
  right,
  debt,
  openRights,
}: BookProps & { openRights: () => void }) {
  const [copies, amount] = useState(20),
    e = book.edition!,
    p = e.plan,
    c = termsFor(m)[book.term],
    s = sales(book),
    end = e.through === periods;
  const cost = printing(m, copies),
    rights = (right?.cents ?? 0) / 100,
    maximum = Math.max(1, ...s.history.map((h) => h.paper + h.digital));
  const allowed = printRuns.filter((n) => s.printed + n <= 5000),
    extra = rightsTotals(book.rights),
    profit = s.profit - rights + extra.net;
  function reprint() {
    if (
      window.confirm(
        `为《${m.title}》加印 ${copies} 册，支付 ${cost} 墨水？\n加印从下期开始供应。已错过的订单不会补发，销售期结束后库存不退。`,
      )
    )
      send({ type: "reprint", id: m.id, copies });
  }
  return (
    <section className="hubPanel pressSales">
      <div className="pressLine">
        <h3>
          {m.title}
          <em>{status(book, now)}</em>
        </h3>
        <small>{townTime(launch(e), "full")} 上市</small>
      </div>
      <p>
        {m.author.name} · {m.category}　纸书 {p.paper / 10} 墨水　电子版{" "}
        {p.digital / 10} 墨水　版税 {c.royalty}%
      </p>
      <Numbers
        items={[
          ["纸书售出", s.paper + " 册"],
          ["电子版", s.digital + " 份"],
          ["剩余库存", s.stock + " 册"],
          ["净利润", signed(profit)],
        ]}
      />
      <div className="pressLine">
        <b>
          分期销量　{e.through} / {periods}
        </b>
        <small>
          {end ? "销售期已结束" : `下次结算 ${townTime(dueAt(e), "full")}`}
        </small>
      </div>
      <div className="pressChart" aria-label="分期销量">
        {range(0, periods - 1).map((i) => {
          const h = s.history[i];
          return (
            <div
              key={i}
              title={
                h
                  ? `${townTime(h.at)}　纸书 ${h.paper} · 电子版 ${h.digital} · 缺货 ${h.missed}${h.market ? `\n热度 ${h.market.heat} · 同行分流 ${h.market.pressure}% · 口碑影响 ${signed(h.market.buzz - 100)}%` : ""}`
                  : townTime(dueAt(e, i)) + " 待结算"
              }
            >
              {h && (
                <>
                  <i style={{ height: (h.digital / maximum) * 100 + "%" }} />
                  <i style={{ height: (h.paper / maximum) * 100 + "%" }} />
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="pressLine">
        <small className="pressLegend">
          纸书 <span>电子版</span>
        </small>
        <small>
          累计印刷 {s.printed} 册 · 缺货错失 {s.missed} 册
        </small>
      </div>
      <ReaderReviews reviews={s.reviews} ended={end} />
      {!end && e.through > 0 && allowed.length > 0 ? (
        <div className="pressRestock">
          <Choice
            label="加印数量"
            options={allowed}
            value={copies}
            update={amount}
            describe={(n) => `${n} 册 · ${printing(m, n)} 墨水`}
          />
          <Funds cost={cost} ink={ink} debt={debt} />
          <button
            className="primary pressReprint"
            disabled={ink < cost || debt || !allowed.includes(copies)}
            onClick={reprint}
          >
            确认加印
          </button>
        </div>
      ) : (
        <p className="pressNote">
          {end
            ? "已完成最后一期结算，剩余库存不退。"
            : !e.through
              ? "首报后可按销量加印，库存不足时电子版照常销售。"
              : "已达到 5000 册印量上限。"}
        </p>
      )}
      <div className="pressLine pressAction">
        <span>
          到账 {fmt(s.income + extra.income)} · 总成本{" "}
          {fmt(s.costs + rights + extra.cost)}
        </span>
        <b className={profit < 0 ? "pressLoss" : ""}>
          净利润 {signed(profit)} 墨水
        </b>
      </div>
      <details>
        <summary>查看收支明细</summary>
        {book.rights && (
          <p>
            授权费 {extra.pressLicense} · 影视分成 {extra.pressScreen} · 奖金{" "}
            {extra.pressPrize} · 合拍投入 {-extra.pressInvest} · 报名费{" "}
            {-extra.pressEntry} 墨水
          </p>
        )}
        {e.crew && <p>发行时团队　{teamSummary(e.crew)}</p>}
        <p>
          销售额 {fmt(s.gross)} · 作者版税 {fmt(s.royalty)} ·
          扣版税后累计取整到账 {fmt(s.income)} 墨水
        </p>
        <p>
          预付 {s.advance} · 制作发行 {s.productionCost} · 加印 {s.reprint} ·
          出版权折合 {fmt(rights)} 墨水
        </p>
        <small>
          首报在上市 15 分钟后。从上市时间起每满 6 小时结算一次，共 7 天。
        </small>
      </details>
      {e.through > 0 && (
        <button className="ipGo" onClick={openRights}>
          <Stamp />
          版权中心 · {rightsStatus(book)}
          <ChevronRight />
        </button>
      )}
    </section>
  );
}
function Report({
  office,
  books,
  purse,
  now,
  pick,
}: {
  office?: Office;
  books: Title[];
  purse: Purse;
  now: number;
  pick: (b: Title) => void;
}) {
  const rows = books.map((b) => {
    const s = sales(b),
      extra = rightsTotals(b.rights),
      right = (purse.rights.get(b.id)?.cents ?? 0) / 100;
    return {
      b,
      s,
      m: titleManuscript(b),
      right,
      extra,
      cost: s.costs + right + extra.cost,
      net: s.profit - right + extra.net,
    };
  });
  const totals = rows.reduce(
    (a, { s, right, extra }) => ({
      income: a.income + s.income + extra.income,
      licensing: a.licensing + extra.pressLicense,
      screen: a.screen + extra.pressScreen,
      prizes: a.prizes + extra.pressPrize,
      expenses: a.expenses + extra.cost,
      advance: a.advance + s.advance,
      printing: a.printing + s.productionCost + s.reprint,
      rights: a.rights + right,
    }),
    {
      income: 0,
      advance: 0,
      printing: 0,
      rights: 0,
      licensing: 0,
      screen: 0,
      prizes: 0,
      expenses: 0,
    },
  );
  const paid = officeTotals(office),
    cost =
      totals.advance +
      totals.printing +
      totals.rights +
      totalBill(paid) +
      totals.expenses;
  return (
    <section className="hubPanel pressReport">
      <Numbers
        items={[
          ["已发行", books.filter((b) => b.edition).length + " 本"],
          ["累计到账", fmt(totals.income)],
          ["累计投入", fmt(cost)],
          ["净利润", signed(totals.income - cost)],
        ]}
      />
      <p>
        预付稿费 {fmt(totals.advance)}　·　制作与加印 {fmt(totals.printing)}
        　·　独家版权折合 {fmt(totals.rights)} 墨水
      </p>
      {rows.some((r) => r.b.rights) && (
        <p className="ipCosts">
          授权费 {totals.licensing}　·　影视分成 {totals.screen}　·　奖金{" "}
          {totals.prizes}　·　合拍与报名支出 {totals.expenses} 墨水
        </p>
      )}
      {office && (
        <p className="officeCosts">
          员工工资 {paid.wages}　·　办公租金 {paid.rent} 墨水　
          <small>已计入全社投入，单书利润不重复分摊。</small>
        </p>
      )}
      <div className="pressRow">
        <span>书名 / 状态</span>
        <span>售出</span>
        <span>投入</span>
        <span>到账</span>
        <span>净利润</span>
      </div>
      {rows.map(({ b, s, m, cost, net, extra }) => (
        <button key={b.id} className="pressRow" onClick={() => pick(b)}>
          <span>
            {m.title}
            <small>
              {status(b, now)} · {m.author.name}
            </small>
          </span>
          <span>{s.paper + s.digital}</span>
          <span>{fmt(cost)}</span>
          <span>{fmt(s.income + extra.income)}</span>
          <b className={net < 0 ? "pressLoss" : ""}>{signed(net)}</b>
        </button>
      ))}
      {!rows.length && <p>签下第一本书后，就可以在这里查看收支。</p>}
      <small>
        金额单位为墨水。投入包含待制作项目，独家版权按落槌时的 BTC
        价格折算。库存不计入利润。
      </small>
    </section>
  );
}
export function PressPage({
  initialTitle,
  view,
  show,
  navigate,
}: {
  initialTitle?: string;
  view: AuthorView;
  show: (v: AuthorView) => void;
  navigate: (key: "author" | "town") => void;
}) {
  const [now, setNow] = useState(() => Date.now()),
    [name, rename] = useState("墨汀出版社"),
    [tab, goto] = useState<Tab>(
      initialTitle
        ? view.data?.town?.press?.books.find((b) => b.id === initialTitle)
            ?.edition
          ? "发行与库存"
          : "制作室"
        : "来稿箱",
    ),
    [selected, pick] = useState(initialTitle ?? "");
  const town = view.data?.town,
    p = town?.press;
  const purse = useMemo(() => walletState(town?.wallet), [town?.wallet]);
  const waiting = pendingRights(p, purse);
  useEffect(() => {
    const refresh = () => setNow(Date.now()),
      timer = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  if (!view.data)
    return <div className="hubWarning">{view.error || "正在读取出版社…"}</div>;
  const ink = balance(view.data).ink,
    debt = !!town?.contracts?.debt,
    day = postingDay(now);
  const books = [...waiting, ...(p?.books ?? []).slice().reverse()];
  const titles = new Map(books.map((b) => [b.id, b]));
  const inbox = dailyIds(day).filter((id) => !titles.has(id));
  const queue = books.filter((b) => !b.edition),
    issued = books.filter((b) => b.edition);
  const list =
    tab === "来稿箱"
      ? inbox
      : (tab === "制作室" ? queue : issued).map((b) => b.id);
  const id = list.includes(selected) ? selected : list[0],
    b = titles.get(id),
    m = b ? titleManuscript(b) : id ? manuscript(id) : undefined;
  function open(t: Tab, id = "") {
    goto(t);
    pick(id);
  }
  const send: Send = (request) => {
    const result = window.desk.author({
      kind: "town",
      revision: revision(town),
      op: "press",
      request,
    });
    show(result);
    setNow(Date.now());
    if (result.error) return false;
    if (request.type === "sign") open("制作室", request.id);
    if (request.type === "publish") open("发行与库存", request.id);
    if (request.type === "found" && waiting.length) open("制作室");
    return true;
  };
  const title =
    tab === "来稿箱"
      ? "今日投稿"
      : tab === "制作室"
        ? "待制作"
        : tab === "版权中心"
          ? "作品版权"
          : "发行目录";
  const info =
    m && b
      ? { m, book: b, ink, debt, now, send, right: purse.rights.get(b.id) }
      : null;
  return (
    <div className="pressPage">
      <div className="hubTitle">
        <h1>
          {p?.name ?? "出版社"}
          <HelpTip topic="press" />
        </h1>
        {p && <small>创办于 {townTime(p.created, "full").slice(0, 10)}</small>}
        <button className="townWallet" onClick={() => navigate("author")}>
          <Droplet />
          {fmt(ink)} 墨水
          <ChevronRight />
        </button>
      </div>
      {view.error && (
        <div className="hubWarning" role="alert">
          {view.error}
        </div>
      )}
      {!p ? (
        <section className="hubPanel pressFound">
          <div className="pressShelf">
            {inbox.map((id) => (
              <PressCover key={id} manuscript={manuscript(id)} />
            ))}
          </div>
          <h3>创办你的出版社</h3>
          <p>
            从每天的三份来稿中挑选故事，商定作者分成，再决定一本书如何上市。
            <br />
            每日来稿由本地生成。也可从「作品连载」手动送交自己的书。
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (validImprint(name.trim()))
                send({ type: "found", name: name.trim() });
            }}
          >
            <label>
              出版社名称
              <input
                aria-label="出版社名称"
                maxLength={20}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <button
              className="primary pressFoundButton"
              disabled={!validImprint(name.trim())}
            >
              免费创办
              <ChevronRight />
            </button>
          </form>
          <small>
            {waiting.length
              ? `已有 ${waiting.length} 份拍卖手稿等你安排发行。`
              : "每个账号一间出版社。签约、印刷会消耗墨水，销售分成自动到账。"}
          </small>
        </section>
      ) : (
        <>
          <div className="townNav">
            {tabs.map(([t, Icon]) => (
              <button
                key={t}
                data-press={t}
                aria-pressed={t === tab}
                onClick={() => open(t)}
              >
                <Icon />
                {t}
                {t === "制作室" && queue.length > 0 ? ` · ${queue.length}` : ""}
              </button>
            ))}
          </div>
          {tab === "社务管理" ? (
            <PressOffice
              key={p.office?.log.length ?? 0}
              office={p.office}
              {...{ now, ink, debt, send }}
            />
          ) : tab === "读者市场" ? (
            <ReadershipView
              press={p}
              now={now}
              openBook={(b) => open("发行与库存", b.id)}
            />
          ) : tab === "经营报表" ? (
            <Report
              office={p.office}
              books={books}
              purse={purse}
              now={now}
              pick={(b) => open(b.edition ? "发行与库存" : "制作室", b.id)}
            />
          ) : (
            <div className="pressDesk">
              <div className="pressIndex">
                <section className="hubPanel">
                  <div className="pressLine">
                    <b>{title}</b>
                    <small>{list.length} 本</small>
                  </div>
                  <div className="pressList">
                    {list.map((key) => {
                      const item = titles.get(key),
                        x = item ? titleManuscript(item) : manuscript(key);
                      return (
                        <button
                          key={key}
                          aria-pressed={key === id}
                          onClick={() => pick(key)}
                        >
                          <PressCover manuscript={x} />
                          <div>
                            <b>{x.title}</b>
                            <small>
                              {x.author.name} · {x.category}
                            </small>
                            <small>
                              {item && tab === "版权中心"
                                ? rightsStatus(item)
                                : item
                                  ? x.rights && !item.edition
                                    ? "独家出版权"
                                    : status(item, now)
                                  : `预付 ${termsFor(x)[0].advance} 墨水起`}
                            </small>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {tab === "来稿箱" ? (
                    <small>
                      下次收稿 {townTime((day + 1) * dayMs)}
                      <br />
                      届时未签约的稿件会撤回。
                    </small>
                  ) : (
                    <small>
                      {tab === "制作室"
                        ? "签约后可择期制作。独家手稿竞得后自动收录。"
                        : "销售期结束后保留记录，可在经营报表查看全部收支。"}
                    </small>
                  )}
                </section>
                {tab !== "发行与库存" && tab !== "版权中心" && (
                  <button
                    className="pressMarket"
                    onClick={() => navigate("town")}
                  >
                    <div>
                      <b>独家手稿</b>
                      <small>墨汀小镇 · 数字资产 · 拍卖行</small>
                    </div>
                    <ChevronRight />
                  </button>
                )}
              </div>
              {!m ? (
                <div className="hubPanel pressEmpty">
                  <BookOpenText />
                  <b>
                    {tab === "来稿箱"
                      ? "今天的稿件已全部签下"
                      : tab === "制作室"
                        ? "还没有待制作的稿件"
                        : "还没有发行记录"}
                  </b>
                  <button
                    onClick={() =>
                      open(
                        queue.length
                          ? "制作室"
                          : inbox.length
                            ? "来稿箱"
                            : "发行与库存",
                      )
                    }
                  >
                    {queue.length
                      ? "去制作室"
                      : inbox.length
                        ? "去来稿箱"
                        : "查看发行记录"}
                    <ChevronRight />
                  </button>
                </div>
              ) : tab === "版权中心" && b ? (
                <RightsDesk
                  book={b}
                  books={books}
                  {...{ now, ink, debt, send, pick }}
                  openSales={() => open("发行与库存", b.id)}
                />
              ) : tab === "来稿箱" ? (
                <Review key={id} {...{ ink, debt, m, send, now }} />
              ) : (
                info &&
                (tab === "制作室" ? (
                  <Studio key={id} {...info} office={p.office} />
                ) : (
                  <Circulation
                    openRights={() => open("版权中心", id)}
                    key={id + info.book.edition!.reprints.length}
                    {...info}
                  />
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
