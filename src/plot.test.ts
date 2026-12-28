import { stageProgress } from "./stages";
import {
  auditInput,
  parseAudit,
  runStatus,
  recordRun,
  currentDay,
  dayDelta,
  type Run,
} from "./plotAudit";
import { lookup, takeResources } from "./lookup";
import { newThread, post, type Library } from "./chatModel";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { parseNovel } from "./importText";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import {
  emptyEvent,
  emptyPlot,
  hookList,
  plotChapters,
  applyPlot,
  continuity,
  ordered,
  validPlot,
  eventFacts,
  plotInputs,
  parseProposals,
  mergeProposals,
  isStale,
  getImports,
  quoteState,
  type PlotData,
  type PlotEvent,
} from "./plot";
import { newStudio } from "./studio";
function sample() {
  return parseNovel(
    "第一卷 夜航\n第1章 来信\n林初收到了铜扣。\n第二章 登船\n她登上了渡船。\n第二卷 调查\n第三章 重逢\n她认出铜扣。\n第四章 归家\n天已亮。",
    "雾港纪事",
  );
}
const b = sample(),
  chapters = plotChapters(b),
  [a, c, d, e] = chapters.map((ch) => ch.id);
function add(data: PlotData, ev: PlotEvent, list: string[] = []) {
  return applyPlot(
    data,
    { type: "plot", op: "event", event: ev, newLines: list },
    chapters,
  );
}
const hook: PlotEvent = {
  ...emptyEvent(a, "埋设"),
  title: "铜扣",
  due: d,
  quote: "林初收到了铜扣。",
  truth: "隐藏真相",
  plan: "隐藏计划",
};
const first = add(emptyPlot(), hook, ["主线", "身世"]);
const step: PlotEvent = {
  ...emptyEvent(c, "推进"),
  title: "发现花纹",
  parent: hook.id,
};
test("伏笔跨卷推进与回收，提醒随目录移动，关联中的伏笔不可删除", () => {
  const active = add(first, step);
  assert.equal(hookList(active, chapters, d)[0].alert, "本章回收");
  assert.equal(hookList(active, chapters, e)[0].alert, "逾期 1 章");
  assert.equal(
    hookList(active, [chapters[0], chapters[1], chapters[3], chapters[2]], e)[0]
      .alert,
    "",
  );
  assert.throws(() =>
    applyPlot(active, { type: "plot", op: "delete", id: hook.id }, chapters),
  );
  const end = { ...emptyEvent(d, "回收"), title: "开启门锁", parent: hook.id };
  const done = add(active, end);
  assert.equal(hookList(done, chapters, e)[0].status, "已回收");
  assert.equal(hookList(done, chapters, e)[0].alert, "");
  assert.throws(() => add(done, { ...end, id: "duplicate" }));
  assert.equal(
    hookList(
      applyPlot(done, { type: "plot", op: "delete", id: end.id }, chapters),
      chapters,
      e,
    )[0].status,
    "推进中",
  );
});
test("未来章序、停滞与缺失章节可核查，不覆盖原事件", () => {
  const data = add(
    { ...first, idle: 2 },
    { ...first.events[0], goal: "10", due: "" },
  );
  assert.equal(hookList(data, chapters, d)[0].alert, "2 章未推进");
  assert.equal(continuity(data, chapters, e).filter((x) => x.line).length, 2);
  assert.match(continuity(first, chapters.slice(1), e)[0].message, /移除/);
  assert.equal(
    hookList(add(data, { ...data.events[0], dropped: true }), chapters, d)[0]
      .alert,
    "",
  );
  assert.equal(first.events[0].due, d);
});
test("同一事件关联多条剧情线，删线保留其他关联和事件，拒绝重名", () => {
  assert.equal(first.lines.length, 2);
  assert.equal(first.events[0].lines.length, 2);
  const reduced = applyPlot(
    first,
    { type: "plot", op: "removeLine", id: first.lines[0].id },
    chapters,
  );
  assert.equal(reduced.events[0].id, hook.id);
  assert.deepEqual(reduced.events[0].lines, [first.lines[1].id]);
  assert.throws(() =>
    applyPlot(
      first,
      { type: "plot", op: "line", line: { ...first.lines[0], id: "xyz" } },
      chapters,
    ),
  );
});
test("时间轴区分插叙和目录顺序，未知日序放末尾，相同时刻异地提醒", () => {
  const data = emptyPlot();
  data.events = [
    {
      ...emptyEvent(a),
      title: "登船",
      day: "1",
      clock: "10:00",
      actors: ["林初"],
      place: "码头",
    },
    { ...emptyEvent(c), title: "回忆", day: "-2" },
    {
      ...emptyEvent(d),
      title: "会面",
      day: "1",
      clock: "10:00",
      actors: ["林初"],
      place: "帝都",
    },
    { ...emptyEvent(e), title: "后续" },
  ];
  assert.deepEqual(
    ordered(data, chapters, true).map((x) => x.title),
    ["回忆", "登船", "会面", "后续"],
  );
  assert.equal(ordered(data, chapters)[0].title, "登船");
  assert.match(continuity(data, chapters, d)[0].title, /同时异地/);
  data.events[2].clock = "";
  assert.equal(continuity(data, chapters, d).length, 0);
});
test("剧情提取仅取所选正文或已确认记忆，旧源拦截、去重、人工审核和隐私隔离", () => {
  const book = sample();
  book.plot = first;
  const ch = plotChapters(book)[0];
  book.memories = {
    ["chapter:" + ch.id]: {
      confirmed: {
        stamp: ch.stamp,
        fields: { 剧情摘要: "旧信线索", 作者设定: "作者秘密" },
      },
      pending: { stamp: ch.stamp, fields: { 剧情摘要: "候选秘密" } },
    },
  };
  const tasks = plotInputs(book, ch.id, book.chapters[2].id!, "记忆");
  assert.equal(tasks.length, 1);
  assert.doesNotMatch(
    JSON.stringify(tasks[0].messages),
    /作者秘密|候选秘密|隐藏真相|登上了渡船/,
  );
  const task = plotInputs(book, ch.id, ch.id, "正文")[0];
  const parsed = parseProposals(
    JSON.stringify([
      {
        title: "一封信",
        detail: "收到铜扣",
        kind: "埋设",
        quote: "伪造原句",
        actors: ["林初"],
        lines: ["主线"],
        day: "昨天",
        clock: "25:50",
      },
    ]),
    task,
  );
  assert.equal(parsed[0].event.quote, "");
  assert.equal(parsed[0].event.clock, "");
  assert.equal(parsed[0].event.day, "");
  const pending = mergeProposals(mergeProposals(emptyPlot(), parsed), parsed);
  assert.equal(pending.proposals.length, 1);
  assert(!pending.events.length);
  const action = {
    type: "plot" as const,
    op: "event" as const,
    event: parsed[0].event,
    candidate: parsed[0].event.id,
    newLines: parsed[0].suggested,
  };
  const accepted = applyPlot(pending, action, plotChapters(book));
  assert.equal(accepted.events.length, 1);
  assert.equal(accepted.lines.length, 1);
  assert.equal(accepted.proposals.length, 0);
  book.chapters[0].text = "已改稿";
  assert(isStale(parsed[0], plotChapters(book)));
  assert.throws(() => applyPlot(pending, action, plotChapters(book)));
  assert.throws(() => parseProposals("bad", task));
  assert.equal(plotInputs(book, ch.id, ch.id, "记忆").length, 0);
  const text = eventFacts(first, chapters, [hook.id]);
  assert.match(text, /铜扣/);
  assert.doesNotMatch(text, /隐藏真相|隐藏计划|林初收到了/);
});
test("工坊旧伏笔复制一次，原始收藏保留，重复的原句不会错误定位", () => {
  const book = sample();
  book.studio = newStudio();
  book.studio.cards.push({
    id: "a",
    kind: "收藏",
    category: "伏笔",
    text: "藏在信里。",
    title: "铜扣",
    enabled: false,
    origin: { label: "旧信", chapter: book.chapters[0].id, quote: "铜扣" },
  });
  const seed = getImports(book, emptyPlot())[0];
  const next = applyPlot(
    emptyPlot(),
    { type: "plot", op: "event", event: seed.event, newLines: [] },
    plotChapters(book),
  );
  assert.equal(getImports(book, next).length, 0);
  assert.equal(book.studio.cards.length, 1);
  book.chapters[0].text += "铜扣";
  assert.equal(quoteState(book, next).length, 1);
});
test("旧书兼容，剧情跟随整库备份，损坏关联拒绝恢复", (t) => {
  assert(validPlot(undefined));
  assert(validPlot(first));
  assert(!validPlot({ ...first, events: [step] }));
  const temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "plot-"));
  t.after(() => temp.remove());
  const file = path.join(temp.path, b.id + ".json");
  fs.writeFileSync(file, JSON.stringify({ ...b, plot: first }));
  assert.deepEqual(
    JSON.parse(unpackLibrary(packLibrary(temp.path))[0].bytes.toString()).plot,
    first,
  );
  fs.writeFileSync(
    file,
    JSON.stringify({ ...b, plot: { ...first, lines: [] } }),
  );
  assert.throws(() => packLibrary(temp.path));
});

test("先提取后手记与先手记后提取都只保留一条，跨稿件和不同时刻不合并", () => {
  const input = plotInputs(b, a, a, "正文")[0];
  const pending = parseProposals(
    JSON.stringify([{ ...hook, detail: "信中有铜扣" }]),
    input,
  );
  const event = { ...hook, detail: "信中有铜扣" };
  const manual = add(mergeProposals(emptyPlot(), pending), event);
  assert.equal(manual.proposals.length, 0);
  assert.equal(mergeProposals(manual, pending).proposals.length, 0);
  assert.throws(() => add(manual, { ...event, id: "same" }), /相同/);
  assert.equal(
    add(manual, { ...event, id: "rough", rough: true }).events.length,
    2,
  );
  const early = add(emptyPlot(), { ...event, clock: "08:00" });
  assert.equal(
    add(early, { ...event, id: "late", clock: "19:00" }).events.length,
    2,
  );
  assert.equal(
    continuity(manual, chapters.slice(1), c).filter((w) => w.id === hook.id)
      .length,
    1,
  );
});
test("待审核的额外证据经确认后补入原伏笔，保留计划、原标识和后续节点", () => {
  const event = { ...hook, detail: "一枚铜扣" };
  const input = plotInputs(b, a, a, "正文")[0];
  const [p] = parseProposals(
    JSON.stringify([{ ...event, actors: ["林初"], lines: ["身世"] }]),
    input,
  );
  const manual = add(add(mergeProposals(emptyPlot(), [p]), event), step);
  assert.equal(manual.proposals.length, 1);
  const updated = applyPlot(
    manual,
    {
      type: "plot",
      op: "event",
      event: p.event,
      candidate: p.event.id,
      newLines: p.suggested,
    },
    chapters,
  );
  assert.equal(updated.events.length, 2);
  assert.equal(updated.events[0].id, hook.id);
  assert.equal(updated.events[0].truth, hook.truth);
  assert.deepEqual(updated.events[0].actors, ["林初"]);
  assert.equal(updated.lines.length, 1);
  assert(validPlot(updated));
  assert.equal(updated.proposals.length, 0);
  assert.equal(manual.events[0].actors.length, 0);
});
test("旧收藏有唯一完整匹配时复用原伏笔，不同引文或没有来源时仍供核对", () => {
  const story = { ...b, studio: newStudio() };
  const e = { ...hook, detail: "罗盘上的铜扣" };
  const card = {
    id: "card1",
    kind: "收藏" as const,
    enabled: false,
    category: "伏笔",
    title: e.title,
    text: e.detail,
    origin: { label: "来信", chapter: a, quote: e.quote },
  };
  story.studio.cards = [
    card,
    { ...card, id: "card2", origin: { ...card.origin, quote: "另一处" } },
    { ...card, id: "card3", origin: undefined },
  ];
  const plot = add(emptyPlot(), e);
  assert.deepEqual(
    getImports(story, plot).map((x) => x.event.origin),
    ["card:card2", "card:card3"],
  );
});

test("本书资料按别名匹配，限定卷章且过滤私密记忆、隐藏计划、未保存随笔和过期摘录", () => {
  const story = {
    ...b,
    plot: first,
    collections: {
      world: [],
      people: [
        {
          id: "p",
          title: "林初",
          content: "在渡口",
          rules: { aliases: "小初，Lin" },
        },
      ],
      ideas: [
        {
          id: "i",
          title: "小初",
          content: "已保存",
          draft: { title: "草稿", content: "未提交私密" },
        },
      ],
    },
    memories: {
      ["chapter:" + a]: {
        confirmed: {
          stamp: chapters[0].stamp,
          fields: { 剧情摘要: "林初收到信", 作者设定: "不可发送" },
        },
      },
    },
  };
  const t = newThread();
  t.posts.push(post("user", { text: "林初是谁？" }));
  const lib: Library = { version: 1, active: t.id, threads: [t] };
  const q = { term: "lin", kind: "", scope: "" };
  const results = lookup(story, lib, q);
  assert.deepEqual(
    new Set(results.map((r) => r.kind)),
    new Set(["正文", "人物", "随笔", "记忆", "伏笔", "对话"]),
  );
  assert.equal(results.filter((r) => r.kind === "伏笔").length, 1);
  const keys = results.map((r) => r.key);
  assert.doesNotMatch(
    takeResources(story, lib, q, keys),
    /隐藏真相|隐藏计划|不可发送|未提交私密/,
  );
  assert.deepEqual(lookup(story, lib, { ...q, scope: "c:" + c }), []);
  story.collections.people[0].content = "改动资料";
  assert.throws(() => takeResources(story, lib, q, keys));
});
test("跨章追踪只附已登记前章事实，拒绝模型伪造关联，前章伏笔改动后建议过期", () => {
  const story = { ...b, plot: add(first, step) };
  const input = plotInputs(story, d, d, "正文", true)[0];
  const data = JSON.stringify(input.messages);
  assert.match(data, /发现花纹/);
  assert.doesNotMatch(data, /隐藏真相|隐藏计划|天已亮/);
  const raw = (parent: string) =>
    JSON.stringify([
      {
        kind: "回收",
        parent,
        title: "打开暗门",
        detail: "铜扣生效",
        reason: "花纹对应门锁",
      },
    ]);
  const [proposal] = parseProposals(raw(hook.id), input);
  assert.equal(proposal.event.kind, "回收");
  assert.equal(proposal.event.parent, hook.id);
  assert(!isStale(proposal, plotChapters(story)));
  assert.equal(parseProposals(raw("bad"), input)[0].event.parent, "");
  assert.equal(plotInputs(story, a, a, "正文", true)[0].hooks.length, 0);
  story.plot = add(story.plot, { ...step, title: "修改前章证据" });
  assert(isStale(proposal, plotChapters(story)));
});
test("专项审查逐字验证前后文，不发送粗稿、后文或回收计划，拒绝伪证", () => {
  const story = { ...b, plot: first };
  const input = auditInput(story, c, ["认知"]);
  assert.doesNotMatch(
    JSON.stringify(input.messages),
    /天已亮|隐藏真相|隐藏计划|她认出铜扣/,
  );
  const row = {
    kind: "认知",
    problem: "知情存疑",
    quote: "她登上了渡船。",
    prior: a,
    before: "林初收到了铜扣。",
    advice: "交代来源",
  };
  assert.equal(
    parseAudit(JSON.stringify([row, row, { ...row, quote: "凭空编造" }]), input)
      .length,
    1,
  );
  assert.throws(() =>
    parseAudit(JSON.stringify([{ ...row, prior: e }]), input),
  );
  assert.throws(() =>
    parseAudit(JSON.stringify([{ ...row, before: "虚构引文" }]), input),
  );
  assert.throws(() => parseAudit("{}", input));
  assert.deepEqual(parseAudit("[]", input), []);
});
test("审查历史保留有意安排，前文和本章分别过期，后文改动不影响前章", () => {
  const story = { ...b, chapters: b.chapters.map((ch) => ({ ...ch })) };
  const ch = plotChapters(story)[1];
  const run: Run = {
    chapter: c,
    source: "审查",
    kinds: ["人物"],
    stamp: ch.stamp,
    context: ch.context!,
    at: 123,
    count: 1,
    issues: [
      {
        id: "old",
        kind: "人物",
        problem: "疑点",
        quote: "她登上了渡船。",
        prior: a,
        before: "林初收到了铜扣。",
        advice: "补充说明",
        state: "有意安排",
      },
    ],
  };
  const again = recordRun(recordRun(first, run), {
    ...run,
    at: 124,
    issues: [{ ...run.issues[0], id: "new", state: "待核对" }],
  });
  assert(validPlot(again));
  assert.equal(again.runs?.[0].issues[0].state, "有意安排");
  assert.equal(again.runs?.[0].previous?.length, 1);
  assert.equal(runStatus(run, ch, ["时间"]), "检查项未覆盖");
  story.chapters[3].text = "另一个结尾";
  assert.equal(runStatus(run, plotChapters(story)[1]), "已完成");
  story.chapters[0].text = "第一章改稿";
  assert.equal(runStatus(run, plotChapters(story)[1]), "关联资料已变动");
  story.chapters[1].text = "第二章改稿";
  assert.equal(runStatus(run, plotChapters(story)[1]), "来源已变动");
});
test("物品按事件保存，日序允许负数、持续事件校验和期限到期解除", () => {
  const event = {
    ...hook,
    day: "-3",
    endDay: "0",
    deadline: "1",
    items: [{ name: "铜扣", holder: "林初", state: "完好", place: "口袋" }],
  };
  const data = add(add(emptyPlot(), event), { ...step, day: "3" });
  assert.equal(currentDay(data.events, chapters, a), "-3");
  assert.equal(dayDelta("1", "-3"), "还有 4 天");
  assert(
    continuity(data, chapters, c).some((w) =>
      w.message.includes("期限已过 2 天"),
    ),
  );
  assert(
    !continuity(add(data, { ...event, fulfilled: true }), chapters, c).some(
      (w) => w.message.includes("期限已过"),
    ),
  );
  assert.match(eventFacts(data, chapters, [hook.id]), /完好/);
  assert.throws(() => add(data, { ...event, endDay: "-4" }));
  assert.throws(() =>
    add(data, { ...event, items: [...event.items, ...event.items] }),
  );
});

const plannedLine = {
  ...first.lines[0],
  stages: [
    {
      id: "stage",
      title: "破晓前",
      goal: "机密走向",
      nodes: [
        { id: "n1", chapter: a, title: "取得信物", event: hook.id },
        { id: "n2", chapter: d, title: "未来计划细节", event: "" },
      ],
    },
  ],
};
const planned = applyPlot(
  first,
  { type: "plot", op: "line", line: plannedLine },
  chapters,
);
test("阶段计划独立于事件、AI 事实和检索结果，旧剧情线与整库备份兼容", (t) => {
  assert(validPlot(first));
  assert(validPlot(planned));
  assert.equal(planned.events.length, 1);
  assert.equal(stageProgress(plannedLine, planned.events, chapters).done, 1);
  const story = { ...b, plot: planned };
  assert.doesNotMatch(
    eventFacts(planned, chapters, [hook.id]),
    /未来计划细节|机密走向/,
  );
  assert.doesNotMatch(
    JSON.stringify(auditInput(story, d, ["因果"]).messages),
    /未来计划细节|机密走向/,
  );
  assert.deepEqual(
    lookup(story, null, { term: "未来计划细节", scope: "", kind: "" }),
    [],
  );
  const dir = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "stages-"));
  t.after(() => dir.remove());
  fs.writeFileSync(path.join(dir.path, b.id + ".json"), JSON.stringify(story));
  assert.deepEqual(
    JSON.parse(unpackLibrary(packLibrary(dir.path))[0].bytes.toString()).plot
      .lines[0].stages,
    plannedLine.stages,
  );
});
test("计划转为事件后进度联动，移除关联与删除会恢复待写，保留共享线", () => {
  const event = {
    ...emptyEvent(d),
    title: "开锁",
    lines: first.lines.map((l) => l.id),
  };
  const update = {
    type: "plot" as const,
    op: "event" as const,
    event,
    newLines: [],
    planLink: { line: plannedLine.id, node: "n2" },
  };
  const next = applyPlot(planned, update, chapters);
  const progress = (p: PlotData) =>
    stageProgress(p.lines[0], p.events, chapters);
  assert.equal(progress(next).done, 2);
  assert.equal(progress(next).current, undefined);
  assert.equal(progress(planned).done, 1);
  assert.equal(progress(add(next, { ...event, rough: true })).done, 1);
  assert.equal(
    progress(add(next, { ...event, lines: [first.lines[1].id] })).done,
    1,
  );
  const deleted = applyPlot(
    next,
    { type: "plot", op: "delete", id: event.id },
    chapters,
  );
  assert.equal(progress(deleted).done, 1);
  assert.equal(progress(deleted).current, "stage");
  const oneLine = applyPlot(
    next,
    { type: "plot", op: "removeLine", id: plannedLine.id },
    chapters,
  );
  assert.equal(oneLine.events.length, 2);
  assert.equal(oneLine.events[1].lines[0], first.lines[1].id);
  assert.throws(() => applyPlot(next, update, chapters));
  assert.throws(() =>
    applyPlot(planned, { ...update, event: { ...event, lines: [] } }, chapters),
  );
});
test("同一剧情线拒绝失效引用及重复节点，章节移除不会算成已写", () => {
  const [stage] = plannedLine.stages;
  const [node] = stage.nodes;
  for (const nodes of [
    [node, node],
    [node, { ...node, id: "other" }],
    [{ ...node, event: "lost" }],
    [{ ...node, title: "" }],
  ])
    assert(
      !validPlot({
        ...first,
        lines: [
          { ...plannedLine, stages: [{ ...stage, nodes }] },
          first.lines[1],
        ],
      }),
    );
  assert.equal(
    stageProgress(plannedLine, planned.events, chapters.slice(1)).done,
    0,
  );
});
