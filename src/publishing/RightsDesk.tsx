import { useState } from "react";
import {
  Award,
  Clapperboard,
  Globe2,
  Headphones,
  ScrollText,
  ChevronRight,
  Film,
  Tv,
  Check,
} from "lucide-react";
import { dayMs } from "../market/worldV2";
import { townTime } from "../market/market";
import { titleManuscript } from "./serials";
import { postingDay } from "../storage/manuscripts";
import { sales, type Title } from "./press";
import { PressCover } from "./PressCover";
import {
  awardBoost,
  ceremony,
  distinction,
  entryFee,
  productionDays,
  formats,
  formatsText,
  jury,
  licenseText,
  nominee,
  offer,
  premiere,
  rightsBlock,
  rightsKinds,
  rightsTotals,
  shareRate,
  type Format,
  type RightsRequest,
} from "./pressRights";
import "./rights.css";

const tabs = [
  ["版权交易", ScrollText],
  ["影视改编", Clapperboard],
  ["文学奖", Award],
] as const;
const date = (at: number) => townTime(at, "full");
const signed = (v: number) => (v > 0 ? "+" : "") + v;

type Props = {
  book: Title;
  books: Title[];
  now: number;
  ink: number;
  debt: boolean;
  send: (r: RightsRequest) => boolean;
  pick: (id: string) => void;
  openSales: () => void;
};
type Panel = Props & { s: ReturnType<typeof sales>; block: string };
export function rightsStatus(book: Title) {
  const r = book.rights;
  if (!book.edition?.through) return "等候首报";
  const labels = [];
  if (r?.screen) labels.push(r.screen.result ? "已上映" : "制作中");
  if (r?.award)
    labels.push(r.award.result ? distinction(r.award.result.rank) : "参评中");
  if (!labels.length) {
    const n = rightsKinds.filter((k) => r?.[k]).length;
    return n ? `已授权 ${n} 项` : "可签约";
  }
  return labels.join(" · ");
}
function Licenses({ book, s, now, send, block }: Panel) {
  return (
    <>
      <div className="pressLine">
        <h3>授权邀约</h3>
        <small>{date((postingDay(now) + 1) * dayMs)} 换一批</small>
      </div>
      <div className="ipOffers">
        {rightsKinds.map((kind, i) => {
          const record = book.rights?.[kind],
            q = offer(book, s, record?.at ?? now, kind),
            Icon = i ? Globe2 : Headphones;
          return (
            <div key={kind} className={record ? "ipSigned" : ""}>
              <div className="ipName">
                <Icon />
                <b>{licenseText[kind]}</b>
              </div>
              <p>{q.partner} · 独家授权</p>
              <strong>{record?.fee ?? q.fee} 墨水</strong>
              {record ? (
                <>
                  <b className="ipDone">
                    <Check />
                    已签约并到账
                  </b>
                  <small>{date(record.at)}</small>
                </>
              ) : (
                <button
                  data-license={kind}
                  disabled={!!block}
                  onClick={() => {
                    if (
                      window.confirm(
                        `将《${titleManuscript(book).title}》的${licenseText[kind]}独家授权给${q.partner}？\n签约后立即到账 ${q.fee} 墨水。授权不可撤销，同一项权利不能重复出售。`,
                      )
                    )
                      send({
                        type: "rights",
                        action: "license",
                        id: book.id,
                        day: postingDay(now),
                        kind,
                      });
                  }}
                >
                  接受报价
                  <ChevronRight />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="pressNote">
        报价参考签约时的销量、口碑与作品特点。可等待下一轮报价。每项仅能签一次，有声、译本、影视互不占用，纸书和电子版照常销售。
      </p>
    </>
  );
}
function Screen({ book, s, ink, now, send, debt, block }: Panel) {
  const [choice, select] = useState<Format>("film");
  const project = book.rights?.screen,
    format = project?.format ?? choice,
    q = offer(book, s, project?.at ?? now, format),
    title = titleManuscript(book).title;
  const sign = (joint: boolean) => {
    const term = joint
      ? `现在投入 ${q.investment} 墨水，剩余 ${ink - q.investment} 墨水。上映后分得项目收入的 ${shareRate}%，可能亏损。`
      : `立即收取 ${q.fee} 墨水，后续没有分成。`;
    if (
      window.confirm(
        `与${q.partner}签订《${title}》${formatsText[format]}改编合同？\n${term}\n电影和剧集共用一份影视权，签约后不能改选。`,
      )
    )
      send({
        type: "rights",
        action: "adapt",
        id: book.id,
        day: postingDay(now),
        format,
        mode: joint ? "joint" : "license",
      });
  };
  if (!project)
    return (
      <>
        <div className="pressLine">
          <h3>影视方案</h3>
          <div className="hubSwitch">
            {formats.map((f) => {
              const Icon = f === "film" ? Film : Tv;
              return (
                <button
                  key={f}
                  data-adapt={f}
                  aria-pressed={f === choice}
                  onClick={() => select(f)}
                >
                  <Icon />
                  {formatsText[f]}
                </button>
              );
            })}
          </div>
        </div>
        <p>
          {q.partner} · 制作周期 {productionDays[format]} 天 ·{" "}
          {format === "film" ? "收入波动较大" : "收入相对稳定"}
        </p>
        <div className="ipOffers">
          <div>
            <b>固定授权</b>
            <p>签约立即收款，不参与后续分成。</p>
            <strong>收取 {q.fee} 墨水</strong>
            <button
              data-sign-film="license"
              disabled={!!block}
              onClick={() => sign(false)}
            >
              签订授权
              <ChevronRight />
            </button>
          </div>
          <div>
            <b>联合出品</b>
            <p>上映后分得项目收入的 {shareRate}%，有亏损风险。</p>
            <strong>投入 {q.investment} 墨水</strong>
            <button
              data-sign-film="joint"
              disabled={!!block || debt || q.investment > ink}
              onClick={() => sign(true)}
            >
              {debt
                ? "请先还清欠款"
                : q.investment > ink
                  ? `还差 ${q.investment - ink} 墨水`
                  : "确认合拍"}
              <ChevronRight />
            </button>
          </div>
        </div>
        <small>
          电影与剧集共用一份改编权。合拍项目收入达到{" "}
          {(q.investment * 100) / shareRate}{" "}
          墨水即可回本。分成按整墨水向下取整。
        </small>
      </>
    );
  const due = premiere(project),
    result = project.result,
    joint = project.mode === "joint",
    step = result
      ? 3
      : Math.max(
          0,
          Math.min(
            2,
            Math.floor((3 * (now - project.at)) / (due - project.at)),
          ),
        );
  return (
    <div className="ipProject">
      <div className="pressLine">
        <h3>
          <Clapperboard />
          {formatsText[format]}《{title}》
        </h3>
        <em>{joint ? "联合出品" : "固定授权"}</em>
      </div>
      <p>
        {q.partner}　·　{date(project.at)} 签约
      </p>
      <div className="ipStages">
        {["筹备", "拍摄", "后期", "上映"].map((name, i) => (
          <span key={name} className={step >= i ? "reached" : ""}>
            {name}
          </span>
        ))}
      </div>
      <p>
        {date(due)} {result ? "上映" : "预计上映"}　·　
        {joint
          ? `已投入 ${project.investment} 墨水`
          : `已收授权费 ${project.fee} 墨水`}
      </p>
      {result ? (
        <div className="ipResult">
          <div>
            <small>观众评分</small>
            <strong>{(result.score / 10).toFixed(1)} 分</strong>
          </div>
          <div>
            <small>项目收入</small>
            <strong>{result.gross} 墨水</strong>
          </div>
          <div>
            <small>本社净收益</small>
            <strong>
              {signed(result.share + project.fee - project.investment)} 墨水
            </strong>
          </div>
        </div>
      ) : null}
      <p className="pressNote">
        {joint
          ? result
            ? `本社分成 ${result.share} 墨水，已计入本书收支。`
            : `本社分成比例 ${shareRate}%，上映时自动结算。`
          : "本社只收取一次固定授权费。项目收入归制作方所有。"}
      </p>
    </div>
  );
}
function Prize({ book, books, s, now, ink, send, debt, block, pick }: Panel) {
  const entry = book.rights?.award,
    end = ceremony(entry?.at ?? now),
    result = entry?.result,
    submitted = nominee(books, now);
  const review = entry && result ? jury(book, s, entry.at) : undefined;
  const rows = review
    ? [...review.others, { name: "本社", score: review.score }].sort(
        (a, b) => b.score - a.score,
      )
    : [];
  return (
    <>
      <div className="ipPrize">
        <Award />
        <div>
          <h3>墨汀文学奖</h3>
          <small>{date(end)} 揭晓</small>
        </div>
        <b>
          {result ? distinction(result.rank) : entry ? "已报名" : "本周征集"}
        </b>
      </div>
      {entry && result && review ? (
        <>
          <div className="ipResult">
            <div>
              <small>综合得分</small>
              <strong>{result.score} / 100</strong>
            </div>
            <div>
              <small>最终排名</small>
              <strong>第 {result.rank} 名</strong>
            </div>
            <div>
              <small>奖金到账</small>
              <strong>{result.prize} 墨水</strong>
            </div>
          </div>
          <p>
            作品质量 {review.craft} · 读者口碑 {review.readers} · 销量{" "}
            {review.reach} · 评委投票 {review.panel}
          </p>
          <details className="ipJury">
            <summary>查看本届七家出版社得分</summary>
            {rows.map((r, i) => (
              <div key={r.name} className="pressLine">
                <span>
                  {i + 1}　{r.name}
                </span>
                <b>{r.score} 分</b>
              </div>
            ))}
          </details>
        </>
      ) : (
        <>
          <p>
            每周一揭晓。本社与六家同行同场评选，每届可选一本，每本书只能报名一次。
          </p>
          <div className="ipPrizes">
            <div>
              <b>金奖 · 第 1 名</b>
              <p>80 墨水 · 后续授权报价 +30%</p>
            </div>
            <div>
              <b>入围 · 第 2～3 名</b>
              <p>20 墨水 · 后续授权报价 +12%</p>
            </div>
          </div>
          {entry ? (
            <p className="pressNote">
              {date(entry.at)} 已报名，揭晓后自动发放奖金并保留名次。
            </p>
          ) : submitted ? (
            <button className="ipNominee" onClick={() => pick(submitted.id)}>
              本届已选《{titleManuscript(submitted).title}》<ChevronRight />
            </button>
          ) : (
            <button
              className="primary ipEnter"
              disabled={!!block || debt || ink < entryFee}
              onClick={() => {
                if (
                  window.confirm(
                    `选送《${titleManuscript(book).title}》参评墨汀文学奖？\n支付 ${entryFee} 墨水，本届无法改选，未入围不退报名费。\n${date(end)} 揭晓。`,
                  )
                )
                  send({
                    type: "rights",
                    action: "enter",
                    day: postingDay(now),
                    id: book.id,
                  });
              }}
            >
              {debt
                ? "请先还清欠款"
                : ink < entryFee
                  ? "墨水不足"
                  : `确认报名 · ${entryFee} 墨水`}
            </button>
          )}
        </>
      )}
      <small>
        揭晓时按作品质量 45 分、口碑 30 分、销量 10 分和评委投票 15
        分评选。无评分时按稿件质量折算口碑。同分时同行优先。
      </small>
    </>
  );
}
export function RightsDesk(props: Props) {
  const { book, now, openSales } = props,
    m = titleManuscript(book),
    s = sales(book),
    block = rightsBlock(book, s, now),
    boost = awardBoost(book.rights, now);
  const [tab, choose] = useState(0),
    panel = { ...props, s, block },
    sum = rightsTotals(book.rights);
  return (
    <section className="hubPanel ipDesk">
      <div className="pressIntro">
        <PressCover manuscript={m} />
        <div>
          <h3>
            {m.title}
            <em>{m.category}</em>
          </h3>
          <small>
            {m.author.name} · 已售 {s.paper + s.digital} 册 / 份
          </small>
          <div className="ipSummary">
            版权与奖项净收益 <b>{signed(sum.net)} 墨水</b>
            {boost > 0 && <em>授权报价 +{boost}%</em>}
          </div>
        </div>
        <button className="ipSales" onClick={openSales}>
          发行记录
          <ChevronRight />
        </button>
      </div>
      <div className="hubSwitch ipTabs">
        {tabs.map(([name, Icon], i) => (
          <button
            data-ip={i}
            key={name}
            aria-pressed={tab === i}
            onClick={() => choose(i)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      {block && <p className="pressNote">{block}</p>}
      {s.history.length > 0 &&
        (tab === 0 ? (
          <Licenses {...panel} />
        ) : tab === 1 ? (
          <Screen key={book.id} {...panel} />
        ) : (
          <Prize {...panel} />
        ))}
    </section>
  );
}
