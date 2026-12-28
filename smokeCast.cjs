const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
module.exports = async function ({
  win,
  wc,
  run,
  click,
  pause,
  until,
  screenshot,
  toolRun,
  toolInput,
  clickTool,
  openTool,
  chats,
  url,
  reply,
}) {
  const id = "book-" + randomUUID();
  const doc = (text) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
  const chapter = (id, title, text) => ({
    id,
    title,
    volume: "v",
    text,
    body: doc(text),
  });
  const rough = "林初在船上等到第三声钟。章末她才独自读信，得知父亲还活着。";
  const b = {
    id,
    title: "雾港 · 知情者",
    index: 1,
    volumes: [{ id: "v", title: "第一卷 夜航" }],
    chapters: [
      chapter("one", "第1章　海难", "林初一直以为父亲已经遇难。船夫却在找他。"),
      {
        ...chapter("two", "第2章　新信", "林初拆开父亲的信，父亲仍然活着。"),
        rough: { text: rough, body: doc(rough) },
      },
      chapter("three", "第3章　重逢", "秘密结局，船夫其实是她的舅舅。"),
    ],
    collections: {
      people: [
        {
          id: "a",
          title: "林初",
          content: "在雾港长大的少女。",
          rules: {
            aliases: "阿初",
            identity: "见习报务员",
            goal: "寻找父亲",
            habits: "紧张时会摸口袋里的铜扣",
          },
        },
        {
          id: "b",
          title: "船夫",
          content: "在南岸码头开船。",
          rules: { identity: "摆渡人" },
        },
      ],
      world: [],
      ideas: [],
    },
    tools: { "outline-two": "船夫留在甲板，林初在章末才读信。" },
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  await run(`window.desk.configure('${url}','demo-novel','')`);
  const loaded = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await loaded;
  await pause();
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  const open = async () => {
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  await open();
  const lore = await openTool("lore");
  await clickTool(lore, ".switches button:last-child");
  const cast = await openTool("cast", ".openCast", lore),
    press = (q) => clickTool(cast, q),
    inspect = (js) => toolRun(cast, js),
    tab = (t) => press(`[data-cast="${t}"]`),
    field = (name, v) => toolInput(cast, `[aria-label="${name}"]`, v);
  const select = async (w, label, value) => {
    await toolRun(
      w,
      `{const el=document.querySelector('[aria-label="${label}"]');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await inspect("window.confirm=()=>true;true");
  await tab("认知账本");
  await press(".newChange");
  await select(cast, "记录章节", "one");
  await field("变化项目", "父亲的生死");
  await select(cast, "认知类型", "误解");
  await field("人物变化内容", "相信父亲已死于海难");
  await field("消息来源", "港务局的失踪通知");
  await field("人物变化原句", "林初一直以为父亲已经遇难。");
  await press(".saveCast");
  assert.equal((await read()).cast.changes.length, 1);
  await tab("关系图");
  for (const [from, to, text] of [
    ["a", "b", "心存戒备"],
    ["b", "a", "受托保护她"],
  ]) {
    await press(".newChange");
    await select(cast, "记录人物", from);
    await select(cast, "关系对象", to);
    await field("人物变化内容", text);
    await field("消息来源", "两人在码头初遇");
    await press(".saveCast");
  }
  assert.match(
    await inspect(`document.querySelector('.castEdge').textContent`),
    /心存戒备.*受托保护她/,
  );
  await screenshot(cast, "docs/cast-relations.png");
  await tab("提取与审核");
  const before = chats.length;
  reply(
    JSON.stringify([
      {
        kind: "认知",
        person: "a",
        key: "父亲的生死",
        way: "纠正",
        value: "父亲仍然在世",
        scene: 4,
        source: "章末独自读信",
        quote: "林初拆开父亲的信",
      },
    ]),
  );
  await press(".scanCast");
  await until(
    async () => (await read()).cast.pending.length === 1,
    "cast missing candidate",
  );
  assert.equal(chats.length, before + 1);
  assert.doesNotMatch(
    JSON.stringify(chats.at(-1)),
    /秘密结局|紧张时|等到第三声钟|港务局/,
  );
  assert.equal((await read()).cast.changes.length, 3);
  await screenshot(cast, "docs/cast-extract.png");
  await press(".editChange");
  await press(".saveCast");
  assert.equal((await read()).cast.pending.length, 0);
  await tab("认知账本");
  await press('.castQuery input[type="checkbox"]');
  await field("查询认知主题", "父亲");
  assert.match(
    await inspect(`document.querySelector('.changeCard').textContent`),
    /仍然在世/,
  );
  await screenshot(cast, "docs/cast-knowledge.png");
  await select(cast, "回看章节", "one");
  assert.match(
    await inspect(`document.querySelector('.changeCard').textContent`),
    /相信父亲已死/,
  );
  await press(".followCast");
  await tab("变化历史");
  await screenshot(cast, "docs/cast-history.png");
  cast.setSize(720, 540);
  await pause();
  for (const name of [
    "人物概览",
    "认知账本",
    "关系图",
    "变化历史",
    "提取与审核",
  ]) {
    await tab(name);
    assert(
      await inspect(
        `document.body.scrollWidth<=innerWidth&&document.querySelector('.castScroll').scrollWidth<=document.querySelector('.castScroll').clientWidth`,
      ),
      name + " overflow",
    );
  }
  await tab("人物概览");
  await screenshot(cast, "docs/cast-narrow.png");
  cast.close();
  lore.close();
  await pause();
  const ai = await openTool("chat", ".tabs button:nth-child(2)");
  await clickTool(ai, ".modes button:last-child");
  await select(ai, "创作方式", "粗稿生成");
  await clickTool(ai, '[aria-label="人物动态"]');
  const text = await toolRun(
    ai,
    `document.querySelector('.payload pre').textContent`,
  );
  assert.match(text, /相信父亲已死/);
  assert.match(text, /父亲仍然在世/);
  assert.match(text, /顺序 4/);
  assert.doesNotMatch(text, /秘密结局/);
  assert.match(
    await toolRun(ai, `document.querySelector('.createBody').textContent`),
    /知情时点/,
  );
  await screenshot(ai, "docs/cast-creation.png");
  ai.close();
  await pause();
  await click(".back");
  await open();
  assert.equal((await read()).cast.changes.length, 4);
  await click(".back");
  console.log("CAST PASS");
};
