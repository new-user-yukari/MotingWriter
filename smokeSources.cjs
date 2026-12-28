// Run with `node smokeSources.cjs`. Bundle the source planner and its helpers in memory.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const code = buildSync({
  entryPoints: [require.resolve("./src/chatSources.ts")],
  bundle: true,
  format: "cjs",
  platform: "node",
  write: false,
}).outputFiles[0].text;
const mod = { exports: {} };
new Function("module", code)(mod);
const { chatCatalog, chatFixed, chatSources } = mod.exports;

test("本章内容与批注跟随稿件，手选和检索前文只读正文", () => {
  const b = sample();
  b.chapters[1].rough = { text: "远处有人拉响了汽笛。" };
  b.chapters[0].rough = { text: "铜铃在响。" };
  const notes = [{ text: "汽笛", memo: "不要写钟声", paragraph: 1, offset: 9 }];
  const get = (rough, picked = []) =>
    chatSources(
      b,
      rough ? notes : quotes,
      chatFixed.slice(0, 3),
      picked,
      "铜铃 汽笛 码头 第三章",
      true,
      8000,
      { rough },
    );
  assert.doesNotMatch(get(false).text, /汽笛|不要写钟声|铜铃/);
  const { text, sources } = get(true);
  assert.match(text, /远处有人拉响了汽笛/);
  assert.match(text, /不要写钟声/);
  assert.match(text, /码头无声/);
  assert.doesNotMatch(text, /铜铃|船头|摇晃感|山谷/);
  assert.deepEqual(
    sources
      .filter((s) => s.chapterId)
      .map((s) => [s.kind, s.chapterId, s.rough]),
    [
      ["本章粗稿", "b", true],
      ["粗稿批注", "b", true],
      ["原文片段", "a", undefined],
    ],
  );
  const manual = get(true, ["chapter:a", "chapter:b", "chapter:c"]);
  assert.equal(manual.sources.filter((s) => s.chapterId === "a").length, 1);
  assert.match(manual.text, /码头无声/);
  assert.doesNotMatch(manual.text, /铜铃|船头|山谷/);
  assert.deepEqual(
    chatCatalog(b, true)
      .slice(0, 3)
      .map((s) => s.rough),
    [undefined, true, true],
  );
  b.index = 2;
  assert.equal(
    chatSources(b, [], ["本章内容"], [], "", false, 8000, { rough: true }).text,
    "",
  );
});

test("两种模式都按目录跨卷取前章正文，整章覆盖结尾和重复引用", () => {
  const b = sample();
  b.index = 2;
  b.chapters[2].volume = "v2";
  b.chapters[1].text = "正文开头" + "雪".repeat(700) + "正文结尾";
  b.chapters[1].rough = { text: "粗稿结尾" };
  b.chapters[0].rough = { text: "早先的初稿" };
  const get = (previous, rough, picked = [], budget = 8000) =>
    chatSources(b, [], ["上一章结尾"], picked, "", false, budget, {
      previous,
      rough,
    });
  assert.deepEqual(get(0, true), get(0, false));
  assert.doesNotMatch(get(0, true).text, /正文开头|粗稿结尾/);
  assert.match(get(0, true).text, /正文结尾$/);
  const result = get(2, true, ["chapter:b"]);
  assert.deepEqual(result, get(2, false));
  assert.deepEqual(
    result.sources.map((s) => s.chapterId),
    ["b", "a"],
  );
  assert(result.sources.every((s) => !s.rough && s.kind === "前章正文"));
  assert.match(result.text, /正文开头/);
  assert.match(result.text, /银色船票/);
  assert.doesNotMatch(result.text, /早先的初稿|粗稿结尾/);
  assert.match(get(2, true, [], 75).warning, /截断/);
  assert.deepEqual(
    get(99, false).sources.map((s) => s.chapterId),
    ["b", "a"],
  );
  assert.deepEqual(
    get(1, false).sources.map((s) => s.chapterId),
    ["b"],
  );
  b.chapters[1].text = "";
  assert.equal(get(0, true).text, "");
  assert.equal(get(1, true).text, "");
  assert.match(get(2, true).text, /银色船票/);
  b.index = 0;
  assert.equal(get(2, false).text, "");
});

test("空白本章粗稿的代词检索依据上章正文匹配人物", () => {
  const b = sample();
  b.chapters[0].rough = { text: "一阵大风吹过。" };
  const result = chatSources(b, [], [], [], "她是谁？", true, 8000, {
    rough: true,
  });
  assert.match(result.text, /不识水性/);
  assert.match(result.text, /银色船票/);
  assert.doesNotMatch(result.text, /一阵大风|船头/);
});

function sample() {
  return {
    id: "book",
    title: "雾港",
    summary: "十年一度的远航。",
    index: 1,
    volumes: [{ id: "v", title: "北海卷" }],
    chapters: [
      {
        id: "a",
        title: "第一章　远行",
        volume: "v",
        text: "码头无声。\n林初收起银色船票。",
      },
      {
        id: "b",
        title: "第2章 回声",
        volume: "v",
        text: "风里有钟声。\n林初站在船头。",
      },
      {
        id: "c",
        title: "第三章　相逢",
        volume: "v",
        text: "山谷里亮起一盏灯。",
      },
    ],
    tools: { "outline-b": "章纲乙", "outline-v": "北海卷纲", outline: "总纲" },
    collections: {
      people: [
        {
          id: "a",
          title: "林初",
          content: "不识水性",
          rules: {
            aliases: "小初，Ari；阿梨",
            identity: "旅客",
            goal: "寻亲",
            relations: "师从钟伯",
            priority: 90,
          },
        },
        {
          id: "m",
          title: "钟伯",
          content: "手选秘密",
          rules: { mode: "manual" },
        },
        {
          id: "off",
          title: "隐者",
          content: "禁用秘密",
          rules: { mode: "always", enabled: false },
        },
      ],
      world: [
        {
          id: "a",
          title: "渡口",
          content: "持票登船",
          rules: { keywords: "码头、船票;跳板", priority: 20 },
        },
        {
          id: "w",
          title: "潮汐",
          content: "每日两潮",
          rules: { mode: "always" },
        },
        {
          id: "s",
          title: "港规",
          content: "不得回航",
          rules: { mode: "manual", selected: true, priority: 80 },
        },
      ],
      ideas: [
        {
          id: "a",
          title: "后记",
          content: "已存灵感",
          draft: { title: "草稿标题", content: "改动未存" },
        },
        {
          id: "d",
          title: "",
          content: "",
          draft: { title: "新篇", content: "新稿未存" },
        },
      ],
    },
  };
}
const quotes = [
  {
    text: "林初站在船头",
    memo: "写出摇晃感",
    uid: "private-uid",
    paragraph: 2,
    offset: 1,
    from: 9,
    to: 15,
  },
];
function run(
  book,
  { fixed = [], picked = [], query = "", auto = true, budget = 8000 } = {},
) {
  const result = chatSources(book, quotes, fixed, picked, query, auto, budget);
  const { text, sources } = result;
  assert(text.length <= Math.max(0, budget));
  assert.equal(new Set(sources.map((s) => s.id)).size, sources.length);
  assert.equal(text.isWellFormed(), true);
  const sections = text ? text.split("\n\n[") : [];
  assert.equal(sections.length, sources.length);
  sources.forEach(({ title, kind, chapterId, excerpt, sample }, i) => {
    const section = sections[i];
    assert(section.startsWith(`${i ? "" : "["}${i + 1}] ${kind} · ${title}\n`));
    const body = section.slice(section.indexOf("\n") + 1);
    assert(body.trim());
    assert(
      sample &&
        sample.length <= 320 &&
        sample.isWellFormed() &&
        body.includes(sample),
    );
    if (chapterId) {
      assert(excerpt && excerpt.length <= 64 && excerpt.isWellFormed());
      assert(
        book.chapters.find((c) => c.id === chapterId).text.includes(excerpt),
      );
      assert(body.includes(excerpt));
    } else assert.equal(excerpt, undefined);
  });
  return result;
}
const idFor = (book, title) =>
  chatCatalog(book).find((s) => s.title === title).id;

test("只读目录按类型区分同名 ID，随笔只取上次保存版本", () => {
  const b = sample(),
    before = structuredClone(b);
  const list = chatCatalog(b);
  assert.equal(list.length, 9);
  assert.equal(new Set(list.map((s) => s.id)).size, list.length);
  assert.deepEqual(
    list.filter((s) => s.chapterId).map((s) => s.chapterId),
    ["a", "b", "c"],
  );
  assert.doesNotMatch(JSON.stringify(list), /草稿|新篇|隐者|灵感|船头|水性/);
  const all = run(b, { picked: list.map((s) => s.id) });
  assert.match(all.text, /已存灵感/);
  assert.doesNotMatch(all.text, /未存|草稿|禁用秘密/);
  assert.deepEqual(b, before);
});

test("旧书稿不执行迁移，不改 ID 或原数据", () => {
  const b = Object.freeze({
    id: "old",
    title: "旧书",
    index: 0,
    chapters: [Object.freeze({ title: "序", text: "旧文" })],
    tools: Object.freeze({ people: "旧人", world: "旧世界", ideas: "旧想法" }),
  });
  const list = chatCatalog(b);
  assert.deepEqual(chatCatalog(b), list);
  const { text } = run(b, { auto: false, picked: list.map((s) => s.id) });
  for (const s of ["旧文", "旧人", "旧世界", "旧想法"])
    assert(text.includes(s));
});

test("关闭自动检索不读未选章节，不附带常驻、手动勾选或草稿", () => {
  const b = sample();
  for (const chapter of b.chapters)
    Object.defineProperty(chapter, "text", {
      get() {
        assert.fail("读了未选正文");
      },
    });
  Object.defineProperty(b.collections.ideas[0], "draft", {
    get() {
      assert.fail("读取草稿");
    },
  });
  const options = { query: "她在第2章提到了潮汐和港规吗？", auto: false };
  assert.deepEqual(run(b, options), { text: "", sources: [], warning: "" });
  const { text, sources } = run(b, {
    ...options,
    picked: [idFor(b, "钟伯"), "stale", idFor(b, "后记")],
  });
  assert.equal(sources.length, 2);
  assert.match(text, /手选秘密/);
  assert.match(text, /已存灵感/);
  assert.doesNotMatch(text, /潮汐|港规|林初/);
});

test("固定资料、批注、上一章结尾按选择组装，手选整章覆盖重复片段", () => {
  const b = sample();
  b.chapters[0].text = "开头" + "风".repeat(750) + "末尾";
  const { text, sources, warning } = run(b, { auto: false, fixed: chatFixed });
  assert.equal(warning, "");
  for (const s of [
    "章纲乙",
    "北海卷纲",
    "总纲",
    b.summary,
    "第2段第1字",
    quotes[0].text,
    quotes[0].memo,
    "末尾",
  ])
    assert(text.includes(s));
  assert.doesNotMatch(text, /开头|private-uid/);
  assert.equal(
    sources.find((s) => s.kind === "正文批注").excerpt,
    quotes[0].text,
  );
  const [a, current] = chatCatalog(b);
  const both = run(b, {
    fixed: ["上一章结尾", "本章内容", "本章内容"],
    picked: [a.id, current.id, a.id],
    query: "林初",
  });
  assert.equal(both.sources.filter((s) => s.chapterId).length, 2);
  assert(both.text.includes(b.chapters[0].text));
});

test("遵守启用、手动与常驻规则，别名、触发词和档案字段参与组装", () => {
  const b = sample();
  const stale = idFor(b, "钟伯");
  b.collections.people[1].rules.enabled = false;
  const { text, sources } = run(b, {
    picked: [stale],
    query: "ARI 从跳板登船，钟伯、隐者和后记呢？",
  });
  assert.deepEqual(
    sources.slice(0, 4).map((s) => s.title),
    ["林初", "港规", "潮汐", "渡口"],
  );
  for (const s of [
    "不识水性",
    "旅客",
    "寻亲",
    "师从钟伯",
    "持票登船",
    "林初收起",
  ])
    assert(text.includes(s));
  assert.doesNotMatch(text, /禁用秘密|手选秘密|已存灵感/);
  assert.doesNotMatch(run(sample(), { query: "钟伯" }).text, /手选秘密/);
});

test("中英文数字章号、章名、相对章节与代词", () => {
  const b = sample();
  for (const [query, id] of [
    ["第3章说了什么", "c"],
    ["第二章", "b"],
    ["《相逢》里发生了什么？", "c"],
    ["前一章呢", "a"],
    ["她怎么了？", "b"],
  ]) {
    const { sources, text } = run(b, { query });
    assert.equal(sources.find((s) => s.chapterId)?.chapterId, id, query);
    if (query.includes("她")) assert(text.includes("不识水性"));
  }
});

test("实际发送内容计入标题、分隔符及 Unicode，固定和手选优先，超限明确提示", () => {
  const b = sample();
  b.summary = "🌊追寻𠮷先生";
  const options = {
    fixed: ["作品简介"],
    picked: [idFor(b, "后记")],
    query: "小初",
  };
  const manual = run(b, { ...options, auto: false });
  const limited = run(b, { ...options, budget: manual.text.length });
  assert.deepEqual(limited.sources, manual.sources);
  assert.equal(limited.text, manual.text);
  assert.match(limited.warning, /超出.*预算/);
  const full = run(b, options);
  for (let budget = -1; budget <= full.text.length; budget++) {
    const { text, warning } = run(b, { ...options, budget });
    assert.equal(Boolean(warning), budget < full.text.length);
    if (budget < 10) assert.equal(text, "");
  }
});

test("百万字、多处重复人名、末章原文，截短时仍能跳到线索所在段落", (t) => {
  const b = sample();
  b.collections = { world: [], people: [], ideas: [] };
  b.chapters = Array.from({ length: 250 }, (_, i) => ({
    id: `ch${i}`,
    title: `第${i + 1}章`,
    text: `林初第${i}次出航。` + "远山水色".repeat(1000),
  }));
  const last = b.chapters.at(-1);
  last.text += "\n他取出乌金罗盘，扔进大海。" + "荒原".repeat(400);
  const query = "林初的乌金罗盘在哪里？";
  const start = performance.now();
  const result = run(b, { query, budget: 1000000 });
  t.diagnostic(
    `全书检索 ${(performance.now() - start).toFixed(1)} ms，返回 ${result.text.length} 字符`,
  );
  assert.equal(result.sources[0].chapterId, last.id);
  assert(result.text.length < 3200 && result.sources.length <= 6);
  assert.match(result.sources[0].excerpt, /乌金罗盘/);
  const clipped = run(b, { query, budget: 60 });
  assert.equal(clipped.sources.length, 1);
  assert.match(clipped.sources[0].excerpt, /乌金罗盘/);
  assert(clipped.warning);
  last.text = "线索已被移走。";
  assert.equal(run(b, { query: "乌金罗盘" }).text, "");
});

test("已手选的人物依然可用别名查找正文，卡片只发一次", () => {
  const b = sample();
  const { sources } = run(b, { query: "阿梨", picked: [idFor(b, "林初")] });
  assert.equal(sources.filter((s) => s.title === "林初").length, 1);
  assert(sources.some((s) => s.chapterId === "a"));
});

test("单独手选章节时不访问别的资料库", () => {
  const b = sample();
  const id = idFor(b, "第三章　相逢");
  Object.defineProperty(b, "collections", {
    get() {
      assert.fail("读取了资料库");
    },
  });
  const { text } = run(b, { picked: [id], auto: false });
  assert(text.includes(b.chapters[2].text));
});

test("章名能带出附近的人物和设定，明确问章末时保留结尾", () => {
  const b = sample();
  const { text } = run(b, { query: "《远行》里发生了什么？" });
  for (const s of ["不识水性", "持票登船", "林初收起银色船票"])
    assert(text.includes(s));
  b.chapters[2].text = "章首" + "雨声".repeat(2500) + "钟声渐远。";
  const end = run(b, { query: "第三章最后一段" });
  assert(end.text.includes("钟声渐远。"));
  assert(!end.text.includes("章首"));
});
