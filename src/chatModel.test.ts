import { test } from "node:test";
import assert from "node:assert/strict";
import {
  firstReading,
  newThread,
  loadLibrary,
  post,
  planChat,
  summaryPlan,
} from "./chatModel";
import {
  reviewPlan,
  parseReviews,
  mergeReviews,
  readerBook,
  type ReviewRequest,
} from "./reading";
import { defaultPreset } from "./prompts";
import { contextFor, makePlan, messages, styles, type Task } from "./ai";
import {
  builtInPersonas,
  refinePersonaMessages,
  type Persona,
} from "./personas";
import type { Book } from "./shelf";
const book: Book = {
  id: "book",
  title: "雾港",
  index: 0,
  chapters: [
    { title: "第一章", id: "c", text: "钟响。", body: { type: "doc" } },
  ],
};

test("五种创作方式只带所选前文正文，跨卷、空章、手选和自动匹配遵循相同规则", () => {
  const body = { type: "doc" };
  const b: Book = {
    ...book,
    index: 4,
    chapters: ["不补取", "远章正文", "", "上一章正文", "本章正文"].map(
      (text, i) => ({
        id: `c${i}`,
        volume: i === 4 ? "v2" : "v1",
        title: `第${i + 1}章`,
        body,
        text,
        rough: { body, text: `第${i + 1}章的粗稿` },
      }),
    ),
    tools: { "outline-c4": "上船" },
    collections: {
      people: [
        {
          id: "p",
          title: "船夫",
          content: "从不说话",
          rules: { mode: "always" },
        },
      ],
      world: [
        {
          id: "p",
          title: "秘密",
          content: "停用资料",
          rules: { enabled: false },
        },
      ],
      ideas: [
        {
          id: "i",
          title: "旧信",
          content: "正式随笔",
          draft: { title: "临时", content: "未保存随笔" },
        },
        { id: "x", title: "旁白", content: "未选择" },
      ],
    },
  };
  for (const style of styles) {
    const task: Task = {
      style,
      goal: 1000,
      tolerance: 10,
      requirement: "",
      previous: 3,
      refs: ["上一章结尾", "人物档案"],
      picked: ["chapter:c3", "chapter:c4", "people:p", "world:p", "ideas:i"],
    };
    const plan = makePlan(b, task, [], contextFor(b, style), defaultPreset);
    const refs = JSON.stringify(plan.data.参考资料);
    assert(
      refs.includes("远章正文") &&
        refs.indexOf("上一章正文") < refs.indexOf("远章正文"),
    );
    for (const s of ["上一章正文", "从不说话", "正式随笔"])
      assert.equal(refs.split(s).length, 2);
    assert.doesNotMatch(
      refs,
      /本章正文|上一章结尾|不补取|粗稿|停用资料|未选择|未保存随笔/,
    );
    assert.doesNotMatch(
      messages(plan)[0].content,
      /本轮说话人格|对话职责|先前助手/,
    );
    assert.equal(plan.toRough, style === "细纲生成粗稿");
    assert.equal(
      messages(plan)[1].content.includes("第5章的粗稿"),
      style.includes("粗稿"),
    );
  }
});

test("保护无法识别的会话、消息和引用", () => {
  const lib = loadLibrary(undefined)!;
  const t = lib.threads[0];
  t.posts.push(
    post("assistant", {
      text: "一声钟。",
      sources: [{ id: "c", kind: "章节", title: "第一章", sample: "钟响。" }],
    }),
  );
  assert.deepEqual(loadLibrary(JSON.parse(JSON.stringify(lib))), lib);
  for (const bad of [
    null,
    {},
    { ...lib, version: 2 },
    { ...lib, active: "missing" },
    { ...lib, threads: [t, t] },
  ])
    assert.equal(loadLibrary(bad), null);
  for (const patch of [
    { summary: { through: 2, text: "超出范围" } },
    { posts: [{ ...t.posts[0], at: 1 }] },
    { posts: [post("assistant", { text: "小结", sources: [null as any] })] },
  ])
    assert.equal(loadLibrary({ ...lib, threads: [{ ...t, ...patch }] }), null);
});

test("旧对话合并同类选项，前文章数按对话保存，保留旧引用", () => {
  const lib = loadLibrary(undefined)!;
  const t = lib.threads[0];
  assert.equal(t.previous, 0);
  t.posts.push(
    post("assistant", {
      text: "旧回复",
      sources: [{ id: "fixed:本章粗稿", kind: "本章粗稿", title: "第一章" }],
    }),
  );
  const old = {
    ...t,
    previous: undefined,
    fixed: ["当前章节正文", "本章粗稿", "粗稿批注", "本章批注", "本章细纲"],
  };
  const second = { ...newThread(), previous: 4, fixed: [] };
  const saved = JSON.stringify({ ...lib, threads: [old, second] });
  const result = loadLibrary(JSON.parse(saved))!;
  assert.deepEqual(result.threads, [t, second]);
  assert.deepEqual(loadLibrary(JSON.parse(JSON.stringify(result))), result);
  for (const previous of [-1, null, "2", 1.1, Infinity])
    assert.equal(loadLibrary({ ...lib, threads: [{ ...t, previous }] }), null);
});

test("新对话默认一百万字符，重开时保留各档预算，拒绝超限值", () => {
  const lib = loadLibrary(undefined)!;
  const thread = lib.threads[0];
  assert.equal(thread.limit, 1_000_000);
  for (const limit of [
    8_000, 16_000, 32_000, 64_000, 128_000, 256_000, 512_000, 1_000_000,
  ]) {
    thread.limit = limit;
    assert.equal(
      loadLibrary(JSON.parse(JSON.stringify(lib)))?.threads[0].limit,
      limit,
    );
  }
  thread.limit = 1_000_001;
  assert.equal(loadLibrary(lib), null);
});

test("百万字符预算容纳长历史和参考资料，超过预算时截断资料", () => {
  const t = newThread();
  t.auto = false;
  t.posts.push(post("user", { text: "前文".repeat(200_000) }));
  const chapter = { ...book.chapters[0], text: "钟".repeat(590_000) + "结尾" };
  const plan = () =>
    planChat({ ...book, chapters: [chapter] }, [], t, defaultPreset, "继续");
  const full = plan();
  assert(
    !full.warning &&
      !full.blocked &&
      full.used > 990_000 &&
      full.used <= t.limit,
  );
  assert.match(full.messages.at(-1)!.content, /结尾/);
  chapter.text += "雨".repeat(20_000);
  const limited = plan();
  assert.match(limited.warning, /截断/);
  assert(!limited.blocked && limited.used <= t.limit);
});

test("长对话留出资料空间并提示截断，超长提问无法发送", () => {
  const t = newThread();
  t.limit = 8000;
  for (let i = 0; i < 20; i++)
    t.posts.push(
      post("user", { text: "追问" + i }),
      post("assistant", { text: "钟".repeat(600) }),
    );
  const plan = planChat(book, [], t, defaultPreset, "再检查一次");
  assert(!plan.blocked && plan.used <= t.limit);
  assert.match(plan.warning, /较早/);
  assert.equal(plan.messages[1].role, "user");
  assert.equal(plan.messages.at(-3)?.content, "追问19");
  assert.match(plan.messages.at(-1)!.content, /钟响。/);
  assert(planChat(book, [], t, defaultPreset, "信".repeat(8000)).blocked);
  const summary = summaryPlan(t);
  assert(summary.through > 0 && summary.through < t.posts.length);
  assert(summary.messages.reduce((n, m) => n + m.content.length, 0) <= t.limit);
});

test("摘要和后续请求使用选中的版本，跳过已覆盖及未完成的回复", () => {
  const t = newThread();
  t.auto = false;
  t.fixed = [];
  const a = post("assistant", { text: "未采纳版本" });
  a.versions.push({ text: "采纳版本" });
  a.at = 1;
  t.posts = [
    post("user", { text: "旧讨论" }),
    post("user", { text: "新问题" }),
    a,
    post("assistant", { text: "中途停止", incomplete: true }),
  ];
  t.summary = { text: "先前结论", through: 1 };
  const s = summaryPlan(t);
  assert.equal(s.through, 4);
  const p = planChat(book, [], t, defaultPreset, "继续");
  for (const messages of [s.messages, p.messages]) {
    const payload = JSON.stringify(messages);
    assert.match(payload, /先前结论/);
    assert.match(payload, /新问题/);
    assert.match(payload, /采纳版本/);
    assert.doesNotMatch(payload, /旧讨论|未采纳版本|中途停止|钟响。/);
  }
  t.summary.through = s.through;
  assert.throws(() => summaryPlan(t), /没有可整理/);
});

const voice: Persona = {
  id: crypto.randomUUID(),
  name: "独立编辑",
  voice: "用温和的反问点出细节",
  example: "作者：她去了哪里？\n回答：我先问一句，走廊里的灯是谁关的？",
};

test("人格与自定义预设叠加，普通模式无人格，参考资料保持原样", () => {
  const t = newThread();
  const preset = {
    ...defaultPreset,
    system: "自定义通用提示词",
    tasks: { ...defaultPreset.tasks, 对话: "自定义对话规则" },
  };
  const plan = (persona?: Persona) =>
    planChat(book, [], t, preset, "然后呢", "", false, persona);
  const plain = plan();
  assert.deepEqual(plain, plan(builtInPersonas[0]));
  assert.doesNotMatch(plain.messages[0].content, /本轮说话人格/);
  const changed = plan(voice);
  assert.deepEqual(changed.sources, plain.sources);
  assert.deepEqual(changed.messages.slice(1), plain.messages.slice(1));
  const system = changed.messages[0].content;
  assert.match(system, /自定义通用提示词.*自定义对话规则/s);
  assert.match(system, /本轮说话人格.*独立编辑.*温和的反问.*走廊里的灯/s);
  assert.match(system, /结构化输出.*对话职责.*默认延续讨论.*只读资料/s);
  assert.match(
    changed.messages.at(-1)!.content,
    /钟响。.*【资料结束】.*【作者提问】\n然后呢$/s,
  );
  assert(
    !plan({ ...voice, example: "" }).messages[0].content.includes("走廊里的灯"),
  );
});

test("人格开销计入预算，超长资料截断，超长问题阻止发送", () => {
  const t = newThread();
  t.limit = 8000;
  t.auto = false;
  const longBook = {
    ...book,
    chapters: [{ ...book.chapters[0], text: "钟".repeat(8000) }],
  };
  const plan = (question: string) =>
    planChat(longBook, [], t, defaultPreset, question, "", false, {
      ...voice,
      voice: "声".repeat(2000),
      example: "例".repeat(2000),
    });
  const p = plan("继续");
  assert(!p.blocked && p.used <= t.limit);
  assert.match(p.warning, /截断/);
  assert.equal(
    p.used,
    p.messages.reduce((n, m) => n + m.content.length, 0),
  );
  assert(plan("问".repeat(4000)).blocked);
});

test("回复各版本保留当时的人格名，历史与摘要不再注入旧人格", () => {
  const lib = loadLibrary(undefined)!;
  const t = lib.threads[0];
  const reply = post("assistant", { text: "普通回复" });
  reply.versions.push({ text: "改过的回复", persona: voice.name });
  reply.at = 1;
  t.posts.push(post("user", { text: "旧问题" }), reply);
  assert.deepEqual(loadLibrary(JSON.parse(JSON.stringify(lib))), lib);
  for (const data of [
    planChat(book, [], t, defaultPreset, "继续"),
    summaryPlan(t),
  ]) {
    const json = JSON.stringify(data.messages);
    assert.match(json, /改过的回复/);
    assert.doesNotMatch(json, /独立编辑|普通回复|本轮说话人格/);
  }
  Object.assign(reply.versions[1], { persona: 123 });
  assert.equal(loadLibrary(lib), null);
});

test("AI 完善只传人格素材，不透传额外字段", () => {
  const input = { ...voice, book, posts: ["上次对话"] };
  const data = refinePersonaMessages(input);
  assert.deepEqual(
    data.map((m) => m.role),
    ["system", "user"],
  );
  assert.deepEqual(JSON.parse(data[1].content), {
    名称: voice.name,
    说话风格: voice.voice,
    对话示例: voice.example,
  });
  assert.doesNotMatch(JSON.stringify(data), /钟响。|雾港|上次对话/);
  assert(!JSON.stringify(data).includes(voice.id));
});

const readerSample: Book = {
  ...book,
  index: 2,
  summary: "隐藏简介",
  tools: { outline: "隐藏大纲", "outline-b": "隐藏细纲" },
  collections: {
    people: [],
    ideas: [],
    world: [
      {
        id: "w",
        title: "灯塔",
        content: "隐藏设定",
        rules: { mode: "always" },
      },
    ],
  },
  chapters: ["铜扣掉了。", "灯塔熄灭。\n\n船开了。", "隐藏结局"].map(
    (text, i) => ({
      id: "abc"[i],
      title: `第${i + 1}章`,
      text,
      body: { type: "doc" },
      rough: { text: "隐藏粗稿", body: { type: "doc" } },
    }),
  ),
};
test("初读只给正文，指定、自动检索、前文、粗稿、常驻设定和自定义提示词都不能越过进度", () => {
  const t = firstReading(readerSample, "b");
  t.fixed.push("本章批注", "全书大纲", "作品简介", "本章细纲");
  t.picked.push("chapter:c", "world:w");
  t.previous = 100;
  const plan = planChat(
    readerSample,
    [
      {
        from: 1,
        to: 2,
        uid: "x",
        paragraph: 1,
        offset: 0,
        memo: "隐藏批注",
        text: "灯",
      },
    ],
    t,
    { ...defaultPreset, system: "隐藏预设" },
    "灯塔和第3章？",
    "结局",
    true,
    { ...voice, example: "隐藏示例" },
  );
  assert(!plan.blocked);
  const serialized = JSON.stringify(plan.messages);
  assert.doesNotMatch(serialized, /隐藏/);
  assert.match(serialized, /铜扣掉了/);
  assert.match(serialized, /灯塔熄灭/);
  assert.match(serialized, /独立编辑/);
  assert.deepEqual(
    plan.sources.map((s) => s.chapterId),
    ["b", "a"],
  );
  t.previous = 0;
  assert.match(
    JSON.stringify(
      planChat(readerSample, [], t, defaultPreset, "第一章铜扣在哪里？"),
    ),
    /铜扣掉了/,
  );
});
test("初读不随写作位置改变，截止章之前增删或换序时禁止发送，切换进度不复制旧历史", () => {
  const t = firstReading(readerSample, "b");
  t.posts.push(post("user", { text: "旧问题" }));
  t.summary = { through: 1, text: "旧结局" };
  const next = firstReading(readerSample, "a");
  assert.notEqual(t.id, next.id);
  assert.equal(next.summary, undefined);
  assert.deepEqual(next.posts, []);
  assert.equal(readerBook({ ...readerSample, index: 0 }, t.reading!)?.index, 1);
  const [a, b, c] = readerSample.chapters;
  for (const chapters of [
    [a, c],
    [b, a, c],
    [a, c, b],
  ]) {
    const plan = planChat(
      { ...readerSample, chapters },
      [],
      t,
      defaultPreset,
      "继续",
    );
    assert(plan.blocked);
    assert.deepEqual(plan.messages, []);
  }
});
const review: ReviewRequest = {
  chapterId: "b",
  readers: ["reader", "detective"],
  kinds: ["段落反应", "章末感想"],
  previous: 0,
};
test("每位读者独立请求，前文可选，试读正文段号跳过空行，不截断长章", () => {
  const batch = reviewPlan(readerSample, review, builtInPersonas, 8000);
  assert.equal(batch.length, 2);
  assert.deepEqual(batch[0].lines, ["灯塔熄灭。", "船开了。"]);
  assert.match(batch[0].messages[1].content, /\[2\] 船开了/);
  assert.doesNotMatch(
    JSON.stringify(batch[0].messages),
    /推理搭档|铜扣掉了|隐藏/,
  );
  assert.doesNotMatch(
    JSON.stringify(batch[1].messages),
    /追更读者|铜扣掉了|隐藏/,
  );
  assert.match(
    reviewPlan(
      readerSample,
      { ...review, previous: 1 },
      builtInPersonas,
      8000,
    )[0].messages[1].content,
    /铜扣掉了/,
  );
  assert.throws(
    () => reviewPlan(readerSample, review, builtInPersonas, 20),
    /超出/,
  );
  assert.throws(() =>
    reviewPlan(
      readerSample,
      { ...review, readers: ["reader", "reader"] },
      builtInPersonas,
      8000,
    ),
  );
});
test("段评仅采纳有效段号和反馈类型，引用来自原稿，不能用模型捏造的引文", () => {
  const parse = (s: string) =>
    parseReviews(s, "b", voice, ["灯塔熄灭。"], review.kinds);
  const item = {
    kind: "段落反应",
    paragraph: 1,
    text: "断电了吗？",
    quote: "虚构",
  };
  const comments = parse(
    "```json\n" +
      JSON.stringify([
        item,
        { ...item, paragraph: 0 },
        { ...item, paragraph: 9 },
        { ...item, kind: "其他" },
      ]) +
      "\n```",
  );
  assert.equal(comments.length, 1);
  assert.equal(comments[0].quote, "灯塔熄灭。");
  for (const bad of ["[]", "模型拒绝", "{", "[null]"])
    assert.throws(() => parse(bad), /有效段评/);
  const t = firstReading(readerSample, "b");
  const library = { version: 1, active: t.id, threads: [t], comments };
  assert.deepEqual(loadLibrary(library), library);
  assert.equal(
    loadLibrary({ ...library, comments: [...comments, ...comments] }),
    null,
  );
  assert.equal(
    loadLibrary({ ...library, threads: [{ ...t, reading: [] }] }),
    null,
  );
  assert.equal(
    loadLibrary({ ...library, comments: [{ ...comments[0], paragraph: -1 }] }),
    null,
  );
});

test("同读者同段同评语只收一次，跨读者、章节或原段变更保留独立意见", () => {
  const row = { kind: "段落反应", paragraph: 1, text: "这里有点奇怪。" };
  const [first, ...extra] = parseReviews(
    JSON.stringify([row, row]),
    "c",
    builtInPersonas[0],
    ["钟声。"],
    ["段落反应"],
  );
  assert.equal(extra.length, 0);
  const variant = { ...first, id: "next" };
  const merged = mergeReviews(
    [first],
    [
      variant,
      { ...variant, id: "reader", readerId: "reader" },
      { ...variant, id: "chapter", chapterId: "other" },
      { ...variant, id: "edited", quote: "钟响了。" },
    ],
  );
  assert.deepEqual(
    merged.map((c) => c.id),
    ["reader", "chapter", "edited", first.id],
  );
});
