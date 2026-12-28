const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
module.exports = async function ({
  win,
  run,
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
  const source =
    "第一卷　夜航\n第1章　来信\n信封里有一枚生锈的铜扣。\n父亲的字迹已经洇开，只剩最后一句还看得清。\n\n“听见第三声钟，再上船。”\n第2章　名簿\n第二声钟还没落尽，岸上的灯便向后退去。\n第二卷　归途\n第3章　回声\n天快亮了。";
  await run(
    `window.alert=()=>{};window.confirm=()=>true;window.desk.configure('${url}','demo','')`,
  );
  await click('[data-nav="imports"]');
  await run(
    `{const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(source)}],'雾港试读.txt'));const input=document.querySelector('.libraryActions input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await until(
    () => run(`!!document.querySelector('.importPreview[open]')`),
    "TXT preview missing",
  );
  assert.equal(
    await run(`document.querySelectorAll('.importPages button').length`),
    3,
  );
  await screenshot(win, "docs/import-novel.png");
  await click(".importPreview .primary");
  const load = () =>
    run(`window.desk.load().books.find(b=>b.title==='雾港试读')`);
  const b = await load();
  assert.equal(b.volumes.length, 2);
  await run(
    `[...document.querySelectorAll('.openBook')].find(el=>el.textContent.includes('雾港试读')).click()`,
  );
  await pause();
  const child = await openTool("memory");
  const inspect = (code) => toolRun(child, code),
    press = (selector) => clickTool(child, selector);
  await inspect("window.confirm=()=>true;true");
  const first = "chapter:" + b.chapters[0].id;
  const content =
    "林初在父亲的信里发现了生锈的铜扣，信中叮嘱她在第三声钟后登船。";
  reply(
    JSON.stringify({
      剧情摘要: content,
      重要事件: "收到旧信和铜扣。",
      出场人物: "林初、父亲（信中）",
      新增线索: "第三声钟，生锈的铜扣。",
      未解问题: "为什么一定要等到第三声钟？",
      剧情推测: "父亲可能知道渡口隐藏的秘密。",
    }),
  );
  await press(".generateMemory");
  await until(
    async () => !!(await load()).memories?.[first]?.pending,
    "memory candidate absent",
  );
  assert(!JSON.stringify(chats.at(-1)).includes("向后退去"));
  assert(!(await load()).memories[first].confirmed);
  await toolInput(child, '[aria-label="作者设定"]', "作者独知");
  await press(".confirmMemory");
  assert.equal(
    (await load()).memories[first].confirmed.fields.剧情摘要,
    content,
  );
  await screenshot(child, "docs/story-memory.png");
  reply([JSON.stringify({ 剧情摘要: "夜里岸灯移动。" }), "等待停止"]);
  await press(".memoryBatch");
  await until(
    () =>
      inspect(`document.querySelector('footer').textContent.includes('2/2')`),
    "batch did not start",
  );
  await press(".memoryActions button");
  assert((await load()).memories["chapter:" + b.chapters[1].id].pending);
  assert(!(await load()).memories["chapter:" + b.chapters[2].id]);
  await click(".row:nth-child(2 of .row) .jump");
  const ai = await openTool("chat", ".tabs button:nth-child(2)");
  const ask = (code) => toolRun(ai, code);
  await clickTool(ai, ".memoryPicker summary");
  await toolInput(ai, '[aria-label="前几章记忆"]', "1");
  reply("信中的提醒值得再看。");
  await toolInput(ai, ".talkInput", "有什么线索？");
  const countBeforeSend = chats.length;
  await clickTool(ai, ".talkSend");
  await until(
    () => chats.length > countBeforeSend,
    "未收到带记忆的普通对话请求",
  );
  assert(JSON.stringify(chats.at(-1)).includes(content));
  assert(!JSON.stringify(chats.at(-1)).includes("作者独知"));
  await screenshot(ai, "docs/memory-references.png");
  await clickTool(ai, ".modes button:last-child");
  await clickTool(ai, ".memoryPicker summary");
  await toolInput(ai, '[aria-label="前几章记忆"]', "1");
  assert(
    await ask(
      `document.querySelector('.payload pre').textContent.includes('生锈的铜扣')`,
    ),
  );
  await click(".row .jump");
  await run(
    `document.querySelector('.ProseMirror').focus();document.execCommand('insertText',false,'改动');true`,
  );
  await until(
    () =>
      inspect(
        `document.querySelector('.memoryHeading').textContent.includes('已过期')`,
      ),
    "freshness did not update",
  );
  await click(".row:nth-child(2 of .row) .jump");
  assert(
    !(await ask(
      `document.querySelector('.payload pre').textContent.includes('生锈的铜扣')`,
    )),
  );
  ai.close();
  child.close();
  await pause();
  await click(".back");
  if (process.argv.includes("--memory")) {
    const { dialog } = require("electron");
    const target = path.join(
      require("electron").app.getPath("appData"),
      "shelf.mtbak",
    );
    dialog.showSaveDialog = async () => ({ filePath: target });
    dialog.showOpenDialog = async () => ({ filePaths: [target] });
    dialog.showMessageBox = async () => ({ response: 1 });
    await run(
      `window.desk.backupExport({groups:['books','progress'],personal:{}})`,
    );
    assert(fs.statSync(target).size);
    const file = path.join(current, "manuscript", b.id + ".json");
    fs.writeFileSync(file, "broken");
    await run(
      `(async()=>{const {ticket}=await window.desk.backupPreview();const plan=await window.desk.backupPrepare(ticket,{groups:['books','progress'],personal:{}});return plan?window.desk.backupCommit(ticket):window.desk.backupCancel(ticket);})()`,
    );
    assert((await load()).memories[first].confirmed);
  }
  console.log("LIBRARY AND MEMORY PASS");
};
