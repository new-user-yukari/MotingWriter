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
  const chapter = (id, title, lines) => ({
    id,
    title,
    volume: "v",
    text: lines.join("\n"),
    body: {
      type: "doc",
      content: lines.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text }],
      })),
    },
  });
  const lines = [
    "雾从河心漫上来。",
    "林初停下脚步。",
    "“今天还开船吗？”",
    "周伯摇摇头，抬手去收缆绳。",
    "“等钟响。”",
    "“第几声？”",
    "风把那张旧纸吹到了岸边。",
  ];
  const now = [
    "林初握紧了手中的船票，仿佛要从那张薄薄的纸上找回一丝勇气。",
    "她不是不肯上船，而是想等一个答案。",
    "周伯的目光落在她的手上，嘴角浮起一抹难以察觉的笑意。",
    "“你究竟在等谁？”",
    "空气仿佛凝固了。",
    "这一刻，她终于意识到，自己等待的从来不是这艘船，而是一个早已离开的人。",
  ];
  const b = {
    id,
    title: "雾港 · 文风校对",
    index: 1,
    volumes: [{ id: "v", title: "第一卷" }],
    chapters: [
      chapter("a", "第一章 旧渡口", [
        ...lines,
        ...lines,
        ...lines,
        ...lines,
        ...lines,
      ]),
      chapter("b", "第二章 船票", [...now, ...now, ...now]),
      chapter("c", "第三章 归途", ["后文不公开"]),
    ],
    collections: {
      people: [
        {
          id: "p",
          title: "周伯",
          content: "船夫",
          rules: { voice: "惜字如金，常用短句回答。" },
        },
        {
          id: "l",
          title: "林初",
          content: "乘客",
          rules: { voice: "习惯先反问，再说自己的想法。" },
        },
      ],
      world: [],
      ideas: [],
    },
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  await run(`window.desk.configure('${url}','demo-novel','')`);
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  const loaded = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await loaded;
  await pause();
  const open = async () => {
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  await open();
  const studio = await openTool("studio");
  const press = (q) => clickTool(studio, q),
    see = (js) => toolRun(studio, js);
  await see("window.confirm=()=>true;true");
  await press('[data-page="文风样本"]');
  await press(".openProfile");
  await press(".sampleChooser label:nth-child(2) input");
  await press(".sampleChooser label:first-child input");
  const n = chats.length;
  const rule =
    "叙事视角：贴近林初，避免替其他人物解释动机。\n句式：以短句为主。\n对白：多用停顿和动作表现迟疑。\n节奏：让物件和声音带出情绪。";
  reply(rule);
  await press(".analyzeProfile");
  await until(
    () => see('!!document.querySelector(".takeProfile")'),
    "文风提炼未完成",
  );
  assert.equal(chats.length, n + 1);
  assert.match(JSON.stringify(chats.at(-1)), /河心/);
  assert.doesNotMatch(JSON.stringify(chats.at(-1)), /勇气|后文不公开|惜字如金/);
  assert(!(await read()).studio?.profile);
  await press(".takeProfile");
  await toolInput(
    studio,
    '[aria-label="作者文风规则"]',
    rule + "\n段落：对白独立成段。",
  );
  await press(".saveProfile");
  await until(async () => !!(await read()).studio?.profile, "未保存档案");
  await press(".openProfile");
  assert.match(
    await see('document.querySelector(".styleEditor textarea").value'),
    /独立成段/,
  );
  await screenshot(studio, "docs/style-profile.png");
  studio.close();
  await pause();
  const words = await openTool("words"),
    check = (q) => clickTool(words, q),
    inspect = (js) => toolRun(words, js);
  await check('[data-proof="文风检查"]');
  await check(".proofRun");
  await until(
    () => inspect('!!document.querySelector(".proofHit")'),
    "未找到句式",
  );
  assert.equal(
    await inspect('document.querySelectorAll(".metricGrid strong").length'),
    4,
  );
  assert.match(
    await inspect('document.querySelector(".proofColumns").innerText'),
    /仿佛/,
  );
  await screenshot(words, "docs/style-check.png");
  await check(".stylePatterns summary");
  await toolInput(words, ".stylePatterns textarea", "船票\n不是…而是\n仿佛");
  await check(".savePatterns");
  await check(".stylePatterns summary");
  await check(".proofRun");
  await until(
    () =>
      inspect(
        'document.querySelector(".proofColumns").innerText.includes("船票")',
      ),
    "自定义规则未生效",
  );
  await check(".styleAudit");
  await inspect(
    `[...document.querySelectorAll('.reviewChoices button')].find(e=>e.innerText==='人物口吻').click()`,
  );
  await pause();
  assert.equal(
    await inspect('document.querySelectorAll(".voiceChoice input").length'),
    2,
  );
  await check(".voiceChoice input");
  await check(".proofPreview summary");
  await screenshot(words, "docs/style-review.png");
  const preview = await inspect(
    'document.querySelector(".proofPreview pre").innerText',
  );
  assert.match(preview, /习惯先反问/);
  assert.doesNotMatch(preview, /惜字如金|河心/);
  assert.equal(preview.split("独立成段").length, 2);
  await check(".styleCoedit");
  await until(() => run('!!document.querySelector(".cePrompt")'), "未打开改稿");
  assert.match(
    await run('document.querySelector(".cePrompt").value'),
    /独立成段/,
  );
  await click('[title="关闭协同改稿"]');
  words.restore();
  words.show();
  await pause();
  const chat = await openTool("chat", ".proofSend", words);
  await until(
    () =>
      toolRun(
        chat,
        'document.querySelector(".talkInput")?.value.includes("习惯先反问")',
      ),
    "未填入作者对话",
  );
  assert.equal(chats.length, n + 1);
  chat.close();
  await pause();
  await check('[data-proof="文风检查"]');
  await check(".styleSummary summary");
  words.setSize(520, 690);
  await pause();
  assert(await inspect("document.body.scrollWidth<=innerWidth"));
  await screenshot(words, "docs/style-narrow.png");
  words.close();
  await pause();
  await click(".back");
  await open();
  const data = await read();
  assert.match(data.studio.profile.text, /独立成段/);
  assert.equal(data.tools.stylePatterns, "船票\n不是…而是\n仿佛");
  assert.equal(data.chapters[1].text, b.chapters[1].text);
  await click(".back");
  reply("");
  console.log("STYLE PASS");
};
