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
  const lines = [
    "林初把信塞进口袋，十分愤怒地说。",
    "“原来你早就知道了？”她愤怒地质问。",
    "船夫摇了摇头，什么也没说。",
  ];
  const doc = (lines) => ({
    type: "doc",
    content: lines.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  });
  const body = doc(lines);
  body.content[0].content[0].marks = [
    { type: "note", attrs: { uid: "first", memo: "保留信件细节" } },
  ];
  const b = {
    id,
    title: "雾港 · 码头重逢",
    index: 0,
    volumes: [{ id: "v", title: "第一卷" }],
    chapters: [
      {
        id: "one",
        volume: "v",
        title: "第一章 旧信",
        text: lines.join("\n"),
        body,
        rough: {
          text: "林初发现船夫早已知情。",
          body: doc(["林初发现船夫早已知情。"]),
        },
      },
    ],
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
  const input = (s, t) => toolInput(win, s, t);
  const select = async (label, value) => {
    await run(
      `{const el=document.querySelector('[aria-label="${label}"]'); el.value='${value}';el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const shortcut = async () => {
    await run(
      `{const el=document.querySelector('.ProseMirror');el.focus();el.dispatchEvent(new KeyboardEvent('keydown',{key:'j',ctrlKey:true,altKey:true,bubbles:true}));true}`,
    );
    await pause();
  };
  const close = () => click('[title="关闭协同改稿"]');
  await open();
  assert.equal(
    await run(
      `(()=>{let count=0;const onError=()=>count++;window.addEventListener('error',onError);window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'s'}));window.removeEventListener('error',onError);return count})()`,
    ),
    0,
  );
  const chat = await openTool("chat", ".tabs button:nth-child(2)");
  const n = chats.length;
  await toolInput(
    chat,
    ".talkInput",
    "把林初和船夫的对白改得自然些，删掉多余的解释。",
  );
  await clickTool(chat, ".requestEdits");
  assert.equal(chats.length, n);
  assert.match(await run(`document.querySelector('.cePrompt').value`), /对白/);
  await screenshot(win, "docs/coedit-start.png");
  reply(
    JSON.stringify(
      lines.map((before, i) => ({
        paragraph: i + 1,
        before,
        after: ["林初把信塞进口袋。", "“所以，你早就知道？”", "船夫摇头不语。"][
          i
        ],
        reason: [
          "动作已经交代她的情绪",
          "让质问落在对白里",
          "精简重复的动作描写",
        ][i],
      })),
    ),
  );
  await click(".ceRun");
  await until(
    () => run(`document.querySelectorAll('.ceChange').length===3`),
    "missing suggestions",
  );
  assert.equal((await read()).chapters[0].text, b.chapters[0].text);
  await click(".ceAll");
  await click(".ceNone");
  assert(await run(`document.querySelector('.ceApply').disabled`));
  await click(".ceChange:nth-child(2) .ceEdit");
  await input('[aria-label="单处追加要求"]', "保留原来的语气");
  reply(
    JSON.stringify([
      {
        paragraph: 2,
        before: lines[1],
        after: "“你一直都知道？”",
        reason: "缩短问句，保留质问的语气。",
      },
    ]),
  );
  await click(".ceRetry");
  assert.match(
    await run(`document.querySelector('[aria-label="编辑改文"]').value`),
    /一直/,
  );
  await input('[aria-label="编辑改文"]', "“你一直都知道，是吗？”");
  await click(".ceChange:nth-child(2) .ceEdit");
  await click(".ceChange:nth-child(2) .ceAccept");
  await click(".ceChange:nth-child(3) .ceAccept");
  await screenshot(win, "docs/coedit-review.png");
  await click(".ceRead");
  assert.equal(
    await run(`document.querySelector('.ceReadBody div').textContent`),
    [lines[0], "“你一直都知道，是吗？”", "船夫摇头不语。"].join("\n"),
  );
  await click(".ceRead");
  assert.equal(chats.length, n + 2);
  assert(!JSON.stringify(chats[n]).includes("保留信件细节"));
  await click(".ceApply");
  const after = await read();
  assert.equal(
    after.chapters[0].text,
    [lines[0], "“你一直都知道，是吗？”", "船夫摇头不语。"].join("\n"),
  );
  assert.equal(
    await run(`document.querySelector('.ProseMirror mark').title`),
    "保留信件细节",
  );
  assert(await run(`window.desk.versions('${id}').some(x=>x.reason==='ai')`));
  await click('[title="撤销"]');
  assert.equal(
    await run(`document.querySelector('.ProseMirror').textContent`),
    lines.join(""),
  );
  chat.close();
  await pause();
  await click(".openCoedit");
  await click(".ceManageButton");
  await input('[aria-label="指令名称"]', "克制的对白");
  await input('[aria-label="修改指令"]', "尽量通过停顿和称呼暗示人物的情绪。");
  await select("指令快捷键", "J");
  await click(".ceSaveCommand");
  assert.equal((await read()).quickEdits.length, 1);
  await screenshot(win, "docs/coedit-commands.png");
  await close();
  await click(".manuscriptSwitch button:last-child");
  await shortcut();
  assert.match(await run(`document.querySelector('.cePrompt').value`), /停顿/);
  reply(
    JSON.stringify([
      {
        paragraph: 1,
        before: "早已知情",
        after: "从头到尾都知情",
        reason: "强调时间",
      },
    ]),
  );
  await click(".ceRun");
  assert(!JSON.stringify(chats.at(-1)).includes("信塞进口袋"));
  await click(".ceAccept");
  await click(".ceApply");
  assert.equal(
    (await read()).chapters[0].rough.text,
    "林初发现船夫从头到尾都知情。",
  );
  assert.equal((await read()).chapters[0].text, lines.join("\n"));
  await click(".manuscriptSwitch button:first-child");
  await run(
    `{const el=document.querySelector('.ProseMirror');el.focus();const r=document.createRange();r.selectNodeContents(el.querySelectorAll('p')[1]);getSelection().removeAllRanges();getSelection().addRange(r);true}`,
  );
  await pause();
  await run(
    `document.querySelector('.ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`,
  );
  await pause();
  await click('[title="快捷改稿指令"]');
  assert(
    await run(
      `document.querySelector('.quickChoice').textContent.includes('克制的对白')`,
    ),
  );
  await click(".quickBack");
  await click(".coeditSelection");
  assert(
    await run(
      `document.querySelector('.ceSwitch button:last-child').ariaPressed==='true'`,
    ),
  );
  await select("快捷指令", "builtin-1");
  reply("等待停止");
  await click(".ceRun");
  await click(".ceStop");
  assert.equal((await read()).chapters[0].text, lines.join("\n"));
  await close();
  await click(".back");
  await open();
  await shortcut();
  assert.equal(
    await run(
      `document.querySelector('[aria-label="快捷指令"]').selectedOptions[0].textContent.includes('克制的对白')`,
    ),
    true,
  );
  await close();
  await click(".back");
  console.log("COEDIT PASS");
};
