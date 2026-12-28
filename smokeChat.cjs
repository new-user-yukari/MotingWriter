const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { randomUUID } = require("node:crypto");
module.exports = async function ({
  win,
  run,
  wc,
  click,
  pause,
  until,
  screenshot,
  toolRun,
  toolInput,
  clickTool,
  openTool,
  current,
  chats,
  reply,
  url,
}) {
  const id = "book-" + randomUUID(),
    other = "book-" + randomUUID();
  const file = path.join(current, "manuscript", id + ".json"),
    chatFile = path.join(current, "manuscript", "chats", id + ".json");
  const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
  const memo = "船夫认出林初，但不能说出她的身份。";
  const outline =
    "一、钟响，林初赶到渡口。\n二、船夫翻开十年前的名簿。\n三、第二声钟响时，渡船提前离岸。";
  function chapter(id, title, lines) {
    return {
      id,
      title,
      volume: "v",
      text: lines.join("\n"),
      body: {
        type: "doc",
        content: lines.map((text, i) => ({
          type: "paragraph",
          content: [
            {
              type: "text",
              text,
              marks:
                id === "c2" && i === 2
                  ? [{ type: "note", attrs: { uid: "n1", memo } }]
                  : [],
            },
          ],
        })),
      },
    };
  }
  const sample = {
    id,
    title: "雾港纪事",
    index: 1,
    volumes: [{ id: "v", title: "第一卷　夜航" }],
    tools: { "outline-c2": outline, outline: "全书大纲暂不发送" },
    collections: {
      people: [{ id: "p", title: "林初", content: "十年前离开雾港的抄写员。" }],
      world: [
        {
          id: "w",
          title: "夜航规矩",
          content: "钟响三声，渡船才可离岸。",
          rules: { mode: "always" },
        },
      ],
      ideas: [{ id: "i", title: "暗号", content: "船夫把欠条折成一只纸船。" }],
    },
    chapters: [
      chapter("c1", "第1章　来信", [
        "信封里有一枚生锈的铜扣。",
        "父亲的字迹已经洇开，只剩最后一句还看得清。",
        "“听见第三声钟，再上船。”",
      ]),
      chapter("c2", "第2章　名簿", [
        "雾里响起了第一声钟。",
        "林初踩上跳板，船夫却把一册发黄的名簿拦在她面前。",
        "“你来晚了。”他说。",
        "“可离开船还早。”",
        "船夫没有回答。他翻到折了角的那页，用指甲点了点最后一行。",
        "那是她的名字。",
        "林初伸手去摸，指腹沾上了一点湿漉漉的墨。落款却是十年前的今天。",
        "第二声钟还没落尽，岸上的灯便向后退去。",
      ]),
      chapter("c3", "第3章　回声", ["水底浮起了一片银白。"]),
    ],
  };
  const roughMemo = "留意那枚暗红的印章。";
  const roughLines = [
    "林初收到父亲的家书。",
    "船夫递来名簿，封皮上有一道新划痕。",
    "水里漂来一只纸船。",
  ];
  sample.chapters.forEach((c, i) => {
    const { body, text } = chapter(c.id, c.title, [roughLines[i]]);
    if (i === 1)
      body.content[0].content[0].marks = [
        { type: "note", attrs: { uid: "rough-note", memo: roughMemo } },
      ];
    c.rough = { body, text };
  });
  fs.writeFileSync(file, JSON.stringify(sample));
  const longOutline = "雾港".repeat(495_000) + "尾声";
  fs.writeFileSync(
    path.join(current, "manuscript", other + ".json"),
    JSON.stringify({
      ...sample,
      id: other,
      title: "独立作品",
      tools: { outline: longOutline },
    }),
  );
  await run(`window.desk.configure('${url}','demo','')`);
  const reload = async () => {
    const ready = new Promise((resolve) => wc.once("did-finish-load", resolve));
    wc.reload();
    await ready;
    await pause();
    await run("window.confirm=()=>true;true");
  };
  const open = async (title = sample.title) => {
    await run(
      `[...document.querySelectorAll('.openBook')].find(b=>b.innerText.includes('${title}')).click()`,
    );
    await pause();
    await openAssistant();
  };
  let studio;
  const inAssistant = (code) => toolRun(studio, code);
  const pressAI = (q) => clickTool(studio, q);
  async function showReferences() {
    if (
      !(await inAssistant(
        `document.querySelector('.talkRefs')?.checkVisibility()`,
      ))
    )
      await pressAI(".talkRefsToggle");
    assert(
      await inAssistant(
        `document.querySelector('.talkRefs').checkVisibility()`,
      ),
    );
  }
  async function closeReferences() {
    if (await inAssistant(`!!document.querySelector('.talkModal .talkRefs')`))
      await pressAI('.talkModal [title="关闭"]');
    else await pressAI(".talkRefsToggle");
  }
  async function openAssistant() {
    studio = await openTool("chat", ".tabs button:nth-child(2)");
    await inAssistant("window.confirm=()=>true;true");
    return studio;
  }
  const val = (q) => inAssistant(`document.querySelector('${q}').value`);
  const text = (q) =>
    inAssistant(`document.querySelector('${q}')?.textContent`);
  const assistant = ".talkPost.assistant:last-child";
  const ask = async (q, a) => {
    reply(a);
    await toolInput(studio, ".talkInput", q);
    await pressAI(".talkSend");
    await until(
      async () => (await text(assistant + " .talkText")) === a,
      "未收到回复 " + (await text(".talkFoot")),
    );
  };
  await reload();
  await open();
  assert.equal(await text(".modes"), "对话创作");
  assert.equal(await val(".talkInput"), "");
  const q = "林初只听到两声钟就离岸，和夜航规矩矛盾吗？";
  const a =
    "夜航规矩要求钟响三声才能离岸。[4] 本章只写到第二声，船却已经动了。[1]\n\n可以把这个时间差留作伏笔。让林初察觉岸灯在退，船夫却坚称船还没动。";
  await toolInput(studio, ".talkInput", q);
  await until(
    () =>
      inAssistant(
        `!document.querySelector('.talkUsage button:last-child').disabled`,
      ),
    "未生成预览",
  );
  await pressAI(".talkUsage button:last-child");
  const preview = await inAssistant(
    "[...document.querySelectorAll('.talkPayload .talkText')].map(n=>n.textContent)",
  );
  for (const s of [
    memo,
    outline,
    "那是她的名字。",
    "钟响三声，渡船才可离岸。",
    "十年前离开雾港的抄写员。",
    q,
  ])
    assert(preview.at(-1).includes(s), `预览缺失 ${s}`);
  assert(!preview.at(-1).includes("全书大纲暂不发送"));
  await pressAI('.talkModal [title="关闭"]');
  reply(a);
  await pressAI(".talkSend");
  await until(
    async () => (await text(assistant + " .talkText")) === a,
    "首轮失败 " + (await text(".talkFoot")),
  );
  assert.deepEqual(
    chats.at(-1).map((m) => m.content),
    preview,
  );
  await pause();
  await screenshot(win, "docs/chat-workspace.png");
  assert(!(await run("!!document.querySelector('.talkInput,.assistant')")));
  const originalBounds = studio.getBounds();
  studio.setSize(810, 680);
  await pause();
  assert(await inAssistant("!!document.querySelector('.talkCompact')"));
  await pressAI('[title="历史对话"]');
  await pressAI('.talkModal [title="关闭"]');
  studio.setBounds(originalBounds);
  await pause();
  await pressAI(".talkCitation:last-of-type");
  assert((await text(".talkSample")).includes("雾里响起了第一声钟。"));
  await pressAI('.talkModal [title="关闭"]');
  await pressAI(".talkCitation");
  assert((await text(".talkSample")).includes("钟响三声，渡船才可离岸。"));
  await pressAI('.talkModal [title="关闭"]');
  const chat = studio;
  await toolRun(chat, "window.confirm=()=>true;true");
  assert.equal(
    await toolRun(
      chat,
      "document.querySelector('.talkPost.assistant .talkText').textContent",
    ),
    a,
  );
  await clickTool(chat, '[title="重命名"]');
  await toolInput(chat, '[aria-label="对话名称"]', "夜航规矩与伏笔");
  await clickTool(chat, '[title="确认名称"]');
  await toolInput(chat, ".talkInput", "如果要呼应第一章的来信呢？");
  assert.equal(await val(".talkInput"), "如果要呼应第一章的来信呢？");
  await screenshot(chat, "docs/chat-window.png");
  const a2 = "让她在第二声钟后拆开信，再读一遍父亲留下的话。";
  reply(a2);
  await clickTool(chat, ".talkSend");
  await until(
    async () => (await text(assistant + " .talkText")) === a2,
    "独立窗口回复未同步",
  );
  assert.deepEqual(chats.at(-1).slice(1, 3), [
    { role: "user", content: q },
    { role: "assistant", content: a },
  ]);
  reply("第二种回答");
  await clickTool(chat, assistant + ' [title="重新生成"]');
  assert.equal(await text(assistant + " .talkText"), "第二种回答");
  await clickTool(chat, assistant + ' [title="上一版"]');
  assert.equal(await text(assistant + " .talkText"), a2);
  await clickTool(chat, assistant + ' [title="下一版"]');
  assert.equal(await text(assistant + " .talkText"), "第二种回答");
  await clickTool(chat, assistant + ' [title="编辑消息"]');
  assert(
    await toolRun(
      chat,
      `document.querySelector('${assistant} .talkActions button:last-child').disabled`,
    ),
  );
  await toolInput(chat, '[aria-label="编辑消息"]', "保留两声钟");
  await clickTool(chat, assistant + " .talkActions button:last-child");
  assert.equal(await text(assistant + " .talkText"), "保留两声钟");
  await clickTool(chat, ".talkAuto input");
  await toolInput(chat, ".talkInput", "@暗号");
  await clickTool(chat, ".talkPopup button");
  assert.equal(await val(".talkInput"), "@暗号 ");
  await toolInput(chat, ".talkInput", "@暗号 怎么安排？");
  reply("用纸船传信。");
  await clickTool(chat, ".talkSend");
  assert(chats.at(-1).at(-1).content.includes("船夫把欠条折成一只纸船。"));
  assert(!chats.at(-1).at(-1).content.includes("钟响三声，渡船才可离岸。"));
  assert.equal(chats.at(-1).at(-2).content, "保留两声钟");
  await clickTool(chat, ".talkAuto input");
  await toolInput(chat, ".talkInput", "还有哪些旧物？");
  reply("铜扣");
  await clickTool(chat, '[title^="额外向模型"]');
  assert.equal(chats.at(-1).at(-1).content, "还有哪些旧物？");
  assert.equal(chats.at(-1).length, 2);
  reply("一枚生锈的铜扣。");
  await clickTool(chat, ".talkSend");
  assert(chats.at(-1).at(-1).content.includes("信封里有一枚生锈的铜扣。"));
  assert.equal(read().chapters[1].text, sample.chapters[1].text);
  const adoptReply = async (target) => {
    await clickTool(chat, assistant + " .adoptReply");
    await clickTool(chat, `[data-take="${target}"]`);
  };
  await adoptReply("追问");
  await adoptReply("追问");
  assert.equal((await val(".talkInput")).split("一枚生锈的铜扣。").length, 2);
  await toolInput(chat, ".talkInput", "");
  const ideasBefore = read().collections.ideas.length;
  await adoptReply("随笔");
  await adoptReply("随笔");
  assert.equal(read().collections.ideas.length, ideasBefore + 1);
  assert.equal(read().collections.ideas[0].content, "一枚生锈的铜扣。");
  await adoptReply("细纲");
  await adoptReply("细纲");
  assert.equal(read().tools["outline-c2"], outline + "\n\n一枚生锈的铜扣。");
  await adoptReply("创作");
  await pressAI(".modes button:first-child");
  await adoptReply("创作");
  assert.equal(await val('[aria-label="额外创作要求"]'), "一枚生锈的铜扣。");
  assert(!chat.isDestroyed());
  await pressAI(".modes button:first-child");
  await toolInput(studio, ".talkInput", "关窗后保留的草稿");
  studio.close();
  await pause();
  await openAssistant();
  assert.equal(await val(".talkInput"), "关窗后保留的草稿");
  await pressAI(".modes button:last-child");
  assert.equal(await val('[aria-label="额外创作要求"]'), "一枚生锈的铜扣。");
  await pressAI(".modes button:first-child");
  reply("等待停止");
  await toolInput(studio, ".talkInput", "换个思路");
  await pressAI(".talkSend");
  await until(
    async () => (await text(assistant + " .talkText")) === "等待停止",
    "流式显示失败",
  );
  await pressAI(".talkStop");
  await until(
    () => inAssistant(`!!document.querySelector('.talkSend')`),
    "停止未生效",
  );
  assert((await text(assistant)).includes("回复未完成"));
  await ask("继续讨论", "继续回答");
  assert(!JSON.stringify(chats.at(-1)).includes("等待停止"));
  await pressAI(assistant + ' [title="删除消息"]');
  assert(!(await text(".talkLog")).includes("继续回答"));
  await showReferences();
  reply("保留夜航钟声的悬念。");
  await pressAI(".talkRefs .summarize");
  await closeReferences();
  await ask("接下来呢？", "下章再揭晓。");
  assert(chats.at(-1)[0].content.includes("保留夜航钟声的悬念。"));
  assert.equal(chats.at(-1).length, 2);
  await pressAI('[title="新建对话"]');
  assert.equal(await text(".talkLog .talkPost"), undefined);
  await toolInput(studio, ".talkInput", "@第1章");
  await pressAI(".talkPopup button");
  await ask("检查来信", "见信封。");
  await inAssistant(
    `setTimeout(()=>[...document.querySelectorAll('.talkSources button')].find(b=>b.textContent.includes('第1章'))?.click(),25);true`,
  );
  await pause();
  assert.equal(
    await run(`document.querySelector('[aria-label="章名"]').value`),
    sample.chapters[0].title,
  );
  assert(
    await run(`document.querySelector('footer').innerText.includes('选中')`),
  );
  await click(".back");
  await open("独立作品");
  assert.equal(await text(".talkLog .talkPost"), undefined);
  await showReferences();
  assert.equal(await val('[aria-label="上下文预算"]'), "1000000");
  await inAssistant(
    `[...document.querySelectorAll('.talkRefs .talkChecks label')].find(l=>l.textContent==='全书大纲').click()`,
  );
  await closeReferences();
  await ask("检查全书大纲", "已读到尾声。");
  assert(chats.at(-1).at(-1).content.includes(longOutline));
  assert(chats.at(-1).reduce((n, m) => n + m.content.length, 0) <= 1_000_000);
  await click(".back");
  await reload();
  await open();
  assert.equal(await text(assistant + " .talkText"), "见信封。");
  assert(await inAssistant(`!!document.querySelector('.talkHistory')`));
  await pressAI('[title="夜航规矩与伏笔"]');
  assert.equal(await text(assistant + " .talkText"), "下章再揭晓。");
  // A disk failure between load and send must not dispatch the question or overwrite the bad file.
  const good = fs.readFileSync(chatFile, "utf8"),
    count = chats.length;
  await toolInput(studio, ".talkInput", "存储中断时的问题");
  try {
    fs.writeFileSync(chatFile, "broken");
    await pressAI(".talkSend");
    assert.equal(chats.length, count);
    assert((await text(".talkFoot")).includes("对话保存失败"));
    assert.equal(fs.readFileSync(chatFile, "utf8"), "broken");
  } finally {
    fs.writeFileSync(chatFile, good);
  }
  await pressAI('.talkFoot [role="alert"] button');
  assert(fs.readFileSync(chatFile, "utf8").includes("存储中断时的问题"));
  await click(".back");
  const saved = fs.readFileSync(chatFile, "utf8");
  assert.equal(JSON.parse(saved).data.threads.length, 2);
  try {
    fs.writeFileSync(chatFile, "broken");
    await open();
    assert(await inAssistant(`document.querySelector('.talkInput').disabled`));
    assert((await text(".talkFoot")).includes("无法读取此书对话记录"));
    await click(".back");
    assert.equal(fs.readFileSync(chatFile, "utf8"), "broken");
  } finally {
    fs.writeFileSync(chatFile, saved);
  }
  await open();
  await pressAI('[title="新建对话"]');
  await click(".row:nth-child(2 of .row) .jump");
  assert.equal(
    await run(`document.querySelector('[aria-label="章名"]').value`),
    sample.chapters[1].title,
  );
  const refs = studio;
  const previous = '[aria-label="带入前几章"]';
  const checks = () =>
    toolRun(refs, `document.querySelector('.talkChecks').textContent`);
  assert.match(await checks(), /本章正文正文批注/);
  await clickTool(refs, ".talkAuto input");
  await toolInput(refs, previous, "1");
  await click(".manuscriptSwitch button:last-child");
  assert.match(await checks(), /本章粗稿粗稿批注.*上章正文结尾/);
  assert.match(
    await toolRun(
      refs,
      `document.querySelector('.talkPrevious label').textContent`,
    ),
    /带入前章正文/,
  );
  await toolInput(refs, ".talkInput", "这一章和上一章衔接自然吗？");
  await until(
    () =>
      toolRun(
        refs,
        `!document.querySelector('.talkUsage button:last-child').disabled`,
      ),
    "未生成粗稿预览",
  );
  await clickTool(refs, ".talkUsage button:last-child");
  const roughPreview = await toolRun(
    refs,
    `[...document.querySelectorAll('.talkPayload .talkText')].at(-1).textContent`,
  );
  for (const item of [
    sample.chapters[0].text,
    roughLines[1],
    roughMemo,
    outline,
  ])
    assert(roughPreview.includes(item));
  for (const item of [roughLines[0], roughLines[2], memo, "那是她的名字。"])
    assert(!roughPreview.includes(item), `粗稿模式意外发送了 ${item}`);
  await clickTool(refs, '.talkModal [title="关闭"]');
  reply("试试用信上的印章串联两个场景。[4]");
  await clickTool(refs, ".talkSend");
  assert.equal(chats.at(-1).at(-1).content, roughPreview);
  await click(".manuscriptSwitch button:first-child");
  assert.match(await checks(), /本章正文正文批注/);
  reply("承接自然。");
  await clickTool(refs, assistant + ' [title="重新生成"]');
  const retry = chats.at(-1).at(-1).content;
  for (const item of [memo, sample.chapters[0].text, "那是她的名字。"])
    assert(retry.includes(item));
  assert(
    !retry.includes(roughMemo) &&
      !roughLines.some((line) => retry.includes(line)),
  );
  await clickTool(refs, assistant + ' [title="上一版"]');
  await click(".manuscriptSwitch button:last-child");
  await toolRun(
    refs,
    `setTimeout(()=>[...document.querySelectorAll('.talkPost .talkSources button')].find(b=>b.textContent.includes('第1章')).click(),25);true`,
  );
  await pause();
  assert.equal(
    await run("document.querySelector('.ProseMirror').textContent"),
    sample.chapters[0].text.replaceAll("\n", ""),
  );
  assert(refs.isDestroyed());
  await click(".row:last-child .jump");
  await click(".manuscriptSwitch button:last-child");
  const reopened = await openAssistant();
  await toolInput(reopened, previous, "2");
  await toolRun(
    reopened,
    `document.activeElement.blur();document.querySelector('.talkRefs').scrollTop=0`,
  );
  await screenshot(reopened, "docs/chat-rough-references.png");
  reopened.close();
  await pause();
  await openAssistant();
  await showReferences();
  assert.equal(await val(previous), "2");
  assert.match(await text(".talkChecks"), /本章粗稿粗稿批注/);
  await closeReferences();
  await ask("从前两章看，纸船从哪里来？", "来自上游。");
  const third = chats.at(-1).at(-1).content;
  assert(
    third.includes(roughLines[2]) && !third.includes(sample.chapters[2].text),
  );
  for (const i of [0, 1]) {
    assert(third.includes(sample.chapters[i].text));
    assert(!third.includes(roughLines[i]));
  }
  await click(".back");
  await open();
  await showReferences();
  assert.equal(await val(previous), "2");
  assert.match(await text(".talkChecks"), /本章正文正文批注/);
  await closeReferences();
  await click(".back");
  console.log("CHAT REFERENCES PASS");

  // 单独开一段有正文和历史的对话，检查完善请求和普通对话各自发送的内容。
  await open();
  await pressAI('[title="新建对话"]');
  await click(".row:nth-child(2 of .row) .jump");
  const picker = 'select[aria-label="说话人格"]';
  const manage = 'button[title="管理说话人格"]';
  const marker = "【本轮说话人格】";
  const history = () => fs.readFileSync(chatFile, "utf8");
  const authors = () =>
    inAssistant(
      `[...document.querySelectorAll('.talkPost.assistant .talkAuthor span')].map(s=>s.textContent)`,
    );
  const firstQ = "名簿上的日期有什么可疑之处？";
  const firstA = "落款是十年前，墨迹却还是湿的。";
  assert.equal(await val(picker), "plain");
  await ask(firstQ, firstA);
  assert(!chats.at(-1)[0].content.includes(marker));
  assert(chats.at(-1).at(-1).content.includes(memo));
  const initialHistory = history();
  const wide = studio;
  const synced = (id) =>
    until(async () => (await val(picker)) === id, "助手未切换人格 " + id);
  const choose = async (target, id) => {
    await until(
      () => toolRun(target, `!!document.querySelector('${picker}:enabled')`),
      "说话人格选择框不可用",
    );
    await toolRun(
      target,
      `{const s=document.querySelector('${picker}');s.value=${JSON.stringify(id)};s.dispatchEvent(new Event('change',{bubbles:true}))}`,
    );
    await synced(id);
  };
  await synced("plain");
  assert.deepEqual(
    await toolRun(
      wide,
      `Array.from(document.querySelector('${picker}').options,o=>o.value).filter(id=>!id.includes("-"))`,
    ),
    ["plain", "editor", "reader", "detective"],
  );
  await choose(wide, "editor");
  const manager = await openTool("personas", manage, wide);
  const press = (selector) => clickTool(manager, selector);
  const inspect = (script) => toolRun(manager, script);
  const fields = () =>
    inspect(
      `['#personaName','#personaVoice','#personaExample'].map(q=>document.querySelector(q).value)`,
    );
  const [builtIn, voice, example] = await fields();
  assert.equal(builtIn, await text(picker + " option:checked"));
  assert(voice && example);
  assert(await inspect(`document.querySelector('#personaVoice').readOnly`));
  await press(".copyPersona");
  assert.deepEqual(await fields(), [builtIn + " 副本", voice, example]);
  assert(await inspect(`!document.querySelector('.savePersona').disabled`));
  await press(".addPersona");
  await press("dialog[open] .confirmDelete"); // 放弃未保存的副本
  assert.deepEqual(await fields(), ["", "", ""]);
  assert(await inspect(`document.querySelector('.savePersona').disabled`));

  const name = "深夜读稿人";
  const seed = "像一个细心的老朋友，先聊阅读感受，再给建议。";
  const sampleReply =
    "作者：这场告别是不是太平淡了？\n回答：我读到她习惯性地摆了两副碗筷，才有点难过。要不要停在她把另一双筷子收回去的地方？";
  const refined =
    "像陪作者熬夜读稿的老朋友，用第一人称说说在哪一句停了下来。挑一个具体的动作或物件，解释它为什么打动你。碰到犹豫的地方，轻声问一句，给作者留出自己选择的余地。";
  await toolInput(manager, "#personaName", name);
  await toolInput(manager, "#personaVoice", seed);
  await toolInput(manager, "#personaExample", sampleReply);
  const beforeStop = chats.length;
  reply("等待停止");
  await press(".refinePersona");
  await until(() => chats.length === beforeStop + 1, "未发起可停止的完善请求");
  await press(".stopRefine");
  await until(
    () => inspect(`!!document.querySelector('.refinePersona:enabled')`),
    "停止后无法继续编辑",
  );
  assert.deepEqual(await fields(), [name, seed, sampleReply]);
  const beforeRefine = chats.length;
  reply(refined);
  await press(".refinePersona");
  await until(async () => (await fields())[1] === refined, "AI 未完成人格描述");
  assert.equal(chats.length, beforeRefine + 1);
  const refine = chats.at(-1);
  assert.deepEqual(
    refine.map((m) => m.role),
    ["system", "user"],
  );
  assert.match(refine[0].content, /^为小说作者的对话助手润色一段说话风格说明/);
  assert.deepEqual(JSON.parse(refine[1].content), {
    名称: name,
    说话风格: seed,
    对话示例: sampleReply,
  });
  for (const item of [
    sample.title,
    "那是她的名字。",
    memo,
    outline.split("\n")[0],
    sample.collections.world[0].content,
    firstQ,
    firstA,
    marker,
    builtIn,
  ])
    assert(!refine[0].content.includes(item), `完善请求意外带入 ${item}`);
  assert.deepEqual(await fields(), [name, refined, sampleReply]);
  await press(".undoRefine");
  assert.deepEqual(await fields(), [name, seed, sampleReply]);
  await press(".refinePersona");
  await until(
    async () => (await fields())[1] === refined,
    "撤销后无法重新完善",
  );
  await synced("editor");
  const custom = await inspect(
    `document.querySelector('.personaList [aria-pressed="true"]').dataset.personaId`,
  );
  const listed = (target) =>
    toolRun(
      target,
      `!!document.querySelector('${picker} option[value="${custom}"]')`,
    );
  assert(!(await listed(wide)), "AI 完善不应自动保存人格");
  await press(".savePersona");
  await synced(custom);
  assert.equal(
    await inspect(`document.querySelector('.currentPersona b').textContent`),
    name,
  );
  await inspect(`document.activeElement.blur()`);
  await screenshot(manager, "docs/personas.png");
  manager.close();
  await until(() => manager.isDestroyed(), "保存后人格窗口未关闭");
  assert.equal(history(), initialHistory);

  const nextQ = "要立刻揭开谜底吗？";
  const nextA = "我会先让她把沾墨的手指藏起来。";
  reply(nextA);
  await toolInput(wide, ".talkInput", nextQ);
  await until(
    async () =>
      (await val(".talkInput")) === nextQ &&
      (await inAssistant(
        `!document.querySelector('.talkUsage button:last-child').disabled`,
      )),
    "自定义人格未刷新发送预览",
  );
  await pressAI(".talkUsage button:last-child");
  const styledPreview = await inAssistant(
    "[...document.querySelectorAll('.talkPayload .talkText')].map(n=>n.textContent)",
  );
  await pressAI('.talkModal [title="关闭"]');
  await clickTool(wide, ".talkSend");
  await until(
    async () =>
      (await text(assistant + " .talkText")) === nextA &&
      (await text(assistant + " .talkAuthor span")) === name,
    "独立窗口的人格回复未同步",
  );
  const styled = chats.at(-1);
  assert.deepEqual(
    styled.map((m) => m.content),
    styledPreview,
  );
  const styleParts = [marker, name, refined, ...sampleReply.split("\n")];
  assert.equal(styled[0].role, "system");
  for (const item of styleParts)
    assert(styled[0].content.includes(item), `对话人格缺失 ${item}`);
  assert.deepEqual(styled.slice(1, -1), [
    { role: "user", content: firstQ },
    { role: "assistant", content: firstA },
  ]);
  assert.deepEqual(await authors(), ["AI 助手", name]);
  const styledHistory = history();
  await choose(wide, "plain");
  assert.equal(history(), styledHistory);
  assert.deepEqual(await authors(), ["AI 助手", name]);
  await ask("下一幕呢？", "先写船夫的反应。");
  const plain = chats.at(-1);
  for (const item of styleParts)
    assert(
      !plain.some((m) => m.content.includes(item)),
      `普通模式残留 ${item}`,
    );
  assert.deepEqual(plain.slice(1, -1), [
    ...styled.slice(1, -1),
    { role: "user", content: nextQ },
    { role: "assistant", content: nextA },
  ]);

  // 从大窗打开管理，删除正在使用的人格，两处都应回退且不再列出它。
  const plainHistory = history();
  await choose(wide, custom);
  await clickTool(wide, manage);
  let remove;
  await until(() => {
    remove = win.getChildWindows().find((w) => w !== wide);
    return remove?.isVisible();
  }, "独立对话窗口未打开人格管理");
  assert.equal(
    await toolRun(remove, `document.querySelector('.toolWindow').dataset.id`),
    "personas",
  );
  assert.equal(
    await toolRun(remove, `document.querySelector('#personaName').value`),
    name,
  );
  await clickTool(remove, ".deletePersona");
  await clickTool(remove, "dialog[open] .confirmDelete");
  await synced("plain");
  assert(!(await listed(wide)));
  assert.equal(history(), plainHistory);
  assert.deepEqual(await authors(), ["AI 助手", name, "AI 助手"]);
  remove.close();
  await until(() => remove.isDestroyed(), "删除后人格窗口未关闭");
  console.log("CHAT PERSONAS PASS");
  // 从已有作者会话开启初读，修改资料范围、切章时都不允许跨过进度。
  const scope = '[title="阅读视角"]',
    reviews = '[title="模拟读者与段评"]';
  const closeModal = '.talkModal [title="关闭"]';
  const data = () => JSON.parse(history()).data;
  const activeThread = () => data().threads.find((t) => t.id === data().active);
  await clickTool(wide, scope);
  await screenshot(wide, "docs/reader-scope.png");
  await clickTool(wide, ".startReading");
  await until(
    () => inAssistant(`!!document.querySelector('.readerBar .isReading')`),
    "初读对话未同步",
  );
  assert.deepEqual(activeThread().reading, ["c1", "c2"]);
  assert.equal(activeThread().posts.length, 0);
  await click(".row:nth-child(3 of .row) .jump");
  await showReferences();
  const catalog = await text(".talkRefs .talkMatches");
  assert.match(catalog, /来信/);
  assert.match(catalog, /名簿/);
  assert.doesNotMatch(catalog, /回声|夜航规矩|林初|暗号/);
  await closeReferences();
  const challenge = "读完这里你怎么看？";
  await ask(challenge, "船动了，还是岸灯动了？我还不敢肯定。");
  const scoped = JSON.stringify(chats.at(-1));
  assert.match(scoped, /生锈的铜扣/);
  assert.match(scoped, /岸上的灯/);
  for (const phrase of [
    firstQ,
    firstA,
    memo,
    outline,
    roughMemo,
    ...roughLines,
    "十年前离开雾港的抄写员",
    "钟响三声，渡船才可离岸。",
    "水底浮起了一片银白。",
  ])
    assert(!scoped.includes(phrase), `初读越界 ${phrase}`);
  assert.equal(chats.at(-1).length, 2);
  await clickTool(wide, reviews);
  await clickTool(wide, '.readerChoices input[value="detective"]');
  await clickTool(wide, '.readerChoices input[value="剧情猜测"]');
  const beforeReading = chats.length;
  const items = [
    {
      kind: "段落反应",
      paragraph: 7,
      text: "十年前的落款，墨怎么会还是湿的？我又回去看了一眼。",
    },
    {
      kind: "剧情猜测",
      paragraph: 8,
      text: "我猜岸上的灯也在船上。只凭这一眼，还不能断定是渡船先动了。",
    },
    {
      kind: "章末感想",
      paragraph: 0,
      text: "我会等下一章，想知道第三声钟到底响没响。",
    },
  ];
  await screenshot(wide, "docs/reader-setup.png");
  const readerItems = items.map((item, i) => ({
    ...item,
    text: [
      "等等，我还以为她的名字刚写上去，怎么落款早了十年？",
      "船夫按着名簿不让她走，是不是在等这声钟？",
      "就停这儿？好吧，下一章我一定来。",
    ][i],
  }));
  reply([JSON.stringify(readerItems), JSON.stringify(items)]);
  await clickTool(wide, ".startReview");
  await until(() => data().comments?.length === 6, "多读者反馈未保存");
  assert.equal(chats.length, beforeReading + 2);
  const batch = chats.slice(beforeReading);
  assert.match(batch[0][0].content, /追更读者/);
  assert.doesNotMatch(batch[0][0].content, /推理搭档/);
  assert.match(batch[1][0].content, /推理搭档/);
  assert.doesNotMatch(batch[1][0].content, /追更读者/);
  for (const messages of batch) {
    assert.equal(messages.length, 2);
    assert.doesNotMatch(
      JSON.stringify(messages),
      /水底浮起|生锈的铜扣|夜航规矩|船夫认出|读完这里你怎么看|落款，墨怎么/,
    );
    assert.match(messages[1].content, /\[7\] 林初伸手/);
  }
  await toolRun(
    wide,
    `document.querySelector('.readerResults').scrollIntoView({block:'start'})`,
  );
  await screenshot(wide, "docs/reader-comments.png");
  await clickTool(wide, closeModal);
  await pressAI(reviews);
  assert.equal(
    await inAssistant("document.querySelectorAll('.readerComment').length"),
    6,
  );
  await pressAI('.readerChoices input[value="detective"]');
  reply([JSON.stringify([items[2]]), "等待停止"]);
  await pressAI(".startReview");
  await until(
    () =>
      chats.length === beforeReading + 4 &&
      inAssistant("!!document.querySelector('.readerRun .talkStop')"),
    "试读停止按钮未出现",
  );
  await pressAI(".readerRun .talkStop");
  assert.equal(data().comments.length, 7);
  assert.match(await text(".readerSheet"), /已停止/);
  await pressAI(".readerComment .readerActions button:nth-child(3)");
  assert.match(await val(".talkInput"), /十年前的落款，墨怎么/);
  assert.equal(activeThread().posts.length, 0);
  assert.equal(chats.length, beforeReading + 4);
  await synced("detective");
  await clickTool(wide, reviews);
  await toolRun(
    wide,
    `setTimeout(()=>document.querySelector(".readerComment .readerActions button:nth-child(2)").click(), 30); true`,
  );
  await until(() => wide.isDestroyed(), "转批注时应返回编辑器");
  await pause();
  assert.match(
    await run(
      `document.querySelector('textarea[aria-label="正文批注"]').value`,
    ),
    /推理搭档 · 段落反应/,
  );
  assert(!JSON.stringify(read().chapters).includes(items[0].text));
  await click('section textarea[aria-label="正文批注"] + header button');
  await run(
    `window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'s'}))`,
  );
  assert(JSON.stringify(read().chapters[1].body).includes(items[0].text));
  await click(".back");
  await reload();
  await open();
  assert.match(await text(".readerBar"), /初读.*名簿.*7/);
  await pressAI(reviews);
  await pressAI('[title="清空本章段评"]');
  assert.equal(data().comments.length, 0);
  assert(JSON.stringify(read().chapters[1].body).includes(items[0].text));
  await pressAI(closeModal);
  await pressAI('[title="新建对话"]');
  assert.deepEqual(activeThread().reading, ["c1", "c2"]);
  await pressAI(scope);
  await pressAI(".readerSheet .talkRow button:first-child");
  assert(!activeThread().reading);
  assert.match(await text(".readerBar"), /作者助手/);
  await click(".back");
  if (process.argv.includes("--chat")) {
    await click('[data-nav="personas"]');
    assert.deepEqual(
      await run(
        `Array.from(document.querySelectorAll('.hubShared .hubPanelTop strong'),n=>n.textContent)`,
      ),
      ["普通", "犀利编辑", "追更读者", "推理搭档"],
    );
    await screenshot(win, "docs/shelf-personas.png");
  }
  console.log("READER PASS");
  console.log("CHAT PASS");
};
