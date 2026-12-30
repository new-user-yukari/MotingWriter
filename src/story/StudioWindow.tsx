import { StyleChoice } from "./StyleChoice";
import { ModelLink } from "../ai/models/TaskModel";
import { ProfileEditor } from "../proof/StylePanels";
import { useRef, useEffectEvent, useLayoutEffect, useState } from "react";
import {
  BookOpenText,
  Feather,
  Star,
  SlidersHorizontal,
  BookMarked,
  ScanText,
  Plus,
  ChevronRight,
  Trash2,
  ArrowLeft,
  Square,
  Check,
} from "lucide-react";
import type { ToolView } from "../tools/plugins";
import { ToolFrame } from "../tools/ToolFrame";
import {
  analysisKinds,
  tones,
  rules,
  summaries,
  defaultSpec,
  validSpec,
  defaults,
  type Detail,
  type StudioView,
  type StudioEvent,
  type Finding,
  type Scan,
  type Page,
  type Direction,
  type Card,
  type Capture,
  type SummaryKind,
} from "./studio";
import {
  containsNote,
  matchingEntries,
  loreKind,
  entryStamp,
} from "./analysisReview";
import "./studio.css";
const pages = [
  ["小说分析", ScanText],
  ["文风样本", Feather],
  ["创作偏好", BookMarked],
  ["收藏夹", Star],
  ["叙事设置", SlidersHorizontal],
  ["总结设置", BookOpenText],
] as const;
const send = (event: StudioEvent) => window.tool.send(event);
const toggle = <T,>(a: T[], v: T) =>
  a.includes(v) ? a.filter((i) => i !== v) : [...a, v];
const destination = {
  人物: "新增人物",
  世界观: "新增设定",
  剧情: "存为候选记忆",
  文风: "存为样本",
  格式: "存为样本",
  伏笔: "转交剧情审核",
};
function Details({
  value,
  change,
}: {
  value: Detail;
  change: (d: Detail) => void;
}) {
  return (
    <div className="studioChoices">
      {(["简洁", "标准", "详细"] as const).map((d) => (
        <button key={d} aria-pressed={value === d} onClick={() => change(d)}>
          {d}
        </button>
      ))}
    </div>
  );
}
function Analysis({
  s,
  review,
}: {
  s: StudioView;
  review: (f: Finding) => void;
}) {
  const [scan, set] = useState<Scan>({
      start: s.current,
      end: s.current,
      kinds: ["文风", "人物", "世界观"],
      detail: "标准",
    }),
    [list, results] = useState(false),
    [kind, filter] = useState("");
  const start = s.chapters.findIndex((c) => c.id === scan.start),
    end = s.chapters.findIndex((c) => c.id === scan.end);
  const included =
    start < 0 || end < start
      ? []
      : s.chapters.slice(start, end + 1).filter((c) => c.size);
  const items = s.data.findings.filter((f) => !kind || f.kind === kind);
  return (
    <>
      <div className="studioTop">
        <h2>小说分析</h2>
        <div className="studioChoices">
          <button aria-pressed={!list} onClick={() => results(false)}>
            选取正文
          </button>
          <button
            className="seeFindings"
            aria-pressed={list}
            onClick={() => results(true)}
          >
            工坊待审核 · {s.data.findings.length}
          </button>
        </div>
      </div>
      {(list || s.plotCount > 0 || s.memoryCount > 0) && (
        <div className="studioChoices reviewLinks">
          <button
            className="toPlotReview"
            onClick={() =>
              send({ type: "studio", op: "review", destination: "plot" })
            }
          >
            剧情待审核 · {s.plotCount}
            <ChevronRight />
          </button>
          <button
            className="toMemoryReview"
            onClick={() =>
              send({ type: "studio", op: "review", destination: "memory" })
            }
          >
            章节记忆待确认 · {s.memoryCount}
            <ChevronRight />
          </button>
        </div>
      )}
      {list ? (
        <>
          <select
            aria-label="筛选分析结果"
            value={kind}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">全部项目</option>
            {analysisKinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <div className="studioList">
            {items.map((f) => {
              const chapter = s.chapters.find((c) => c.id === f.chapter);
              return (
                <button
                  className="studioItem finding"
                  key={f.id}
                  onClick={() => review(f)}
                >
                  <div>
                    <small>
                      {chapter?.title ?? "已删除章节"} · {f.kind}
                      {f.kind === "剧情" && " · 待转交记忆"}
                      {chapter?.stamp !== f.stamp ? " · 原文已改动" : ""}
                    </small>
                    <strong>{f.title}</strong>
                    <p>{f.text}</p>
                  </div>
                  <ChevronRight />
                </button>
              );
            })}
            {!items.length && (
              <p className="studioEmpty">
                工坊暂无待审核条目。伏笔和章节摘要请到上方对应列表核对。
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="studioIntro">
            只读所选正文。伏笔交给剧情审核，剧情摘要交给故事记忆确认，其他结果在工坊审核。
          </p>
          <h3>章节范围</h3>
          <div className="studioPair">
            {(["start", "end"] as const).map((k) => (
              <label key={k}>
                {k === "start" ? "从" : "到"}
                <select
                  aria-label={k === "start" ? "起始章节" : "结束章节"}
                  value={scan[k]}
                  onChange={(e) => set({ ...scan, [k]: e.target.value })}
                >
                  {s.chapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <h3>分析项目</h3>
          <div className="studioChoices">
            {analysisKinds.map((k) => (
              <button
                key={k}
                aria-pressed={scan.kinds.includes(k)}
                onClick={() => set({ ...scan, kinds: toggle(scan.kinds, k) })}
              >
                {scan.kinds.includes(k) && <Check />}
                {k}
              </button>
            ))}
          </div>
          <h3>详细程度</h3>
          <Details
            value={scan.detail}
            change={(detail) => set({ ...scan, detail })}
          />
          <div className="studioRun">
            <div>
              <b>
                <ModelLink task="summary" model={s.model} disabled={!!s.busy} />
              </b>
              <small>
                {included.length} 章 ·{" "}
                {included.reduce((n, c) => n + c.size, 0).toLocaleString()}{" "}
                个字符 · {included.length} 次请求
              </small>
            </div>
            {s.busy ? (
              <button onClick={() => send({ type: "studio", op: "stop" })}>
                <Square />
                停止
              </button>
            ) : (
              <button
                className="primary startScan"
                disabled={!included.length || !scan.kinds.length || !s.model}
                onClick={() => {
                  if (
                    confirm(
                      `发送所选的 ${included.length} 章正文，共 ${included.length} 次请求，可能产生费用。开始分析？`,
                    )
                  )
                    send({ type: "studio", op: "scan", scan });
                }}
              >
                开始分析
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
function FindingEditor({
  s,
  item,
  back,
}: {
  s: StudioView;
  item: Finding;
  back: () => void;
}) {
  const [text, edit] = useState(item.text),
    [title, rename] = useState(item.title),
    [selected, choose] = useState("");
  const kind = loreKind(item.kind);
  const matches = kind ? matchingEntries(s.entries[kind], title) : [];
  const target =
    matches.length === 1 ? matches[0] : matches.find((e) => e.id === selected);
  const duplicate = target && containsNote(target.content, text);
  const chapter = s.chapters.find((c) => c.id === item.chapter),
    stale = chapter?.stamp !== item.stamp;
  return (
    <>
      <button className="studioBack" onClick={back}>
        <ArrowLeft />
        待审核
      </button>
      <h2>
        {item.kind} · {chapter?.title || "章节已删除"}
      </h2>
      {stale && <p>原文已改动，请重新分析。此处的候选内容仍可复制。</p>}
      {item.quote && <blockquote>{item.quote}</blockquote>}
      <div className="studioEditable">
        <label>
          名称
          <input
            aria-label="分析名称"
            value={title}
            onChange={(e) => {
              rename(e.target.value);
              choose("");
            }}
          />
        </label>
        {matches.length > 0 && (
          <div className="mergePreview">
            {matches.length > 1 && (
              <label>
                同名或别名匹配多条，请选择
                <select
                  aria-label="合并目标"
                  value={selected}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">请选择已有条目</option>
                  {matches.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title} · {e.content.slice(0, 36)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {target && (
              <>
                <strong>
                  已有{item.kind} · {target.title}
                </strong>
                <blockquote>{target.content || "暂无内容"}</blockquote>
              </>
            )}
            <small>
              {duplicate
                ? "已有相同内容，确认后只移除这条候选。"
                : "确认后追加到原条目，保留原文与设置。若为不同对象，请修改上方名称。"}
            </small>
          </div>
        )}
        {item.kind === "剧情" && (
          <small>
            已有候选或正在编辑的章节会暂留在这里。请先处理候选，再切换或关闭该章的记忆编辑页。
          </small>
        )}
        <label>
          核对并编辑
          <textarea
            className={matches.length ? "mergeNote" : "longText"}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
      </div>
      <div className="studioButtons">
        <button
          onClick={() =>
            confirm("丢弃此条候选结果？") &&
            send({ type: "studio", op: "reject", id: item.id })
          }
        >
          丢弃
        </button>
        <button
          className="primary acceptFinding"
          disabled={
            stale ||
            !text.trim() ||
            !title.trim() ||
            (matches.length > 0 && !target)
          }
          onClick={() =>
            send({
              type: "studio",
              op: "accept",
              id: item.id,
              title,
              text,
              target: target && { id: target.id, stamp: entryStamp(target) },
            })
          }
        >
          {duplicate
            ? "确认去重"
            : matches.length
              ? "合并到原条目"
              : destination[item.kind]}
        </button>
      </div>
    </>
  );
}
function Narrative({ s, dirty }: { s: StudioView; dirty: () => void }) {
  const [d, set] = useState<Direction>(s.data.direction);
  const save = () => send({ type: "studio", op: "settings", value: d });
  return (
    <>
      <div className="styleHeading">
        <h2>叙事设置</h2>
        {JSON.stringify(d) !== JSON.stringify(s.data.direction) && (
          <button className="primary" onClick={save}>
            保存本书设置
          </button>
        )}
      </div>
      <p className="studioIntro">
        设置保存在本书。创作预览可核对本次采用的叙事要求、样本和偏好。
      </p>
      <StyleChoice
        catalog={s.styles}
        direction={d}
        change={set}
        manage={() => send({ type: "studio", op: "managePrompts" })}
      />
      <div className="studioPair studioEditable">
        {(Object.keys(tones) as (keyof typeof tones)[])
          .filter((k) => k !== "文风")
          .map((k) => (
            <label key={k}>
              {k}
              <select
                aria-label={k}
                value={d.choices[k] ?? "跟随原文"}
                onChange={(e) =>
                  set({ ...d, choices: { ...d.choices, [k]: e.target.value } })
                }
              >
                {tones[k].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
      </div>
      <h3>写作约束</h3>
      <div className="studioChoices">
        {rules.map((k) => (
          <button
            key={k}
            aria-pressed={d.rules.includes(k)}
            onClick={() => {
              dirty();
              set({ ...d, rules: toggle(d.rules, k) });
            }}
          >
            {d.rules.includes(k) && <Check />}
            {k}
          </button>
        ))}
      </div>
      <label className="studioTick studioEditable">
        <input
          type="checkbox"
          checked={d.previous}
          onChange={(e) => set({ ...d, previous: e.target.checked })}
        />
        附带上一章完整正文作为文风样本
      </label>
      <div className="studioButtons">
        <button
          onClick={() => {
            set({ ...defaults, choices: { 文风: "跟随原文" } });
            dirty();
          }}
        >
          恢复跟随原文
        </button>
        <button className="primary saveDirection" onClick={save}>
          保存叙事设置
        </button>
      </div>
    </>
  );
}
function SummaryEditor({
  s,
  kind,
  dirty,
}: {
  s: StudioView;
  kind: SummaryKind;
  dirty: () => void;
}) {
  const [spec, set] = useState(s.data.summaries[kind] ?? defaultSpec);
  return (
    <>
      <h3>详细程度</h3>
      <Details
        value={spec.detail}
        change={(detail) => {
          dirty();
          set({ ...spec, detail });
        }}
      />
      <div className="studioEditable">
        <label>
          目标字数 · 可留空
          <input
            type="number"
            min={1}
            max={99999}
            value={spec.length}
            placeholder="沿用默认"
            onChange={(e) => set({ ...spec, length: e.target.value })}
          />
        </label>
        <label>
          附加总结提示词
          <textarea
            className="summaryInstruction"
            rows={6}
            value={spec.instruction}
            placeholder="例如，优先记录谁知道了秘密、消息从何而来、当前物品归属与尚未履行的约定。"
            onChange={(e) => set({ ...spec, instruction: e.target.value })}
          />
        </label>
      </div>
      <small>
        仅在你手动生成{kind}
        总结时使用。保留原有事实与推测的区分及输出格式。初读对话跳过作者自定义提示。
      </small>
      <div className="studioButtons">
        <button
          onClick={() => {
            set(defaultSpec);
            dirty();
          }}
        >
          恢复默认
        </button>
        <button
          disabled={!validSpec(spec)}
          className="primary saveSummary"
          onClick={() =>
            send({ type: "studio", op: "summary", kind, value: spec })
          }
        >
          保存{kind}设置
        </button>
      </div>
    </>
  );
}
function newCard(kind: Card["kind"], seed?: Capture): Card {
  return {
    id: crypto.randomUUID(),
    title: seed?.title ?? "",
    kind,
    category: seed?.category ?? "",
    enabled: false,
    text: seed?.text ?? "",
    ...(seed && { origin: seed.origin }),
  };
}
function CardEditor({
  item,
  back,
  remove,
}: {
  item: Card;
  back: () => void;
  remove: boolean;
}) {
  const [c, set] = useState(item);
  const pref = c.kind === "喜欢" || c.kind === "避开";
  return (
    <>
      <button className="studioBack" onClick={back}>
        <ArrowLeft />
        返回列表
      </button>
      <h2>{pref ? "创作偏好" : c.kind}</h2>
      {c.origin && (
        <small>
          {[c.origin.label, c.origin.persona, c.origin.model]
            .filter(Boolean)
            .join(" · ")}
        </small>
      )}
      {c.origin?.quote && pref && <blockquote>{c.origin.quote}</blockquote>}
      <div className="studioEditable">
        <div className="studioPair">
          <label>
            标题
            <input
              aria-label="条目标题"
              value={c.title}
              onChange={(e) => set({ ...c, title: e.target.value })}
            />
          </label>
          <label>
            分类
            <input
              aria-label="条目分类"
              value={c.category}
              placeholder="如对白、日常、打斗"
              onChange={(e) => set({ ...c, category: e.target.value })}
            />
          </label>
        </div>
        {pref && (
          <select
            aria-label="偏好方向"
            value={c.kind}
            onChange={(e) =>
              set({ ...c, kind: e.target.value as Card["kind"] })
            }
          >
            <option>喜欢</option>
            <option>避开</option>
          </select>
        )}
        <label>
          {pref
            ? "写作规则与适用场景"
            : c.kind === "收藏"
              ? "收藏内容"
              : "文风样本或写法要点"}
          <textarea
            rows={7}
            aria-label="条目内容"
            value={c.text}
            placeholder={
              pref
                ? "例如，对峙时用称呼变化暗示疏远，避免旁白重复解释。"
                : "在此输入内容"
            }
            onChange={(e) => set({ ...c, text: e.target.value })}
          />
        </label>
        {c.kind !== "收藏" ? (
          <label className="studioTick">
            <input
              aria-label="创作引用"
              type="checkbox"
              checked={c.enabled}
              onChange={(e) => set({ ...c, enabled: e.target.checked })}
            />
            创作时引用{pref ? "这条规则，原段仅供查看" : ""}
          </label>
        ) : (
          <small>收藏内容只在本机保存，不自动发送给模型。</small>
        )}
      </div>
      <div className="studioButtons">
        {remove && (
          <>
            <button
              title="删除条目"
              onClick={() =>
                confirm("删除这条记录？") &&
                send({ type: "studio", op: "delete", id: c.id })
              }
            >
              <Trash2 />
              删除
            </button>
            {(c.origin?.chapter || c.origin?.thread) && (
              <button
                onClick={() => send({ type: "studio", op: "jump", id: c.id })}
              >
                查看来源
              </button>
            )}
            {item.kind === "收藏" && (
              <button
                className="moveIdea"
                disabled={c !== item}
                title={
                  c !== item ? "请先保存修改再转换" : "保留出处并移至灵感随笔"
                }
                onClick={() => {
                  if (
                    confirm(
                      "将这条收藏移至灵感随笔？保留来源，移出收藏夹。随笔可由你指定给 AI 引用。",
                    )
                  )
                    send({ type: "studio", op: "moveIdea", card: item });
                }}
              >
                转为随笔
              </button>
            )}
          </>
        )}
        <button
          disabled={!c.title.trim() || !c.text.trim()}
          className="primary saveMaterial"
          onClick={() => send({ type: "studio", op: "card", value: c })}
        >
          保存条目
        </button>
      </div>
    </>
  );
}
export function StudioWindow({ view }: { view: ToolView }) {
  const s = view.studio!;
  const [profile, viewProfile] = useState(false);
  const [page, setPage] = useState<Page>(s.request.page),
    [kind, summary] = useState<SummaryKind>("章节"),
    [card, showCard] = useState<Card>(),
    [finding, review] = useState<Finding>(),
    [q, search] = useState(""),
    [dirty, touch] = useState(false);
  const leave = () => !dirty || confirm("放弃尚未保存的修改？");
  function reset() {
    viewProfile(false);
    touch(false);
    showCard(undefined);
    review(undefined);
  }
  function go(next: Page) {
    if (page === next && !card && !finding && !profile) return;
    if (leave()) {
      reset();
      setPage(next);
      search("");
    }
  }
  const close = useEffectEvent(() => {
    if (!leave()) return;
    if (s.busy) {
      if (!confirm("关闭工坊会停止未完成的分析，已完成的条目保留。继续关闭？"))
        return;
      send({ type: "studio", op: "stop" });
    }
    window.tool.confirmClose();
  });
  useLayoutEffect(() => window.tool.onCloseRequest(close), []);
  useLayoutEffect(() => {
    if (!leave()) return;
    reset();
    setPage(s.request.page);
    search("");
    const c = s.request.capture;
    if (c) {
      showCard(newCard(c.kind, c));
      touch(true);
    }
  }, [s.request.token]);
  const priorAck = useRef(s.ack);
  useLayoutEffect(() => {
    if (priorAck.current !== s.ack) reset();
    priorAck.current = s.ack;
  }, [s.ack]);
  const links = new Map(s.linked.map((link) => [link.card, link]));
  const linked = card && links.get(card.id);
  const items = s.data.cards.filter(
    (c) =>
      (page === "创作偏好"
        ? ["喜欢", "避开"].includes(c.kind)
        : page === "收藏夹"
          ? c.kind === "收藏"
          : page === c.kind) &&
      [
        c.title,
        c.text,
        c.category,
        c.origin?.label,
        c.origin?.persona,
        links.get(c.id)?.title,
        links.get(c.id)?.text,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const back = () => {
    if (leave()) reset();
  };
  const dirtyNow = () => touch(true);
  return (
    <ToolFrame view={view} onClose={() => window.close()}>
      <div className="studio">
        <div className="studioNav">
          {pages.map(([key, Icon]) => (
            <button
              key={key}
              data-page={key}
              aria-pressed={page === key}
              onClick={() => go(key)}
            >
              <Icon />
              {key}
              {key === "小说分析" && s.data.findings.length > 0 && (
                <small>{s.data.findings.length}</small>
              )}
            </button>
          ))}
        </div>
        <div
          className="studioScroll"
          key={page + (card?.id ?? "") + String(profile)}
          onChangeCapture={(e) => {
            if ((e.target as HTMLElement).closest(".studioEditable"))
              touch(true);
          }}
        >
          <div className="studioPane">
            {page === "文风样本" && profile ? (
              <ProfileEditor s={s} dirty={dirtyNow} back={back} />
            ) : page === "小说分析" ? (
              <>
                <div hidden={!!finding}>
                  <Analysis s={s} review={review} />
                </div>
                {finding && <FindingEditor s={s} item={finding} back={back} />}
              </>
            ) : page === "叙事设置" ? (
              <Narrative s={s} dirty={dirtyNow} />
            ) : page === "总结设置" ? (
              <>
                <h2>总结设置</h2>
                <div className="studioChoices">
                  {summaries.map((k) => (
                    <button
                      key={k}
                      aria-pressed={kind === k}
                      onClick={() => {
                        if (kind !== k && leave()) {
                          touch(false);
                          summary(k);
                        }
                      }}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <SummaryEditor key={kind} s={s} kind={kind} dirty={dirtyNow} />
              </>
            ) : card && linked ? (
              <>
                <button className="studioBack" onClick={back}>
                  <ArrowLeft />
                  返回列表
                </button>
                <h2>{linked.title}</h2>
                <p className="studioIntro">
                  已关联剧情。此处显示最新记录，修改请到剧情管理。
                </p>
                <blockquote>{linked.text || "暂无详情"}</blockquote>
                <details>
                  <summary>查看导入前的收藏</summary>
                  <blockquote>
                    {card.title}
                    {"\n"}
                    {card.text}
                  </blockquote>
                </details>
                <div className="studioButtons">
                  <button
                    onClick={() => {
                      if (confirm("移除此收藏及原始快照？剧情事件仍保留。"))
                        send({ type: "studio", op: "delete", id: card.id });
                    }}
                  >
                    移除收藏
                  </button>
                  <button
                    className="primary editLinked"
                    onClick={() =>
                      send({
                        type: "studio",
                        op: "review",
                        destination: "plot",
                        card: card.id,
                      })
                    }
                  >
                    在剧情中编辑
                  </button>
                </div>
              </>
            ) : card ? (
              <CardEditor
                key={card.id}
                item={card}
                back={back}
                remove={s.data.cards.some((c) => c.id === card.id)}
              />
            ) : (
              <>
                <div className="studioTop">
                  <h2>{page}</h2>
                  {page === "文风样本" && (
                    <button
                      className="openProfile"
                      onClick={() => viewProfile(true)}
                    >
                      作者文风档案
                      {s.candidate
                        ? " · 待核对"
                        : s.data.profile?.enabled
                          ? " · 已启用"
                          : ""}
                    </button>
                  )}
                  <button
                    className="primary newMaterial"
                    onClick={() =>
                      showCard(
                        newCard(
                          page === "创作偏好"
                            ? "喜欢"
                            : page === "收藏夹"
                              ? "收藏"
                              : "文风样本",
                        ),
                      )
                    }
                  >
                    <Plus />
                    新建
                  </button>
                </div>
                <p className="studioIntro">
                  {page === "文风样本"
                    ? "可从正文选段或小说分析中收集。启用的样本将用于本书创作。"
                    : page === "创作偏好"
                      ? "把喜欢或想避开的写法记成规则。只有手动启用的规则会进入创作。"
                      : "在 AI 回复上选择一段文字并右键，即可收藏并记录出处。"}
                </p>
                <input
                  type="search"
                  placeholder="搜索标题、分类或内容"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="studioList">
                  {items.map((c) => (
                    <button
                      className="studioItem"
                      key={c.id}
                      onClick={() => showCard(c)}
                    >
                      <div>
                        <small>
                          {[
                            links.has(c.id) ? "已关联剧情" : c.kind,
                            c.category,
                            c.enabled ? "创作已启用" : "",
                            c.origin?.label,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        <strong>{links.get(c.id)?.title ?? c.title}</strong>
                        <p>{links.get(c.id)?.text ?? c.text}</p>
                      </div>
                      <ChevronRight />
                    </button>
                  ))}
                  {!items.length && (
                    <p className="studioEmpty">
                      {q ? "没有匹配的条目。" : "还没有保存条目。"}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </ToolFrame>
  );
}
