const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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
  url,
  reply,
  payloads,
  id,
}) {
  const { dialog } = require("electron");
  const select = async (target, q, value) => {
    await toolRun(
      target,
      `{const el=document.querySelector('${q}');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const configure = async (label, model, base) => {
    await click(".addProfile");
    await toolInput(win, '[aria-label="配置名称"]', label);
    await toolInput(win, '[name="url"]', base);
    await toolInput(win, '[name="model"]', model);
  };
  await run("window.confirm=()=>true;true");
  await click('[title="模型设置"]');
  await configure("故事创作", "story-model", url + "/writing");
  await click(".profileParams");
  await toolInput(win, '.parameterDialog [name="temperature"]', "0.45");
  await click(".parameterDialog .applySampling");
  await configure("剧情整理", "summary-model", url + "/summaries");
  await configure("备用服务", "standby-model", url + "/backup");
  const use = async (title, n) => {
    const q = `[aria-label="${title}"]`;
    const value = await run(
      `document.querySelector('${q}').options[${n}].value`,
    );
    await select(win, q, value);
  };
  await use("小说创作", 2);
  await use("记忆与对话摘要", 3);
  await use("备用模型", 4);
  await click(".profileItem");
  await screenshot(win, "docs/model-profiles.png");
  await click(".modelSave .primary");
  const state = await run("window.desk.config()");
  assert.equal(state.profiles.length, 4);
  assert.equal(state.model, "demo-novel");
  assert.equal(state.creationModel, "story-model");
  assert.equal(state.summaryModel, "summary-model");
  assert.equal(state.creationSampling.temperature, 0.45);
  reply("汇总内容");
  await run(
    `window.desk.chatAsk('summary-demo',[{role:'user',content:'归纳本章'}],'故事记忆')`,
  );
  assert.equal(payloads.at(-1).model, "summary-model");
  reply("草稿");
  await run(
    `window.desk.ask([{role:'system',content:'试写'},{role:'user',content:'{}'}])`,
  );
  assert.equal(payloads.at(-1).model, "story-model");
  assert.equal(payloads.at(-1).temperature, 0.45);
  const ai = await openTool("chat", ".tabs button:nth-child(2)");
  const act = (q) => clickTool(ai, q);
  const inspect = (js) => toolRun(ai, js);
  await act(".modes button:first-child");
  await act('[title="新建对话"]');
  await select(ai, ".fastModel", state.routes.creation);
  assert.equal((await run("window.desk.config()")).model, "story-model");
  await select(ai, ".fastModel", "");
  assert.equal((await run("window.desk.config()")).model, "demo-novel");
  const editor = await openTool("prompts", '[title="管理提示词预设"]', ai);
  const press = (q) => clickTool(editor, q);
  const edit = (q, value) => toolInput(editor, q, value);
  await press(".addPreset");
  await edit("#presetName", "雾港 · 读稿讨论");
  await press(".editBlocks");
  await edit('[aria-label="作者称呼"]', "八云");
  await press(".addBlock");
  await edit('.promptBlock [aria-label="条目名称"]', "讨论身份");
  await edit(
    ".promptBlock textarea",
    "{{char}}，请和 {{user}} 一起阅读《{{book}}》的「{{chapter}}」。",
  );
  await select(editor, '.promptBlock [aria-label="注入位置"]', "任务前");
  await press(".addBlock");
  await edit('.promptBlock:last-child [aria-label="条目名称"]', "线索核实");
  await edit(
    ".promptBlock:last-child textarea",
    "从读者能看到的细节出发。先列出原文证据，再谈猜测。",
  );
  await select(
    editor,
    '.promptBlock:last-child [aria-label="适用任务"]',
    "对话",
  );
  await press('.promptBlock:last-child [title="上移条目"]');
  await press(".presetParams");
  await edit('.parameterDialog [name="top_p"]', "0.88");
  await press(".parameterDialog .applySampling");
  await press(".savePreset");
  await until(
    () =>
      toolRun(
        editor,
        `document.querySelector('.currentPreset b').textContent==='雾港 · 读稿讨论'`,
      ),
    "preset not saved",
  );
  await toolRun(editor, "document.querySelector('.presetEditor').scrollTop=0");
  await screenshot(editor, "docs/prompt-blocks.png");
  const file = path.join(
      require("electron").app.getPath("appData"),
      "fixture-prompt.json",
    ),
    old = dialog.showSaveDialog;
  try {
    dialog.showSaveDialog = async () => ({ filePath: file });
    await press(".exportPreset");
    await press(".shareFilters label:last-child input");
    await press(".saveShare");
    await until(() => fs.existsSync(file), "missing export");
  } finally {
    dialog.showSaveDialog = old;
  }
  const text = fs.readFileSync(file, "utf8");
  assert(!text.includes(url));
  assert.equal(JSON.parse(text).preset.sampling.top_p, 0.88);
  await toolRun(
    editor,
    `{const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(text)}],'shared.json'));const el=document.querySelector('.presetFiles input');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await until(
    () =>
      toolRun(
        editor,
        `document.querySelector('#presetName').value==='雾港 · 读稿讨论 (2)'`,
      ),
    "import failed",
  );
  await press(".savePreset");
  editor.close();
  await until(() => editor.isDestroyed(), "preset close failed");
  const send = async (q, a) => {
    reply(a);
    await toolInput(ai, ".talkInput", q);
    await act(".talkSend");
  };
  await send("岸上的灯为什么会动？", "或许灯笼挂在另一条船上。");
  assert.equal(payloads.at(-1).model, "demo-novel");
  assert.equal(payloads.at(-1).top_p, 0.88);
  assert.match(chats.at(-1)[0].content, /和 八云 一起阅读《雾港 · 接口演练》/);
  await send("原讨论独有的问题", "只有原讨论知道的解法");
  const before = payloads.length;
  await act('.talkPost.assistant [title="从此处分支"]');
  assert.equal(payloads.length, before);
  assert.equal(
    await inspect('document.querySelectorAll(".talkPost").length'),
    2,
  );
  await send("还有其他可能吗？", "也可能是林初脚下的浮桥随潮水退了。");
  assert(!JSON.stringify(chats.at(-1)).includes("原讨论独有"));
  await screenshot(ai, "docs/chat-branch.png");
  await act('[title="返回原对话"]');
  assert(
    await inspect(
      `document.querySelector('.talkLog').textContent.includes('原讨论独有')`,
    ),
  );
  ai.close();
  await pause();
  await click('[title="模型设置"]');
  await toolInput(win, '[name="url"]', url + "/unavailable");
  await click(".modelSave .primary");
  const n = payloads.length;
  reply("备用成功");
  const backup = await run(
    `window.desk.chatReply('backup-demo',[{role:'user',content:'备用探测'}],{})`,
  );
  assert.equal(backup.text, "备用成功");
  assert.equal(backup.model, "standby-model");
  assert.equal(payloads.length, n + 2);
  assert.equal(
    await run(
      `window.desk.load().books.find(b=>b.id==='${id}').chapters.length`,
    ),
    3,
  );
  console.log("PROFILE, PRESET AND BRANCH PASS");
};
