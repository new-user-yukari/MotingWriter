const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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
  current,
  chats,
  payloads,
  url,
  reply,
}) {
  const id = "book-" + require("node:crypto").randomUUID();
  const chapters = [
    "渡口还有一盏灯。",
    "父亲说过，第三声钟响才能上船。",
    "钟声还没落尽，岸上的灯便向后退去。",
  ].map((text, i) => ({
    id: `m${i}`,
    volume: "v",
    title: ["第1章　渡口", "第2章　来信", "第3章　夜航"][i],
    text,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    },
  }));
  const b = {
    id,
    title: "雾港 · 接口演练",
    index: 2,
    volumes: [{ id: "v", title: "第一卷" }],
    chapters,
    tools: { "outline-m2": "描写开船的场景。" },
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  const done = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await done;
  await pause();
  await run(
    `[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
  );
  await pause();
  const original = await run("window.desk.config()");
  await click('[title="模型设置"]');
  const { dialog } = require("electron");
  const confirm = dialog.showMessageBoxSync;
  const prevFetch = globalThis.fetch;
  const remote = "http://model.invalid:3002/v1";
  let questions = 0,
    requestsSent = 0,
    allow = false;
  try {
    dialog.showMessageBoxSync = (target, options) => {
      assert.equal(target, win);
      assert.equal(options.defaultId, 0);
      assert.equal(options.cancelId, 0);
      assert(options.detail.includes(remote));
      questions++;
      return allow ? 1 : 0;
    };
    globalThis.fetch = async (target, options) => {
      requestsSent++;
      assert.equal(target, remote + "/models");
      assert.equal(options.redirect, "error");
      return Response.json({ data: [{ id: "demo-novel" }] });
    };
    await toolInput(win, '.modelForm [name="url"]', remote);
    assert(await run(`!!document.querySelector('.httpWarning')`));
    await click(".fetchModels");
    assert.equal(questions, 1);
    assert.equal(requestsSent, 0);
    await click(".testModel");
    assert.equal(questions, 2);
    assert.equal(requestsSent, 0);
    assert.deepEqual(await run("window.desk.config()"), original);
    await screenshot(win, "docs/model-http.png");
    allow = true;
    await click(".fetchModels");
    await click(".fetchModels");
    assert.equal(questions, 3);
    assert.equal(requestsSent, 2);
    allow = false;
    await toolInput(win, '.modelForm [name="url"]', remote + "/new");
    await click(".fetchModels");
    assert.equal(questions, 4);
    assert.equal(requestsSent, 2);
  } finally {
    dialog.showMessageBoxSync = confirm;
    globalThis.fetch = prevFetch;
  }
  await toolInput(win, '.modelForm [name="url"]', url);
  await click(".fetchModels");
  assert.equal(
    await run(
      `document.querySelectorAll('.modelForm .profileEdit select option').length`,
    ),
    3,
  );
  await run(
    `{const el=document.querySelector('.modelForm .profileEdit select');el.value='demo-novel';el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await pause();
  const prev = chats.length;
  reply("OK");
  await click(".testModel");
  await until(
    () => run('!!document.querySelector(".probeOK")'),
    "连接测试无响应",
  );
  assert.deepEqual(chats.at(-1), [{ role: "user", content: "仅回复 OK" }]);
  assert.equal(chats.length, prev + 1);
  assert.deepEqual(await run("window.desk.config()"), original);
  await screenshot(win, "docs/model-settings.png");
  await click(".modelSave .primary");
  assert.equal((await run("window.desk.config()")).model, "demo-novel");
  let ai = await openTool("chat", ".tabs button:nth-child(2)");
  const inspect = (js) => toolRun(ai, js);
  const act = (q) => clickTool(ai, q);
  await toolInput(ai, '[aria-label="带入前几章"]', "2");
  await act('[aria-label="智能分配前文"]');
  await toolInput(ai, ".talkInput", "钟声能说明什么？");
  await until(
    () =>
      inspect(
        '!document.querySelector(".talkUsage button:last-child").disabled',
      ),
    "智能分配预览不可用",
  );
  await act('[title="生成参数"]');
  await toolInput(ai, '.samplingPanel [name="temperature"]', "0.75");
  await toolInput(ai, '.samplingPanel [name="top_p"]', "0.9");
  await toolInput(ai, '.samplingPanel [name="max_tokens"]', "2048");
  await screenshot(ai, "docs/chat-sampling.png");
  await act(".applySampling");
  await until(
    () =>
      inspect(
        '!document.querySelector(".talkUsage button:last-child").disabled',
      ),
    "参数预览未就绪",
  );
  const beforePreview = payloads.length;
  await act(".talkUsage button:last-child");
  const tokenTotal = () =>
    inspect(
      `Number(document.querySelector('.tokenAnalysis strong').textContent.replace(/[^0-9]/g,''))`,
    );
  const tokenFit = async () =>
    assert(
      await inspect(
        `Array.from(document.querySelectorAll('.tokenLine,.tokenAnalysis')).every(e=>e.scrollWidth<=e.clientWidth+1)`,
      ),
    );
  assert(
    await inspect(`document.querySelector('.talkModal .tokenAnalysis').open`),
  );
  const chatTokens = await tokenTotal();
  assert(chatTokens > 0);
  await inspect(
    `Array.from(document.querySelectorAll('.tokenSection')).find(e=>e.querySelector('.tokenLabel').textContent==='提示词预设').querySelector('summary').click()`,
  );
  await act(".tokenSection[open] .tokenChildren summary");
  await tokenFit();
  await screenshot(ai, "docs/tokens-chat.png");
  assert.equal(payloads.length, beforePreview);
  const estimate = (messages) =>
    Math.ceil(
      messages.reduce(
        (n, m) =>
          n +
          80 +
          Array.from(m.content.split("")).reduce(
            (w, c) => w + (c.charCodeAt(0) < 128 ? 3 : 11),
            0,
          ),
        0,
      ) / 10,
    );
  assert.match(
    await inspect('document.querySelector(".samplePreview").textContent'),
    /temperature = 0.75/,
  );
  assert(
    await inspect(
      `document.querySelector('.budgetDetails')?.textContent.includes('完整正文')`,
    ),
  );
  await act('.talkModal [title="关闭"]');
  reply("只听到钟声，尚不能断定船已经离岸。");
  await act(".talkSend");
  await until(
    () =>
      inspect(
        'document.querySelector(".usageButton").textContent.includes("75.0%")',
      ),
    "缓存占比未出现",
  );
  const caption = () =>
    inspect(
      'document.querySelector(".talkPost.assistant .replyUsage")?.textContent',
    );
  assert.equal(chatTokens, estimate(payloads.at(-1).messages));
  assert.equal(payloads.at(-1).temperature, 0.75);
  assert.equal(payloads.at(-1).top_p, 0.9);
  assert.equal(payloads.at(-1).max_tokens, 2048);
  assert(!Object.hasOwn(payloads.at(-1), "top_k"));
  assert.match(await caption(), /输入 1,024.*输出 86.*合计 1,110 Token.*75.0%/);
  assert(
    !(await inspect('!!document.querySelector(".talkPost.user .replyUsage")')),
  );
  await screenshot(ai, "docs/chat-reply-usage.png");
  await act(".usageButton");
  assert(await inspect(`document.querySelector('.usagePanel').open`));
  assert.match(
    await inspect(`document.querySelector('.usageList tbody tr').textContent`),
    /对话.*demo-novel.*75\.0%/,
  );
  await screenshot(ai, "docs/token-usage.png");
  await act('[title="关闭用量"]');
  await act('[title="生成参数"]');
  await toolInput(ai, '.samplingPanel [name="temperature"]', "0");
  await act(".applySampling");
  reply("另一版推测。");
  await act('.talkPost.assistant [title="重新生成"]');
  assert.equal(payloads.at(-1).temperature, 0);
  assert.match(await caption(), /输入 735.*输出 18.*合计 753 Token.*0.0%/);
  await act('[title="上一版"]');
  assert.match(await caption(), /1,110 Token/);
  await act('[title="下一版"]');
  assert.match(await caption(), /753 Token/);
  ai.close();
  await pause();
  await click(".back");
  await run(
    `[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
  );
  await pause();
  ai = await openTool("chat", ".tabs button:nth-child(2)");
  assert.match(await caption(), /753 Token/);
  await act('[title="生成参数"]');
  assert.equal(
    await inspect(`document.querySelector('[name="temperature"]').value`),
    "0",
  );
  await act(".sampleBottom button:first-child");
  await act(".applySampling");
  reply("恢复默认。");
  await act('.talkPost.assistant [title="重新生成"]');
  assert(!Object.hasOwn(payloads.at(-1), "temperature"));
  assert(!Object.hasOwn(payloads.at(-1), "top_p"));
  await act('[title="生成参数"]');
  await act(".sampleQuick button:first-of-type");
  await act(".applySampling");
  await act(".modes button:last-child");
  await inspect(
    `{const el=document.querySelector('[aria-label="创作上下文预算"]');el.value='8000';el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await pause();
  await toolInput(ai, '[aria-label="带入前几章正文"]', 2);
  assert(
    await inspect(
      `document.querySelector('.budgetDetails').textContent.includes('完整正文')`,
    ),
  );
  const beforeCreation = payloads.length;
  assert(
    await inspect(`!document.querySelector('.assistant .tokenAnalysis').open`),
  );
  await act(".assistant .tokenAnalysis > summary");
  await inspect(
    `Array.from(document.querySelectorAll('.tokenSection')).find(e=>e.querySelector('.tokenLabel').textContent==='参考资料').querySelector('summary').click()`,
  );
  await pause();
  await tokenFit();
  await screenshot(ai, "docs/tokens-creation.png");
  const creationTokens = await tokenTotal();
  assert.equal(payloads.length, beforeCreation);
  await act(".assistant .tokenAnalysis > summary");
  reply("岸灯摇晃，水面上的倒影碎成了几截。");
  const preview = await openTool("draft", ".generate", ai);
  await pause();
  const log = JSON.parse(
    fs.readFileSync(path.join(current, "usage.json"), "utf8"),
  );
  assert(!Object.hasOwn(payloads.at(-1), "temperature"));
  assert.equal(creationTokens, estimate(payloads.at(-1).messages));
  assert.equal(log.recent[0].task, "创作");
  assert.equal(log.recent[0].cached, 64);
  assert(!JSON.stringify(log).includes("钟声能说明什么"));
  preview.close();
  ai.close();
  await pause();
  await require("./smokeWorkspace.cjs")({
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
  });
  await click(".back");
  console.log("MODEL AND USAGE PASS");
};
