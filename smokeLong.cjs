const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { buildSync } = require("esbuild");
const path = require("node:path"),
  fs = require("node:fs");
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
  current,
  chats,
  payloads,
}) => {
  const initial = payloads.length,
    id = "book-" + randomUUID(),
    title = "雾港长卷 · 千万字测试";
  const mod = {};
  new Function(
    "module",
    "require",
    buildSync({
      stdin: {
        contents: `export {emptyEvent,emptyPlot} from './src/plot';export {defaultPreset} from './src/prompts'`,
        resolveDir: process.cwd(),
      },
      platform: "node",
      bundle: true,
      packages: "external",
      write: false,
      format: "cjs",
    }).outputFiles[0].text,
  )(mod, require);
  const { emptyEvent, emptyPlot, defaultPreset } = mod.exports;
  const plot = emptyPlot();
  plot.lines.push({
    id: "l",
    name: "失落的航线",
    note: "旧港与新港之间的渡船",
    color: "松绿",
    done: false,
  });
  plot.events.push(
    {
      ...emptyEvent("c4", "埋设"),
      id: "h",
      title: "银质船票",
      actors: ["林初"],
      detail: "林初把船票藏在了信封里。",
      lines: ["l"],
    },
    {
      ...emptyEvent("c170", "推进"),
      title: "信封里的压痕",
      parent: "h",
      detail: "信纸上还留着一行压痕。",
    },
    {
      ...emptyEvent("c4971", "回收"),
      title: "失而复得",
      parent: "h",
      detail: "船票最终回到了渡船上。",
    },
  );
  const volumes = Array.from({ length: 100 }, (_, i) => ({
    id: "v" + i,
    title: `第${i + 1}卷　海上来信`,
  }));
  const chapters = Array.from({ length: 5000 }, (_, i) => {
    const text = (
      (i === 4999 ? "青鹭回到港口时，信封已经空了。" : "") +
      `第${i + 1}章。` +
      "渡口的灯还亮着，船夫正站在细雨里等最后一班船。".repeat(120)
    ).slice(0, 2000);
    const lines = text.match(/.{1,100}/g);
    return {
      id: "c" + i,
      volume: "v" + Math.floor(i / 50),
      title: `第${i + 1}章　${i % 2 ? "渡口" : "风起"}`,
      text: lines.join("\n"),
      body: {
        type: "doc",
        content: lines.map((text) => ({
          type: "paragraph",
          content: [{ type: "text", text }],
        })),
      },
      ...(i % 5 === 0 ? { stage: "初稿完成" } : {}),
      ...(i === 4997
        ? {
            rough: {
              text: "留在旧港",
              body: {
                type: "doc",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "留在旧港" }],
                  },
                ],
              },
            },
          }
        : {}),
    };
  });
  const file = path.join(current, "manuscript", id + ".json");
  fs.writeFileSync(
    file,
    JSON.stringify({
      id,
      title,
      chapters,
      volumes,
      index: 0,
      plot,
      collections: {
        people: [
          {
            id: "p",
            title: "林初",
            content: "旧港领航员，负责辨认夜航信号。",
            rules: { aliases: "青鹭" },
          },
        ],
        ideas: [],
        world: [],
      },
    }),
  );
  const draft = {
    ...defaultPreset,
    id: "long-preset",
    name: "长篇创作",
    blocks: [
      {
        id: "b1",
        name: "当前卷章",
        position: "通用前",
        scope: "全部",
        enabled: true,
        text: "《{{book}}》 / {{volume}} / {{chapter}}",
      },
      {
        id: "b2",
        name: "额外规则",
        position: "任务后",
        scope: "全部",
        enabled: true,
        text: defaultPreset.system,
      },
    ],
  };
  assert(
    await run(
      `window.desk.prompts('${id}',{action:"save",preset:${JSON.stringify(draft)}}).activeId==='long-preset'`,
    ),
  );
  const loaded = new Promise((r) => wc.once("did-finish-load", r));
  wc.reload();
  await loaded;
  await pause();
  win.setSize(1380, 900);
  await pause();
  const open = async () => {
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(b=>b.innerText.includes('${title}')).click();true`,
    );
    await until(
      () => run('!!document.querySelector(".ProseMirror")'),
      "无法打开长书",
    );
    await pause();
  };
  const key = (key, extras = {}) =>
    run(
      `document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true,...${JSON.stringify(extras)}}));true`,
    );
  const selected = () =>
    run('document.querySelector(".chapterChip[data-active=true]")?.dataset.id');
  const jump = async (n) => {
    await click(".quickChapter");
    await toolInput(win, '[aria-label="快速跳章"]', String(n));
    const at = performance.now();
    await key("Enter");
    await until(
      async () => (await selected()) === "c" + (n - 1),
      "跳转失败 " + n,
    );
    console.log("jump", n, Math.round(performance.now() - at), "ms");
    await pause();
    assert(await run('!!document.querySelector("nav .current .jump")'));
  };
  const start = performance.now();
  await open();
  console.log("Open incl. pause", Math.round(performance.now() - start), "ms");
  assert(await run('document.querySelectorAll("nav .row").length<100'));
  await run(`document.querySelector('aside nav').scrollTop=100000;true`);
  await pause();
  assert(
    await run(`document.querySelector('nav .jump').innerText.includes('24')`),
  );
  await jump(5000);
  await screenshot(win, "docs/long-directory.png");
  await click(".quickChapter");
  await run(
    `{const s=document.querySelector('[aria-label="快速跳章筛选"]');s.value='有粗稿';s.dispatchEvent(new Event('change',{bubbles:true}))}true`,
  );
  await pause();
  assert.equal(
    await run('document.querySelectorAll(".chapterChoices button").length'),
    1,
  );
  await key("Enter");
  await pause();
  assert.equal(await selected(), "c4997");
  await click(".quickChapter");
  await toolInput(win, '[aria-label="快速跳章"]', "第100卷 渡口");
  await screenshot(win, "docs/long-jump.png");
  await key("End", { ctrlKey: true });
  await key("Enter");
  await pause();
  assert.equal(await selected(), "c4999");
  const focus = async () => {
    win.focus();
    wc.focus();
    await run(
      `{const node=document.querySelector('article .ProseMirror');node.focus();const t=node.querySelector('p').firstChild;getSelection().setBaseAndExtent(t,0,t,2)}true`,
    );
    await pause();
  };
  await focus();
  await key("F", { ctrlKey: true, shiftKey: true });
  let finder;
  await until(() => {
    finder = win.getChildWindows().find((w) => w.isVisible());
    return !!finder;
  }, "选中资料检索未打开");
  await until(
    () => toolRun(finder, '!!document.querySelector(".resourceGroups")'),
    "没有选词命中",
  );
  assert.equal(
    await toolRun(finder, 'document.querySelector(".resourceBar input").value'),
    "青鹭",
  );
  await clickTool(finder, ".resourceGroups button:nth-child(3)");
  assert(
    await toolRun(
      finder,
      `document.querySelector('.resourceList').innerText.includes('关联伏笔')`,
    ),
  );
  await screenshot(finder, "docs/long-lookup.png");
  finder.close();
  await pause();
  await run(`window.desk.openTool('prompts');true`);
  let prompts;
  await until(() => {
    prompts = win.getChildWindows().find((w) => w.isVisible());
    return !!prompts;
  }, "预设未打开");
  await pause();
  await clickTool(prompts, ".presetInspect");
  assert(await toolRun(prompts, '!!document.querySelector(".promptSequence")'));
  assert(
    await toolRun(
      prompts,
      'document.querySelector(".promptSequence").innerText.includes("第5000章")&&!!document.querySelector(".promptSequence em")',
    ),
  );
  await screenshot(prompts, "docs/long-prompts.png");
  await clickTool(prompts, ".previewHead button");
  prompts.close();
  await pause();
  await focus();
  const timing = await run(
    `(()=>{const t=document.querySelector('article .ProseMirror p').firstChild;getSelection().collapse(t,t.length);const result=[];for(let i=0;i<6;i++){const start=performance.now();document.execCommand('insertText',false,'舟');result.push(performance.now()-start)}return result})()`,
  );
  console.log("6 synchronous insertText dispatches, ms", timing);
  const pending = file + ".pending";
  await until(
    () =>
      fs.existsSync(pending) &&
      fs.readFileSync(pending, "utf8").includes("舟舟舟舟舟舟"),
    "长篇自动保存没有写入增量",
  );
  const patchSize = fs.statSync(pending).size;
  assert(patchSize < fs.statSync(file).size / 100);
  console.log("autosave journal", patchSize, "bytes");
  await key("s", { ctrlKey: true });
  await pause();
  assert(!fs.existsSync(pending));
  assert(
    JSON.parse(fs.readFileSync(file, "utf8")).chapters[4999].text.includes(
      "舟舟舟舟舟舟",
    ),
  );
  // Keep edited tabs open while forcing the oldest chapter to release its DOM.
  await jump(1);
  await run(
    `{const el=document.querySelector('article .ProseMirror');el.focus();const t=el.querySelector('p').firstChild;getSelection().collapse(t,0);document.execCommand('insertText',false,'停泊');window.coldView=el;}true`,
  );
  await pause();
  for (let i = 2; i <= 9; i++) {
    await run(
      `{const target=document.querySelectorAll('nav .row .jump')[${i - 1}];target.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));}true`,
    );
    await until(
      async () => (await selected()) === "c" + (i - 1),
      "固定后台章节失败 " + i,
    );
  }
  assert(
    await run(
      `!window.coldView.editor && document.querySelectorAll('.chapterChip').length>=9`,
    ),
    "非活动标签仍持有编辑器视图",
  );
  await click('.chapterChip[data-id="c0"] .chapterPick');
  const firstLine = () =>
    run('document.querySelector("article .ProseMirror p").textContent');
  assert((await firstLine()).includes("停泊"));
  await click('[title="撤销"]');
  assert(!(await firstLine()).includes("停泊"), "休眠标签撤销失败");
  await click('[title="重做"]');
  assert((await firstLine()).includes("停泊"), "休眠标签重做失败");
  await run("delete window.coldView;true");
  await jump(5000);
  await click(".back");
  await pause();
  await open();
  assert(
    await run(
      'document.querySelector("article .ProseMirror").innerText.includes("舟舟舟舟舟舟")',
    ),
  );
  assert.equal(await selected(), "c4999");
  await jump(1);
  await jump(2501);
  await new Promise((resolve) => setTimeout(resolve, 1900));
  assert.equal(
    JSON.parse(fs.readFileSync(pending, "utf8").split("\n").slice(1).join("\n"))
      .index,
    2500,
    "长篇位置未保存",
  );
  // Skip Writer's normal beforeunload save in this isolated renderer. The
  // next shelf load must recover solely from the last durable delta.
  await run(
    `{const e=document.querySelector('article .ProseMirror');e.focus();const t=e.querySelector('p').firstChild;getSelection().collapse(t,0);document.execCommand('insertText',false,'夜航归来');window.addEventListener('beforeunload',e=>e.stopImmediatePropagation(),{capture:true,once:true});}true`,
  );
  await until(
    () =>
      fs.existsSync(pending) &&
      fs.readFileSync(pending, "utf8").includes("夜航归来"),
    "退出前增量未落盘",
  );
  assert(!fs.readFileSync(file, "utf8").includes("夜航归来"));
  const resumed = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await resumed;
  await until(() => !fs.existsSync(pending), "书架未自动恢复增量");
  const restored = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(restored.index, 2500);
  assert(restored.chapters[2500].text.includes("夜航归来"));
  await open();
  assert.equal(await selected(), "c2500");
  assert((await firstLine()).includes("夜航归来"));
  await click(".back");
  assert(!fs.existsSync(pending));
  console.log("Interrupted autosave and reopen passed");
  assert.equal(payloads.length, initial);
  assert.equal(chats.length, 0);
  console.log("LONG BOOK PASS");
};
