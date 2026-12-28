const assert = require("assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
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
  requests,
  systems,
  reply,
  url,
}) {
  const id = "book-" + require("node:crypto").randomUUID();
  const file = path.join(current, "manuscript", id + ".json");
  const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
  const lines = [
    "雾里响起了第一声钟。",
    "林初踩上跳板，船夫却把一册发黄的名簿拦在她面前。",
    "“那你在等谁？”林初问。",
    "船夫没有回答。他翻到折了角的那页，用指甲点了点最后一行。",
    "那是她的名字。",
  ];
  const notes = ["从听觉写出码头的空旷。", "这里不要解释，留一点悬念。"];
  const outline =
    "一、第一声钟响，林初登船。\n二、船夫翻开十年前的乘客名簿，指向她的名字。\n三、以第二声钟响收尾，暂不解释日期。";
  const sample = {
    id,
    title: "雾港来信",
    index: 0,
    volumes: [{ id: "v", title: "第一卷　夜航" }],
    tools: { "outline-c1": outline, outline: "不发送的全书梗概" },
    collections: {
      world: [
        {
          id: "w",
          title: "夜航",
          content: "钟响三声开船",
          rules: { mode: "always" },
        },
      ],
      people: [{ id: "p", title: "船夫", content: "从不说自己的姓名" }],
      ideas: [
        {
          id: "i",
          title: "铜扣",
          content: "扣子背后刻着船名",
          draft: { title: "铜扣改稿", content: "不发送的随笔草稿" },
        },
      ],
    },
    chapters: [
      {
        id: "c1",
        volume: "v",
        title: "第1章　名簿",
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
                  i === 0 || i === 4
                    ? [
                        {
                          type: "note",
                          attrs: { uid: "n" + i, memo: notes[i ? 1 : 0] },
                        },
                      ]
                    : [],
              },
            ],
          })),
        },
      },
      {
        id: "c2",
        volume: "v",
        title: "第2章　回声",
        text: "",
        body: { type: "doc", content: [{ type: "paragraph" }] },
      },
    ],
  };
  fs.writeFileSync(file, JSON.stringify(sample));
  await run(`window.desk.configure('${url}','demo','')`);
  const loaded = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await loaded;
  await pause();
  const open = async () => {
    await run(
      `[...document.querySelectorAll('.openBook')].find(b=>b.innerText.includes('雾港来信')).click()`,
    );
    await pause();
  };
  await open();
  let studio;
  const studioRun = (code) => toolRun(studio, code);
  const value = (selector) =>
    toolRun(
      selector === outlineSelector ? win : studio,
      `document.querySelector('${selector}').value`,
    );
  const select = async (label, val) => {
    await studioRun(
      `{ const s=document.querySelector('[aria-label="${label}"]');s.value='${val}';s.dispatchEvent(new Event('change',{bubbles:true})) }`,
    );
    await pause();
  };
  const body = () => run(`document.querySelector('.ProseMirror').textContent`);
  const write = (selector, value) =>
    toolInput(
      selector === outlineSelector || selector.includes("粗稿批注")
        ? win
        : studio,
      selector,
      value,
    );
  const openCreation = async () => {
    studio = await openTool("chat", ".tabs button:nth-child(2)");
    assert.deepEqual(
      await studioRun(
        `[...document.querySelectorAll('.modes button')].map(b=>b.textContent.trim())`,
      ),
      ["对话", "创作"],
    );
    assert(
      await studioRun(
        `!!document.querySelector('.modes button:first-child.chosen')`,
      ),
    );
    await clickTool(studio, ".modes button:last-child");
    assert(await studioRun(`!!document.querySelector('.assistant .generate')`));
  };
  const draft = async () => {
    const child = await openTool("draft", ".assistant .generate", studio);
    await pause();
    return child;
  };
  const action = (child, selector) => clickTool(child, selector);
  const last = () => requests.at(-1);
  const noteCount = () =>
    run(`document.querySelectorAll('.ProseMirror mark').length`);
  const outlineSelector = '[aria-label="本章细纲"]';
  assert.equal(await value(outlineSelector), outline);
  const notebook = await openTool("outline", '[title="放大本章细纲"]');
  assert.equal(
    await toolRun(notebook, `document.querySelector('textarea').value`),
    outline,
  );
  await toolInput(notebook, "textarea", outline + "（草案）");
  assert.equal(await value(outlineSelector), outline + "（草案）");
  // Move focus out of the pop-out before editing the same field in the writer.
  await toolRun(notebook, `document.querySelector('textarea').blur()`);
  win.focus();
  wc.focus();
  await run(`document.querySelector('${outlineSelector}').focus()`);
  await write(outlineSelector, outline);
  await until(
    async () =>
      (await toolRun(notebook, `document.querySelector('textarea').value`)) ===
      outline,
    "细纲从写作台同步至独立大纲窗口超时",
  );
  assert.equal(
    await toolRun(notebook, `document.querySelector('textarea').value`),
    outline,
  );
  notebook.close();
  await pause();
  await openCreation();
  await select("创作方式", "细纲扩写");
  const system =
    "你是我的悬疑小说编辑。保留作者的叙事节奏，优先遵循批注与本次要求。\n限定在视角人物的所见所闻，用能被读者察觉的细节埋伏笔，不提前揭示谜底。";
  const chat = "回答问题时逐字引用线索，区分原文事实与猜测。";
  const expand =
    "沿细纲展开场景。让读者先听见声音，再看清声源。\n对话尽量短，让人物有所隐瞒。保留原有线索和出现顺序，末段停在悬念最强的动作上。";
  const promptFile = path.join(current, "manuscript", "prompts.json");
  const readPrompts = () => JSON.parse(fs.readFileSync(promptFile, "utf8"));
  const manage = () => openTool("prompts", ".promptPicker button", studio);
  const activePreset = () => value("#promptPreset");
  const payload = () =>
    studioRun(`document.querySelector('.assistant .payload pre').textContent`);
  assert.equal(await activePreset(), "default");
  const settings = await manage();
  const edit = (selector, text) => toolInput(settings, selector, text);
  const press = (selector) => action(settings, selector);
  const tab = (index) => press(`.taskTabs button:nth-child(${index})`);
  const disabled = () =>
    toolRun(settings, `document.querySelector('.savePreset').disabled`);
  const getField = (selector) =>
    toolRun(settings, `document.querySelector('${selector}').value`);
  assert(await disabled());
  assert.deepEqual(
    await toolRun(
      settings,
      `[...document.querySelectorAll('.taskTabs button')].map(b=>b.textContent.trim())`,
    ),
    ["对话", "细纲生成", "细纲续写", "细纲扩写", "粗稿生成", "细纲生成粗稿"],
  );
  assert.equal(
    await toolRun(
      settings,
      `document.querySelector('.taskTabs [aria-pressed="true"]').textContent`,
    ),
    "细纲扩写",
  );
  await edit("#systemPrompt", system);
  await edit("#presetName", "雾港 · 悬疑叙事");
  await tab(1);
  await edit("#taskPrompt", chat);
  await tab(4);
  await edit("#taskPrompt", expand);
  assert(!fs.existsSync(promptFile));
  await press(".savePreset");
  const custom = await activePreset();
  assert.notEqual(custom, "default");
  assert((await payload()).includes(expand));
  await press(".copyPreset");
  await edit("#presetName", "雾港 · 悬疑叙事");
  assert(await disabled());
  await edit("#presetName", "日常 · 温柔叙事");
  await edit(
    "#systemPrompt",
    "你是日常小说编辑，用平实、温暖的语言描写人物。 ",
  );
  await press(".resetTaskPrompt");
  assert(!(await getField("#taskPrompt")).includes(expand));
  await press(".savePreset");
  const secondPreset = await activePreset();
  assert.notEqual(secondPreset, custom);
  assert(!(await payload()).includes(system));
  await press(".presetList button:nth-child(2)");
  await press(".savePreset");
  assert.equal(await activePreset(), custom);
  assert.equal(await getField("#taskPrompt"), expand);
  await screenshot(settings, "docs/prompt-presets.png");
  await press(".addPreset");
  settings.close();
  await pause();
  await press("dialog[open] button:first-child");
  await toolRun(
    settings,
    `window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`,
  );
  await pause();
  await press("dialog[open] button:first-child");
  await press(".close");
  await toolRun(
    settings,
    `setTimeout(()=>document.querySelector('dialog[open] .confirmDelete').click(), 30)`,
  );
  await until(() => settings.isDestroyed(), "放弃更改后预设窗口仍未关闭");
  assert.equal(await run(`window.desk.prompts('book').activeId`), "default");
  assert.equal(await run(`window.desk.prompts('book').presets.length`), 3);
  assert(!JSON.stringify(read()).includes(system));
  const longer = [
    lines[0],
    "钟声越过空荡荡的候船厅，贴着水面传出去，很久也没有回音。",
    lines[1],
    "“名簿上只剩最后一位了。”他把手里的铅笔夹在耳后，腾出手来，替她掸去肩上的细雨。",
    lines[2],
    lines[3],
    "林初看清那两个字，手指不由得摸了摸自己的衣袋。船票还在，硬硬的一个角，隔着薄薄的衬里抵住掌心。",
    "名簿上写的分明是她的名字。",
    "墨迹早已褪成浅褐色，旁边的日期却是今天。",
    "第二声钟响了。",
  ].join("\n");
  await write('[aria-label="全章目标字数"]', 200);
  const requirement = "从林初的视角写，少作解释，让读者自己发现日期的异常。";
  await write('.assistant [aria-label="额外创作要求"]', requirement);
  await run(
    `document.querySelector('section').scrollTop=0;document.querySelector('main article').focus();document.activeElement.blur()`,
  );
  assert(!(await run("!!document.querySelector('.assistant,.talk')")));
  await click(".tabs button:nth-child(2)");
  assert.equal(win.getChildWindows().length, 1);
  assert.equal(await value('[aria-label="额外创作要求"]'), requirement);
  await screenshot(studio, "docs/ai-workspace.png");
  const bounds = studio.getBounds();
  studio.setSize(800, 670);
  await pause();
  assert(
    await studioRun(
      "document.querySelector('.creationGrid').scrollWidth<=innerWidth",
    ),
  );
  await screenshot(studio, "docs/ai-narrow.png");
  studio.setBounds(bounds);
  await pause();
  await clickTool(studio, ".presets button:first-child");
  assert.equal(await value('[aria-label="全章目标字数"]'), "1000");
  await write('[aria-label="全章目标字数"]', 200);
  reply(longer);
  const preview = await draft();
  const originalPrompt = systems.at(-1);
  assert(originalPrompt.includes(system));
  assert(
    originalPrompt.includes(expand) && originalPrompt.includes("约 200 字"),
  );
  assert(
    !originalPrompt.includes(chat) && !originalPrompt.includes("日常小说编辑"),
  );
  assert.equal(last().任务, "细纲扩写");
  assert.equal(last().作者要求, requirement);
  assert.deepEqual(last().参考资料, { 本章细纲: outline });
  assert.equal(last().目标全章字数, 200);
  assert.equal(last().本章正文, lines.join("\n"));
  assert.deepEqual(
    last().本章批注.map((q) => [q.起始段, q.原文, q.批注]),
    [
      [1, lines[0], notes[0]],
      [5, lines[4], notes[1]],
    ],
  );
  assert.equal(await body(), lines.join(""));
  await screenshot(preview, "docs/ai-preview.png");
  await select("提示词预设", "default");
  assert(!(await payload()).includes(system));
  await toolInput(preview, ".draftControls input", "最后一句单独成段");
  await action(preview, ".adjust");
  assert(systems.at(-1).startsWith(originalPrompt));
  await select("提示词预设", custom);
  assert.equal(last().当前草稿[0], longer);
  assert.equal(last().追加要求, "最后一句单独成段");
  await toolInput(preview, "textarea", longer + "\n风停了。");
  await action(preview, ".applyDraft");
  assert((await body()).endsWith("风停了。"));
  assert.equal(await noteCount(), 1);
  await click(".tabs button:last-child");
  assert(
    await run(
      `document.querySelector('.pendingNote').innerText.includes('${notes[1]}')`,
    ),
  );
  await click("main header button");
  assert.equal(await noteCount(), 2);
  assert.equal(
    await run(`document.querySelectorAll('.pendingNote').length`),
    0,
  );
  await click("main header button:nth-child(2)");
  assert.equal(await noteCount(), 1);
  await click(".back");
  assert.equal(read().chapters[0].body.attrs.detached.length, 1);

  // 用旧版六任务预设重开作品。只读时补齐对话提示词，显式保存后再写回。
  const library = readPrompts();
  const legacy = library.presets.find((p) => p.id === custom);
  assert.equal(legacy.tasks.对话, chat);
  legacy.tasks = {
    润色: "旧版润色要求",
    扩写: "旧版扩写要求",
    审稿: "旧版审稿要求",
    细纲生成: "根据细纲起草夜航故事。",
    细纲续写: "接着已有正文续写雾港故事。",
    细纲扩写: expand,
  };
  const legacyFile = JSON.stringify(library);
  fs.writeFileSync(promptFile, legacyFile);
  await open();
  const { activeId, presets } = await run(`window.desk.prompts('${id}')`);
  assert.equal(activeId, custom);
  const defaultChat = presets.find((p) => p.id === "default").tasks.对话;
  const defaultRough = presets.find((p) => p.id === "default").tasks.粗稿生成;
  const defaultSketch = presets.find((p) => p.id === "default").tasks
    .细纲生成粗稿;
  assert(defaultSketch.trim());
  assert.equal(
    presets.find((p) => p.id === custom).tasks.细纲生成粗稿,
    defaultSketch,
  );
  assert(defaultRough.trim());
  assert.equal(
    presets.find((p) => p.id === custom).tasks.粗稿生成,
    defaultRough,
  );
  assert(defaultChat.trim());
  assert.equal(presets.find((p) => p.id === custom).tasks.对话, defaultChat);
  assert.equal(fs.readFileSync(promptFile, "utf8"), legacyFile);

  await click(".tabs button:last-child");
  assert.equal(
    await run(`document.querySelectorAll('.pendingNote').length`),
    1,
  );
  await run(
    `{const p=document.querySelector('.ProseMirror p:last-child');p.parentElement.focus();window.getSelection().selectAllChildren(p)}`,
  );
  await pause();
  await click(".pendingNote button");
  assert.equal(await noteCount(), 2);
  await click(".row:last-child .jump");
  assert.equal(await value(outlineSelector), "");
  await openCreation();
  assert.equal(await activePreset(), custom);
  assert(
    await studioRun(`document.querySelector('.assistant .generate').disabled`),
  );
  await write(outlineSelector, "第二章起草");
  reply("水面忽然亮了。");
  const first = await draft();
  assert.equal(last().本章正文, "");
  assert.deepEqual(last().本章批注, []);
  assert.equal(last().任务, "细纲生成");
  assert(systems.at(-1).includes(legacy.tasks.细纲生成));
  assert.equal(last().参考资料.本章细纲, "第二章起草");
  await write(outlineSelector, "修改细纲");
  assert(
    await toolRun(first, `document.querySelector('.applyDraft').disabled`),
  );
  await action(first, "footer button");
  assert.equal(await body(), "");
  const fresh = await draft();
  assert.equal(last().参考资料.本章细纲, "修改细纲");
  await action(fresh, ".applyDraft");
  assert.equal(await body(), "水面忽然亮了。");
  await select("创作方式", "细纲续写");
  await write('[aria-label="全章目标字数"]', 5);
  assert(
    await studioRun(`document.querySelector('.assistant .generate').disabled`),
  );
  await write('[aria-label="全章目标字数"]', 1000);
  assert(await studioRun("document.querySelector('.refBox').open"));
  await clickTool(studio, '.assistant .refBox [aria-label="世界观设定"]');
  reply("一尾银鱼跃出了水面。");
  const more = await draft();
  assert.equal(last().任务, "细纲续写");
  assert(systems.at(-1).includes(legacy.tasks.细纲续写));
  assert.equal(last().本章正文, "水面忽然亮了。");
  assert.equal(last().本次输出字数, 993);
  assert.equal(last().参考资料.世界观设定[0].名称, "夜航");
  await action(more, ".applyDraft");
  assert.equal(await body(), "水面忽然亮了。一尾银鱼跃出了水面。");
  const remove = await manage();
  assert.equal(
    await toolRun(remove, `document.querySelector('#presetName').value`),
    "雾港 · 悬疑叙事",
  );
  await toolInput(remove, "#presetName", "夜航 · 悬疑");
  const continuation = "从上一句接着写，续写夜航场景。";
  await toolInput(remove, "#taskPrompt", continuation);
  await toolRun(
    remove,
    `window.dispatchEvent(new KeyboardEvent('keydown',{key:'s', ctrlKey:true}))`,
  );
  await pause();
  assert.equal(await activePreset(), custom);
  assert((await payload()).includes(continuation));
  const saved = readPrompts().presets.find((p) => p.id === custom);
  assert.equal(saved.system, system);
  assert.deepEqual(saved.tasks, {
    ...legacy.tasks,
    对话: defaultChat,
    粗稿生成: defaultRough,
    细纲生成粗稿: defaultSketch,
    细纲续写: continuation,
  });
  assert.equal(
    await run(
      `window.desk.prompts('book',{action:'select',id:'${custom}'}).activeId`,
    ),
    custom,
  );
  assert.equal(
    await run(
      `window.desk.prompts('book').presets.find(p=>p.id==='${custom}').name`,
    ),
    "夜航 · 悬疑",
  );
  await action(remove, ".entryDelete");
  await action(remove, ".confirmDelete");
  assert.equal(await activePreset(), "default");
  assert.equal(await run(`window.desk.prompts('${id}').presets.length`), 2);
  assert.equal(await run(`window.desk.prompts('book').activeId`), "default");
  assert(!(await payload()).includes(continuation));
  remove.close();
  await pause();
  const savedPrompts = fs.readFileSync(promptFile, "utf8");
  try {
    fs.writeFileSync(promptFile, "broken");
    assert.equal(
      await run(`window.desk.prompts('${id}',{action:'select',id:'default'})`),
      null,
    );
    assert.equal(fs.readFileSync(promptFile, "utf8"), "broken");
  } finally {
    fs.writeFileSync(promptFile, savedPrompts);
  }
  await click(".back");
  assert.equal(read().chapters[1].text, "水面忽然亮了。\n一尾银鱼跃出了水面。");
  assert(Object.values(read().writing.days).some((day) => day.body?.ai > 0));
  // 按时间倒序核对续写、生成、扩写前的原稿。丢弃过期草稿不应产生备份。
  const backups = await run(`window.desk.versions('${id}')
    .filter(v => v.reason === 'ai')
    .map(v => {
      const book = window.desk.version('${id}', v.key);
      return book.chapters[book.index].text;
    })`);
  assert.deepEqual(backups, ["水面忽然亮了。", "", lines.join("\n")]);

  // 旧书稿首次写粗稿。两份稿件在切换、替换、生成、恢复及重开后都应独立。
  await open();
  const roughMode = ".manuscriptSwitch button:last-child";
  const bodyMode = ".manuscriptSwitch button:first-child";
  const original = await body();
  const roughText =
    "银鱼跃出水面，落在林初脚边。她弯下腰，发现鱼嘴里含着一枚铜扣。";
  const generated =
    "船边水光一晃。一尾银鱼翻过船舷，啪的一声，落在林初脚下的旧渔网上。\n她弯腰去捡，鱼嘴一张，吐出一枚铜扣。";
  const type = async (text) => {
    await run(
      `document.querySelector('.ProseMirror').focus();document.execCommand('insertText',false,${JSON.stringify(text)})`,
    );
    await pause();
  };
  await write(outlineSelector, "");
  await openCreation();
  await select("创作方式", "粗稿生成");
  assert(
    await studioRun(`document.querySelector('.assistant .generate').disabled`),
  );
  await click(roughMode);
  assert.equal(await body(), "");
  await type(roughText);
  await click(bodyMode);
  assert.equal(await body(), original);
  assert.equal(read().chapters[1].rough.text, roughText);
  await click(roughMode);
  await click('[title="撤销"]');
  assert.equal(await body(), "");
  await click('[title="重做"]');
  assert.equal(await body(), roughText);
  assert.equal(
    await run(
      `document.querySelector('.bookTotal').textContent.replace(/[^0-9]/g,'')`,
    ),
    String(roughText.length),
  );
  await run(
    `document.querySelector('.ProseMirror').focus();document.execCommand('selectAll')`,
  );
  await pause();
  await click(".tabs button:last-child");
  await write('[aria-label="粗稿批注"]', "补充落点");
  await click(".outlined");
  assert.equal(await noteCount(), 1);
  await click(".tabs button:nth-child(2)");
  await select("创作方式", "细纲生成");
  assert(!(await payload()).includes(roughText));
  assert(!(await payload()).includes("补充落点"));
  await select("创作方式", "粗稿生成");
  await run(
    `document.querySelector('section').scrollTop=0;document.activeElement.blur()`,
  );
  await screenshot(studio, "docs/rough-workspace.png");
  reply(generated);
  const expired = await draft();
  assert.equal(last().任务, "粗稿生成");
  assert.equal(last().本章粗稿, roughText);
  assert.equal(last().粗稿批注[0].批注, "补充落点");
  assert.equal(last().本章批注.length, 0);
  assert.equal(last().参考资料.本章细纲, "");
  assert(systems.at(-1).includes(defaultRough));
  await run(
    `document.querySelector('.ProseMirror').focus();document.getSelection().collapseToEnd()`,
  );
  await type("夜里。");
  assert(
    await toolRun(expired, `document.querySelector('.applyDraft').disabled`),
  );
  await action(expired, "footer button");
  await click('[title="撤销"]');
  assert.equal(await body(), roughText);
  const roughPreview = await draft();
  await screenshot(roughPreview, "docs/rough-preview.png");
  assert.equal(
    await toolRun(
      roughPreview,
      `document.querySelector('.sourcePage > .sourceText').innerText`,
    ),
    roughText,
  );
  await click(bodyMode);
  assert.equal(await body(), original);
  await click(roughMode);
  assert(
    !(await toolRun(
      roughPreview,
      `document.querySelector('.applyDraft').disabled`,
    )),
  );
  await action(roughPreview, ".applyDraft");
  assert.equal(await body(), generated.replace("\n", ""));
  assert.equal(await noteCount(), 0);
  await click(roughMode);
  assert.equal(await body(), roughText);
  assert.equal(await noteCount(), 1);
  await click(".row .jump");
  assert.equal(await body(), "");
  await click(".row:last-child .jump");
  assert.equal(await body(), roughText);
  const find = await openTool("find");
  await toolInput(find, '[aria-label="查找内容"]', "银鱼");
  await toolInput(find, '[aria-label="替换内容"]', "金鱼");
  await action(find, ".applyMatches");
  await action(find, ".accept");
  assert.equal(await body(), roughText.replace("银鱼", "金鱼"));
  assert.equal(read().chapters[1].text, generated);
  await click(bodyMode);
  assert.equal(
    await toolRun(find, `document.querySelectorAll('.searchHit').length`),
    1,
  );
  find.close();
  await click(roughMode);
  const history = await openTool("history");
  assert.equal(
    await toolRun(history, `document.querySelector('.oldText').innerText`),
    roughText,
  );
  await action(history, ".restoreRough");
  await action(history, ".accept");
  assert.equal(await body(), roughText);
  history.close();
  await click(".back");
  await open();
  assert.equal(await body(), generated.replace("\n", ""));
  await click(roughMode);
  assert.equal(await body(), roughText);
  assert.equal(await noteCount(), 1);

  // 创作的前文与手选资料去重，两版生成结果和手动编辑应在重开后保留。
  await openCreation();
  await write(
    outlineSelector,
    "银鱼跳上船，吐出一枚铜扣。林初发现刻字，船夫伸手阻止她。",
  );
  await select("创作方式", "细纲生成粗稿");
  assert.equal(await value('[aria-label="全章目标字数"]'), "1000");
  assert(await studioRun("document.querySelector('.refBox').open"));
  await write('[aria-label="带入前几章正文"]', 1);
  await clickTool(studio, '.creationCatalog [aria-label^="章节"]');
  await clickTool(studio, '.creationCatalog [aria-label="人物 · 船夫"]');
  await clickTool(studio, '.creationCatalog [aria-label="世界观 · 夜航"]');
  await write('[aria-label="搜索创作资料"]', "铜扣");
  assert.equal(
    await studioRun(
      `document.querySelectorAll('.creationCatalog label').length`,
    ),
    1,
  );
  await clickTool(studio, '.creationCatalog [aria-label="随笔 · 铜扣"]');
  await write('[aria-label="搜索创作资料"]', "");
  await studioRun(
    `document.querySelector('.refBox').scrollIntoView({block:'center'});document.activeElement.blur()`,
  );
  await screenshot(studio, "docs/ai-references.png");
  const sketch = roughText + "\n铜扣背后是这艘船的名字。";
  const edited = sketch + "\n船夫一把按住了她的手。";
  const second =
    "银鱼跳上了甲板，吐出一枚铜扣。\n林初刚看清上面的船名，船夫就伸手拦住她。";
  reply(sketch);
  const versions = await draft();
  assert.equal(last().任务, "细纲生成粗稿");
  assert(systems.at(-1).includes(defaultSketch));
  const refs = last().参考资料.前文与指定资料;
  assert.equal(refs.split(read().chapters[0].text).length, 2);
  for (const s of ["钟响三声开船", "从不说自己的姓名", "扣子背后刻着船名"])
    assert(refs.includes(s));
  assert(!refs.includes("不发送的随笔草稿"));
  await toolInput(versions, "textarea", edited);
  reply(second);
  await action(versions, ".regenerate");
  const choose = async (w, label, index) => {
    await toolRun(
      w,
      `{const s=document.querySelector('[aria-label="${label}"]');s.selectedIndex=${index};s.dispatchEvent(new Event('change',{bubbles:true}))}`,
    );
    await pause();
  };
  await choose(versions, "对比版本", 1);
  assert.equal(
    await toolRun(
      versions,
      `document.querySelector('.sourceText').textContent`,
    ),
    edited,
  );
  assert.equal(
    await toolRun(versions, `document.querySelector('textarea').value`),
    second,
  );
  await screenshot(versions, "docs/ai-versions.png");
  await toolInput(versions, "textarea", second + "\n远处又传来一声钟响。");
  versions.close();
  await pause();
  await click(".row .jump");
  assert.equal(
    await studioRun(`document.querySelector('.response > p')?.textContent`),
    longer,
  );
  await click(".row:last-child .jump");
  assert.equal(
    await studioRun(`document.querySelector('.response > p')?.textContent`),
    second + "\n远处又传来一声钟响。",
  );
  await click(".back");
  assert.equal(read().chapters[1].rough.text, roughText);
  assert.equal(read().chapters[1].text, generated);
  // 改动已选资料后重新加载写作台，保留草稿供对比，但不能写回过期版本。
  const beforeRefs = fs.readFileSync(file, "utf8");
  const restart = async (text) => {
    fs.writeFileSync(file, text);
    const done = new Promise((resolve) => wc.once("did-finish-load", resolve));
    wc.reload();
    await done;
    await pause();
    await open();
    await openCreation();
  };
  await restart(beforeRefs.replace("扣子背后刻着船名", "扣子背后刻着日期"));
  assert(
    await studioRun(
      `!!document.querySelector('.response .error') && !document.querySelector('.response .primary')`,
    ),
  );
  await click(".back");
  await restart(beforeRefs);
  const restored = await openTool("draft", ".previewDraft", studio);
  assert.equal(
    await toolRun(restored, `document.querySelector('textarea').value`),
    second + "\n远处又传来一声钟响。",
  );
  await choose(restored, "当前版本", 0);
  assert.equal(
    await toolRun(restored, `document.querySelector('textarea').value`),
    edited,
  );
  assert.equal(
    await toolRun(
      restored,
      `document.querySelector('.applyDraft').textContent`,
    ),
    "接受并替换本章粗稿",
  );
  await action(restored, ".applyDraft");
  assert.equal(await body(), edited.replaceAll("\n", ""));
  assert.equal(await noteCount(), 1);
  assert.equal(read().chapters[1].text, generated);
  assert.equal(read().chapters[1].rough.text, edited);
  assert(Object.values(read().writing.days).some((day) => day.rough?.ai > 0));
  const left = await openTool("draft", ".previewDraft", studio);
  assert(await toolRun(left, `document.querySelector('.applyDraft').disabled`));
  await action(left, "footer button");
  assert(await studioRun(`!document.querySelector('.previewDraft')`));
  await click(".back");
  console.log("CREATION VERSIONS PASS");
  console.log("ROUGH PASS");
  console.log("AI PASS");
};
