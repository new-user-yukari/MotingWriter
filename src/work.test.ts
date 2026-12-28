import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNovel } from "./importText";
import { newThread, firstReading, loadLibrary, post } from "./chatModel";
import { runWork, sumUsage, workPrompt, workPreview } from "./workAgent";
import {
  prepareBatch,
  propose,
  undoBatch,
  validWorkLog,
  type WorkPlan,
} from "./workData";
import { lookup } from "./lookup";
import { newStudio } from "./studio";
import type { Book } from "./shelf";
function sample(): Book {
  const b = parseNovel(
    "第一卷 夜航\n第1章 来信\n林初收到了玉佩。\n第二章 登船\n老船夫叫周伯。\n第二卷 调查\n第三章 重逢\n她认出玉佩。\n第四章 归家\n天已亮。",
    "雾港纪事",
  );
  b.collections = {
    world: [],
    people: [
      {
        id: "p",
        title: "周伯",
        content: "雾港守夜人",
        rules: { aliases: "老船夫" },
      },
    ],
    ideas: [],
  };
  b.tools = { outline: "寻找信物" };
  return b;
}
const all = (p: WorkPlan) =>
  p.rows.map((r) => ({ index: r.index, text: r.after }));
const actions = [
  {
    kind: "关系",
    name: "林初",
    target: "老船夫",
    text: "互相试探",
    chapter: 1,
  },
  { kind: "人物", name: "林初", text: "信使" },
  { kind: "世界观", name: "雾港", text: "潮汐港口" },
  { kind: "人物", name: "老船夫", text: "前任守夜人" },
  { kind: "状态", name: "林初", key: "身份", text: "见习信使", chapter: 2 },
  { kind: "认知", name: "林初", key: "玉佩", text: "知道来历", chapter: 3 },
  { kind: "细纲", chapter: 2, text: "临行前问玉佩" },
  { kind: "卷纲", volume: 2, text: "重逢" },
  { kind: "全书大纲", text: "查明身世" },
  { kind: "随笔", name: "备忘", text: "第三章揭晓" },
];
test("跨模块提案复用别名，关系关联新增人物，审核前不写入", () => {
  const b = sample(),
    copy = structuredClone(b),
    p = propose(b, "t", actions);
  assert.deepEqual(p.skipped, []);
  assert.deepEqual(b, copy);
  const edits = all(p);
  edits[0].text = "作者确认的信使";
  const n = prepareBatch(b, p, edits, 2, { total: 30 });
  assert.deepEqual(b, copy);
  assert.equal(n.collections?.people.length, 2);
  assert.equal(n.collections?.people[1].content, "前任守夜人");
  assert.equal(n.collections?.people[0].content, "作者确认的信使");
  assert.equal(n.cast?.changes[0].person, n.collections?.people[0].id);
  assert.equal(n.cast?.changes[0].target, "p");
  assert.equal(n.cast?.changes.length, 3);
  assert.equal(n.tools?.["outline-" + b.chapters[1].id], "临行前问玉佩");
  assert.ok(validWorkLog(n.workLog));
  assert.throws(() => prepareBatch(b, p, edits.slice(1), 1, {}), /依赖/);
});
test("拒绝越权字段、重复写入、同名歧义、无效章号及伪造选择", () => {
  const b = sample();
  b.collections!.people.push({ id: "a", title: "老船夫", content: "生人" });
  const p = propose(b, "t", [
    { kind: "删除", name: "全部", text: "x" },
    { kind: "正文", text: "伪造" },
    { kind: "移章", chapter: 1, volume: 88 },
    { kind: "人物", name: "老船夫", text: "改" },
    { kind: "细纲", chapter: 8, text: "x" },
    actions[1],
    actions[1],
    { kind: "人物", name: "周伯", field: "__proto__", text: "x" },
  ]);
  assert.equal(p.rows.length, 1);
  assert.equal(p.skipped.length, 7);
  assert.throws(() => prepareBatch(b, p, [{ index: 42, text: "x" }], 1, {}));
  assert.throws(() => propose(b, "t", Array(41).fill(actions[1])));
});
test("方案改变和撤销冲突均阻止覆盖，保留之后的正文、粗稿与无关设置", () => {
  const b = sample(),
    p = propose(b, "t", actions);
  const n = structuredClone(prepareBatch(b, p, all(p), 1, {}));
  n.chapters[0].text = "新的正文";
  n.tools!.rate = "123";
  n.chapters[0].rough = { text: "新粗稿", body: { type: "doc" } };
  const back = undoBatch(n, b, p.id);
  assert.equal(back.chapters[0].text, "新的正文");
  assert.equal(back.chapters[0].rough?.text, "新粗稿");
  assert.equal(back.tools?.rate, "123");
  assert.equal(back.tools?.outline, "寻找信物");
  assert.deepEqual(back.collections, b.collections);
  assert.equal(back.cast, undefined);
  assert.throws(() => undoBatch(back, b, p.id));
  n.collections!.people[0].content = "后续手工修改";
  assert.throws(() => undoBatch(n, b, p.id), /已变化/);
  b.tools!.outline = "作者新方案";
  assert.throws(() => prepareBatch(b, p, all(p), 1, {}), /已变化/);
});
test("跨卷移章和改名按原目录序号处理，撤销保留当前章及其新内容", () => {
  const b = sample(),
    p = propose(b, "t", [
      { kind: "卷名", volume: 1, text: "启程" },
      { kind: "章名", chapter: 1, text: "出发" },
      { kind: "移章", chapter: 1, volume: 2 },
    ]);
  assert.deepEqual(p.skipped, []);
  const n = structuredClone(prepareBatch(b, p, all(p), 1, {}));
  assert.equal(n.index, 3);
  assert.equal(n.chapters[3].title, "出发");
  assert.equal(n.chapters[3].volume, n.volumes![1].id);
  n.chapters[3].text = "改过";
  const back = undoBatch(n, b, p.id);
  assert.equal(back.index, 0);
  assert.equal(back.chapters[0].text, "改过");
  assert.equal(back.chapters[0].title, b.chapters[0].title);
});
test("同批新建剧情线、伏笔、计划节点和事件，复用剧情校验", () => {
  const b = sample(),
    p = propose(b, "t", [
      { kind: "伏笔", line: "身世", chapter: 1, name: "玉佩", text: "旧物" },
      { kind: "剧情线", name: "身世", text: "揭露真相" },
      {
        kind: "计划节点",
        line: "身世",
        stage: "揭露",
        text: "认出家徽",
        chapter: 3,
      },
      { kind: "事件", name: "登船", chapter: 2, text: "港口出发" },
    ]);
  assert.deepEqual(p.skipped, []);
  assert.throws(() => prepareBatch(b, p, all(p).slice(1), 1, {}), /依赖/);
  const n = prepareBatch(b, p, all(p), 1, {});
  assert.equal(n.plot?.lines[0].stages?.[0].nodes[0].chapter, b.chapters[2].id);
  assert.equal(n.plot?.events[0].lines[0], n.plot?.lines[0].id);
  assert.equal(n.plot?.events[0].kind, "埋设");
  assert.equal(n.plot?.events[1].kind, "事件");
});
const query = { mode: "作品查询", rounds: 2 } as const;
const base = {
  messages: [{ role: "user" as const, content: "查玉佩" }],
  sources: [],
  used: 3,
  blocked: false,
  warning: "",
};
const response = (result: unknown) => ({
  usage: { total: 17, input: 10, output: 7, cached: 2 },
  model: "fake",
  text: JSON.stringify(result),
  sampling: {},
});
test("多轮检索仅发送有效摘录，查询模式不生成操作，来源与实际用量可存档", async () => {
  const b = sample(),
    t = newThread();
  b.collections!.world.push({
    id: "x",
    title: "玉佩",
    content: "停用绝密",
    rules: { enabled: false },
  });
  const plan = workPreview(t, workPrompt(b, t, query), base);
  const answer = await runWork(b, t, query, plan, async (m, r) => {
    assert.doesNotMatch(JSON.stringify(m), /停用绝密/);
    if (r === 0) return response({ search: ["玉佩"] });
    assert.match(JSON.stringify(m), /林初收到了玉佩/);
    if (r === 1) return response({ search: ["老船夫"] });
    assert.match(JSON.stringify(m), /雾港守夜人/);
    return response({ answer: "见[1]", changes: actions });
  });
  assert.equal(answer.calls, 3);
  assert.equal(answer.plan, undefined);
  assert.deepEqual(answer.usage, {
    total: 51,
    cached: 6,
    output: 21,
    input: 30,
  });
  assert.ok(answer.sources.some((s) => s.resourceId === "p"));
  t.posts.push(
    post("assistant", {
      text: answer.text,
      sources: answer.sources,
      usage: answer.usage,
    }),
  );
  assert.ok(loadLibrary({ version: 1, active: t.id, threads: [t] }));
  assert.deepEqual(
    sumUsage([{ input: 10, total: 15, cached: 3 }, { input: 7 }]),
    { input: 17 },
  );
});
test("初读和超额请求在组装与执行阶段均拦截，生成期间稿件变化终止追查", async () => {
  const b = sample(),
    t = firstReading(b, b.chapters[0].id!);
  let count = 0;
  const ask = async () => {
    count++;
    return response({ search: ["玉佩"] });
  };
  assert.throws(() => workPrompt(b, t, query));
  await assert.rejects(runWork(b, t, query, base, ask));
  assert.equal(count, 0);
  await assert.rejects(
    runWork(b, newThread(), { ...query, rounds: 1 }, base, ask),
    /上限/,
  );
  assert.equal(count, 2);
  await assert.rejects(
    runWork(b, newThread(), query, base, async () => {
      b.chapters[0].text = "不同";
      return ask();
    }),
    /已变化/,
  );
});
test("全书检索复用大纲、批注、人物认知与工坊收藏", () => {
  const b = sample(),
    p = propose(b, "t", actions);
  const n = prepareBatch(b, p, all(p), 1, {});
  n.studio = newStudio();
  n.studio.cards.push({
    id: "card",
    title: "玉佩",
    kind: "收藏",
    enabled: true,
    text: "收藏文字",
    category: "场景",
  });
  n.chapters[0].body = {
    type: "doc",
    content: [
      {
        type: "text",
        text: "随身物品",
        marks: [{ type: "note", attrs: { memo: "玉佩批注" } }],
      },
    ],
  };
  const hits = lookup(n, null, { term: "玉佩", scope: "", kind: "" });
  for (const kind of ["细纲", "人物动态", "收藏", "批注", "正文"])
    assert.ok(
      hits.some((r) => r.kind === kind),
      kind,
    );
});
test("回收时间写入已有伏笔关联，真相和计划仍不进入检索", () => {
  const b = sample(),
    p = propose(b, "t", [
      { kind: "伏笔", chapter: 1, name: "玉佩", text: "信物" },
    ]);
  const n = prepareBatch(b, p, all(p), 1, {});
  const plan = propose(n, "t", [
    { kind: "伏笔", chapter: 1, name: "玉佩", field: "回收章节", text: "3" },
    { kind: "伏笔", chapter: 1, name: "玉佩", field: "真相", text: "隐藏身世" },
    {
      kind: "伏笔",
      chapter: 1,
      name: "玉佩",
      field: "回收计划",
      text: "隐藏计划",
    },
  ]);
  assert.deepEqual(plan.skipped, []);
  const next = prepareBatch(n, plan, all(plan), 1, {});
  assert.equal(next.plot?.events[0].due, b.chapters[2].id);
  assert.equal(next.plot?.events[0].truth, "隐藏身世");
  assert.doesNotMatch(
    JSON.stringify(lookup(next, null, { scope: "", term: "玉佩", kind: "" })),
    /隐藏/,
  );
});
import { staleRows } from "./workData";
import {
  scopedThread,
  initialScope,
  revisePlan,
  followupPrompt,
} from "./workSession";
import { type PendingWork } from "./workAgent";
test("同字段局部替换按原文定位，支持部分采纳和手改，保留空行与原始空格", () => {
  const b = sample();
  b.collections!.people[0].content = "  周伯，十九岁。\n\n来自雾港。  ";
  const p = propose(b, "t", [
    { kind: "人物", name: "老船夫", match: "十九岁", text: "二十一岁" },
    { kind: "人物", name: "周伯", match: "雾港", text: "江宁" },
  ]);
  assert.equal(p.rows.length, 2);
  assert.equal(p.rows[0].before, "十九岁");
  assert.equal(p.rows[0].context?.left, "  周伯，");
  assert.equal(
    prepareBatch(b, p, all(p), 1, {}).collections!.people[0].content,
    "  周伯，二十一岁。\n\n来自江宁。  ",
  );
  assert.equal(
    prepareBatch(b, p, [{ index: 1, text: "金陵" }], 1, {}).collections!
      .people[0].content,
    "  周伯，十九岁。\n\n来自金陵。  ",
  );
});
test("重复、缺失、交叠和跨字段片段不会回退为整体覆盖", () => {
  const b = sample();
  b.tools!.outline = "潮声，潮声，船已离港。";
  const patch = (match: string) => ({ kind: "全书大纲", match, text: "计划" });
  const p = propose(b, "t", [
    patch("潮声"),
    patch("不存在"),
    patch("船已离港"),
    patch("离港"),
    { kind: "人物", name: "陌生人", match: "小王", text: "王五" },
  ]);
  assert.equal(p.rows.length, 1);
  assert.equal(p.skipped.length, 4);
  assert.equal(
    prepareBatch(b, p, all(p), 1, {}).tools!.outline,
    "潮声，潮声，计划。",
  );
});
test("仅失效受影响项，识别同名替换和章节改序，允许写入其他项", () => {
  const b = sample(),
    p = propose(b, "t", [actions[3], actions[6], actions[8]]);
  b.chapters[0].text += "无关修订";
  assert.deepEqual(staleRows(b, p), []);
  b.collections!.people[0].id = "换人";
  b.chapters.reverse();
  assert.deepEqual(staleRows(b, p), [0, 1]);
  assert.throws(() => prepareBatch(b, p, all(p), 1, {}), /已变化/);
  assert.equal(
    prepareBatch(b, p, all(p).slice(2), 1, {}).tools!.outline,
    "查明身世",
  );
});
function proposal(b: Book): PendingWork {
  const plan = propose(b, "t", [actions[1], actions[0], actions[8]]);
  return {
    ...plan,
    message: "reply",
    usage: { total: 11 },
    calls: 1,
    draft: {
      included: [0, 1, 2],
      values: [
        [0, "手改信使"],
        [1, "互相试探"],
        [2, "查明身世"],
      ],
      locked: [0],
    },
  };
}
test("多轮方案保护手改和依赖，保留编号，取消勾选及追加建议", () => {
  const b = sample(),
    p = proposal(b),
    scope = [...initialScope, "大纲与细纲" as const];
  const r = revisePlan(
    b,
    p,
    scope,
    [{ kind: "人物", name: "阿元", text: "小厮" }],
    [
      { row: 1, text: "覆盖" },
      { row: 2, remove: true },
      { row: 3, text: "查明身世并归家" },
    ],
  );
  assert.equal(r.changed, 2);
  assert.equal(r.plan.draft.values[0][1], "手改信使");
  assert.equal(r.plan.draft.values[2][1], "查明身世并归家");
  assert.deepEqual(r.plan.draft.included, [0, 2, 3]);
  assert.equal(p.draft!.included.length, 3);
  assert.equal(r.plan.rows[3].label, "人物 · 阿元");
  assert.equal(r.plan.skipped.length, 1);
  p.draft!.locked = [1];
  const second = revisePlan(b, p, scope, [], [{ row: 1, remove: true }]);
  assert.deepEqual(second.plan.draft.included, [0, 1, 2]);
});
test("存档保留勾选和手改，损坏方案、初读关联及跨对话引用拒绝加载", () => {
  const b = sample(),
    p = proposal(b),
    t = newThread();
  t.id = "t";
  t.posts.push({ ...post("assistant", { text: "提案" }), id: "reply" });
  const raw = {
    version: 1,
    active: "t",
    threads: [t],
    pending: [p],
    workScope: ["正文"],
  };
  assert.ok(loadLibrary(JSON.parse(JSON.stringify(raw))));
  assert.equal(loadLibrary({ ...raw, workScope: ["未知"] }), null);
  assert.equal(
    loadLibrary({ ...raw, threads: [{ ...t, reading: ["1"] }] }),
    null,
  );
  assert.equal(
    loadLibrary({ ...raw, pending: [{ ...p, message: "不存在" }] }),
    null,
  );
  p.rows[1].requires = [99];
  assert.equal(loadLibrary(raw), null);
});
test("范围限制首轮引用、自动前文、后续检索和待审核上下文，并记录真实匹配数", async () => {
  const b = sample(),
    p = proposal(b),
    t = newThread();
  t.fixed = ["本章内容", "本章批注", "本章细纲", "上一章结尾"];
  t.picked = ["people:p", "ideas:a", "chapter:" + b.chapters[0].id];
  t.previous = 4;
  t.smart = true;
  const cut = scopedThread(b, t, ["人物与世界观"], false);
  assert.deepEqual(cut.fixed, []);
  assert.deepEqual(cut.picked, ["people:p"]);
  assert.equal(cut.previous, 0);
  assert.equal(cut.smart, false);
  assert.doesNotMatch(followupPrompt(p, ["正文"], 8000), /手改信使|查明身世/);
  b.chapters[0].rough = { body: { type: "doc" }, text: "玉佩未定粗稿" };
  b.tools!.outline = "玉佩未定大纲";
  const result = await runWork(
    b,
    t,
    { ...query, scope: ["正文"] },
    base,
    async (m, i) => {
      assert.doesNotMatch(JSON.stringify(m), /未定|雾港守夜人/);
      return response(i ? { answer: "见[1]" } : { search: ["玉佩"] });
    },
  );
  assert.equal(result.trace.rounds[0].hits[0].count, 2);
  assert.equal(result.trace.rounds[0].sent, 2);
  assert.equal(result.trace.rounds[1].usage.total, 17);
  assert.equal(result.trace.rounds[1].hits.length, 0);
});
import { chatStore } from "./chatBackend";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("无卷号的局部修改及锁定状态能通过磁盘存储校验并恢复", () => {
  const b = sample(),
    t = newThread();
  const p = propose(b, t.id, [
    { kind: "人物", name: "周伯", match: "雾港", text: "南港" },
  ]);
  const message = post("assistant", { text: "拟调整" });
  t.posts.push(message);
  const pending: PendingWork = {
    ...p,
    calls: 2,
    usage: { total: 80 },
    message: message.id,
    draft: { included: [0], locked: [0], values: [[0, "北港"]] },
  };
  const data = { version: 1, active: t.id, threads: [t], pending: [pending] };
  const store = chatStore(mkdtempSync(join(tmpdir(), "work-save-")));
  assert.ok(store.save("book", data));
  const restored = loadLibrary(store.load("book"))!.pending![0];
  assert.deepEqual(restored, pending);
  const result = prepareBatch(
    b,
    restored,
    [{ index: 0, text: restored.draft!.values[0][1] }],
    2,
    restored.usage,
  );
  assert.equal(result.collections!.people[0].content, "北港守夜人");
});
