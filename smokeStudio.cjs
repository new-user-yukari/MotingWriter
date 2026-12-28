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
  payloads,
}) {
  const id = "book-" + randomUUID(),
    lines = [
      "钟声渐近。林初走上跳板。",
      "船夫低头翻开册子，指了指最后一行。",
      "墨还没干。",
    ];
  const chapter = (id, title, texts) => ({
    id,
    title,
    volume: "v",
    text: texts.join("\n"),
    body: {
      type: "doc",
      content: texts.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text }],
      })),
    },
  });
  const b = {
    id,
    title: "雾港纪事 · 夜航",
    index: 1,
    volumes: [{ id: "v", title: "第一卷" }],
    chapters: [
      chapter("one", "第1章　来信", ["父亲嘱咐她在第三声钟后上船。"]),
      chapter("two", "第2章　名簿", lines),
    ],
    collections: {
      people: [],
      world: [
        { id: "w1", title: "雾港", content: "沿岸常有浓雾。" },
        { id: "w2", title: "雾港", content: "第三声钟后开船。" },
      ],
      ideas: [],
    },
    tools: { "outline-two": "林初看到自己的名字。" },
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  await run(`window.desk.configure('${url}','demo-novel','')`);
  const done = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await done;
  await pause();
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  const open = async () => {
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  await open();
  const studio = await openTool("studio"),
    press = (q) => clickTool(studio, q),
    inspect = (js) => toolRun(studio, js),
    field = (q, v) => toolInput(studio, q, v),
    tab = (t) => press(`[data-page="${t}"]`);
  const choose = async (w, q, value) => {
    await toolRun(
      w,
      `{const x=document.querySelector('${q}');x.value='${value}';x.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await inspect("window.confirm=()=>true;true");
  await screenshot(studio, "docs/studio-analysis.png");
  const results = [
    {
      kind: "文风",
      title: "以动作代替解释",
      text: "让读者从物件和停顿判断人物态度。",
      quote: "墨还没干。",
    },
    {
      kind: "人物",
      title: "林初",
      text: "带着父亲的叮嘱来到码头。",
      quote: "林初走上跳板。",
    },
  ];
  reply(JSON.stringify(results));
  await press(".startScan");
  await until(
    async () => (await read()).studio?.findings.length === 2,
    "scan failed",
  );
  assert(!JSON.stringify(chats.at(-1)).includes("父亲嘱咐"));
  assert(!JSON.stringify(chats.at(-1)).includes("林初看到自己的名字"));
  await press(".seeFindings");
  await press(".finding");
  await press(".acceptFinding");
  assert.equal((await read()).studio.cards[0].enabled, false);
  await press(".finding");
  await press(".acceptFinding");
  assert.equal((await read()).collections.people[0].title, "林初");
  const lore = await openTool("lore");
  await clickTool(lore, ".mergeEntries");
  await screenshot(lore, "docs/lore-merge.png");
  await clickTool(
    lore,
    ".mergeDialog .cancel, .mergeDialog button:first-child",
  );
  assert.equal((await read()).collections.world.length, 2);
  await clickTool(lore, ".mergeEntries");
  await clickTool(lore, ".confirmMerge");
  assert.deepEqual(
    (await read()).collections.world.map((e) => e.content),
    ["沿岸常有浓雾。\n\n第三声钟后开船。"],
  );
  await clickTool(lore, ".switches button:last-child");
  await press(".studioTop .studioChoices button:first-child");
  for (const kind of ["剧情", "伏笔"]) {
    await inspect(
      `[...document.querySelectorAll('.studioChoices button')].find(el=>el.textContent.trim()==='${kind}').click()`,
    );
    await pause();
  }
  const beforeRequests = chats.length;
  reply(
    JSON.stringify([
      { kind: "人物", title: "林初", text: "正在登船。" },
      { kind: "剧情", title: "登船", text: "林初见到船夫。" },
      {
        kind: "伏笔",
        title: "未干的墨",
        text: "有人刚刚动过名簿。",
        quote: "墨还没干。",
      },
    ]),
  );
  await press(".startScan");
  await until(
    async () => (await read()).plot?.proposals.length === 1,
    "mixed analysis failed",
  );
  assert.equal(chats.length, beforeRequests + 1);
  assert.equal((await read()).studio.findings.length, 1);
  assert.equal(
    (await read()).memories["chapter:two"].pending.fields.剧情摘要,
    "林初见到船夫。",
  );
  await press(".seeFindings");
  const review = await openTool("plot", ".toPlotReview", studio);
  assert.equal(
    await toolRun(
      review,
      `document.querySelector('[data-plot="提取与审核"]').getAttribute('aria-pressed')`,
    ),
    "true",
  );
  await clickTool(review, ".reviewPlot");
  await clickTool(review, ".savePlotEvent");
  assert.equal((await read()).plot.events[0].title, "未干的墨");
  review.close();
  await pause();
  const pending = await openTool("memory", ".toMemoryReview", studio);
  assert.equal(
    await toolRun(
      pending,
      `document.querySelector('[aria-label="剧情摘要"]').value`,
    ),
    "林初见到船夫。",
  );
  await clickTool(pending, ".confirmMemory");
  pending.close();
  await pause();
  await press(".finding");
  assert(await inspect(`!!document.querySelector('.mergePreview')`));
  await screenshot(studio, "docs/studio-merge.png");
  await press(".acceptFinding");
  assert.equal((await read()).collections.people.length, 1);
  assert.equal(
    await toolRun(lore, `document.querySelector('.entryContent').value`),
    "带着父亲的叮嘱来到码头。\n\n正在登船。",
  );
  lore.close();
  await pause();
  await tab("文风样本");
  await press(".studioItem");
  await press('[aria-label="创作引用"]');
  await press(".saveMaterial");
  await tab("创作偏好");
  await press(".newMaterial");
  await field('[aria-label="条目标题"]', "对话节奏");
  await field('[aria-label="条目内容"]', "少用解释性的旁白。");
  await press('[aria-label="创作引用"]');
  await press(".saveMaterial");
  await tab("叙事设置");
  await choose(studio, '[aria-label="文风"]', "轻小说");
  await choose(studio, '[aria-label="推进速度"]', "慢速");
  await choose(studio, '[aria-label="冲突强度"]', "激烈");
  await press(".studioChoices button");
  await press(".saveDirection");
  assert.equal((await read()).studio.direction.choices.文风, "轻小说");
  await screenshot(studio, "docs/studio-narrative.png");
  const bounds = studio.getBounds();
  studio.setSize(720, 560);
  await pause();
  assert(
    await inspect(
      `document.querySelector('.studioScroll').scrollWidth<=document.querySelector('.studioScroll').clientWidth`,
    ),
  );
  await screenshot(studio, "docs/studio-narrow.png");
  studio.setBounds(bounds);
  await pause();
  await tab("总结设置");
  await field(".summaryInstruction", "重点记录印章的去向。");
  await press(".saveSummary");
  assert.equal(
    (await read()).studio.summaries.章节.instruction,
    "重点记录印章的去向。",
  );
  const memory = await openTool("memory");
  await toolRun(memory, "window.confirm=()=>true;true");
  reply('{"剧情摘要":"林初登船。"}');
  await clickTool(memory, ".generateMemory");
  assert.match(chats.at(-1)[0].content, /重点记录印章/);
  memory.close();
  await pause();
  const ai = await openTool("chat", ".tabs button:nth-child(2)"),
    act = (q) => clickTool(ai, q),
    see = (js) => toolRun(ai, js);
  await see("window.confirm=()=>true;true");
  await act(".modes button:last-child");
  const data = await see('document.querySelector(".payload pre").textContent');
  for (const word of ["轻小说", "让读者从物件", "少用解释性的旁白"])
    assert(data.includes(word), word);
  await screenshot(ai, "docs/studio-creation.png");
  await act(".modes button:first-child");
  reply("方案一，把信收好。\n方案二，让船夫先开口。");
  await toolInput(ai, ".talkInput", "这里怎么继续？");
  await act(".talkSend");
  assert(!JSON.stringify(chats.at(-1)).includes("少用解释性的旁白"));
  const pick = async () => {
    await see(
      `{const el=document.querySelector('.talkPost.assistant .talkText'),t=el.firstChild,r=document.createRange();r.setStart(t,t.textContent.indexOf('让船夫'));r.setEnd(t,t.length);getSelection().removeAllRanges();getSelection().addRange(r);el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));true}`,
    );
    await pause();
  };
  await pick();
  await screenshot(ai, "docs/studio-selection.png");
  await act('[data-take="细纲"]');
  assert.equal(
    (await read()).tools["outline-two"],
    "林初看到自己的名字。\n\n让船夫先开口。",
  );
  for (let i = 0; i < 2; i++) {
    await pick();
    await act('[data-take="人物"]');
    await toolInput(ai, '[aria-label="资料名称"]', "林初");
    await act(".takeMenu .takeGrid button:last-child");
  }
  const afterTake = (await read()).collections.people;
  assert.equal(afterTake.length, 1);
  assert.equal(afterTake[0].content.split("让船夫先开口。").length, 2);
  await pick();
  await act('[data-keep="收藏"]');
  await press(".saveMaterial");
  assert.equal((await read()).studio.cards[0].text, "让船夫先开口。");
  await press(".studioItem");
  await press(".studioButtons button:nth-child(2)");
  await until(
    () => see('!!document.querySelector(".fromCollection")'),
    "bookmark jump failed",
  );
  await press(".moveIdea");
  assert.equal((await read()).studio.cards.length, 2);
  const ideas = await openTool("ideas");
  assert.match(
    await toolRun(ideas, `document.querySelector('.ideaSource').textContent`),
    /来自收藏/,
  );
  await toolInput(ideas, ".entryTitle", "船夫的决定");
  await clickTool(ideas, ".saveIdea");
  assert((await read()).collections.ideas[0].bookmark.origin.thread);
  ideas.close();
  ai.close();
  studio.close();
  await pause();
  const range = async () => {
    await run(
      `{const el=document.querySelector('.ProseMirror');el.focus();const ps=el.querySelectorAll('p');const r=document.createRange();r.setStart(ps[0].firstChild,5);r.setEnd(ps[1].firstChild,8);getSelection().removeAllRanges();getSelection().addRange(r);true}`,
    );
    await pause();
    await run(
      `document.querySelector('.ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`,
    );
    await pause();
  };
  await range();
  await click(".rewriteSelection");
  await choose(win, '[aria-label="改写方式"]', "扩写选段");
  reply("林初在跳板上停了一步。\n船夫把册子转到她面前");
  await click(".generateRewrite");
  await screenshot(win, "docs/rewrite-preview.png");
  await click(".acceptRewrite");
  const updated = (await read()).chapters[1].text;
  assert.equal(
    updated,
    lines[0].slice(0, 5) +
      "林初在跳板上停了一步。\n船夫把册子转到她面前" +
      lines[1].slice(8) +
      "\n" +
      lines[2],
  );
  await click('[title="撤销"]');
  assert.equal(
    await run(`document.querySelector('.ProseMirror').textContent`),
    lines.join(""),
  );
  await click(".back");
  await open();
  assert.equal((await read()).studio.cards.length, 2);
  await click(".back");
  console.log("STUDIO PASS");
};
