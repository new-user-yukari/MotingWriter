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
  openTool,
}) => {
  const exists = (selector) => run(`!!document.querySelector('${selector}')`);
  const list = (selector, key) =>
    run(
      `[...document.querySelectorAll('${selector}')].map(n=>n.dataset.${key})`,
    );
  const nav = (page) => click(`[data-nav="${page}"]`);
  const editTools = async () => {
    await click(".openEditorDesk");
    await click('[data-editor-page="自定义布局"]');
  };
  const closeEditor = () => click('[title="关闭编辑设置"]');
  const select = async (label, value) => {
    await run(
      `{const target=document.querySelector('[aria-label="${label}"]');target.value=${JSON.stringify(value)};target.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const save = async (name) => {
    await click(".layoutSave");
    await toolInput(win, '[aria-label="布局方案名称"]', name);
    await click(".layoutConfirm");
    assert.equal(
      await run('document.querySelector("[aria-label=切换布局方案]").value'),
      name,
    );
  };
  const reset = () => click(".layoutReset");
  const toggle = (id) => click(`[data-item="${id}"] input`);
  const reload = async () => {
    const ready = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await ready;
    await pause();
    await run("window.confirm=()=>true;true");
  };
  const fits = async () =>
    assert.deepEqual(
      await run(
        `[...document.querySelectorAll('body,.layoutPanel,.layoutBar,.layoutHead,.layoutRow,.edContent,.shelfMain')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)`,
      ),
      [],
    );
  await run("window.confirm=()=>true;true");
  await nav("settings");
  await select("默认页面", "recent");
  await click('[data-page="layout"]');
  assert(
    await run(`document.querySelector('[data-item="home"] input').disabled`),
  );
  await toggle("recent");
  await click('[aria-label="上移我的收藏"]');
  await click('[data-section="leisure"] .layoutBulk');
  assert.deepEqual(await list(".railScroll .railGroup", "group"), [
    "works",
    "management",
  ]);
  assert.deepEqual(await list('.railGroup[data-group="works"] button', "nav"), [
    "home",
    "favorites",
    "archive",
    "stats",
  ]);
  await click('[aria-label="上移管理分组"]');
  assert.deepEqual(await list(".railScroll .railGroup", "group"), [
    "management",
    "works",
  ]);
  await click('[aria-label="下移管理分组"]');
  await click('[data-section="management"] .layoutExpand');
  await toggle("models");
  await toggle("personas");
  await toggle("prompts");
  await click('[data-layout-tab="tools"]');
  // Simulate native drag events on the handle and the target, then check the rendered shortcut order.
  await run(
    `{window.dt=new DataTransfer();document.querySelector('[data-item="plot"] .layoutGrip').dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));true}`,
  );
  await pause();
  await run(
    `{const row=document.querySelector('[data-item="lore"]');for(const type of ['dragover','drop'])row.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt}));true}`,
  );
  await pause();
  assert.equal((await list(".layoutRow", "item"))[0], "plot");
  for (const id of ["alarm", "rate", "lock", "ideas", "memory"])
    await toggle(id);
  await click(".layoutExtras label:nth-child(2) input");
  await save("专注写作");
  await click('[data-layout-tab="shelf"]');
  await fits();
  await screenshot(win, "docs/layout-shelf.png");
  win.setSize(960, 620);
  await pause();
  await fits();
  await screenshot(win, "node_modules/.cache/loreweaver/layout-narrow.png");
  win.setSize(1320, 860);
  await pause();
  await reload();
  assert(await exists('[data-nav="home"][aria-current=page]'));
  assert(!(await exists('[data-nav="recent"]')));
  await click(".openBook");
  const tools = () => list(".plugins button", "tool");
  const visible = ["plot", "lore", "outline", "studio", "words"];
  assert.deepEqual(await tools(), visible);
  assert(!(await exists(".ideaList")));
  assert(await exists(".metrics"));
  await click(".statTitle button:last-child");
  assert(!(await exists(".metrics")));
  assert(await exists(".openCalendar"));
  await editTools();
  await fits();
  await save("精简工具箱");
  await screenshot(win, "docs/layout-tools.png");
  await reset();
  assert.equal((await tools()).length, 10);
  assert(await exists(".ideaList"));
  assert(await exists(".metrics"));
  await select("切换布局方案", "专注写作");
  assert.deepEqual(await tools(), visible);
  assert(await exists(".metrics"));
  await select("切换布局方案", "精简工具箱");
  assert(!(await exists(".metrics")));
  await closeEditor();
  const child = await openTool("lore");
  await editTools();
  await toggle("lore");
  assert(!(await exists('.plugins [data-tool="lore"]')));
  assert.equal(
    await toolRun(child, 'document.querySelector(".toolWindow").dataset.id'),
    "lore",
  );
  await click(".layoutBulk");
  assert.equal((await tools()).length, 10);
  await click(".layoutBulk");
  assert.equal((await tools()).length, 0);
  assert(
    await run(
      'document.querySelector(".toolbox").innerText.includes("自定义布局")',
    ),
  );
  await select("切换布局方案", "专注写作");
  await closeEditor();
  child.close();
  await pause();
  await screenshot(win, "docs/layout-writer.png");
  await click(".back");
  await until(() => exists(".shelfRail"), "未返回书架");
  await nav("settings");
  await click('[name="enableAuthor"]');
  await click('[data-page="layout"]');
  await reset();
  assert(!(await exists('[data-nav="room"]')));
  await click('[data-page="general"]');
  await click('[name="enableAuthor"]');
  assert(await exists('[data-nav="room"]'));
  await click('[data-page="layout"]');
  await select("切换布局方案", "专注写作");
  await click('[aria-label="删除当前布局方案"]');
  assert(!(await exists('[data-nav="room"]')));
  assert.equal(
    await run(
      `document.querySelector('[aria-label="切换布局方案"]').options.length`,
    ),
    2,
  );
  await reset();
  await reload();
  assert(await exists('[data-nav="recent"][aria-current=page]'));
  assert(await exists('[data-nav="settings"]'));
  console.log(
    "布局专项通过，涵盖两处设置、拖动和按钮排序、整组显隐、重载、快照切换与删除、独立窗口、休闲总开关、启动页和恢复默认。",
  );
};
