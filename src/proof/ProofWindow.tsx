import { consistencyKinds, type ConsistencyKind } from "./consistency";
import { ConsistencyHits } from "./ConsistencyHits";
import { MetricGrid, PatternEditor } from "./StylePanels";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, ScanText } from "lucide-react";
import { ToolFrame } from "../tools/ToolFrame";
import type { ToolView } from "../tools/plugins";
import {
  reviewDraft,
  reviewKinds,
  goodOptions,
  type ReviewKind,
  type ProofOptions,
  type ProofGroup,
} from "./proof";
import { CheckManager, useChecks } from "./CheckManager";
import "./proof.css";
const tabs = [
  "敏感词",
  "高频词",
  "重复短语",
  "一致性",
  "文风检查",
  "扩展检查",
  "AI 审稿",
] as const;
type Tab = (typeof tabs)[number];
const send = window.tool.send;
export function ProofWindow({
  view,
  children,
}: {
  view: ToolView;
  children: ReactNode;
}) {
  const p = view.proof!;
  const [tab, open] = useState<Tab>("敏感词"),
    [scope, choose] = useState<ProofOptions["scope"]>("chapter"),
    [min, setMin] = useState(3),
    [word, words] = useState(2),
    [size, length] = useState(4),
    [index, pick] = useState(0),
    [filter, search] = useState("");
  const [sample, example] = useState<ProofGroup>(),
    [kinds, check] = useState<ReviewKind[]>(["语义重复", "套路化表达"]),
    [prefs, enable] = useState(true),
    [extra, edit] = useState("");
  const isWord = tab === "高频词",
    style = tab === "文风检查";
  const [styleMin, setStyleMin] = useState(1),
    [examples, useExamples] = useState(false),
    [excluded, exclude] = useState<string[]>([]);
  const extension = tab === "扩展检查";
  const checks = useChecks();
  const enabled = checks.items?.filter((item) => item.enabled) ?? [];
  const [managing, manage] = useState(false);
  const consistency = tab === "一致性";
  const [checkKind, selectCheck] = useState<ConsistencyKind>("重复段落"),
    [checkScope, selectScope] = useState<ProofOptions["scope"]>("book"),
    [minimum, minLength] = useState(20),
    [similarity, setSimilarity] = useState(80);
  const byName = checkKind === "人物称呼",
    near = checkKind === "跨章相似";
  const threshold = consistency
    ? byName
      ? 1
      : near
        ? similarity
        : 2
    : extension
      ? 1
      : style
        ? styleMin
        : min;
  const selectedScope = consistency
    ? (checkScope === "round" && !p.round) || (near && checkScope === "chapter")
      ? "book"
      : checkScope
    : scope;
  useLayoutEffect(() => {
    if (!p.consistencyFocus) return;
    open("一致性");
    selectScope(p.round ? "round" : "book");
    pick(0);
    search("");
    example(undefined);
  }, [p.consistencyFocus]);
  function styleAudit() {
    check(["文风偏移", "套路化表达", "过度解释与结尾"]);
    example(undefined);
    open("AI 审稿");
  }

  const options: ProofOptions = {
    scope: selectedScope,
    ...(consistency && { check: checkKind }),
    mode: consistency
      ? "一致性"
      : extension
        ? "扩展检查"
        : style
          ? "文风检查"
          : isWord
            ? "高频词"
            : "重复短语",
    length: consistency
      ? byName
        ? 0
        : minimum
      : extension
        ? 0
        : isWord
          ? word
          : size,
    threshold,
  };
  const current =
    p.settings?.mode === tab &&
    p.settings.scope === selectedScope &&
    p.settings.check === options.check &&
    p.settings.length === options.length &&
    p.settings.threshold === threshold;
  const found = current ? p.result : undefined;
  const manager = extension && (managing || (!found && !p.busy));
  const groups = (found?.groups ?? [])
    .map((g, i) => ({ g, i }))
    .filter(
      ({ g }) =>
        (consistency || extension || !p.ignored.includes(g.text)) &&
        (g.text.toLowerCase().includes(filter.trim().toLowerCase()) ||
          (consistency &&
            (g.hits.some((h) =>
              [h.title, h.text].some((v) =>
                v.toLowerCase().includes(filter.trim().toLowerCase()),
              ),
            ) ||
              g.variants?.some((v) =>
                v.name.toLowerCase().includes(filter.trim().toLowerCase()),
              )))),
    );
  const active = groups.find((x) => x.i === index) ?? groups[0];
  const review = {
    chapter: view.chapterId!,
    rough: !!view.rough,
    kinds,
    extra,
    preferences: prefs,
    examples,
    voices: p.style.voices
      .filter((v) => !excluded.includes(v.id))
      .map((v) => v.id),
    sample,
  };
  const draft = reviewDraft(review, p.title, p.preferences, p.style);
  return (
    <ToolFrame view={view}>
      <div className={style ? "proofDesk styleMode" : "proofDesk"}>
        <div className="switches proofTabs">
          {tabs.map((t) => (
            <button
              key={t}
              data-proof={t}
              aria-pressed={tab === t}
              onClick={() => {
                open(t);
                if (t !== tab) {
                  example(undefined);
                  search("");
                  pick(0);
                }
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === "敏感词" ? (
          children
        ) : tab === "AI 审稿" ? (
          <div className="scroll proofAI">
            <div className="proofLine">
              <h3>
                {sample
                  ? "审读所选摘录"
                  : "审读本章" + (view.rough ? "粗稿" : "正文")}
              </h3>
              {sample && (
                <button onClick={() => example(undefined)}>切换到本章</button>
              )}{" "}
              {!sample && (
                <button
                  className="styleCoedit"
                  disabled={!kinds.length && !extra.trim()}
                  onClick={() =>
                    send({
                      type: "proofReview",
                      input: review,
                      stamp: p.stamp,
                      draft,
                      edit: true,
                    })
                  }
                >
                  转协同改稿
                </button>
              )}
              {!view.practiceCourse && (
                <button
                  type="button"
                  onClick={() =>
                    window.tool.send({ type: "configureModel", task: "chat" })
                  }
                >
                  对话模型设置
                </button>
              )}
              <button
                className="primary proofSend"
                disabled={
                  (!kinds.length && !extra.trim()) || (!!sample && p.stale)
                }
                onClick={() =>
                  send({
                    type: "proofReview",
                    input: review,
                    stamp: p.stamp,
                    draft,
                  })
                }
              >
                填入作者对话 <ArrowUpRight />
              </button>
            </div>
            <p>先核对预览，再到作者对话或协同改稿中手动发送。</p>
            <div className="reviewChoices">
              {reviewKinds.map((k) => (
                <button
                  key={k}
                  aria-pressed={kinds.includes(k)}
                  onClick={() =>
                    check(
                      kinds.includes(k)
                        ? kinds.filter((x) => x !== k)
                        : [...kinds, k],
                    )
                  }
                >
                  {k}
                </button>
              ))}
            </div>
            {kinds.includes("文风偏移") && (
              <div className="styleGuide">
                {p.style.profile
                  ? "将对照已启用的作者文风规则。"
                  : "尚未启用作者规则，将检查章内一致性。"}
                {!!p.style.examples.length && (
                  <label>
                    <input
                      type="checkbox"
                      checked={examples}
                      onChange={(e) => useExamples(e.target.checked)}
                    />
                    附带 {p.style.examples.length} 份样章开头（每章最多 280
                    字符，可能含后文）
                  </label>
                )}
                {p.style.stale && (
                  <small className="warning">
                    样章已变化，暂停附带原文。请在工坊更新档案。
                  </small>
                )}
              </div>
            )}
            {kinds.includes("人物口吻") && (
              <div className="voiceChoice">
                {p.style.voices.length ? (
                  p.style.voices.map((v) => (
                    <label key={v.id} title={v.text}>
                      <input
                        type="checkbox"
                        checked={!excluded.includes(v.id)}
                        onChange={(e) =>
                          exclude(
                            e.target.checked
                              ? excluded.filter((i) => i !== v.id)
                              : [...excluded, v.id],
                          )
                        }
                      />
                      {v.name}
                    </label>
                  ))
                ) : (
                  <small>
                    本章未匹配语言风格。在人物档案中填写后，可按人核对。
                  </small>
                )}
              </div>
            )}
            {!!p.preferences.length && (
              <label>
                <input
                  type="checkbox"
                  checked={prefs}
                  onChange={(e) => enable(e.target.checked)}
                />
                附带本书已启用的叙事和偏好规则 · {p.preferences.length} 条
              </label>
            )}
            <textarea
              aria-label="本次审稿要求"
              rows={3}
              placeholder="补充要求，例如保留船夫反复说的口头禅"
              value={extra}
              onChange={(e) => edit(e.target.value)}
            />
            <details className="proofPreview" open={!!sample}>
              <summary>
                核对审稿要求{sample ? "和摘录（最多 10 处）" : ""}
              </summary>
              <pre>{draft}</pre>
            </details>
            {sample && p.stale && (
              <p className="warning">检查范围已变化，请重新检查。</p>
            )}
          </div>
        ) : (
          <>
            <div className="proofLine options">
              <select
                aria-label="检查范围"
                value={selectedScope}
                onChange={(e) =>
                  (consistency ? selectScope : choose)(
                    e.target.value as ProofOptions["scope"],
                  )
                }
              >
                {!(consistency && near) && (
                  <option value="chapter">本章</option>
                )}
                <option value="volume">本卷</option>
                <option value="book">全书</option>
                {consistency && p.round && (
                  <option value="round">本轮 · {p.round}</option>
                )}
              </select>
              {consistency && (
                <>
                  <select
                    aria-label="一致性项目"
                    value={checkKind}
                    onChange={(e) => {
                      selectCheck(e.target.value as ConsistencyKind);
                      pick(0);
                      search("");
                    }}
                  >
                    {consistencyKinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  {!byName && (
                    <label>
                      最短
                      <select
                        aria-label="最短段落字数"
                        value={minimum}
                        onChange={(e) => minLength(+e.target.value)}
                      >
                        {[12, 20, 40, 80, 120].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                      字
                    </label>
                  )}
                  {near && (
                    <label>
                      相似度 ≥
                      <select
                        aria-label="最低相似度"
                        value={similarity}
                        onChange={(e) => setSimilarity(+e.target.value)}
                      >
                        {[70, 80, 85, 90, 95].map((n) => (
                          <option key={n} value={n}>
                            {n}%
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              {extension && (
                <>
                  <small>已启用 {enabled.length} 项</small>
                  {found && !p.busy && (
                    <button
                      className="manageChecks"
                      onClick={() => manage(!managing)}
                    >
                      {managing ? "返回结果" : "管理扩展"}
                    </button>
                  )}
                </>
              )}
              {!consistency && !style && !extension && (
                <label>
                  至少{" "}
                  <select
                    aria-label="最短字数"
                    value={options.length}
                    onChange={(e) => (isWord ? words : length)(+e.target.value)}
                  >
                    {(isWord
                      ? [1, 2, 3, 4]
                      : [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
                    ).map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>{" "}
                  字
                </label>
              )}
              {!consistency && !extension && (
                <label>
                  出现{" "}
                  <input
                    aria-label="最低次数"
                    type="number"
                    min={style ? 1 : 2}
                    max={1000}
                    value={threshold || ""}
                    onChange={(e) =>
                      (style ? setStyleMin : setMin)(+e.target.value)
                    }
                  />{" "}
                  次以上
                </label>
              )}
              {p.busy ? (
                <button onClick={() => send({ type: "proofStop" })}>
                  停止检查
                </button>
              ) : (
                <button
                  disabled={
                    !goodOptions(options) || (extension && !enabled.length)
                  }
                  className="primary proofRun"
                  onClick={() => {
                    pick(0);
                    search("");
                    manage(false);
                    send({
                      type: "proofRun",
                      options,
                      checks: extension ? enabled : undefined,
                    });
                  }}
                >
                  <ScanText />
                  本地检查
                </button>
              )}
            </div>
            {style && (
              <>
                <PatternEditor p={p} />
                {found?.stats && (
                  <details className="styleSummary" open>
                    <summary>
                      文风对照 · {found.stats.chars.toLocaleString()} 字
                    </summary>
                    <MetricGrid stats={found.stats} baseline={p.baseline} />
                  </details>
                )}
                <div className="styleGuide">
                  {p.baseline
                    ? p.style.stale
                      ? "样章有变化，仍对照上次保存的统计。"
                      : "短句 ≤ 12 字。句长或段长相差 30% 以上、占比相差 12 个百分点以上时提醒。"
                    : "在工坊的文风样本中建立作者档案，可对照样章统计。"}
                  {found?.stats &&
                    p.baseline &&
                    (found.stats.chars < 200 || p.baseline.chars < 200) &&
                    "不足 200 字，仅展示数值。"}
                  <button className="styleAudit" onClick={styleAudit}>
                    审查本章文风 →
                  </button>
                </div>
              </>
            )}
            {manager ? (
              <>
                {p.notice && !p.settings && (
                  <small role="status">{p.notice}</small>
                )}
                <CheckManager {...checks} />
              </>
            ) : (
              <>
                <small className={p.stale ? "warning" : ""}>
                  {p.busy
                    ? "正在本机检查，可继续写作…"
                    : p.stale
                      ? consistency
                        ? "检查范围、稿件或人物档案已变化，请重新检查。"
                        : "章节范围或稿件已变化，请重新检查。"
                      : p.notice ||
                        found?.hint ||
                        (found
                          ? `${found.chapters} 章 · ${found.total} 项${found.total > 300 ? " · 显示前 300 项" : ""} · 点击摘录定位`
                          : consistency
                            ? byName
                              ? "按人物档案统计姓名和别名。跳过单字和多人共用的称呼，昵称与敬称请结合语境判断。"
                              : near
                                ? "跨章比较相邻字对的重合程度，忽略标点与空白。完全重复的段落见「重复段落」。"
                                : "按段查找重复文字，忽略空白，保留标点。可将原文带入待核对批注。"
                            : style
                              ? "按规则检查常见表达，命中仅供核对。"
                              : isWord
                                ? "按中文分词统计，专有名词可能拆开。"
                                : "查找连续重复文字，不跨标点和段落。")}
                </small>
                <div className="proofColumns">
                  <div className="proofSide">
                    <input
                      type="search"
                      placeholder="筛选结果"
                      aria-label="筛选检查结果"
                      value={filter}
                      onChange={(e) => search(e.target.value)}
                    />
                    <div className="scroll">
                      {groups.map(({ g, i }) => (
                        <button
                          className="proofTerm"
                          key={i}
                          aria-pressed={i === active?.i}
                          onClick={() => pick(i)}
                        >
                          <span>{g.text}</span>
                          <b>
                            {g.score !== undefined ? `${g.score}%` : g.count}
                          </b>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="proofDetails">
                    {active && consistency ? (
                      <ConsistencyHits
                        key={`${p.token}:${active.i}`}
                        group={active.g}
                        index={active.i}
                        stale={p.stale}
                        token={p.token!}
                        kind={checkKind}
                      />
                    ) : active ? (
                      <>
                        <div className="proofLine">
                          <h3>
                            {active.g.text} · {active.g.count} 次
                          </h3>
                          {!consistency && !extension && (
                            <>
                              <button
                                disabled={p.stale}
                                className="proofIgnore"
                                onClick={() =>
                                  send({
                                    type: "proofIgnore",
                                    value: active.g.text,
                                    ignore: true,
                                  })
                                }
                              >
                                本书忽略
                              </button>
                              <button
                                className="reviewHits"
                                disabled={p.stale}
                                onClick={() => {
                                  if (style)
                                    check(["套路化表达", "过度解释与结尾"]);
                                  example(active.g);
                                  open("AI 审稿");
                                }}
                              >
                                请 AI 审读
                              </button>
                            </>
                          )}
                        </div>
                        {active.g.count > 20 && <small>显示前 20 处</small>}
                        <div className="scroll">
                          {active.g.hits.map((h, j) => (
                            <button
                              className="proofHit"
                              disabled={p.stale}
                              key={j}
                              onClick={() =>
                                send({
                                  type: "proofJump",
                                  group: active.i,
                                  hit: j,
                                  token: p.token!,
                                })
                              }
                            >
                              <small>
                                {h.title} <ArrowUpRight />
                              </small>
                              {h.left}
                              <mark>{h.text}</mark>
                              {h.right}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="empty">
                        {found
                          ? consistency || extension
                            ? filter
                              ? "没有符合筛选条件的结果。"
                              : "本次检查未发现需要核对的内容。"
                            : "暂无匹配，试试降低检查门槛。"
                          : "点击本地检查查看结果。"}
                      </div>
                    )}
                  </div>
                </div>
                {!consistency && !extension && p.ignored.length > 0 && (
                  <details className="proofIgnored">
                    <summary>本书已忽略 · {p.ignored.length}</summary>
                    {p.ignored.map((value) => (
                      <button
                        key={value}
                        onClick={() =>
                          send({ type: "proofIgnore", value, ignore: false })
                        }
                      >
                        {value} · 恢复
                      </button>
                    ))}
                  </details>
                )}
              </>
            )}
          </>
        )}
      </div>
    </ToolFrame>
  );
}
