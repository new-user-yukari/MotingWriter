const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { dialog } = require("electron");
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
  current,
}) => {
  const appearance = async () => {
    await click('[data-nav="settings"]');
    await click('[data-page="appearance"]');
  };
  const reload = async () => {
    const ready = new Promise((resolve) => wc.once("did-finish-load", resolve));
    wc.reload();
    await ready;
    await pause();
    await run("window.confirm=()=>true;true");
  };
  const property = (name) =>
    `getComputedStyle(document.documentElement).getPropertyValue('--lw-${name}').trim()`;
  const setField = async (label, value) => {
    await run(
      `{const el=document.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('change',{bubbles:true}));el.dispatchEvent(new Event('input',{bubbles:true}));true}`,
    );
    await pause();
  };
  const upload = async (label, content, filename, type) => {
    await run(
      `{const dt=new DataTransfer();dt.items.add(new File([${content}], '${filename}', {type:'${type}'}));const el=document.querySelector('[aria-label="${label}"]');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const fits = () =>
    run(
      `[...document.querySelectorAll('.lookBlock,.lookPanel,.shelfMain,.edContent,body')].every(e=>e.scrollWidth<=e.clientWidth+1)`,
    );
  const manuscript = await run("window.desk.load().books[0]");
  const title = "雾港纪事";
  const chapters = [
    "旧港来信",
    "灯塔以北",
    "风暴前夜",
    "码头的钟声",
    "重返雾港",
  ].map((t, i) => {
    const lines = [
      "岸边的灯次第亮起，第一艘渡船正从雾里驶来。",
      "林初把那封信从大衣里取出来。信封上的邮戳已被雨水晕开，仍能辨出两个字，旧港。",
      "“等到第三声钟响，再解开缆绳。”",
      "船夫没有回头。远处的雾中，一道极细的光贴着水面掠过。林初低头看表，表针停在昨夜十一点。",
      "第二声钟响了。",
      "岸上的灯开始缓缓后退。",
    ];
    return {
      id: "c" + i,
      title: `第${"一二三四五"[i]}章　${t}`,
      body: {
        type: "doc",
        content: lines.map((text) => ({
          type: "paragraph",
          content: [{ type: "text", text }],
        })),
      },
      text: lines.join("\n"),
    };
  });
  for (let i = chapters.length; i < 190; i++)
    chapters.push({
      ...chapters[0],
      id: "c" + i,
      title: "第" + (i + 1) + "章",
    });
  fs.writeFileSync(
    path.join(current, "manuscript", manuscript.id + ".json"),
    JSON.stringify({ ...manuscript, title, chapters, index: 0 }),
  );
  await reload();
  await appearance();
  for (const [name, c] of [
    ["浅色", "#fffefa"],
    ["护眼", "#e2efdd"],
    ["羊皮纸", "#f5e7ca"],
    ["深色", "#20252e"],
  ]) {
    await click(`[data-palette="${name}"]`);
    assert.equal(await run(property("paper")), c);
  }
  assert(await fits());
  await screenshot(win, "docs/appearance-settings.png");
  await setField("界面字号", 17);
  win.setSize(960, 620);
  await pause();
  assert(await fits());
  await screenshot(win, "node_modules/.cache/loreweaver/theme-narrow.png");
  win.setSize(1320, 860);
  await pause();
  await setField("界面字号", 15);
  await setField("强调色", "#deb983");
  await setField("选区颜色", "#52476f");
  await upload(
    "导入背景图片",
    `Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),c=>c.charCodeAt(0))`,
    "sample.png",
    "image/png",
  );
  assert(
    await run('!!document.querySelector("[data-wallpaper]")'),
    await run('document.querySelector(".lookNotice")?.textContent'),
  );
  await setField("背景不透明度", 21);
  await setField("背景模糊", 5);
  await setField("背景位置", 8);
  await toolInput(win, '[aria-label="方案名称"]', "夜航");
  await click(".saveLook");
  assert(await run('!!document.querySelector("[data-look]")'));
  const prev = dialog.showSaveDialog;
  const dest = path.join(
    path.dirname(require("electron").app.getPath("userData")),
    "test-appearance.json",
  );
  dialog.showSaveDialog = async () => ({ filePath: dest, canceled: false });
  try {
    await click(".exportLook");
    await until(
      () => fs.existsSync(dest),
      "未导出方案 " +
        (await run('document.querySelector(".lookNotice")?.textContent')),
    );
  } finally {
    dialog.showSaveDialog = prev;
  }
  const file = JSON.parse(fs.readFileSync(dest, "utf8"));
  assert.equal(file.theme.accent, "#deb983");
  assert.equal(file.theme.selection, "#52476f");
  assert.equal(file.theme.size, 15);
  assert.equal(file.theme.anchor, 8);
  assert.equal(file.theme.opacity, 21);
  assert.equal(file.theme.blur, 5);
  assert.match(file.theme.image, /^data:image\/webp/);
  await click(".lookReset");
  assert.equal(await run(property("paper")), "#fffefa");
  await click('[data-look="夜航"]');
  assert.equal(await run(property("paper")), "#20252e");
  await click('[title="删除方案「夜航」"]');
  await click(".lookReset");
  await upload(
    "导入外观方案",
    JSON.stringify(JSON.stringify(file)),
    "夜航.json",
    "application/json",
  );
  assert(await run('!!document.querySelector("[data-look]")'));
  assert.equal(await run(property("paper")), "#20252e");
  await upload("导入外观方案", `'{}'`, "bad.json", "application/json");
  assert(await run('!!document.querySelector(".lookNotice[data-error=true]")'));
  await reload();
  assert.equal(await run(property("paper")), "#20252e");
  await click(".openBook");
  assert.equal(
    await run(
      `getComputedStyle(document.querySelector('.primaryPane'),'::before').opacity`,
    ),
    "0.21",
  );
  const textPrefs = `[getComputedStyle(document.querySelector('.ProseMirror')).fontSize,getComputedStyle(document.querySelector('.ProseMirror')).fontFamily,document.querySelector('.ProseMirror').innerText]`;
  const before = await run(textPrefs);
  const assistant = await openTool("chat", ".tabs button:nth-child(2)");
  assert.equal(await toolRun(assistant, property("primary")), "#deb983");
  await click(".openEditorDesk");
  await click('[data-editor-page="外观主题"]');
  assert(await fits());
  await click('[data-palette="羊皮纸"]');
  await until(
    async () => (await toolRun(assistant, property("paper"))) === "#f5e7ca",
    "助手未跟随切换",
  );
  await setField("界面字号", 17);
  assert(
    await run(
      `document.querySelectorAll('.longDirectory .row').length>0 && [...document.querySelectorAll('.longDirectory .row .jump')].every(button=>button.offsetHeight<=40 && button.scrollHeight<=button.clientHeight)`,
    ),
  );
  await setField("界面字号", 14);
  await click(".removeWallpaper");
  await click('[title="关闭编辑设置"]');
  assert.deepEqual(await run(textPrefs), before);
  await screenshot(win, "docs/appearance-paper.png");
  await click(".openEditorDesk");
  await click('[data-editor-page="外观主题"]');
  await click('[data-palette="深色"]');
  await click('[title="关闭编辑设置"]');
  await screenshot(assistant, "docs/appearance-assistant.png");
  assistant.close();
  await pause();
  await screenshot(win, "docs/appearance-dark.png");
  assert.deepEqual(await run(textPrefs), before);
  console.log(
    "外观专项通过：配色、窄屏、背景、保存、导出、导入、重载、编辑器与独立窗口同步",
  );
};
