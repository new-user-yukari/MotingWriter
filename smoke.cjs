const { app } = require("electron");
const fs = require("fs"),
  http = require("http"),
  assert = require("assert/strict");
const dir = fs.mkdtempSync(
  require("path").join(require("os").tmpdir(), "novel-test-"),
);
const path = require("node:path");
const old = path.join(dir, "CodexNovel", "manuscript");
const current = path.join(dir, "LoreWeaver");
fs.mkdirSync(old, { recursive: true });
fs.mkdirSync(path.join(current, "manuscript"), { recursive: true });
const fixture = JSON.stringify({
  title: "测试迁移",
  tools: {
    world: "旧码头\n渡船",
    people: "旧船夫",
    ideas: "从前的灵感",
    outline: "留存大纲",
  },
  index: 0,
  chapters: [
    {
      title: "第一章",
      body: { type: "doc", content: [{ type: "paragraph" }] },
      text: "",
    },
  ],
});
fs.writeFileSync(path.join(old, "book.json"), fixture);
fs.writeFileSync(
  path.join(old, "model.json"),
  JSON.stringify({ model: "legacy" }),
);
fs.writeFileSync(
  path.join(current, "manuscript", "model.json"),
  JSON.stringify({ model: "current" }),
);
app.disableHardwareAcceleration();
app.setPath("appData", dir);
app.setPath("userData", current);
let aiReply;
const fanCalls = [];
const chats = [],
  payloads = [];
const requests = [],
  systems = [];
const server = http
  .createServer(async (req, res) => {
    req.setEncoding("utf8");
    let body = "";
    for await (const chunk of req) body += chunk;
    if (req.method === "GET" && req.url === "/v1/models") {
      res.setHeader("Content-Type", "application/json");
      return res.end(
        JSON.stringify({
          data: [{ id: "demo-novel" }, { id: "demo" }, { id: "demo" }],
        }),
      );
    }
    const payload = JSON.parse(body);
    payloads.push(payload);
    if (req.url.includes("/unavailable/")) {
      res.writeHead(503);
      return res.end();
    }
    const { messages, stream, stream_options, model } = payload;
    if (stream) {
      chats.push(messages);
      const data = (content) =>
        "data: " +
        JSON.stringify({ choices: [{ delta: { content } }] }) +
        "\n\n";
      res.setHeader("Content-Type", "text/event-stream");
      const streamed = Array.isArray(aiReply) ? aiReply.shift() : aiReply;
      res.write(data((streamed || "船头碰上木桩。").slice(0, 4)));
      if (streamed === "等待停止") return;
      return res.end(
        data((streamed || "船头碰上木桩。").slice(4)) +
          (stream_options?.include_usage
            ? 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: ' +
              JSON.stringify({
                choices: [],
                usage:
                  messages.length === 1
                    ? {
                        prompt_tokens: 12,
                        completion_tokens: 1,
                        prompt_tokens_details: { cached_tokens: 0 },
                      }
                    : streamed === "另一版推测。"
                      ? {
                          prompt_tokens: 735,
                          completion_tokens: 18,
                          prompt_tokens_details: { cached_tokens: 0 },
                        }
                      : {
                          prompt_tokens: 1024,
                          completion_tokens: 86,
                          prompt_tokens_details: { cached_tokens: 768 },
                        },
              }) +
              "\n\n"
            : "") +
          "data: [DONE]\n\n",
      );
    }
    if (messages[0].content.startsWith("你在小说连载的评论区")) {
      const input = JSON.parse(messages[1].content);
      fanCalls.push(input);
      const comments = [
        {
          fan: 2,
          text: "信上的日期明明是能看清的，为什么还要反复确认？我怀疑这封信根本不该在今天送到。",
          replyTo: 0,
          memory: "我在意信上的日期和汽笛出现的顺序。",
        },
        {
          fan: 6,
          text: "一直在看江面亮起来的那几盏灯，突然觉得等信的人也等了很久。",
          replyTo: 0,
          memory: "我很牵挂等信的人。",
        },
        {
          fan: 5,
          text: "也可能是在确认对方看见的日期和自己是否一样。先别急着认定信送错了。",
          replyTo: 1,
          memory: "猜测两人看到的日期可能不同。",
        },
        {
          fan: 4,
          text: "刚听见汽笛就没了？蹲下章。",
          replyTo: 0,
          memory: "想知道是谁在船上。",
        },
      ];
      res.setHeader("Content-Type", "application/json");
      return res.end(
        JSON.stringify({
          choices: [
            {
              message: { content: JSON.stringify({ comments }) },
              finish_reason: "stop",
            },
          ],
          usage: {
            prompt_tokens: 1920,
            completion_tokens: 310,
            prompt_cache_hit_tokens: 800,
          },
        }),
      );
    }
    systems.push(messages[0].content);
    requests.push(JSON.parse(messages[1].content));
    if (!aiReply) assert(body.includes("写具体") && body.includes("渡船靠岸"));
    res.end(
      JSON.stringify({
        choices: [{ message: { content: aiReply || "船头碰上木桩。" } }],
        usage: {
          prompt_cache_hit_tokens: 64,
          prompt_cache_miss_tokens: 128,
          completion_tokens: 211,
        },
      }),
    );
  })
  .listen(0, "127.0.0.1");
setTimeout(
  () => {
    console.error("Desktop regression timeout");
    app.exit(2);
  },
  process.argv.some((a) =>
    /^--(cards|accounts|groups|backup|interface|checks|layout|appearance|shelf|safety|versions|chapters|stats|edition|editing|progress|tabs|plot|style|studio|models|memory|ai|chat)$/.test(
      a,
    ),
  )
    ? 480000
    : 720000,
);
app.on("browser-window-created", (_, win) => {
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on("render-process-gone", (_, details) =>
    console.error("Renderer terminated", details.reason, details.exitCode),
  );
  win.webContents.on("console-message", (event) => {
    if (event.level === "error") console.error(event.message);
  });
});
app.once("browser-window-created", (_, login) => {
  login.webContents.once("did-finish-load", async () => {
    try {
      if (process.argv.includes("--tutorial")) {
        await require("./smokeTutorial.cjs")(login, current, payloads);
        app.exit(0);
        return;
      }
      const { shelf, root } = await require("./smokeAccounts.cjs")(
        login,
        current,
        process.argv.includes("--accounts") ||
          !process.argv.some((a) =>
            [
              "--cards",
              "--groups",
              "--backup",
              "--interface",
              "--checks",
              "--layout",
              "--appearance",
              "--long",
              "--shelf",
              "--safety",
              "--versions",
              "--chapters",
              "--stats",
              "--edition",
              "--editing",
              "--progress",
              "--tabs",
              "--plot",
              "--style",
              "--studio",
              "--models",
              "--memory",
              "--ai",
              "--chat",
            ].includes(a),
          ),
      );
      if (process.argv.includes("--accounts")) {
        app.exit(0);
        return;
      }
      await runSuite(shelf, root);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
async function runSuite(win, current) {
  const wc = win.webContents;
  const run = (script) =>
    wc.executeJavaScript(script).catch((error) => {
      throw Error("写作台脚本失败 " + script.slice(0, 180) + " " + error);
    });
  const pause = () => new Promise((r) => setTimeout(r, 250));
  const click = async (q) => {
    await run(`document.querySelector('${q}').click()`);
    await pause();
  };
  async function until(predicate, reason) {
    for (let i = 0; i < 100; i++) {
      if (await predicate()) return;
      await new Promise((r) => setTimeout(r, 60));
    }
    throw Error(reason);
  }
  const screenshot = async (target, filename) => {
    target.show();
    target.focus();
    const contents = target.webContents;
    for (let i = 0; i < 3; i++) {
      try {
        contents.invalidate();
        await pause();
        const png = await contents.capturePage(undefined, {
          stayAwake: true,
        });
        assert(!png.isEmpty());
        fs.writeFileSync(filename, png.toPNG());
        return;
      } catch (error) {
        if (i === 2) throw new Error(`${filename} 截图失败 ${error}`);
      }
    }
  };
  const toolRun = (child, script) =>
    child.webContents.executeJavaScript(script).catch((error) => {
      throw Error("工具脚本失败 " + script.slice(0, 180) + " " + error);
    });
  const clickTool = async (child, selector) => {
    await toolRun(child, `document.querySelector('${selector}').click()`);
    await pause();
  };
  const toolInput = async (child, selector, value) => {
    await toolRun(
      child,
      `{const t=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(t),'value').set.call(t,${JSON.stringify(value)});t.dispatchEvent(new Event('input',{bubbles:true}))}`,
    );
    await pause();
  };
  const openTool = async (
    id,
    selector = `[data-tool="${id}"]`,
    source = win,
  ) => {
    const previous = win.getChildWindows();
    await toolRun(source, `document.querySelector('${selector}').click()`);
    let child;
    await until(() => {
      child = win.getChildWindows().find((w) => !previous.includes(w));
      return child?.isVisible();
    }, "未打开工具窗口 " + id);
    assert.equal(
      await toolRun(child, "document.querySelector('.toolWindow')?.dataset.id"),
      id,
    );
    assert(
      await toolRun(
        child,
        "!window.desk && document.body.scrollWidth<=innerWidth",
      ),
    );
    return child;
  };
  const createEntry = async (child, title, content) => {
    await clickTool(child, ".newEntry");
    await toolInput(child, ".entryTitle", title);
    await toolInput(child, ".entryContent", content);
  };
  const entries = (child) =>
    toolRun(
      child,
      `[...document.querySelectorAll('.entryItem strong')].map(t=>t.innerText)`,
    );
  const cards = () =>
    run(
      `[...document.querySelectorAll('.ideaPreview strong')].map(t=>t.textContent)`,
    );
  const checkCounts = async (total, today) => {
    const data = await run(
      `['.bookTotal','.dailyTotal'].map(q=>document.querySelector(q).textContent)`,
    );
    assert.deepEqual(data, [`全书 ${total} 字`, `今日净增 ${today} 字`]);
  };
  try {
    await pause();
    if (process.argv.includes("--cards")) {
      await require("./smokeCards.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        current,
        payloads,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--groups")) {
      await require("./smokeGroups.cjs")({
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
        url: `http://127.0.0.1:${server.address().port}/v1`,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--backup")) {
      await require("./smokeBackup.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        current,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--interface")) {
      await require("./smokeInterface.cjs")({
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
        current,
        payloads,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--checks")) {
      await require("./smokeChecks.cjs")({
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
        current,
        payloads,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--layout")) {
      await require("./smokeLayout.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        toolRun,
        openTool,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--appearance")) {
      await require("./smokeAppearance.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        toolRun,
        openTool,
        current,
      });
      app.exit(0);
      return;
    }
    if (process.argv.includes("--long")) {
      await require("./smokeLong.cjs")({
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
        current,
        chats,
        payloads,
      });
      app.exit(0);
      return;
    }
    async function testEditor() {
      assert.equal(await run("document.title"), "墨汀 · 我的书架");
      assert.equal(await run("window.desk.load().books[0].title"), "测试迁移");
      assert.equal(await run("window.desk.load().model"), "current");
      await run(`document.querySelector('.openBook').click()`);
      await pause();
      assert.equal(
        await run("document.querySelectorAll('.plugins button').length"),
        10,
      );
      await checkCounts(0, 0);
      assert.deepEqual(await cards(), ["旧版随笔"]);
      const legacy = await openTool("lore");
      assert.equal(
        await toolRun(legacy, `document.querySelector('textarea').value`),
        "旧码头\n渡船",
      );
      await clickTool(legacy, ".entryDelete");
      await clickTool(legacy, ".confirmDelete");
      assert.deepEqual(await entries(legacy), []);
      await clickTool(legacy, ".switches button:last-child");
      assert.equal(
        await toolRun(legacy, `document.querySelector('textarea').value`),
        "旧船夫",
      );
      legacy.close();
      await pause();
      const ideas = await openTool("ideas");
      assert.equal(
        await toolRun(ideas, `document.querySelector('textarea').value`),
        "从前的灵感",
      );
      await createEntry(ideas, "灯塔", "雾中灯塔");
      assert.deepEqual(await cards(), ["旧版随笔"]);
      await click('[data-tool="ideas"]');
      assert.equal(win.getChildWindows().length, 1);
      assert.equal(win.getChildWindows()[0].id, ideas.id);
      await checkCounts(0, 0);
      ideas.close();
      await pause();
      await click(".edge.start");
      await click(".edge.end");
      assert(
        await run(
          `document.querySelector('section').checkVisibility({visibilityProperty:true})===false`,
        ),
      );
      await run(
        `window.desk.configure('http://127.0.0.1:${server.address().port}/v1','demo','')`,
      );
      await run(
        `document.querySelector('.ProseMirror').focus();document.execCommand('insertText',false,'渡船靠岸。');document.execCommand('selectAll')`,
      );
      await pause();
      assert.equal(
        await run(
          "getComputedStyle(document.querySelector('.ProseMirror p')).textIndent",
        ),
        "38px",
      );
      await run(
        `document.querySelector('.ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`,
      );
      await pause();
      await run("document.querySelector('.context button').click()");
      await pause();
      assert.equal(await run("document.activeElement.tagName"), "TEXTAREA");
      await run(
        `const size=document.querySelector('[aria-label=字号]');size.value='22';size.dispatchEvent(new Event('change',{bubbles:true}))`,
      );
      await run(
        `const t=document.querySelector('section [aria-label=正文批注]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'写具体');t.dispatchEvent(new Event('input',{bubbles:true}))`,
      );
      await pause();
      await run(`document.querySelector('.outlined').click()`);
      await pause();
      assert.equal(
        await run(`document.querySelector('mark')?.title`),
        "写具体",
      );
      assert.equal(
        await run(
          "document.querySelector('.bookTotal').textContent.replace(/[^0-9]/g,'')",
        ),
        "5",
      );
      const annotated = await openTool("find");
      await toolInput(annotated, '[aria-label="查找内容"]', "渡船");
      await toolInput(annotated, '[aria-label="替换内容"]', "小木船");
      await clickTool(annotated, ".applyMatches");
      await clickTool(annotated, ".accept");
      await until(
        () =>
          run(`document.querySelector('mark')?.textContent==='小木船靠岸。'`),
        "批注所在段落尚未同步",
      );
      assert.equal(
        await run(`document.querySelector('mark').textContent`),
        "小木船靠岸。",
      );
      assert.equal(await run(`document.querySelector('mark').title`), "写具体");
      await checkCounts(6, 6);
      const annotatedHistory = await openTool("history");
      await clickTool(annotatedHistory, ".restoreChapter");
      await clickTool(annotatedHistory, ".accept");
      await until(
        () => run(`document.querySelector('mark')?.textContent==='渡船靠岸。'`),
        "批注所在段落尚未同步",
      );
      assert.equal(
        await run(`document.querySelector('mark').textContent`),
        "渡船靠岸。",
      );
      annotatedHistory.close();
      await pause();
      const loaded = new Promise((r) => wc.once("did-finish-load", r));
      wc.reload();
      await loaded;
      await pause();
      await run("document.querySelector('.openBook').click()");
      await pause();
      assert.equal(
        await run(`document.querySelector('mark')?.title`),
        "写具体",
      );
      assert.equal(
        await run("document.querySelector('.edge.start').title"),
        "展开目录",
      );
      await click(".edge.start");
      await checkCounts(5, 5);
      const migrated = await run(`window.desk.load().books[0]`);
      assert.deepEqual(migrated.collections.world, []);
      assert.equal(migrated.collections.people.length, 1);
      assert.equal(migrated.tools.outline, "留存大纲");
      assert.deepEqual(await cards(), ["旧版随笔"]);
      const reopened = await openTool("ideas");
      assert.deepEqual(await entries(reopened), ["灯塔", "旧版随笔"]);
      await toolRun(
        reopened,
        `window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true}))`,
      );
      await pause();
      assert.deepEqual(await cards(), ["灯塔", "旧版随笔"]);
      assert.equal(
        await toolRun(reopened, "document.querySelector('textarea').value"),
        "雾中灯塔",
      );
      await click(".tabs button:nth-child(3)");
      await toolInput(win, ".noteFilter", "找不到这条");
      assert(!(await run("!!document.querySelector('.note')")));
      await toolInput(win, ".noteFilter", "渡船");
      assert(await run("!!document.querySelector('.note')"));
      await toolInput(win, ".noteFilter", "");
      const manager = await openTool("notes", ".openNotes");
      assert.equal(win.getChildWindows().length, 2);
      assert.equal(
        await toolRun(
          manager,
          "document.querySelector('blockquote').textContent",
        ),
        "渡船靠岸。",
      );
      await toolInput(manager, ".card textarea", "写具体，交代声音");
      await clickTool(manager, ".card .primary");
      assert.equal(
        await run("document.querySelector('mark')?.title"),
        "写具体，交代声音",
      );
      await checkCounts(5, 5);
      await clickTool(manager, ".actions button");
      assert.equal(
        await run(
          "document.querySelector('.tabs button:nth-child(3)').ariaPressed",
        ),
        "true",
      );
      reopened.close();
      await pause();
      await click(".tabs button:nth-child(3)");
      await click(".note");
      const assistantWindow = await openTool("chat", ".sendNoteToChat");
      assert.equal(
        await run(
          "document.querySelector('.tabs button:nth-child(3)').ariaPressed",
        ),
        "true",
      );
      assert(
        (
          await toolRun(
            assistantWindow,
            "document.querySelector('.talkInput').value",
          )
        ).includes("写具体，交代声音"),
      );
      await clickTool(assistantWindow, ".talkSend");
      assert.equal(
        await toolRun(
          assistantWindow,
          "document.querySelector('.talkPost.assistant .talkText').textContent",
        ),
        "船头碰上木桩。",
      );
      await checkCounts(5, 5);
      await run(
        `document.querySelector('.ProseMirror').focus();document.execCommand('selectAll');document.execCommand('insertText',false,'新版')`,
      );
      await pause();
      assert.equal(
        await toolRun(
          assistantWindow,
          "document.querySelector('.talkPost.assistant .talkText').textContent",
        ),
        "船头碰上木桩。",
      );
      assistantWindow.close();
      await checkCounts(2, 2);
      const outline = await openTool("outline");
      await clickTool(outline, ".switches button:last-child");
      await toolInput(outline, "textarea", "第一章大纲");
      await run(`document.querySelector('nav .vol button:last-child').click()`);
      await pause();
      assert.equal(
        await run(`document.querySelectorAll('nav .jump').length`),
        2,
      );
      assert.equal(
        await run(
          "getComputedStyle(document.querySelector('.ProseMirror p')).textIndent",
        ),
        "44px",
      );
      assert.equal(
        await toolRun(outline, "document.querySelector('textarea').value"),
        "",
      );
      await checkCounts(2, 2);
      outline.close();
      for (const [name, next] of [
        ["第1章", "第2章"],
        ["第5章 月色", "第6章"],
        ["第1.5章", "第2章"],
      ]) {
        await run(
          `(()=>{const title=document.querySelector('[aria-label=章名]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(title,'${name}');title.dispatchEvent(new Event('input',{bubbles:true}))})()`,
        );
        await pause();
        await run("document.querySelector('.vol button:last-child').click()");
        await pause();
        assert.equal(
          await run("document.querySelector('[aria-label=章名]').value"),
          next,
        );
        await run("document.querySelector('.current .remove').click()");
        await pause();
        await run("document.querySelector('.destroy').click()");
        await pause();
      }
      await run(
        "document.querySelector('aside header [title=新建卷]').click()",
      );
      await pause();
      await run(
        `(()=>{const dataTransfer=new DataTransfer();const origin=document.querySelector('.row'),target=document.querySelectorAll('.vol')[1];for(const [el,type] of [[origin,'dragstart'],[target,'dragover'],[target,'drop']])el.dispatchEvent(new DragEvent(type,{dataTransfer,bubbles:true,cancelable:true}))})()`,
      );
      await pause();
      assert.equal(
        await run(
          "document.querySelector('nav>div:nth-child(2) .jump span').textContent",
        ),
        "第一章",
      );
      assert.equal(
        fs.readFileSync(path.join(old, "book.json"), "utf8"),
        fixture,
      );
      await run("document.querySelector('.back').click()");
      await pause();
      await click(".add");
      const field = async (name, value) =>
        run(
          `(()=>{let t=document.querySelector('[name="${name}"]'); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(t),'value').set.call(t,'${value}');t.dispatchEvent(new Event('input',{bubbles:true}))})()`,
        );
      await field("title", "第二本");
      await field("summary", "雾港的故事");
      await field("tags", "冒险，冒险,连载");
      await run(
        `new Promise(resolve=>{const c=document.createElement('canvas');c.toBlob(b=>{const d=new DataTransfer();d.items.add(new File([b],'cover.png',{type:'image/png'}));const t=document.querySelector('form [type=file]');t.files=d.files;t.dispatchEvent(new Event('change',{bubbles:true}));resolve(true)})})`,
      );
      await pause();
      await click(".actions .primary");
      await click(".filters button:nth-child(2)");
      assert.equal(await run("document.querySelectorAll('.volume').length"), 1);
      await click(".editBook");
      await field("title", "雾港");
      await click(".actions .primary");
      const ready = new Promise((r) => wc.once("did-finish-load", r));
      wc.reload();
      await ready;
      await pause();
      assert.equal(await run("document.querySelectorAll('.volume').length"), 2);
      assert(
        await run(
          `window.desk.load().books.some(b=>b.title==='雾港'&&b.tags.length===2&&b.summary==='雾港的故事'&&b.cover.startsWith('data:image/jpeg'))`,
        ),
      );
      await click(".openBook:has(img)");
      assert.equal(
        await run("document.querySelector('.ProseMirror').innerText.trim()"),
        "",
      );
      await checkCounts(0, 0);
      win.setSize(960, 740);
      await pause();
      assert(
        await run(
          "document.querySelector('main').clientWidth>=400 && document.querySelector('section').scrollWidth<=document.querySelector('section').clientWidth",
        ),
      );
      win.setSize(1320, 840);
      await pause();
      await run(
        `document.querySelector('.ProseMirror').focus(); document.execCommand('insertText', false, '雾是从海面上升起来的。等最后一班渡船靠岸，连码头尽头那盏红灯也只剩下一圈模糊的光。\\n林初把船票翻过来。背面的铅笔字被雨水洇开，勉强还能认出一行小字。\\n“听见第三声钟响，就往回走。”\\n远处传来第一声钟响。船夫收起跳板，朝她伸出手。\\n“姑娘，票。”\\n她递过去。船夫看了一眼，忽然把手缩了回去。\\n“这趟船，十年前就停了。”')`,
      );
      await pause();
      await checkCounts(152, 152);
      await until(
        () =>
          run(`document.querySelector('.saveState')?.textContent==='已保存'`),
        "书稿未保存",
      );
      fs.mkdirSync("docs", { recursive: true });
      await run(
        `window.RealDate=Date;window.Date=class extends RealDate{constructor(...args){super(...args);if(!args.length)this.setDate(this.getDate()+1)}};true`,
      );
      await until(
        () =>
          run(
            `document.querySelector('.dailyTotal').textContent==='今日净增 0 字'`,
          ),
        "跨日未归零",
      );
      await checkCounts(152, 0);
      await click(".back");
      await click(".openBook:has(img)");
      await click("nav .vol button:last-child");
      const extra =
        "“那你在等谁？”林初问。\n船夫没有回答。他从座椅下摸出一本旧名册，翻到折了角的那页，用指甲点了点最后一行。\n那是她的名字。\n墨迹早已褪成浅褐色，旁边的日期却是今天。\n第二声钟响了。";
      const n = extra.replace(/\s/g, "").length;
      await run(
        `document.querySelector('.ProseMirror').focus();document.execCommand('insertText',false,${JSON.stringify(extra)})`,
      );
      await until(
        () =>
          run(`document.querySelector('.saveState')?.textContent==='已保存'`),
        "第二章未保存",
      );
      await checkCounts(152 + n, n);
      await run(`document.querySelector('article').scrollTop=0`);
      assert.deepEqual(await cards(), []);
      const journal = await openTool("ideas", ".ideaHeader button");
      assert(
        await toolRun(journal, `document.querySelector('.saveIdea').disabled`),
      );
      await toolInput(journal, ".entryTitle", "船夫的旧名册");
      assert(
        await toolRun(journal, `document.querySelector('.saveIdea').disabled`),
      );
      await toolInput(
        journal,
        "textarea",
        "在名册的最后一页留下水渍，等林初回到家，再让那一页慢慢显出第二个名字。",
      );
      assert.deepEqual(await cards(), []);
      await clickTool(journal, ".saveIdea");
      await createEntry(
        journal,
        "第三声钟响",
        "第三声钟响时，码头上的人都停下脚步。只有林初还在往前走。",
      );
      await clickTool(journal, ".saveIdea");
      assert.deepEqual(await cards(), ["第三声钟响", "船夫的旧名册"]);
      await toolInput(journal, ".entrySearch input", "水渍");
      assert.deepEqual(await entries(journal), ["船夫的旧名册"]);
      await click(".ideaCard:last-child .ideaPreview");
      assert.equal(win.getChildWindows().length, 1);
      assert.equal(
        await toolRun(journal, `document.querySelector('.entryTitle').value`),
        "船夫的旧名册",
      );
      await toolInput(journal, ".entryTitle", "旧名册上的水渍");
      assert.deepEqual(await cards(), ["第三声钟响", "船夫的旧名册"]);
      await clickTool(journal, ".saveIdea");
      assert.deepEqual(await cards(), ["旧名册上的水渍", "第三声钟响"]);
      await screenshot(journal, "docs/ideas-preview.png");
      journal.close();
      await pause();
      await checkCounts(152 + n, n);
      await screenshot(win, "docs/workspace-preview.png");
      await click(".back");
      await click(".openBook:has(img)");
      await checkCounts(152 + n, n);
      assert.deepEqual(await cards(), ["旧名册上的水渍", "第三声钟响"]);
      await click(".statTitle button:last-child");
      assert(
        await run(
          `document.querySelector('.ideaCard').checkVisibility() && !document.querySelector('.metrics')`,
        ),
      );
      const selectedIdea = await openTool(
        "ideas",
        ".ideaCard:last-child .ideaPreview",
      );
      assert.equal(
        await toolRun(
          selectedIdea,
          `document.querySelector('.entryTitle').value`,
        ),
        "第三声钟响",
      );
      const removedId = await run(
        `window.desk.load().books.find(b=>b.title==='雾港').collections.ideas[1].id`,
      );
      await toolInput(selectedIdea, ".entryContent", "未保存的修改");
      assert(
        await run(
          `document.querySelector('.ideaCard:last-child small').textContent.includes('码头')`,
        ),
      );
      await click(".ideaCard:last-child .entryDelete");
      await click(".entryDialog[open] .cancel");
      assert.equal((await cards()).length, 2);
      await click(".ideaCard:last-child .entryDelete");
      await click(".entryDialog[open] .confirmDelete");
      await toolRun(
        selectedIdea,
        `window.tool.send({type:'writeEntry',kind:'ideas',id:${JSON.stringify(removedId)},text:{title:'过期编辑',content:'忽略'}});window.tool.send({type:'newEntry',kind:'world'})`,
      );
      await pause();
      assert.deepEqual(await entries(selectedIdea), ["旧名册上的水渍"]);
      assert.deepEqual(await cards(), ["旧名册上的水渍"]);
      assert.equal(
        await toolRun(
          selectedIdea,
          `document.querySelector('.entryTitle').value`,
        ),
        "旧名册上的水渍",
      );
      await click(".statTitle button:last-child");
      selectedIdea.close();
      await pause();
      await click(".current .remove");
      await click(".destroy");
      await checkCounts(152, 0);
      const lore = await openTool("lore");
      assert.deepEqual(await entries(lore), []);
      await createEntry(
        lore,
        "旧码头",
        "码头尽头有一间废弃的售票亭。窗台上的日历还停在十年前的冬至。",
      );
      await createEntry(
        lore,
        "潮汐钟楼",
        "钟声只在退潮时响起。港口的老人说，雾越浓，钟声就越近。",
      );
      await createEntry(
        lore,
        "雾港的渡船",
        "十年前，最后一班渡船在雾中失踪。自那以后，每年只有一天，旧码头的售票亭会重新亮灯。\n\n渡船只在退潮时靠岸。船票背面用铅笔写着乘客的名字，字迹遇水才会显现。\n\n第一声钟响，船靠岸。\n第二声钟响，雾封住来路。\n第三声钟响之前，乘客必须决定是否登船。\n\n没有登船的人，第二天醒来时会忘掉这一夜。只有衣袋里那张湿漉漉的船票，还留着海水的味道。",
      );
      await clickTool(lore, ".switches button:last-child");
      assert.deepEqual(await entries(lore), []);
      await createEntry(
        lore,
        "船夫",
        "守在旧码头的引路人，随身带着一本乘客名册。每到涨潮，他都会在名册上划掉一个名字。",
      );
      await createEntry(
        lore,
        "林初",
        "二十四岁，在城南的旧书店修补古籍，擅长辨认不同年份的墨迹。\n\n十年前，哥哥乘最后一班渡船离开雾港，再也没有回来。最近，她收到了一封没有邮戳的信，里面夹着一张船票。\n\n她不怕水，却从不坐船。紧张时会用拇指反复摩挲纸张的边缘。",
      );
      await toolInput(lore, ".entrySearch input", "乘客名册");
      assert.deepEqual(await entries(lore), ["船夫"]);
      await clickTool(lore, ".entryItem");
      await toolInput(lore, ".entryTitle", "摆渡人");
      await toolInput(lore, ".entrySearch input", "");
      await clickTool(lore, ".entryItem:first-child");
      assert.deepEqual(await entries(lore), ["林初", "摆渡人"]);
      await toolInput(lore, '[aria-label="分类"]', "主角");
      await toolInput(lore, '[aria-label="别名"]', "小初、林姑娘");
      await toolInput(lore, '[aria-label="触发词"]', "船票，旧信");
      await toolInput(lore, '[aria-label="优先级"]', "90");
      await clickTool(lore, ".profile summary");
      await toolInput(lore, '[aria-label="身份"]', "古籍修复师");
      await toolInput(lore, '[aria-label="动机"]', "找到失踪的哥哥");
      await toolInput(lore, '[aria-label="关系"]', "哥哥 · 林远");
      await clickTool(lore, ".onlyMatches");
      assert.deepEqual(await entries(lore), ["林初"]);
      await clickTool(lore, ".ruleLine input[type=checkbox]");
      assert.deepEqual(await entries(lore), []);
      await clickTool(lore, ".ruleLine input[type=checkbox]");
      await clickTool(lore, ".onlyMatches");
      await toolInput(lore, ".entrySearch input", "林姑娘");
      assert.deepEqual(await entries(lore), ["林初"]);
      await toolInput(lore, ".entrySearch input", "");
      await screenshot(lore, "docs/people-preview.png");
      await clickTool(lore, ".switches button:first-child");
      assert.deepEqual(await entries(lore), [
        "雾港的渡船",
        "潮汐钟楼",
        "旧码头",
      ]);
      assert(
        await toolRun(
          lore,
          `document.querySelector('textarea').value.startsWith('十年前')`,
        ),
      );
      await toolInput(lore, '[aria-label="分类"]', "传说");
      await toolInput(lore, '[aria-label="别名"]', "夜航船");
      await toolInput(lore, '[aria-label="触发词"]', "船票、退潮、钟响");
      await screenshot(lore, "docs/tool-preview.png");
      lore.setSize(700, 480);
      await pause();
      assert(
        await toolRun(
          lore,
          `document.body.scrollWidth<=innerWidth && document.querySelector('.entryContent').clientHeight>90`,
        ),
      );
      await clickTool(lore, ".entryDelete");
      await clickTool(lore, ".entryDialog .confirmDelete");
      assert.deepEqual(await entries(lore), ["潮汐钟楼", "旧码头"]);
      lore.close();
      await checkCounts(152, 0);
      const finder = await openTool("find");
      await toolInput(finder, '[aria-label="查找内容"]', "钟响");
      await toolInput(finder, '[aria-label="替换内容"]', "钟声");
      assert.equal(
        await toolRun(finder, `document.querySelectorAll('.searchHit').length`),
        2,
      );
      await screenshot(finder, "docs/find-preview.png");
      await clickTool(finder, ".searchHit input");
      await clickTool(finder, ".applyMatches");
      await clickTool(finder, ".revisionConfirm .accept");
      assert(
        await run(
          `document.querySelector('.ProseMirror').innerText.includes('第一声钟声')`,
        ),
      );
      finder.close();
      await pause();
      const revisions = await openTool("history");
      assert(
        await toolRun(
          revisions,
          `document.querySelector('.version').textContent.includes('替换前')`,
        ),
      );
      await screenshot(revisions, "docs/history-preview.png");
      await clickTool(revisions, ".restoreChapter");
      await clickTool(revisions, ".revisionConfirm .accept");
      assert(
        await run(
          `document.querySelector('.ProseMirror').innerText.includes('第一声钟响')`,
        ),
      );
      await clickTool(revisions, ".makeVersion");
      assert(
        await toolRun(
          revisions,
          `document.querySelector('.version').textContent.includes('手动备份')`,
        ),
      );
      await clickTool(revisions, ".recycle");
      assert(
        await toolRun(
          revisions,
          `document.querySelector('.version').textContent.includes('雾港的渡船')`,
        ),
      );
      await clickTool(revisions, ".recoverItem");
      await clickTool(revisions, ".accept");
      assert.equal(
        await run(
          `window.desk.load().books.find(b=>b.title==='雾港').collections.world[0].rules.category`,
        ),
        "传说",
      );
      await clickTool(revisions, ".switches button:first-child");
      await clickTool(revisions, ".restoreBook");
      await clickTool(revisions, ".accept");
      revisions.close();
      await pause();
      const words = await openTool("words");
      await toolInput(words, "textarea", "渡船");
      assert(await toolRun(words, `!!document.querySelector('.match')`));
      await clickTool(words, ".match");
      assert(
        await run(
          `document.querySelector('footer').innerText.includes('选中 2 字')`,
        ),
      );
      for (const mode of ["lock", "random"]) {
        const child = await openTool("lock");
        await clickTool(child, `[data-mode="${mode}"]`);
        if (mode === "random") {
          await toolInput(child, '[aria-label="最少字数"]', "901");
          assert(
            await toolRun(child, `document.querySelector('.toggle').disabled`),
          );
          await toolInput(child, '[aria-label="最少字数"]', "350");
          await screenshot(child, "docs/lock-modes.png");
        }
        await clickTool(child, ".toggle");
        assert(
          await toolRun(
            child,
            `!!document.querySelector('.stop') && document.querySelector('[data-mode="random"]').disabled`,
          ),
        );
        child.close();
        await pause();
        assert(await run(`document.querySelector('.back').disabled`));
        await click(".progress button");
      }
      const timer = await openTool("alarm");
      await clickTool(timer, ".toggle");
      await clickTool(timer, '[data-mode="pom"]');
      await clickTool(timer, ".toggle");
      await screenshot(timer, "docs/timer-modes.png");
      assert.equal(
        await run(`document.querySelectorAll('.running').length`),
        2,
      );
      timer.close();
      await pause();
      const again = await openTool("alarm", ".running");
      assert(
        await toolRun(
          again,
          `document.querySelector('[data-mode="alarm"]').ariaPressed==='true'`,
        ),
      );
      await clickTool(again, ".stop");
      assert.equal(
        await run(`document.querySelectorAll('.running').length`),
        1,
      );
      await click(".running");
      assert(
        await toolRun(
          again,
          `document.querySelector('[data-mode="pom"]').ariaPressed==='true'`,
        ),
      );
      await clickTool(again, ".stop");
      assert(!(await run(`!!document.querySelector('.running')`)));
      again.close();
      await pause();
      const rate = await openTool("rate");
      await toolInput(rate, "input", "100");
      assert(
        await toolRun(
          rate,
          `document.querySelector('.estimate').textContent.includes('15.20')`,
        ),
      );
      await checkCounts(152, 0);
      await run(
        `document.querySelector('.ProseMirror').focus();document.getSelection().collapseToEnd();document.execCommand('insertText',false,' 雾 夜 ')`,
      );
      await pause();
      await checkCounts(154, 2);
      assert(
        await toolRun(
          rate,
          `document.querySelector('.estimate').textContent.includes('15.40')`,
        ),
      );
      await click(".back");
      assert.equal(win.getChildWindows().length, 0);
      assert(
        await run(
          `document.querySelector('.openBook:has(img) .bookProgress').textContent.includes('今日净增 2 字')`,
        ),
      );
      const saved = await run(
        `window.desk.load().books.find(b=>b.title==='雾港').collections`,
      );
      assert.deepEqual(
        saved.world.map((e) => e.title),
        ["潮汐钟楼", "旧码头"],
      );
      assert.deepEqual(
        saved.people.map((e) => e.title),
        ["林初", "摆渡人"],
      );
      assert.deepEqual(
        saved.ideas.map((e) => e.title),
        ["旧名册上的水渍"],
      );
      assert.equal(saved.people[0].rules.priority, 90);
      assert.equal(saved.people[0].rules.identity, "古籍修复师");
      await run("window.Date=RealDate;true");
      await click(".openBook:has(.defaultCover)");
      await checkCounts(2, 2);
      assert.deepEqual(await cards(), ["灯塔", "旧版随笔"]);
      assert.equal(
        await run("document.querySelectorAll('nav .jump').length"),
        2,
      );
      assert.equal(
        await run(
          "document.querySelector('nav>div:nth-child(2) .jump span').textContent",
        ),
        "第一章",
      );
      await click("nav>div:nth-child(2) .jump");
      assert.equal(
        await run("document.querySelector('.ProseMirror').innerText.trim()"),
        "新版",
      );
      await click("nav>div:nth-child(2) .removeVolume");
      await click(".volumeDialog .cancel");
      assert.equal(await run("document.querySelectorAll('.vol').length"), 2);
      await click("nav>div:nth-child(2) .removeVolume");
      await click(".volumeDialog .keep");
      assert.equal(await run("document.querySelectorAll('.jump').length"), 2);
      assert.equal(
        await run("document.querySelector('.ProseMirror').innerText.trim()"),
        "新版",
      );
      await click("aside header [title=新建卷]");
      await click("nav>div:nth-child(2) .removeVolume");
      await click(".volumeDialog .destroy");
      assert.equal(await run("document.querySelectorAll('.vol').length"), 1);
      await click(".removeVolume");
      await click(".volumeDialog .destroy");
      await click(".back");
      await click(".openBook:has(.defaultCover)");
      assert.equal(await run("document.querySelectorAll('.vol').length"), 1);
      assert.equal(await run("document.querySelectorAll('.jump').length"), 1);
      assert.equal(
        await run("document.querySelector('.ProseMirror').innerText.trim()"),
        "",
      );
      await checkCounts(0, 0);
      const bin = await openTool("history");
      await clickTool(bin, ".recycle");
      await clickTool(bin, ".recoverItem");
      await clickTool(bin, ".accept");
      await checkCounts(2, 2);
      assert.equal(
        await run("document.querySelectorAll('nav .jump').length"),
        3,
      );
      bin.close();
      await pause();
      // Multi-volume literal search, stale previews, and recovery from an unreadable original.
      await click(".back");
      const sample = {
        id: "book-" + require("crypto").randomUUID(),
        title: "多卷查找",
        index: 0,
        volumes: [
          { id: "one", title: "第一卷" },
          { id: "two", title: "第二卷" },
        ],
        chapters: ["船票 A.", "船票 a.", "船票 A!"].map((text, i) => ({
          title: "第" + (i + 1) + "章",
          text,
          id: "c" + i,
          volume: i < 2 ? "one" : "two",
          body: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text }] }],
          },
        })),
      };
      const file = path.join(current, "manuscript", sample.id + ".json");
      fs.writeFileSync(file, JSON.stringify(sample));
      const reloadShelf = async () => {
        const ready = new Promise((r) => wc.once("did-finish-load", r));
        wc.reload();
        await ready;
        await pause();
      };
      await reloadShelf();
      await run(
        `[...document.querySelectorAll('.openBook')].find(b=>b.innerText.includes('多卷查找')).click()`,
      );
      await pause();
      const multi = await openTool("find");
      const hitCount = () =>
        toolRun(multi, `document.querySelectorAll('.searchHit').length`);
      await toolInput(multi, '[aria-label="查找内容"]', "A.");
      assert.equal(await hitCount(), 2);
      await clickTool(multi, ".findOptions input");
      assert.equal(await hitCount(), 1);
      await toolInput(multi, '[aria-label="查找内容"]', "船票");
      assert.equal(await hitCount(), 3);
      await clickTool(multi, '[data-scope="volume"]');
      assert.equal(await hitCount(), 2);
      await clickTool(multi, '[data-scope="chapter"]');
      assert.equal(await hitCount(), 1);
      await clickTool(multi, '[data-scope="book"]');
      await toolInput(multi, '[aria-label="替换内容"]', "客票");
      await run(
        `document.querySelector('.ProseMirror').focus();document.execCommand('insertText',false,'新')`,
      );
      await pause();
      await clickTool(multi, ".applyMatches");
      await clickTool(multi, ".accept");
      assert(
        await toolRun(
          multi,
          `document.querySelector('.warning').innerText.includes('重新查找')`,
        ),
      );
      await clickTool(multi, ".applyMatches");
      await clickTool(multi, ".accept");
      assert.equal(await hitCount(), 0);
      assert.deepEqual(
        JSON.parse(fs.readFileSync(file, "utf8")).chapters.map((c) => c.text),
        ["新客票 A.", "客票 a.", "客票 A!"],
      );
      await toolInput(multi, '[aria-label="查找内容"]', "客票");
      await clickTool(multi, ".searchHit:last-child button");
      assert.equal(
        await run(`document.querySelector('[aria-label="章名"]').value`),
        "第3章",
      );
      assert(
        await run(
          `document.querySelector('footer').innerText.includes('选中 2 字')`,
        ),
      );
      await click(".back");
      fs.writeFileSync(file, "broken");
      await reloadShelf();
      await click(".rescue");
      assert.equal(fs.readFileSync(file, "utf8"), "broken");
      assert(
        await run(
          `window.desk.load().books.some(b=>b.title==='多卷查找（恢复副本）'&&b.chapters[2].text==='客票 A!')`,
        ),
      );
    }
    const testTabs = () =>
      require("./smokeTabs.cjs")({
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
      });
    const testProgress = () =>
      require("./smokeProgress.cjs")({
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
      });
    const testEditing = () =>
      require("./smokeEditing.cjs")({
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
        chats,
      });
    const testShelf = () =>
      require("./smokeShelf.cjs")({
        fanCalls,
        fanURL: `http://127.0.0.1:${server.address().port}/v1`,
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
        current,
        chats,
      });
    if (process.argv.includes("--shelf")) {
      await testShelf();
      app.exit(0);
      return;
    }
    const testSafety = () =>
      require("./smokeSafety.cjs")({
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
        current,
        chats,
      });
    if (process.argv.includes("--safety")) {
      await testSafety();
      app.exit(0);
      return;
    }
    const testVersions = () =>
      require("./smokeVersions.cjs")({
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
      });
    if (process.argv.includes("--versions")) {
      await testVersions();
      app.exit(0);
      return;
    }
    const testChapters = () =>
      require("./smokeChapters.cjs")({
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
      });
    if (process.argv.includes("--chapters")) {
      await testChapters();
      app.exit(0);
      return;
    }
    const testStats = () =>
      require("./smokeStats.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        chats,
      });
    if (process.argv.includes("--stats")) {
      await testStats();
      app.exit(0);
      return;
    }
    const testEdition = () =>
      require("./smokeEdition.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        chats,
        current,
      });
    if (process.argv.includes("--edition")) {
      await testEdition();
      app.exit(0);
      return;
    }
    if (process.argv.includes("--editing")) {
      await testEditing();
      app.exit(0);
      return;
    }
    if (process.argv.includes("--progress")) {
      await testProgress();
      app.exit(0);
      return;
    }
    if (process.argv.includes("--tabs")) {
      await testTabs();
      app.exit(0);
      return;
    }
    if (
      !process.argv.includes("--style") &&
      !process.argv.includes("--plot") &&
      !process.argv.includes("--studio")
    ) {
      if (
        !process.argv.includes("--models") &&
        !process.argv.includes("--memory")
      ) {
        if (!process.argv.includes("--ai") && !process.argv.includes("--chat"))
          await testEditor();
        if (!process.argv.includes("--chat"))
          await require("./smokeAI.cjs")({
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
            reply: (text) => {
              aiReply = text;
            },
            url: `http://127.0.0.1:${server.address().port}/v1`,
          });
        await require("./smokeChat.cjs")({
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
          url: `http://127.0.0.1:${server.address().port}/v1`,
          reply: (text) => {
            aiReply = text;
          },
        });
      }
      if (
        !process.argv.includes("--models") &&
        !process.argv.includes("--ai") &&
        !process.argv.includes("--chat")
      )
        await require("./smokeMemory.cjs")({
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
          reply: (text) => {
            aiReply = text;
          },
          url: `http://127.0.0.1:${server.address().port}/v1`,
        });
      if (
        !["--chat", "--ai", "--memory"].some((flag) =>
          process.argv.includes(flag),
        )
      )
        await require("./smokeModels.cjs")({
          payloads,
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
          reply: (text) => {
            aiReply = text;
          },
          url: `http://127.0.0.1:${server.address().port}/v1`,
        });
    }
    if (
      !["--style", "--memory", "--chat", "--models", "--ai", "--plot"].some(
        (x) => process.argv.includes(x),
      )
    )
      await require("./smokeStudio.cjs")({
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
        reply: (text) => {
          aiReply = text;
        },
        url: `http://127.0.0.1:${server.address().port}/v1`,
      });
    if (
      !["--style", "--studio", "--memory", "--chat", "--models", "--ai"].some(
        (x) => process.argv.includes(x),
      )
    )
      await require("./smokePlot.cjs")({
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
        reply: (text) => {
          aiReply = text;
        },
        url: `http://127.0.0.1:${server.address().port}/v1`,
      });
    if (
      !["--style", "--studio", "--memory", "--chat", "--models", "--ai"].some(
        (x) => process.argv.includes(x),
      )
    )
      await require("./smokeCast.cjs")({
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
        reply: (text) => {
          aiReply = text;
        },
        url: `http://127.0.0.1:${server.address().port}/v1`,
      });
    if (
      !["--style", "--memory", "--chat", "--models", "--ai", "--plot"].some(
        (x) => process.argv.includes(x),
      )
    )
      await require("./smokeCoedit.cjs")({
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
        reply: (text) => {
          aiReply = text;
        },
        url: `http://127.0.0.1:${server.address().port}/v1`,
      });
    if (
      !["--style", "--memory", "--chat", "--models", "--ai", "--plot"].some(
        (x) => process.argv.includes(x),
      )
    )
      await require("./smokeSplit.cjs")({
        win,
        wc,
        run,
        click,
        pause,
        until,
        screenshot,
        toolInput,
        chats,
      });
    if (
      !["--style", "--studio", "--plot", "--memory", "--ai", "--models"].some(
        (flag) => process.argv.includes(flag),
      )
    )
      await require("./smokeWork.cjs")({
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
        url: `http://127.0.0.1:${server.address().port}/v1`,
        reply: (text) => {
          aiReply = text;
        },
      });
    if (
      process.argv.includes("--style") ||
      process.argv.includes("--studio") ||
      !process.argv.some((a) =>
        ["--plot", "--models", "--chat", "--memory", "--ai"].includes(a),
      )
    ) {
      await require("./smokeStyle.cjs")({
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
        url: `http://127.0.0.1:${server.address().port}/v1`,
        reply: (text) => {
          aiReply = text;
        },
      });
      if (process.argv.includes("--style")) {
        app.exit(0);
        return;
      }
    }
    if (
      !process.argv.some((a) =>
        [
          "--plot",
          "--models",
          "--chat",
          "--memory",
          "--ai",
          "--studio",
          "--style",
        ].includes(a),
      )
    ) {
      await testTabs();
      await testProgress();
      await testEditing();
      await testEdition();
      await testStats();
      await testChapters();
      await testVersions();
      await testShelf();
      await testSafety();
    }
    console.log("PASS");
    app.exit(0);
  } catch (e) {
    console.error(e);
    app.exit(1);
  }
}
require("./build/main.cjs");
