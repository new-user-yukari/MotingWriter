const assert = require("node:assert/strict"),
  { randomUUID } = require("node:crypto");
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
  const chapter = (n, title, text) => ({
    id: "c" + n,
    title: "第" + n + "章　" + title,
    volume: n < 4 ? "v1" : "v2",
    text,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    },
  });
  const b = {
    id,
    title: "雾港纪事",
    volumes: [
      { id: "v1", title: "第一卷 夜航" },
      { id: "v2", title: "第二卷 归途" },
    ],
    index: 0,
    chapters: [
      chapter(1, "来信", "一枚锈蚀的铜扣从父亲的信封里掉了出来。"),
      chapter(
        2,
        "渡口",
        "第二声钟还未响完，岸灯便向后退去。船夫微微皱眉。林初望着名簿，微微皱眉。白羽微微皱眉，收起船票。",
      ),
      chapter(3, "名簿", "白羽站在灯塔上。"),
      chapter(4, "旧锁", "林初把铜扣按进锁孔。"),
    ],
    tools: { outline: "追查渡船失踪案。" },
    studio: {
      cards: [
        {
          id: "saved",
          kind: "收藏",
          category: "伏笔",
          title: "失踪的船夫",
          text: "船夫没有在第三声钟响时出现。",
          enabled: false,
          origin: { chapter: "c2", label: "渡口" },
        },
      ],
      findings: [],
      summaries: {},
      direction: { choices: {}, rules: [], previous: false },
    },
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  await run(`window.desk.configure('${url}','demo-novel','')`);
  const done = new Promise((res) => wc.once("did-finish-load", res));
  wc.reload();
  await done;
  await pause();
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  async function open() {
    await run(
      `[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('雾港纪事')&&el.innerText.includes('4 章')).click()`,
    );
    await pause();
  }
  await open();
  await run(
    `{const el=document.querySelector('.ProseMirror');el.focus();const range=document.createRange();range.selectNodeContents(el.querySelector('p'));getSelection().removeAllRanges();getSelection().addRange(range);true}`,
  );
  await pause();
  await run(
    `document.querySelector('.ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`,
  );
  await pause();
  const plot = await openTool("plot", ".markPlot");
  const press = (q) => clickTool(plot, q),
    inspect = (js) => toolRun(plot, js),
    write = (label, t) => toolInput(plot, `[aria-label="${label}"]`, t);
  const tab = (t) => press(`[data-plot="${t}"]`);
  const select = async (label, value) => {
    await inspect(
      `{const el=document.querySelector('[aria-label="${label}"]');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await inspect("window.confirm=()=>true;true");
  assert.equal(
    await inspect(
      `document.querySelector('.plotSheet blockquote').textContent`,
    ),
    b.chapters[0].text,
  );
  await write("事件名称", "生锈的铜扣");
  await write("事件与后果", "林初把信里的铜扣带上了船。");
  await write("隐藏真相", "密室机关的钥匙");
  await select("计划回收章节", "c3");
  await write("关联人物", "林初");
  await write("事件地点", "林初家中");
  await write("故事日序", "1");
  await write("事件时刻", "09:00");
  await write("截止日序", "2");
  await press(".itemFields summary");
  await press(".addItem");
  await write("物品名称", "铜扣");
  await write("持有者", "林初");
  await write("物品状态", "锈蚀");
  await write("新剧情线", "寻找父亲、身世之谜");
  await press(".savePlotEvent");
  await until(
    async () => (await read()).plot?.events.length === 1,
    "hook not saved",
  );
  assert.equal((await read()).plot.lines.length, 2);
  await click(".row:nth-child(2 of .row) .jump");
  await press(".advanceHook");
  await write("事件名称", "船夫认出旧物");
  await write("故事日序", "1");
  await write("事件时刻", "19:00");
  await write("事件地点", "南岸码头");
  await press(".savePlotEvent");
  await click(".row:last-child .jump");
  assert.match(
    await inspect('document.querySelector(".hookCard").textContent'),
    /本章回收/,
  );
  await run("document.querySelectorAll('.row .jump')[3].click()");
  await pause();
  assert.equal((await read()).index, 3);
  assert.match(
    await inspect('document.querySelector(".hookCard").textContent'),
    /逾期/,
  );
  assert(await run('!!document.querySelector(".plotBadge")'));
  await tab("提取与审核");
  await press(".importHook");
  await press(".savePlotEvent");
  assert.equal((await read()).studio.cards.length, 1);
  const studio = await openTool("studio");
  await clickTool(studio, '[data-page="收藏夹"]');
  await clickTool(studio, ".studioItem");
  assert(!(await toolRun(studio, `!!document.querySelector('.saveMaterial')`)));
  await clickTool(studio, ".editLinked");
  await write("事件名称", "船夫的下落");
  await press(".savePlotEvent");
  assert.equal(
    await toolRun(
      studio,
      `document.querySelector('.studioPane h2').textContent`,
    ),
    "船夫的下落",
  );
  assert.equal((await read()).studio.cards[0].title, "失踪的船夫");
  studio.close();
  await pause();
  await tab("提取与审核");
  await select("提取起始章节", "c2");
  await select("提取结束章节", "c2");
  reply(
    JSON.stringify([
      {
        kind: "埋设",
        title: "第二声钟",
        detail: "渡船似乎提前出航。",
        lines: ["寻找父亲", "夜航疑云"],
        day: 1,
        clock: "19:00",
        place: "渡船",
        actors: ["白羽"],
        quote: b.chapters[1].text,
      },
      {
        kind: "事件",
        title: "灯塔上的目击者",
        detail: "白羽记得灯光的位置。",
        lines: ["夜航疑云"],
        day: 1,
        clock: "19:00",
        place: "灯塔",
        actors: ["白羽"],
      },
    ]),
  );
  await press(".startPlotScan");
  await until(
    async () => (await read()).plot.proposals.length === 2,
    "no review items",
  );
  assert.equal((await read()).plot.events.length, 3);
  assert(!JSON.stringify(chats.at(-1)).includes("密室机关"));
  await screenshot(plot, "docs/plot-review.png");
  await press(".reviewPlot");
  await press(".savePlotEvent");
  await press(".reviewPlot");
  await press(".savePlotEvent");
  assert.equal((await read()).plot.lines.length, 3);
  await tab("伏笔");
  await screenshot(plot, "docs/plot-hooks.png");
  await press(".resolveHook");
  await write("事件名称", "铜扣打开旧锁");
  await write("事件地点", "灯塔地下");
  await write("故事日序", "3");
  await press(".savePlotEvent");
  assert.match(
    await inspect('document.querySelector(".hookCard").textContent'),
    /已回收/,
  );
  await tab("剧情线");
  await screenshot(plot, "docs/plot-lines.png");
  assert.equal(
    await inspect('document.querySelectorAll(".lineGrid tbody tr").length'),
    3,
  );
  await press(".lineGrid tbody th button");
  assert.equal(await inspect('document.querySelectorAll(".pEvent").length'), 4);
  await press(".manageStages");
  await press(".newStage");
  await write("阶段名称", "渡口寻人");
  await write("阶段目标", "弄清船夫为何认得铜扣。");
  await press(".newStageNode");
  await write("计划节点", "取得父亲的信物");
  await select("计划章节", "c1");
  await select("实际事件", (await read()).plot.events[0].id);
  await press(".newStageNode");
  await toolInput(
    plot,
    '.stageNodeEdit:nth-last-child(2) [aria-label="计划节点"]',
    "找到渡船的航行记录",
  );
  await inspect(
    `document.querySelector('.newStageNode').scrollIntoView({block:'end'})`,
  );
  await screenshot(plot, "docs/line-stage-editor.png");
  await press(".saveLine");
  assert.equal(
    await inspect(`document.querySelector('.stagePanel progress').value`),
    1,
  );
  assert.equal((await read()).plot.events.length, 6);
  await screenshot(plot, "docs/line-stages.png");
  await press(".stageNode:last-child");
  await write("事件名称", "船夫交出夜航记录");
  await press(".savePlotEvent");
  assert.equal(
    await inspect(`document.querySelector('.stagePanel progress').value`),
    2,
  );
  await press(".stageNode:last-child");
  await press(".plotSheet .dangerLink");
  assert.equal(
    await inspect(`document.querySelector('.stagePanel progress').value`),
    1,
  );
  await tab("时间轴");
  await press(".addPlot");
  await write("事件名称", "回忆父亲的告别");
  await write("故事日序", "-10");
  await write("时间描述", "十天前");
  await write("关联人物", "林初");
  await write("事件地点", "旧站台");
  await press(".savePlotEvent");
  assert.match(
    await inspect('document.querySelector(".pEvent").textContent'),
    /告别/,
  );
  await screenshot(plot, "docs/plot-timeline.png");
  await select("物品流转", "铜扣");
  assert.match(
    await inspect(`document.querySelector('.itemNow').textContent`),
    /林初/,
  );
  await screenshot(plot, "docs/plot-items.png");
  await select("物品流转", "");
  await press(".showTracks");
  assert.equal(
    await inspect('document.querySelectorAll(".trackGrid thead th").length'),
    3,
  );
  await screenshot(plot, "docs/plot-tracks.png");
  await press(".pChoices button:last-child");
  assert.match(
    await inspect('document.querySelector(".pEvent").textContent'),
    /生锈的铜扣/,
  );
  await tab("提醒");
  assert.match(
    await inspect('document.querySelector(".plotMain").textContent'),
    /同时异地/,
  );
  assert.match(
    await inspect(`document.querySelector('.plotMain').textContent`),
    /期限已过/,
  );
  await press(".showAudit");
  reply(
    JSON.stringify([
      {
        kind: "物品",
        problem: "请核对铜扣从收到到开锁期间是否始终由林初保管。",
        quote: "林初把铜扣按进锁孔。",
        prior: "c1",
        before: b.chapters[0].text,
        advice: "若中途转手，请补充取回过程。",
      },
    ]),
  );
  await press(".runAudit");
  await until(
    async () => (await read()).plot.runs?.some((r) => r.source === "审查"),
    "audit failed",
  );
  assert(!JSON.stringify(chats.at(-1)).includes("密室机关"));
  await inspect(
    `document.querySelector('.auditCard').scrollIntoView({block:'center'})`,
  );
  await pause();
  await screenshot(plot, "docs/plot-audit.png");
  await press(".auditNote");
  await pause();
  assert.match(
    await run(`document.querySelector('[aria-label="正文批注"]').value`),
    /物品疑点/,
  );
  assert.equal((await read()).chapters[3].text, b.chapters[3].text);
  await click(".tabs button:first-child");
  await click('[data-tool="plot"]');
  await select("疑点处理", "有意安排");
  assert.equal((await read()).plot.runs[0].issues[0].state, "有意安排");
  assert(await inspect(`document.querySelector('.runAudit').disabled`));
  await tab("提取与审核");
  await select("提取起始章节", "c3");
  await select("提取结束章节", "c3");
  await press('[aria-label="跨章追踪"]');
  const targetHook = (await read()).plot.events.find(
    (e) => e.title === "第二声钟",
  );
  reply(
    JSON.stringify([
      {
        kind: "推进",
        title: "塔上证人",
        detail: "白羽在塔顶观察渡船。",
        parent: targetHook.id,
        reason: "目击者能核对离岸时间。",
        quote: b.chapters[2].text,
      },
    ]),
  );
  await press(".startPlotScan");
  await until(
    async () => (await read()).plot.proposals.length === 1,
    "tracking failed",
  );
  assert(JSON.stringify(chats.at(-1)).includes("第二声钟"));
  assert(!JSON.stringify(chats.at(-1)).includes("密室机关"));
  assert.equal((await read()).plot.proposals[0].event.parent, targetHook.id);
  await inspect(
    `document.querySelector('.pCandidate').scrollIntoView({block:'center'})`,
  );
  await pause();
  await screenshot(plot, "docs/plot-track-suggest.png");
  await press(".reviewPlot");
  await press(".savePlotEvent");
  await tab("提醒");
  plot.setSize(720, 565);
  await pause();
  for (const k of ["剧情线", "时间轴", "提醒", "提取与审核", "伏笔"]) {
    await tab(k);
    assert(
      await inspect(
        'document.body.scrollWidth<=innerWidth&&document.querySelector(".plotScroll").scrollWidth<=document.querySelector(".plotScroll").clientWidth',
      ),
      k + " overflow",
    );
  }
  await screenshot(plot, "docs/plot-narrow.png");
  await press(".sendPlot");
  await press(".pSendList input");
  assert(
    !(await inspect(
      'document.querySelector(".plotSheet blockquote").textContent.includes("密室机关")',
    )),
  );
  const n = chats.length;
  const ai = await openTool("chat", ".checkPlot", plot);
  await pause();
  const draft = await toolRun(ai, 'document.querySelector(".talkInput").value');
  assert(draft.includes("生锈的铜扣"));
  assert(!draft.includes("密室机关"));
  assert.equal(chats.length, n);
  ai.close();
  await pause();
  await press(".findPlot");
  await until(
    async () => (await read()).index === 0,
    "failed to jump to chapter",
  );
  assert(
    await run('document.querySelector("footer").innerText.includes("选中")'),
  );
  await click('[data-tool="plot"]');
  plot.close();
  await pause();
  await click(".back");
  await open();
  const reopened = await openTool("plot");
  assert.match(
    await toolRun(reopened, 'document.querySelector(".hookCard").textContent'),
    /已回收/,
  );
  assert.equal((await read()).plot.events.length, 8);
  assert.equal((await read()).plot.events[0].items[0].name, "铜扣");
  reopened.close();
  await pause();
  const finder = await openTool("find");
  await toolRun(finder, "window.confirm=()=>true;true");
  await clickTool(finder, ".switchResources");
  await toolInput(finder, '[aria-label="搜索本书资料"]', "铜扣");
  await clickTool(finder, ".searchBook");
  assert(
    await toolRun(
      finder,
      `document.querySelectorAll('.resourceHit').length>=3`,
    ),
  );
  assert(
    !(await toolRun(finder, `document.body.textContent.includes('密室机关')`)),
  );
  await clickTool(finder, ".resourceHit input");
  await screenshot(finder, "docs/book-lookup.png");
  const before = chats.length;
  const result = await openTool("chat", '[data-transfer="对话"]', finder);
  assert.match(
    await toolRun(result, `document.querySelector('.talkInput').value`),
    /铜扣/,
  );
  assert.equal(chats.length, before);
  result.close();
  finder.close();
  await pause();
  assert.equal((await read()).plot.lines[0].stages[0].nodes.length, 2);
  const words = await openTool("words");
  const doCheck = (q) => clickTool(words, q),
    look = (js) => toolRun(words, js);
  await doCheck('[data-proof="重复短语"]');
  await look(
    `{const el=document.querySelector('[aria-label="检查范围"]');el.value='book';el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await pause();
  await doCheck(".proofRun");
  await until(
    () => look(`!!document.querySelector('.proofHit')`),
    "missing phrase results",
  );
  assert.match(
    await look(`document.querySelector('.proofTerm').textContent`),
    /微微皱眉3/,
  );
  await screenshot(words, "docs/proof-repeats.png");
  await doCheck(".proofHit");
  assert.equal((await read()).index, 1);
  assert(
    await run(
      `document.querySelector('footer').innerText.includes('选中 4 字')`,
    ),
  );
  await click('[data-tool="words"]');
  await doCheck(".proofIgnore");
  assert(!(await look(`!!document.querySelector('.proofTerm')`)));
  await doCheck(".proofIgnored summary");
  await doCheck(".proofIgnored button");
  await doCheck(".reviewHits");
  await screenshot(words, "docs/proof-review.png");
  const reviewer = await openTool("chat", ".proofSend", words);
  assert.match(
    await toolRun(reviewer, `document.querySelector('.talkInput').value`),
    /微微皱眉/,
  );
  assert.equal(chats.length, before);
  await doCheck(".proofLine button");
  await doCheck(".proofSend");
  assert.match(
    await toolRun(reviewer, `document.querySelector('.talkInput').value`),
    /本轮本章资料/,
  );
  assert.equal(chats.length, before);
  reviewer.close();
  await pause();
  await doCheck('[data-proof="高频词"]');
  await doCheck(".proofRun");
  await until(
    () => look(`!!document.querySelector('.proofHit')`),
    "missing term results",
  );
  await screenshot(words, "docs/proof-frequency.png");
  words.setSize(545, 490);
  await pause();
  assert(
    await look(
      `document.querySelector('.body').scrollWidth<=document.querySelector('.body').clientWidth`,
    ),
  );
  await screenshot(words, "docs/proof-narrow.png");
  await run(
    `document.querySelector('.ProseMirror').focus();document.getSelection().collapseToEnd();document.execCommand('insertText',false,' 章节改动')`,
  );
  await until(
    () => look(`document.querySelector('.proofHit')?.disabled`),
    "modified text should invalidate positions",
  );
  words.close();
  await pause();
  await click(".back");
  console.log("PLOT PASS");
};
