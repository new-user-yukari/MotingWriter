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
  toolInput,
  openTool,
  toolRun,
  clickTool,
  chats,
}) {
  const id = "book-" + randomUUID(),
    start = chats.length;
  function ms(lines, n = -1) {
    return {
      text: lines.join("\n"),
      body: {
        type: "doc",
        content: lines.map((text, i) => ({
          type: "paragraph",
          content: [
            {
              type: "text",
              text,
              ...(i === n
                ? {
                    marks: [
                      {
                        type: "note",
                        attrs: {
                          uid: "n",
                          kind: "批注",
                          memo: "核对开船时间",
                          done: false,
                        },
                      },
                    ],
                  }
                : {}),
            },
          ],
        })),
      },
    };
  }
  const prior = [
    "雾还没有散。林初独自站在码头。",
    "“船几点开？”她问。",
    "船夫收起缆绳，看也没看她。",
    "“听见第三声钟响，就往回走。”",
    "渡口只剩一盏孤灯。",
  ];
  const live = [
    "雨还没有停。林初独自站在码头。",
    "“船什么时候开？”她问。",
    "船夫收起缆绳，看也没看她。",
    "渡口只剩一盏孤灯。",
    "她把船票收进了口袋。",
  ];
  const old = {
    id,
    title: "雾港纪事 · 钟声",
    index: 0,
    volumes: [{ id: "v", title: "第一卷　夜航" }],
    chapters: [
      {
        id: "a",
        volume: "v",
        title: "第四章　迟来的船",
        ...ms(prior),
        rough: ms(["旧粗稿。"]),
      },
      { id: "b", volume: "v", title: "第五章　归来", ...ms(["一座旧钟楼。"]) },
    ],
  };
  const current = structuredClone(old);
  Object.assign(current.chapters[0], ms(live, 1), { rough: ms(["新粗稿。"]) });
  const encode = (b) => JSON.stringify(JSON.stringify(b));
  assert(await run(`window.desk.checkpoint('${id}',${encode(old)},'manual')`));
  assert(await run(`window.desk.save('${id}',${encode(current)})`));
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  const versions = () => run(`window.desk.versions('${id}')`);
  async function open() {
    const ready = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await ready;
    await pause();
    await run(
      `[...document.querySelectorAll('.openBook')].find(e=>e.innerText.includes('${old.title}')).click();true`,
    );
    await pause();
  }
  await open();
  win.setSize(1320, 840);
  await pause();
  let child = await openTool("history");
  const inspect = (js) => toolRun(child, js),
    press = (q) => clickTool(child, q);
  const choose = async (value) => {
    await inspect(
      `{const s=document.querySelector('[aria-label="对照目标"]');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await press(".version:last-child");
  const original = (await versions()).at(-1).key;
  await press(".keepVersion");
  await toolInput(child, '[aria-label="版本名称"]', "第一版完稿");
  await screenshot(child, "docs/version-keep.png");
  await press(".saveKeep");
  assert.equal((await versions()).at(-1).label, "第一版完稿");
  await press(".onlyKept");
  assert.equal(
    await inspect(`document.querySelectorAll('.version').length`),
    1,
  );
  await press(".onlyKept");
  await press(".compareVersion");
  assert.equal(
    await inspect(`document.querySelectorAll('.diffRow').length`),
    4,
  );
  const chapter = async (value) => {
    await inspect(
      `{const s=document.querySelector('[aria-label="预览章节"]');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await chapter("b");
  assert(await inspect("!!document.querySelector('.diffEmpty')"));
  await chapter("a");
  await choose((await versions())[0].key);
  assert(
    await inspect(
      `!document.querySelector('.recoverParts')&&!!document.querySelector('.diffLock')`,
    ),
  );
  await choose("");
  await press(".diffRow:first-child .diffPiece");
  await press(".diffRow:nth-child(2) input");
  child.setSize(1060, 790);
  await screenshot(child, "docs/version-diff.png");
  await press(".recoverParts");
  await screenshot(child, "docs/version-confirm.png");
  await press(".acceptParts");
  const restored = [...live];
  restored[0] = "雾还没有停。林初独自站在码头。";
  restored[1] = prior[1];
  await until(
    async () => (await read()).chapters[0].text === restored.join("\n"),
    "局部恢复未保留未选的新稿",
  );
  const stored = await read();
  assert.equal(stored.chapters[0].body.attrs.detached[0].memo, "核对开船时间");
  assert.equal(stored.chapters[0].rough.text, "新粗稿。");
  assert.equal((await versions())[0].reason, "restore");
  assert.equal(
    await run(`document.querySelector('article .ProseMirror p').innerText`),
    restored[0],
  );
  await press(".caption .switches button:last-child");
  await press(".diffRow input");
  await press(".recoverParts");
  await press(".acceptParts");
  assert.equal((await read()).chapters[0].rough.text, "旧粗稿。");
  assert.equal((await read()).chapters[0].text, restored.join("\n"));
  await press(".caption .switches button:first-child");
  child.setSize(720, 560);
  await pause();
  assert(
    await inspect(
      `document.querySelector('.toolWindow .body').scrollWidth<=document.querySelector('.toolWindow .body').clientWidth`,
    ),
  );
  await press(".diffRow input");
  win.focus();
  await pause();
  await run(
    `{const editor=document.querySelector('article .ProseMirror');editor.focus();document.execCommand('insertText',false,'后写的');true}`,
  );
  await pause();
  await press(".recoverParts");
  await press(".acceptParts");
  await until(
    () =>
      inspect(
        `document.querySelector('.snapshot .warning')?.innerText.includes('变化')`,
      ),
    "未拦截过期对比",
  );
  child.close();
  await pause();
  await click(".back");
  await open();
  assert.equal(
    (await versions()).find((v) => v.key === original).label,
    "第一版完稿",
  );
  assert((await read()).chapters[0].text.includes("后写的"));
  child = await openTool("history");
  await press(".onlyKept");
  await press(".keepVersion");
  await toolInput(child, '[aria-label="版本名称"]', "修订前");
  await press(".saveKeep");
  assert.equal(
    (await versions()).find((v) => v.key === original).label,
    "修订前",
  );
  await press(".keepVersion");
  await press(".unkeep");
  assert(!(await versions()).find((v) => v.key === original).label);
  child.close();
  await pause();
  await click(".back");
  assert.equal(chats.length, start);
  console.log("VERSION REVIEW PASS");
};
