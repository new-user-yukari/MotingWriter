const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
module.exports = async function ({
  fanCalls,
  fanURL,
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
  chats,
  current,
}) {
  const start = chats.length,
    solo = process.argv.includes("--shelf");
  const shot = async (name) => {
    if (solo) await screenshot(win, `docs/${name}.png`);
  };
  const reload = async () => {
    const ready = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await ready;
    await pause();
    await run("window.confirm=()=>true;true");
  };
  const nav = (k) => click(`[data-nav="${k}"]`);
  const choose = async (label, value) => {
    await run(
      `{const s=document.querySelector('[aria-label="${label}"]');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const text = (q) => run(`document.querySelector('${q}').innerText`);
  const b0 = await run("window.desk.load().books[0]");
  const fixture = [
    [
      "风起长安",
      "古城夜深，一封迟来二十年的家书被递进了大理寺。",
      "历史",
      "悬疑",
    ],
    ["远星来信", "一次意外的深空通讯，带来了来自未来的消息。", "科幻", "长篇"],
    [
      "雾港纪事",
      "每逢浓雾漫过码头，那艘早已停航的渡船就会回来。",
      "奇幻",
      "悬疑",
    ],
    ["松间旧事", "山中有座旧书院，藏着不为人知的往事。", "随笔", "短篇"],
    ["北地行舟", "穿过冬天的原野，寻找一条消失的河。", "旅行", "随笔"],
  ];
  const ids = [];
  const now = new Date();
  for (const [i, [title, summary, ...tags]] of fixture.entries()) {
    const id = solo && i === 4 ? b0.id : "book-" + randomUUID();
    ids.push(id);
    const days = {};
    for (let n = 1; n <= now.getDate(); n++) {
      if (n % 5 === 1 && n !== now.getDate()) continue;
      const added = ((n * 91 + i * 113) % 770) + 10,
        removed = n % 6 === 2 ? 610 : 80 + 15 * i;
      days[`${now.getFullYear()}-${now.getMonth() + 1}-${n}`] = {
        body: { added, removed, ms: 600000, ai: 0 },
      };
    }
    const line = "这是第" + i + "份书稿的第一段。";
    const b = {
      id,
      title,
      summary,
      tags,
      writing: { days },
      lastWrittenAt: Date.now() - i * 90000,
      archived: i === 4,
      volumes: [{ id: "v", title: "卷一" }],
      index: 0,
      collections: {
        world: [
          {
            id: "e",
            title: "雾中渡口" + i,
            content: "钟声响起之前要找到摆渡人。",
          },
        ],
        people: [],
        ideas: [],
      },
      chapters: Array.from({ length: i * 3 + 3 }, (_, n) => {
        const t = line.repeat(64 + n);
        return {
          id: "c" + n,
          volume: "v",
          title: `第${n + 1}章`,
          text: t,
          body: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: t }] },
            ],
          },
        };
      }),
    };
    assert(
      await run(
        `window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`,
      ),
    );
  }
  win.setSize(1320, 850);
  await reload();
  const bookSelector = `[...document.querySelectorAll('.volume')].find(el=>el.innerText.includes('风起长安'))`;
  await run(`${bookSelector}.querySelector('.shelfStar').click();true`);
  await pause();
  await shot("shelf-sidebar");
  await nav("favorites");
  assert((await text(".volumes")).includes("风起长安"));
  await click(".railToggle");
  await reload();
  assert(
    await run('document.querySelector(".shelf").dataset.collapsed==="true"'),
  );
  await shot("shelf-collapsed");
  await click(".railToggle");
  await nav("recent");
  assert((await text(".volumes")).includes("远星来信"));
  await nav("archive");
  assert((await text(".volumes")).includes("北地行舟"));
  await nav("manage");
  await click('input[aria-label="选择风起长安"]');
  await click('input[aria-label="选择远星来信"]');
  await shot("shelf-manage");
  await click(".batchArchive");
  await nav("archive");
  assert((await text(".volumes")).includes("风起长安"));
  await nav("manage");
  await click('input[aria-label="选择风起长安"]');
  await click('input[aria-label="选择远星来信"]');
  await click(".batchUnarchive");
  await nav("stats");
  await shot("shelf-stats");
  assert(await run(`document.querySelectorAll('.hubChart button').length>=28`));
  await click(".hubSwitch button:last-child");
  await click('[title="上个月"]');
  await click('[title="下个月"]');
  await nav("resources");
  await toolInput(win, '[placeholder="搜索素材或书名"]', "雾中渡口2");
  assert.match(await text(".materialRead"), /摆渡人/);
  await shot("shelf-materials");
  await nav("models");
  await click(".configureModels");
  assert(await run(`!!document.querySelector('.modelForm')`));
  if (solo) {
    await toolInput(
      win,
      '.modelForm [name="url"]',
      "http://127.0.0.1:11434/v1",
    );
    await toolInput(win, '.modelForm [name="model"]', "shelf-local-test");
    await click(".modelForm .modelSave .primary");
    assert.equal(await run("window.desk.config().model"), "shelf-local-test");
    await shot("shelf-models");
  } else await click('[aria-label="关闭模型设置"]');
  for (const op of ["prompts", "personas"]) {
    await nav(op);
    const p = op === "prompts",
      name = p ? "书架层读稿" : "夜航员";
    const child = await openTool(op, ".sharedEdit");
    await clickTool(child, p ? ".addPreset" : ".addPersona");
    await toolInput(child, p ? "#presetName" : "#personaName", name);
    if (!p)
      await toolInput(child, "#personaVoice", "语气简明，仔细核对人物信息。");
    await clickTool(child, p ? ".savePreset" : ".savePersona");
    await until(
      () =>
        run(
          `window.desk.${op}('shelf').${p ? "presets" : "personas"}.some(x=>x.name==='${name}')`,
        ),
      "共享库未写入",
    );
    await toolRun(
      child,
      `setTimeout(()=>document.querySelector('footer .close').click(),20);true`,
    );
    await until(() => child.isDestroyed(), "管理窗口未关闭");
    await choose("应用范围", ids[0]);
    await run(
      `[...document.querySelectorAll('.hubShared')].find(e=>e.textContent.includes('${name}')).querySelector('button').click();true`,
    );
    await pause();
    const check = (id) =>
      run(
        `(()=>{const lib=window.desk.${op}('${id}');return lib.${p ? "presets" : "personas"}.find(x=>x.id===lib.activeId)?.name})()`,
      );
    assert.equal(await check(ids[0]), name);
    assert.notEqual(await check(ids[1]), name);
    if (!p) await shot("shelf-personas");
  }
  await nav("home");
  await click(".shelfViewButton");
  await click('[aria-label="紧凑列表"]');
  await nav("settings");
  await choose("默认页面", "favorites");
  await shot("shelf-settings");
  await reload();
  assert.equal(await text(".hubTitle h1"), "我的收藏");
  assert(await run(`document.querySelector('.volumes').dataset.list==='true'`));
  await nav("settings");
  await choose("默认页面", "home");
  await nav("home");
  await click(".shelfViewButton");
  await click('[aria-label="封面卡片"]');
  await nav("backups");
  await click('[name="enabled"]');
  await run("window.confirm=()=>false;true");
  await nav("home");
  assert.equal(await text(".hubTitle h1"), "备份管理");
  await run("window.confirm=()=>true;true");
  await nav("home");
  win.setSize(960, 640);
  await pause();
  for (const page of [
    "manage",
    "stats",
    "resources",
    "imports",
    "backups",
    "settings",
    "models",
    "prompts",
    "personas",
    "home",
  ]) {
    await nav(page);
    assert(
      await run(
        `(()=>{const el=document.querySelector('.shelfMain');return el.scrollWidth<=el.clientWidth&&document.body.scrollWidth<=innerWidth})()`,
      ),
      page + " 横向溢出",
    );
  }
  await shot("shelf-narrow");
  win.setSize(1320, 840);
  await run(`${bookSelector}.querySelector('.openBook').click();true`);
  await pause();
  assert.equal(await run(`document.querySelector('.book').value`), "风起长安");
  if (solo) {
    await click('[title="模型设置"]');
    assert.equal(
      await run('document.querySelector("#currentModel").value'),
      "shelf-local-test",
    );
    await click('[aria-label="关闭模型设置"]');
  }
  await require("./smokeAuthor.cjs")({
    win,
    wc,
    run,
    click,
    pause,
    shot,
    toolInput,
    nav,
    reload,
    choose,
    solo,
    current,
  });
  await require("./smokeRoom.cjs")({
    win,
    run,
    click,
    pause,
    shot,
    nav,
    reload,
    choose,
    solo,
  });
  await require("./smokeTown.cjs")({
    win,
    run,
    nav,
    click,
    pause,
    shot,
    toolInput,
    reload,
  });
  await require("./smokePress.cjs")({
    win,
    run,
    nav,
    click,
    pause,
    shot,
    toolInput,
    reload,
    choose,
  });
  await require("./smokeSerial.cjs")({
    until,
    fanCalls,
    fanURL,
    win,
    nav,
    run,
    click,
    pause,
    shot,
    choose,
    reload,
    toolInput,
  });
  assert.equal(chats.length, start);
  console.log("SHELF PASS");
};
