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
  const book = {
    id,
    title: "雾港 · 旧玉之谜",
    index: 0,
    volumes: [{ id: "v", title: "第一卷" }],
    chapters: [
      "灯塔上的雾笛响了三声。",
      "老船夫将一块玉佩交给林初。",
      "周伯在渡口停下船。",
    ].map((text, i) => ({
      id: "c" + i,
      volume: "v",
      title: ["第一章 灯塔", "第二章 旧玉", "第三章 重逢"][i],
      body: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      },
      text,
    })),
    collections: {
      people: [
        {
          id: "p",
          title: "周伯",
          content: "老船夫，守着渡口。",
          rules: { aliases: "老船夫" },
        },
      ],
      world: [
        {
          id: "secret",
          title: "玉佩",
          content: "未公开的身世",
          rules: { enabled: false },
        },
      ],
      ideas: [],
    },
  };
  await run(
    `window.desk.save('${id}',${JSON.stringify(JSON.stringify(book))})`,
  );
  await run(`window.desk.configure('${url}','demo-novel','')`);
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  async function open() {
    const loaded = new Promise((resolve) =>
      wc.once("did-finish-load", resolve),
    );
    wc.reload();
    await loaded;
    await pause();
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${book.title}')).click()`,
    );
    await pause();
    const child = await openTool("chat", ".tabs button:nth-child(2)");
    await toolRun(child, "window.confirm=()=>true;true");
    return child;
  }
  let chat = await open();
  const js = (s) => toolRun(chat, s);
  const press = (q) => clickTool(chat, q);
  const mode = async (m) => {
    await js(
      `{const el=document.querySelector('[aria-label="对话模式"]');el.value='${m}';el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const send = async (text, answers) => {
    reply(answers.map((x) => (typeof x === "string" ? x : JSON.stringify(x))));
    await toolInput(chat, ".talkInput", text);
    await press(".talkSend");
  };
  await mode("作品查询");
  await press(".workScope");
  assert.equal(
    await js('document.querySelectorAll(".scopePicker input:checked").length'),
    4,
  );
  await press(".scopePicker label:nth-of-type(6) input");
  await screenshot(chat, "docs/work-scope.png");
  await press(".saveScope");
  const count = chats.length;
  await send("送给林初玉佩的老船夫是谁？后来出现过吗？", [
    { search: ["玉佩"] },
    { search: ["老船夫"] },
    {
      answer:
        "送玉佩的是周伯 [3]。他在第二章把玉佩交给林初 [2]，第三章又在渡口出现 [4]。",
      changes: [{ kind: "人物", name: "周伯", text: "不允许" }],
    },
  ]);
  await until(
    () => js('!!document.querySelector(".replyUsage")'),
    "未收到查询结果",
  );
  assert.equal(chats.length, count + 3);
  assert.doesNotMatch(JSON.stringify(chats.slice(count)), /未公开的身世/);
  assert.match(JSON.stringify(chats.at(-1)), /渡口停下船/);
  assert.equal(await js('!!document.querySelector(".workReview")'), false);
  assert.match(
    await js('document.querySelector(".replyUsage").innerText'),
    /3,?330/,
  );
  await screenshot(chat, "docs/work-query.png");
  await press(".workSteps summary");
  assert.match(
    await js('document.querySelector(".workSteps").innerText'),
    /玉佩.*匹配/,
  );
  await screenshot(chat, "docs/work-steps.png");
  await press(".workSteps summary");
  await press(".talkCitation:nth-of-type(2)");
  await press(".workEdit");
  await until(
    () => run('!!document.querySelector(".cePrompt")'),
    "未转交协同改稿",
  );
  assert.match(
    await run('document.querySelector(".cePrompt").value'),
    /老船夫将一块玉佩交给林初/,
  );
  assert.equal((await read()).index, 1);
  assert.equal(chats.length, count + 3);
  await click('[title="关闭协同改稿"]');
  chat.restore();
  chat.show();
  await pause();
  await mode("作品管理");
  const changes = [
    {
      kind: "人物",
      name: "周伯",
      match: "守着渡口",
      text: "受林家之托保管玉佩",
      reason: "保留旧身份，补充与玉佩的关联。",
    },
    {
      kind: "人物",
      name: "林初",
      text: "从周伯手中接过玉佩，对其来历一无所知。",
    },
    {
      kind: "关系",
      chapter: 2,
      name: "林初",
      target: "周伯",
      text: "因玉佩结识，尚未建立信任。",
    },
    {
      kind: "伏笔",
      chapter: 2,
      name: "玉佩的来历",
      text: "船夫交给林初旧玉，没有解释缘由。",
    },
    { kind: "细纲", chapter: 3, text: "周伯靠岸，避开林初的追问。" },
  ];
  await send("把讨论确定的人物关系和伏笔整理进资料，第三章先不要揭晓。", [
    {
      answer:
        "建议补充两份人物档案，记录两人的关系，埋下玉佩伏笔，并更新第三章细纲。",
      changes,
    },
  ]);
  await until(
    () => js('!!document.querySelector(".workReview")'),
    "没有审核入口",
  );
  await press(".workReview");
  assert.equal(await js('document.querySelectorAll(".workRow").length'), 5);
  assert.equal((await read()).collections.people.length, 1);
  assert.match(
    await js('document.querySelector(".workPatch del").innerText'),
    /守/,
  );
  await screenshot(chat, "docs/work-review.png");
  await press(".workRow:nth-of-type(2) input");
  assert.equal(
    await js('document.querySelector(".workRow:nth-of-type(3) input").checked'),
    false,
  );
  await press(".workRow:nth-of-type(3) input");
  await toolInput(chat, ".workRow textarea", "与林家是旧友");
  await press(".workRow:nth-of-type(5) input");
  await press('.talkModal [title="关闭"]');
  await press(".workReview");
  assert.equal(
    await js('document.querySelector(".workRow textarea").value'),
    "与林家是旧友",
  );
  assert.equal(
    await js('document.querySelector(".workRow:nth-of-type(5) input").checked'),
    false,
  );
  await press('.talkModal [title="关闭"]');
  chat.close();
  await until(() => chat.isDestroyed(), "旧助手窗口仍在关闭");
  await click(".back");
  await until(
    () => run('!!document.querySelector(".openBook")'),
    "写作台尚未退出",
  );
  chat = await open();
  await mode("作品管理");
  assert.match(
    await js('document.querySelector(".workScope").innerText'),
    /5\/8/,
  );
  assert.ok(await js('!!document.querySelector(".workReview")'));
  await send("第三条改为互相提防，其他保留。", [
    {
      answer: "已调整第三项关系。",
      adjust: [
        { row: 1, text: "不可替换锁定项" },
        { row: 3, text: "互相提防。" },
      ],
    },
  ]);
  assert.match(JSON.stringify(chats.at(-1)), /与林家是旧友/);
  await press(".workReview");
  assert.equal(
    await js('document.querySelector(".workRow textarea").value'),
    "与林家是旧友",
  );
  assert.equal(
    await js(
      'document.querySelector(".workRow:nth-of-type(3) textarea").value',
    ),
    "互相提防。",
  );
  assert.equal(
    await js('document.querySelector(".workRow:nth-of-type(5) input").checked'),
    false,
  );
  chat.setSize(466, 720);
  await pause();
  assert(
    await js(
      'document.body.scrollWidth<=innerWidth && document.querySelector(".talkModal .talkBody").scrollWidth<=document.querySelector(".talkModal .talkBody").clientWidth',
    ),
  );
  await screenshot(chat, "docs/work-narrow.png");
  await press(".workApply");
  await until(async () => !!(await read()).workLog?.length, "应用失败");
  const next = await read();
  assert.equal(next.workLog[0].items.length, 4);
  assert.equal(next.collections.people[1].content, "老船夫，与林家是旧友。");
  assert.equal(next.workLog[0].calls, 2);
  assert.equal(next.cast.changes[0].value, "互相提防。");
  assert.equal(next.cast.changes[0].target, "p");
  assert.equal(next.plot.events[0].chapter, "c1");
  assert(!next.tools?.["outline-c2"]);
  assert.equal(next.chapters[0].text, book.chapters[0].text);
  chat.close();
  await pause();
  await click(".back");
  chat = await open();
  await press(".workHistory");
  await press(".workUndo");
  await until(async () => !!(await read()).workLog[0].undone, "重开未能撤销");
  const back = await read();
  assert.deepEqual(back.collections, book.collections);
  assert(!back.plot && !back.cast);
  await press('.talkModal [title="关闭"]');
  await mode("作品管理");
  await send("创建林初档案", [{ answer: "仅提议。", changes: [changes[1]] }]);
  await press(".workReview");
  await press(".workDiscard");
  assert.deepEqual((await read()).collections, book.collections);
  await send("查询玉佩", [{ search: ["玉佩"] }, "等待停止"]);
  await until(() => js('!!document.querySelector(".talkStop")'), "停止入口");
  await press(".talkStop");
  assert.equal(await js('!!document.querySelector(".workReview")'), false);
  chat.close();
  await pause();
  await click(".back");
  reply("");
  console.log("WORK PASS");
};
