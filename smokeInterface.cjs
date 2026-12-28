const assert = require("node:assert/strict");
module.exports = async ({
  win,
  wc,
  run,
  click,
  pause,
  until,
  screenshot,
  toolInput,
  toolRun,
  clickTool,
  openTool,
  payloads,
}) => {
  const initial = payloads.length;
  const chapters = [
    "雾中来信",
    "旧港的守夜人",
    "空白船票",
    "北岸灯塔",
    "最后一艘渡船",
  ].map((name, i) => {
    const lines = [
      "林初听见第二声钟响时，船已经离岸了。",
      "雾把码头和灯塔连成一片。岸上的人看不清船，只看见两盏橘黄的灯，一前一后地向北移动。",
      "“还差一声。”她把手伸进外套，摸到信封里那张空白的船票。",
      "船夫收起了缆绳。",
      "从前没有人敢在第三声钟响之前开船。",
    ];
    return {
      id: "c" + i,
      title: `第${"一二三四五"[i]}章　${name}`,
      volume: "v",
      text: lines.join("\n"),
      body: {
        type: "doc",
        content: lines.map((text) => ({
          type: "paragraph",
          content: [{ type: "text", text }],
        })),
      },
    };
  });
  const base = await run("window.desk.load().books[0]");
  const book = {
    ...base,
    title: "雾港纪事",
    tags: ["奇幻", "悬疑"],
    summary: "最后一艘渡船在第二声钟响时离开了雾港。",
    volumes: [{ id: "v", title: "第一卷　渡口" }],
    collections: {
      world: [],
      people: [
        {
          id: "p",
          title: "林初",
          content: "旧港的领航员，熟悉雾中的夜航信号。",
        },
      ],
      ideas: [],
    },
    chapters,
    index: 0,
  };
  assert(
    await run(
      `window.desk.save('${book.id}',${JSON.stringify(JSON.stringify(book))})`,
    ),
  );
  const reload = async () => {
    const ready = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await ready;
    await pause();
  };
  const select = async (label, value) => {
    await run(
      `{const s=document.querySelector('[aria-label="${label}"]');s.value='${value}';s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const fit = async (selector) => {
    const bad = await run(
      `[...document.querySelectorAll('${selector}')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth])`,
    );
    assert.deepEqual(bad, []);
  };
  const panel = async (selector, opener) => {
    assert(
      await run(
        `(()=>{const p=document.querySelector('${selector}'),b=document.querySelector('${opener}').getBoundingClientRect(),r=p.getBoundingClientRect();return p.matches(':popover-open')&&r.right<=innerWidth&&r.left>=0&&r.top>=b.bottom-1&&r.bottom<=innerHeight&&r.height>90})()`,
      ),
      await run(
        `JSON.stringify(document.querySelector('${selector}').getBoundingClientRect())`,
      ),
    );
  };
  const escape = async () => {
    win.focus();
    wc.focus();
    await run(
      `{const opened=document.querySelector(':popover-open'); if(!opened.contains(document.activeElement))document.querySelector('[popovertarget="'+opened.id+'"]').focus();window.lastEscape=null;window.addEventListener('keydown',e=>window.lastEscape=[e.key,e.target.className],{once:true,capture:true});true}`,
    );
    await pause();
    wc.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
    wc.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
    await pause();
    assert(
      await run(`!document.querySelector(':popover-open')`),
      await run(
        `JSON.stringify([document.hasFocus(),document.activeElement.className,window.lastEscape])`,
      ),
    );
  };
  win.setSize(1320, 860);
  await reload();
  await click(".shelfViewButton");
  await screenshot(win, "docs/interface-shelf.png");
  await panel("#shelfView", ".shelfViewButton");
  await click('[aria-label="紧凑列表"]');
  await select("作品排序", "name");
  await click('[name="showSummary"]');
  await escape();
  await reload();
  assert(
    await run(
      `document.querySelector('.volumes').dataset.list==='true'&&!document.querySelector('.openBook .info p')`,
    ),
  );
  await click(".shelfViewButton");
  assert.equal(
    await run(`document.querySelector('[aria-label="作品排序"]').value`),
    "name",
  );
  await click('[aria-label="封面卡片"]');
  await click('[name="showSummary"]');
  await escape();
  await click('[data-nav="settings"]');
  assert(
    !(await run(
      `!!document.querySelector('[name=collapseShelf],[name=showSummary],.safetyBody [aria-label=作品布局]')`,
    )),
  );
  await click('[data-nav="home"]');
  await click(".openBook");
  assert.equal(
    await run(`document.querySelectorAll('.openCalendar').length`),
    1,
  );
  assert.equal(
    await run(`document.querySelectorAll('.metrics strong').length`),
    4,
  );
  await click(".dailyTotal");
  assert(await run('!!document.querySelector(".writingCalendar[open]")'));
  await click('[title="关闭写作日历"]');
  await screenshot(win, "docs/interface-writer.png");
  await click(".formatToggle");
  await screenshot(win, "docs/interface-format.png");
  await panel(".formatPanel", ".formatToggle");
  await select("字号", "22");
  await select("段后", "1.5");
  await escape();
  assert.equal(
    await run(
      `getComputedStyle(document.querySelector('.ProseMirror')).fontSize`,
    ),
    "22px",
  );
  await click(".back");
  await click(".openBook");
  await click(".formatToggle");
  assert.equal(
    await run(`document.querySelector('[aria-label="段后"]').value`),
    "1.5",
  );
  await click('[title="恢复默认排版"]');
  await escape();
  await run(
    `{const e=document.querySelector('article .ProseMirror');e.focus();const t=e.querySelector('p').firstChild;getSelection().setBaseAndExtent(t,0,t,2);}true`,
  );
  await pause();
  await run(
    `{const e=document.querySelector('article .ProseMirror p'),r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+55,clientY:r.top+10}));}true`,
  );
  await pause();
  assert(await run('!!document.querySelector(".lookupSelection")'));
  await screenshot(win, "docs/interface-lookup.png");
  const find = await openTool("find", ".lookupSelection");
  await until(
    () =>
      toolRun(
        find,
        `document.querySelector('[aria-label="搜索本书资料"]')?.value==='林初' && !!document.querySelector('.resourceHit')`,
      ),
    "选词未自动查到人物",
  );
  find.close();
  await pause();
  const chat = await openTool("chat", ".tabs button:nth-child(2)");
  const read = (js) => toolRun(chat, js),
    press = (q) => clickTool(chat, q);
  await until(
    () => read('!!document.querySelector(".talkWide .talkRefs")'),
    "助手未进入宽屏",
  );
  await toolInput(chat, ".talkInput", "林初的决定与夜航规矩矛盾吗？");
  const choices = () =>
    read(
      `[...document.querySelectorAll('.talkChecks input')].map(e=>e.checked)`,
    );
  const before = await choices();
  assert(before.length > 0);
  await press(".talkRefsToggle");
  assert(
    !(await read(`document.querySelector('.talkRefs').checkVisibility()`)),
  );
  assert.equal(await read('document.querySelectorAll(".talkRefs").length'), 1);
  await screenshot(chat, "docs/interface-chat.png");
  await press(".talkRefsToggle");
  assert.deepEqual(await choices(), before);
  await until(
    () =>
      read(`!document.querySelector('.talkUsage button:last-child').disabled`),
    "对话预览未准备好",
  );
  await press(".talkUsage button:last-child");
  assert(
    await read(
      `document.querySelector('.talkModal').innerText.includes('发送预览')`,
    ),
  );
  await press('.talkModal [title="关闭"]');
  chat.setSize(810, 680);
  await pause();
  await press(".talkRefsToggle");
  assert(await read(`!!document.querySelector('.talkModal .talkRefs')`));
  chat.setSize(1200, 780);
  await pause();
  assert(
    await read(
      `document.querySelectorAll('.talkRefs').length===1&&!document.querySelector('.talkModal')`,
    ),
  );
  assert.deepEqual(await choices(), before);
  chat.close();
  await pause();
  await click(".openEditorDesk");
  await click('[data-editor-page="外观主题"]');
  await select("界面字号", "17");
  await click('[data-palette="深色"]');
  await click('[title="关闭编辑设置"]');
  win.setSize(960, 620);
  await pause();
  await fit("body,.writerActions,.wordBar,.toolbox,.shell>section");
  await click(".formatToggle");
  await panel(".formatPanel", ".formatToggle");
  await fit(".formatPanel,.formatGrid");
  await screenshot(win, "node_modules/.cache/loreweaver/interface-narrow.png");
  await escape();
  await click(".back");
  await click(".shelfViewButton");
  await panel("#shelfView", ".shelfViewButton");
  await fit(".shelfMain,.shelfView,.tools.hubTitle");
  assert.equal(payloads.length, initial);
  console.log(
    "界面专项通过，含书架视图、排版与重开、选词定位、统计日历、助手宽窄屏、深色大字号。",
  );
};
