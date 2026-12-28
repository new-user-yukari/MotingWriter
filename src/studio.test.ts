import {
  analyze,
  proofParts,
  sameParts,
  reviewDraft,
  reviewPreferences,
  type ProofOptions,
} from "./proof";
import {
  acceptLore,
  combineEntries,
  entryStamp,
  linkedCards,
  matchingEntries,
  routeFindings,
} from "./analysisReview";
import { resolvePicks } from "./chatSources";
import {
  plotChapters,
  applyPlot,
  emptyPlot,
  getImports,
  validPlot,
  mergeProposals,
  plotInputs,
  parseProposals,
} from "./plot";
import { validMemories } from "./memory";

import test from "node:test";
import assert from "node:assert/strict";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import {
  newStudio,
  validStudio,
  studioRefs,
  parseFindings,
  scanPlan,
  summaryHint,
  type Scan,
} from "./studio";
import {
  summaryPlan,
  post,
  firstReading,
  newThread,
  planChat,
} from "./chatModel";
import { makePlan, selectedReferences, contextFor, type Task } from "./ai";
import { parseNovel } from "./importText";
import { defaultPreset } from "./prompts";
import { rewriteTarget, rewriteTransaction } from "./rewrite";
import { routeFor } from "./profiles";
function book() {
  const b = parseNovel(
    "第一章 信\n上一章原稿。\n第二章 雾\n岸上的灯在移动。\n第三章 后文\n秘密答案。",
    "雾港",
  );
  b.index = 1;
  b.studio = newStudio();
  return b;
}
const task: Task = {
  style: "细纲生成",
  goal: 3000,
  tolerance: 10,
  requirement: "",
  previous: 0,
  refs: [],
  picked: [],
  studio: true,
};
test("分析范围只取指定正文，忽略模型虚构引文和未选类别", () => {
  const b = book(),
    id = b.chapters[1].id!;
  b.tools = { outline: "不公开的大纲" };
  b.chapters[1].rough = { text: "未定的粗稿", body: { type: "doc" } };
  const selection: Scan = {
    start: id,
    end: id,
    kinds: ["文风"],
    detail: "标准",
  };
  const plans = scanPlan(b, selection);
  assert.equal(plans.length, 1);
  assert.doesNotMatch(
    JSON.stringify(plans[0].messages),
    /不公开|未定的粗稿|秘密答案|上一章原稿/,
  );
  const f = parseFindings(
    '```json\n[{"kind":"文风","title":"节奏","text":"干净","quote":"凭空捏造"},{"kind":"人物","title":"甲","text":"无关"}]\n```',
    plans[0],
    selection.kinds,
  );
  assert.equal(f.length, 1);
  assert.equal(f[0].quote, "");
  assert.throws(() => parseFindings("not JSON", plans[0], selection.kinds));
  assert.throws(() => scanPlan(b, { ...selection, start: b.chapters[2].id! }));
});
test("创作只发送主动启用的样本和规则，收藏、反馈原句及旧草稿隔离", () => {
  const b = book(),
    s = b.studio!;
  assert(!studioRefs(b));
  s.cards = [
    {
      id: "x",
      title: "习惯",
      kind: "喜欢",
      enabled: true,
      category: "对白",
      text: "保留称呼变化",
      origin: { label: "甲", quote: "只供查看的原句" },
    },
    {
      id: "y",
      kind: "收藏",
      title: "想法",
      enabled: true,
      text: "收藏机密",
      category: "",
    },
    {
      id: "z",
      kind: "文风样本",
      title: "旧样本",
      text: "关闭的样本",
      category: "",
      enabled: false,
    },
  ];
  s.direction.previous = true;
  s.direction.choices.推进速度 = "慢速";
  s.direction.choices.冲突强度 = "激烈";
  const json = JSON.stringify(
    selectedReferences(b, contextFor(b, task.style), task),
  );
  for (const text of ["保留称呼变化", "上一章原稿", "慢速", "激烈"])
    assert(json.includes(text));
  assert.doesNotMatch(json, /收藏机密|只供查看|关闭的样本/);
  assert(
    !JSON.stringify(
      selectedReferences(b, contextFor(b, task.style), {
        ...task,
        studio: false,
      }),
    ).includes("保留称呼变化"),
  );
  assert(
    !JSON.stringify(
      planChat(b, [], newThread(), defaultPreset, "看看").messages,
    ).includes("保留称呼变化"),
  );
});
test("自定义总结只在指定的手动任务使用，初读不出现作者设置", () => {
  const b = book(),
    spec = { instruction: "机密提示", detail: "简洁" as const, length: "360" };
  assert.match(summaryHint(spec), /360/);
  const a = newThread(),
    r = firstReading(b, b.chapters[1].id!);
  for (const t of [a, r]) t.posts.push(post("user", { text: "切换话题" }));
  assert.match(summaryPlan(a, spec).messages[0].content, /机密提示/);
  assert.doesNotMatch(summaryPlan(r, spec).messages[0].content, /机密提示/);
});
test("无工坊字段的旧书兼容，拒绝异常设置和损坏的偏好条目", () => {
  assert(validStudio(undefined));
  const s = newStudio();
  assert(validStudio(s));
  s.summaries.章节 = { instruction: "", detail: "简洁", length: "-10" };
  assert(!validStudio(s));
  delete s.summaries.章节;
  s.direction.rules = ["无效选项"];
  assert(!validStudio(s));
});
test("局部改写只替换选段，保留段外标记，原批注进入待确认，追加保留原文", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+", attrs: { detached: { default: null } } },
      paragraph: { content: "text*" },
      text: {},
    },
    marks: { note: { attrs: { uid: {}, memo: {} } }, strong: {} },
  });
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [
      schema.text("前", [schema.mark("strong")]),
      schema.text("原文", [schema.mark("note", { uid: "a", memo: "待办" })]),
      schema.text("后"),
    ]),
  ]);
  const ed = {
    state: EditorState.create({ doc }),
    isDestroyed: false,
  } as unknown as Editor;
  const target = rewriteTarget(ed, 2, 4, false, book(), [
    { uid: "a", memo: "待办", from: 2, to: 4 },
  ]);
  const updated = rewriteTransaction(target, "替换\n新段", false).doc;
  assert.equal(
    updated.textBetween(0, updated.content.size, "\n"),
    "前替换\n新段后",
  );
  assert(updated.rangeHasMark(1, 2, schema.marks.strong));
  assert.equal(updated.attrs.detached[0].memo, "待办");
  const kept = rewriteTransaction(target, "再写一段", true).doc;
  assert.equal(
    kept.textBetween(0, kept.content.size, "\n"),
    "前原文后\n再写一段",
  );
  assert(kept.rangeHasMark(2, 4, schema.marks.note));
  assert.throws(
    () => rewriteTransaction({ ...target, doc: updated }, "新", false),
    /变化/,
  );
});
test("小说分析和局部改写使用各自指定的任务模型", () => {
  const profiles = ["q", "w", "s"].map((id) => ({
    id,
    model: id,
    name: id,
    secret: "",
    url: "",
    sampling: {},
  }));
  const config = {
    profiles,
    version: 1 as const,
    routes: { primary: "q", chat: "", creation: "w", summary: "s", backup: "" },
  };
  assert.equal(routeFor(config, "小说分析").id, "s");
  assert.equal(routeFor(config, "局部改写").id, "w");
});

test("工坊同章混合分析只生成一组候选，重复分析和剧情提取共用审核记录", () => {
  const b = book(),
    id = b.chapters[1].id!;
  const scan: Scan = {
    start: id,
    end: id,
    kinds: ["剧情", "人物", "伏笔"],
    detail: "标准",
  };
  const t = scanPlan(b, scan)[0];
  const found = parseFindings(
    JSON.stringify([
      { kind: "剧情", title: "渡船", text: "灯在移动" },
      {
        kind: "伏笔",
        title: "灯",
        text: "灯在移动",
        quote: "岸上的灯在移动。",
      },
      { kind: "人物", title: "船夫", text: "在渡船上" },
      { kind: "人物", title: "船夫", text: "在渡船上" },
    ]),
    t,
    scan.kinds,
  );
  for (let i = 0; i < 2; i++) {
    const { studio, extras } = routeFindings(b, found, () => false);
    Object.assign(b, extras, { studio });
    assert.equal(studio.findings.length, 1);
    assert.equal(studio.cards.length, 0);
    assert.equal(b.plot?.proposals.length, 1);
    assert.equal(b.plot?.events.length, 0);
    assert.equal(
      b.memories?.["chapter:" + id].pending?.fields.剧情摘要,
      "灯在移动",
    );
    assert(!b.memories?.["chapter:" + id].confirmed);
    assert(
      validPlot(b.plot) && validMemories(b.memories) && validStudio(studio),
    );
  }
  const input = plotInputs(b, id, id, "正文")[0];
  const more = parseProposals(
    '[{"kind":"埋设","title":"灯","detail":"灯在移动","actors":["船夫"],"lines":["夜航"]}]',
    input,
  );
  b.plot = mergeProposals(b.plot!, more);
  assert.equal(b.plot.proposals.length, 1);
  assert.deepEqual(b.plot.proposals[0].suggested, ["夜航"]);
  assert.deepEqual(b.plot.proposals[0].event.actors, ["船夫"]);
  const e = b.plot!.proposals[0].event;
  assert.equal(e.quote, "岸上的灯在移动。");
  b.plot = applyPlot(
    b.plot!,
    { type: "plot", op: "event", event: e, candidate: e.id, newLines: [] },
    plotChapters(b),
  );
  assert.equal(
    routeFindings(b, found, () => false).extras.plot!.proposals.length,
    0,
  );
});
test("分析摘要不覆盖手写候选和正在编辑的记忆，不把过期事实重新标为有效", () => {
  const b = book(),
    chapter = b.chapters[1].id!,
    key = "chapter:" + chapter;
  const f = {
    kind: "剧情" as const,
    id: "a",
    title: "灯",
    text: "亮了",
    chapter,
    stamp: "new",
    quote: "",
  };
  for (const busy of [true, false]) {
    b.memories = busy
      ? {}
      : { [key]: { pending: { stamp: "new", fields: { 剧情摘要: "手写" } } } };
    const r = routeFindings(b, [f], () => busy);
    assert(!r.extras.memories);
    assert.equal(r.studio.findings[0].text, "亮了");
  }
  b.memories = {
    [key]: {
      confirmed: {
        stamp: "old",
        fields: { 人物状态变化: "旧情节", 作者设定: "秘密" },
      },
    },
  };
  const p = routeFindings(b, [f], () => false).extras.memories![key];
  assert.deepEqual(p.pending?.fields, { 剧情摘要: "亮了", 作者设定: "秘密" });
  assert.equal(p.confirmed?.stamp, "old");
});
test("人物与世界观按姓名或别名合并，重复段落只保留一次，旧预览不能覆盖新编辑", () => {
  const original = {
    id: "original",
    title: "林初",
    content: "在渡口",
    rules: { identity: "医师", aliases: "阿初，初姐" },
  };
  const entries = { people: [original], world: [], ideas: [] };
  assert.equal(matchingEntries(entries.people, "初姐")[0], original);
  assert.throws(() => acceptLore(entries, "people", "阿初", "新内容"));
  const target = { id: original.id, stamp: entryStamp(original) };
  const merged = acceptLore(entries, "people", "阿初", "丢了船票", target);
  assert.equal(merged.people.length, 1);
  assert.equal(merged.people[0].title, "林初");
  assert.equal(merged.people[0].rules, original.rules);
  assert.equal(merged.people[0].content, "在渡口\n\n丢了船票");
  assert.equal(original.content, "在渡口");
  assert.throws(() => acceptLore(merged, "people", "林初", "新消息", target));
  assert.equal(
    acceptLore(merged, "people", "林初", "在渡口", {
      ...target,
      stamp: entryStamp(merged.people[0]),
    }),
    merged,
  );
  assert.equal(acceptLore(merged, "world", "林初", "同名地点").world.length, 1);
});
test("旧资料合并拒绝冲突和停用条目，兼容的引用去重，恢复独立条目后不重定向", () => {
  const a = {
      id: "a",
      title: "渡船",
      content: "铜铃",
      rules: { aliases: "木船" },
    },
    b = {
      id: "b",
      title: "渡船",
      content: "第三响",
      rules: { aliases: "小船", category: "物品" },
    };
  assert(!combineEntries(a, { ...b, title: "渡口" }));
  assert(!combineEntries(a, { ...b, rules: { enabled: false } }));
  assert(!combineEntries({ ...a, rules: { category: "人" } }, b));
  const merged = combineEntries(a, b)!;
  assert.equal(merged.content, "铜铃\n\n第三响");
  assert.equal(merged.rules?.aliases, "木船、小船");
  const story = book();
  story.collections = { people: [], world: [merged], ideas: [] };
  assert.deepEqual(resolvePicks(story, ["world:b", "world:a"]), ["world:a"]);
  const thread = newThread();
  thread.auto = false;
  thread.picked = ["world:b", "world:a"];
  const prompt = JSON.stringify(
    planChat(story, [], thread, defaultPreset, "看看").messages,
  );
  assert.equal(prompt.split("第三响").length, 2);
  story.collections.world.push(b);
  assert.deepEqual(resolvePicks(story, ["world:b"]), ["world:b"]);
});
test("收藏导入后显示剧情最新版，原收藏留作快照，移除事件后重新可用", () => {
  const b = book();
  b.studio!.cards.push({
    id: "bookmark",
    title: "旧名",
    text: "原说明",
    category: "伏笔",
    kind: "收藏",
    enabled: false,
  });
  const { event } = getImports(b, emptyPlot())[0];
  b.plot = applyPlot(
    emptyPlot(),
    {
      type: "plot",
      op: "event",
      event: { ...event, title: "新名", detail: "新说明", truth: "不展示" },
      newLines: [],
    },
    plotChapters(b),
  );
  assert.deepEqual(linkedCards(b), [
    { card: "bookmark", title: "新名", text: "新说明" },
  ]);
  assert.equal(b.studio!.cards[0].text, "原说明");
  b.plot = emptyPlot();
  assert.equal(linkedCards(b).length, 0);
  assert.equal(getImports(b, b.plot)[0].event.title, "旧名");
});
test("文风样本、上章结尾、指定引用和智能分配只发送一次上章正文，同一写作偏好只发一次", () => {
  const b = book();
  b.studio!.direction.previous = true;
  for (const id of ["1", "2"])
    b.studio!.cards.push({
      id,
      title: "用词",
      text: "少用口头禅",
      kind: "避开",
      category: "",
      enabled: true,
    });
  for (const smartLimit of [0, 8000])
    for (const previous of [0, 1])
      for (const manual of [false, true]) {
        const t = {
          ...task,
          refs: ["上一章结尾"],
          previous,
          smartLimit,
          picked: manual ? ["chapter:" + b.chapters[0].id] : [],
        };
        const plan = makePlan(b, t, [], contextFor(b, t.style), defaultPreset);
        const json = JSON.stringify(plan.data);
        assert.equal(json.split("上一章原稿。").length, 2);
        assert.equal(json.split("少用口头禅").length, 2);
      }
});

test("已有手写摘要时同一组分析反复转交只留一条，转交成功后撤下暂留项", () => {
  const b = book(),
    chapter = b.chapters[0].id!,
    key = "chapter:" + chapter;
  const f = {
    id: "1",
    kind: "剧情" as const,
    chapter,
    stamp: "same",
    title: "标题",
    text: "第一段",
    quote: "",
  };
  const group = [f, { ...f, id: "2", text: "第二段" }];
  b.memories = {
    [key]: { pending: { stamp: "same", fields: { 剧情摘要: "手写" } } },
  };
  for (let i = 0; i < 3; i++)
    b.studio = routeFindings(b, group, () => false).studio;
  assert.equal(b.studio!.findings.length, 1);
  assert.equal(b.memories[key].pending?.fields.剧情摘要, "手写");
  b.memories = {};
  const result = routeFindings(b, group, () => false);
  assert.equal(result.studio.findings.length, 0);
  assert.equal(
    result.extras.memories![key].pending?.fields.剧情摘要,
    "第一段\n第二段",
  );
});
test("创作中按相同偏好内容合并不同标题，保留不同方向。样本只在完整原文已附时复用", () => {
  const b = book();
  const card = {
    id: "sample",
    kind: "文风样本" as const,
    title: "开头",
    text: b.chapters[0].text,
    enabled: true,
    category: "",
    origin: {
      chapter: b.chapters[0].id,
      quote: b.chapters[0].text,
      label: "第一章",
    },
  };
  b.studio!.cards = [
    card,
    ...["短句", "叙事"].map((title) => ({
      id: title,
      kind: "喜欢" as const,
      title,
      text: "写具体动作",
      enabled: true,
      category: "",
    })),
  ];
  const data = (t: Task) =>
    JSON.stringify(
      makePlan(b, t, [], contextFor(b, t.style), defaultPreset).data,
    );
  for (const t of [
    task,
    { ...task, previous: 1 },
    { ...task, previous: 1, smartLimit: 8000 },
    { ...task, picked: ["chapter:" + card.origin.chapter] },
  ]) {
    assert.equal(data(t).split(card.text).length, 2);
    assert.equal(data(t).split("写具体动作").length, 2);
    assert(data(t).includes("短句、叙事"));
  }
  b.studio!.cards.push({ ...b.studio!.cards[1], id: "reverse", kind: "避开" });
  assert.equal(data(task).split("写具体动作").length, 3);
  b.chapters[0].text = "上一章已修改";
  assert(data({ ...task, previous: 1 }).includes(card.text));
});

test("同章记忆与原文、预设与工坊偏好重叠时只在预览提示，不擅自移除", () => {
  const b = book(),
    id = b.chapters[0].id!,
    key = "chapter:" + id;
  b.memories = {
    [key]: {
      confirmed: {
        stamp: plotChapters(b)[0].stamp,
        fields: { 剧情摘要: "前章要点" },
      },
    },
  };
  b.studio!.cards = [
    {
      id: "one",
      kind: "喜欢",
      title: "对白",
      text: "对白保留称呼变化",
      enabled: true,
      category: "",
    },
  ];
  const t = {
    ...task,
    previous: 1,
    smartLimit: 8000,
    memory: {
      book: false,
      volumes: false,
      search: false,
      privateNotes: false,
      recent: 1,
    },
  };
  const p = makePlan(b, t, [], contextFor(b, t.style), {
    ...defaultPreset,
    system: "对白保留称呼变化",
  });
  assert.equal(p.hints?.length, 2);
  const text = JSON.stringify(p.data);
  assert.match(text, /前章要点/);
  assert.match(text, /上一章原稿/);
  assert.doesNotMatch(text, /重复强调/);
});

const repetition: ProofOptions = {
  mode: "重复短语",
  length: 4,
  threshold: 2,
  scope: "book",
};
test("重复短语扩展为共同的完整写法，使用 UTF-16 位置定位，忽略项不重复出现", () => {
  const text = "🌟他低头看了一眼。她低头看了一眼，却没说话。";
  const parts = [{ id: "a", title: "序", text }];
  const r = analyze(parts, repetition);
  assert.equal(r.groups.length, 1);
  assert.equal(r.groups[0].text, "低头看了一眼");
  assert.equal(r.groups[0].count, 2);
  for (const h of r.groups[0].hits)
    assert.equal(text.slice(h.at, h.at + h.text.length), h.text);
  assert.equal(analyze(parts, repetition, ["低头看了一眼"]).total, 0);
  assert.equal(
    analyze([{ ...parts[0], text: "微微，皱眉。微微\n皱眉" }], repetition)
      .total,
    0,
  );
});
test("文字检查按本章、本卷、全书选择，切换粗稿不会回退正文，改稿后旧位置失效", () => {
  const b = book();
  b.chapters[0].volume = "v1";
  b.chapters[1].volume = "v1";
  b.chapters[2].volume = "v2";
  assert.equal(proofParts(b, false, "volume").length, 2);
  assert.equal(proofParts(b, false, "chapter").length, 1);
  const old = proofParts(b, false, "book");
  assert.equal(old.length, 3);
  assert.deepEqual(proofParts(b, true, "book"), []);
  b.chapters[1].rough = { body: { type: "doc" }, text: "只检查粗稿" };
  assert.equal(proofParts(b, true, "volume")[0].text, "只检查粗稿");
  b.chapters[2].text = "改稿";
  assert(!sameParts(old, proofParts(b, false, "book")));
});
test("高频词支持中英文与最低次数，摘录设上限，计数不截断", () => {
  const parts = [
    {
      id: "x",
      title: "港口",
      text: "灯塔，灯塔，灯塔。" + "Novel ".repeat(35),
    },
  ];
  const r = analyze(parts, {
    ...repetition,
    mode: "高频词",
    length: 2,
    threshold: 3,
  });
  assert.equal(r.groups[0].count, 35);
  assert.equal(r.groups[0].hits.length, 20);
  assert(r.groups.some((g) => g.text === "灯塔" && g.count === 3));
  assert.throws(() => analyze(parts, { ...repetition, threshold: 1 }));
});
test("审稿要求只采用选中的项目和已启用偏好，收藏与前章样本隔离", () => {
  const b = book();
  b.studio!.direction.previous = true;
  b.studio!.cards = [
    {
      id: "a",
      kind: "避开",
      category: "",
      title: "对白",
      text: "不解释潜台词",
      enabled: true,
    },
    {
      id: "b",
      kind: "收藏",
      category: "",
      title: "伏笔",
      text: "机密",
      enabled: true,
    },
  ];
  const prefs = reviewPreferences(b);
  const options = {
    chapter: "x",
    rough: true,
    kinds: ["语义重复" as const],
    preferences: true,
    extra: "保留口癖",
  };
  const s = reviewDraft(options, "来信", prefs);
  assert.match(s, /保留口癖/);
  assert.match(s, /不解释潜台词/);
  assert.match(s, /粗稿/);
  assert.doesNotMatch(s, /机密|上一章原稿/);
  assert.doesNotMatch(
    reviewDraft({ ...options, preferences: false }, "来信", prefs),
    /不解释潜台词/,
  );
});
import {
  styleSource,
  makeProfile,
  styleRequest,
  styleReview,
  measureStyle,
  styleMetrics,
  patternList,
  validProfile,
} from "./styleProfile";
import { sourceFor } from "./studio";
test("样章提炼只发送指定正文，档案不复制样章，拒绝重复、空章、过期和超长内容", () => {
  const b = book(),
    [a, c] = sourceFor(b);
  b.chapters[0].rough = { body: { type: "doc" }, text: "私密草稿" };
  b.tools = { outline: "私密设定" };
  const sample = styleSource(a.id, a.title, b.chapters[0].text);
  assert.equal(a.stamp, sample.stamp);
  const prompt = JSON.stringify(styleRequest(b, [sample]));
  assert.match(prompt, /上一章原稿/);
  assert.doesNotMatch(prompt, /私密|岸上的灯|秘密答案/);
  const p = makeProfile(b, [sample], "短句白描", true);
  assert.doesNotMatch(JSON.stringify(p), /上一章原稿/);
  assert.ok(validProfile(p));
  assert.throws(() => styleRequest(b, [sample, sample]));
  assert.throws(() => styleRequest(b, []));
  assert.throws(() => makeProfile(b, [sample], "X".repeat(6001), true));
  b.chapters[0].text = "不同";
  assert.throws(() => styleRequest(b, [sample]));
  assert.throws(() => makeProfile(b, [sample], "规则", true));
  b.chapters[1].text = "";
  assert.throws(() => styleRequest(b, [c]));
});
test("作者规则开关控制创作与审稿，原始样章不随创作发送，初读不带入", () => {
  const b = book(),
    [first] = sourceFor(b),
    p = makeProfile(b, [first], "保留独特节奏", true);
  b.studio!.profile = p;
  const data = () =>
    JSON.stringify(
      makePlan(b, task, [], contextFor(b, task.style), defaultPreset).data,
    );
  assert.match(data(), /保留独特节奏/);
  assert.doesNotMatch(data(), /上一章原稿/);
  assert.doesNotMatch(
    JSON.stringify(
      planChat(b, [], firstReading(b, first.id), defaultPreset, "读读")
        .messages,
    ),
    /保留独特节奏/,
  );
  assert.doesNotMatch(
    JSON.stringify(
      makePlan(
        b,
        { ...task, studio: false },
        [],
        contextFor(b, task.style),
        defaultPreset,
      ).data,
    ),
    /保留独特节奏/,
  );
  assert.match(reviewPreferences(b).join(""), /保留独特节奏/);
  p.enabled = false;
  assert.doesNotMatch(data(), /保留独特节奏/);
  assert.equal(styleReview(b, false).examples.length, 0);
  assert.ok(validStudio(b.studio));
  p.stats.quoted = 100000;
  assert.equal(validStudio(b.studio), false);
});
test("文风计量合并各章节字数，统计完整引号，短样本不判断偏移", () => {
  const a = measureStyle([
    { text: "“开船？”\n\n「好！」他点头。" },
    { text: "天黑了。" },
  ]);
  assert.deepEqual(a, {
    chars: 9,
    sentences: 4,
    paragraphs: 3,
    quoted: 3,
    short: 4,
  });
  const long = measureStyle([{ text: ("字".repeat(35) + "。\n").repeat(10) }]);
  assert.ok(styleMetrics(a, long).every((m) => !m.flag));
  const short = measureStyle([{ text: "“雾很大。”\n".repeat(100) }]);
  assert.deepEqual(
    styleMetrics(long, short).map((m) => m.flag),
    ["偏高", "偏高", "偏低", "偏低"],
  );
  assert.ok(styleMetrics(long, long).every((m) => !m.flag));
});
test("自定义句式按字面处理，不跨句或跨段，保留真实引文偏移和忽略规则", () => {
  const text = "👉不是风，而是雾。不是雨。是雪。不是他\n而是她。.*仿佛仿佛";
  const parts = [{ id: "x", title: "雾", text }];
  const q: ProofOptions = {
    scope: "chapter",
    mode: "文风检查",
    length: 4,
    threshold: 1,
  };
  const report = analyze(parts, q, [], "不是……而是\n仿佛\n.*\n仿佛");
  assert.equal(report.groups.length, 3);
  assert.equal(report.groups[0].count, 2);
  const g = report.groups.find((g) => g.text === "不是…而是")!;
  assert.equal(g.count, 1);
  assert.equal(g.hits[0].text, "不是风，而是");
  assert.equal(g.hits[0].at, 2);
  assert.equal(analyze(parts, q, ["仿佛"], "仿佛").total, 0);
  assert.equal(
    analyze(parts, { ...q, threshold: 2 }, [], "不是…而是").total,
    0,
  );
  assert.throws(() => patternList("…"));
  assert.throws(() => patternList("有…也…会"));
  assert.equal(analyze(parts, q, [], "").stats!.paragraphs, 2);
});
test("作者审稿只附带手选命中人物和主动启用的样章摘录，变更样章暂停引用", () => {
  const b = book(),
    [a] = sourceFor(b);
  b.studio!.profile = makeProfile(b, [a], "简洁对白", true);
  b.collections = {
    world: [],
    ideas: [],
    people: [
      {
        id: "x",
        title: "船夫",
        content: "",
        rules: { aliases: "岸上", voice: "惜字如金" },
      },
      { id: "y", title: "灯", content: "", rules: { voice: "未选口吻" } },
      {
        id: "z",
        title: "移动",
        content: "",
        rules: { enabled: false, voice: "停用口吻" },
      },
    ],
  };
  const r = {
    chapter: b.chapters[1].id!,
    rough: false,
    kinds: ["文风偏移", "人物口吻"] as ("文风偏移" | "人物口吻")[],
    extra: "",
    preferences: true,
    voices: ["x"],
    examples: true,
  };
  const draft = () =>
    reviewDraft(r, "雾", reviewPreferences(b), styleReview(b, false));
  assert.match(draft(), /惜字如金/);
  assert.doesNotMatch(draft(), /未选口吻|停用口吻/);
  assert.match(draft(), /上一章原稿/);
  assert.equal(draft().split("简洁对白").length, 2);
  assert.doesNotMatch(JSON.stringify(styleReview(b, true).voices), /惜字如金/);
  b.chapters[0].text = "原文变了";
  assert.equal(styleReview(b, false).stale, true);
  assert.doesNotMatch(draft(), /原文变了|上一章原稿/);
});
test("语言风格随人物档案匹配并在手选时去重，停用及初读对话不带入", () => {
  const b = book();
  b.collections = {
    world: [],
    ideas: [],
    people: [
      { id: "p", title: "船夫", content: "", rules: { voice: "惯用反问" } },
      {
        id: "z",
        title: "周伯",
        content: "",
        rules: { enabled: false, voice: "私密口吻" },
      },
    ],
  };
  b.tools = { ["outline-" + b.chapters[1].id]: "船夫和周伯交谈" };
  const t = { ...task, refs: ["人物档案"], picked: ["people:p"] };
  const data = JSON.stringify(
    makePlan(b, t, [], contextFor(b, t.style, t.refs), defaultPreset).data,
  );
  assert.equal(data.split("惯用反问").length, 2);
  assert.doesNotMatch(data, /私密口吻/);
  assert.doesNotMatch(
    JSON.stringify(
      planChat(b, [], firstReading(b, b.chapters[1].id!), defaultPreset, "船夫")
        .messages,
    ),
    /惯用反问/,
  );
});
