const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, dialog } = require("electron");
const { gunzipSync, gzipSync } = require("node:zlib");
module.exports = async ({
  win,
  wc,
  run,
  click,
  pause,
  until,
  screenshot,
  toolInput,
  current,
}) => {
  const dest = path.join(app.getPath("appData"), "雾港纪事.mtbak");
  let input = dest,
    confirm = 1;
  dialog.showOpenDialog = async (_, o) => {
    assert.deepEqual(o.filters[0].extensions, ["mtbak", "lwbak"]);
    return { filePaths: [input] };
  };
  dialog.showSaveDialog = async (_, o) => {
    assert.deepEqual(o.filters[0].extensions, ["mtbak"]);
    assert.match(o.defaultPath, /\.mtbak$/);
    return { filePath: dest };
  };
  dialog.showMessageBox = async () => ({ response: confirm });
  const load = async () => {
    await run(
      "window.alert=value=>window.lastAlert=value;window.confirm=()=>true;true",
    );
  };
  const reload = async (fn) => {
    let ready = false;
    wc.once("did-finish-load", () => (ready = true));
    await fn();
    await until(
      () => ready,
      "书架未重新载入 " +
        (await run(
          'document.querySelector(".healthAlert")?.textContent||window.lastAlert',
        )),
    );
    await pause();
    await load();
  };
  const open = () => click('[data-nav="backups"]');
  const check = async (k) => click(`[data-part="${k}"] input`);
  const selected = () =>
    run(
      `[...document.querySelectorAll('.backupChoices input:checked')].map(el=>el.closest('[data-part]').dataset.part)`,
    );
  const pick = async (keys) => {
    await run(
      `{const keys=${JSON.stringify(keys)};for(const el of document.querySelectorAll('.backupChoices input'))if(el.checked!==keys.includes(el.closest('[data-part]').dataset.part))el.click();true}`,
    );
    await pause();
    assert.deepEqual((await selected()).sort(), keys.slice().sort());
  };
  const preview = async () => {
    await open();
    await click(".restoreArchive");
    assert(
      await run('!!document.querySelector(".backupDialog[open]")'),
      await run('document.querySelector(".healthAlert")?.innerText'),
    );
  };
  const restore = async (keys) => {
    await pick(keys);
    await reload(() => click(".confirmBackup"));
  };
  const book = await run("window.desk.load().books[0]");
  const save = (title) =>
    run(
      `window.desk.save('${book.id}',JSON.stringify({...window.desk.load().books[0],title:'${title}'}))`,
    );
  const title = () => run("window.desk.load().books[0].title");
  await load();
  await save("雾港纪事");
  await run(
    `window.desk.configure('https://example.org/v1','portable-model','')`,
  );
  await click('[data-nav="settings"]');
  await click('[data-page="appearance"]');
  await click('[data-palette="深色"]');
  await run(
    `{const dt=new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],'wall.png',{type:'image/png'}));const el=document.querySelector('[aria-label="导入背景图片"]');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await pause();
  await toolInput(win, '[aria-label="方案名称"]', "夜航");
  await click(".saveLook");
  await click('[data-page="layout"]');
  await click('[data-item="archive"] input');
  await click(".layoutSave");
  await toolInput(win, '[aria-label="布局方案名称"]', "精简");
  await click(".layoutConfirm");
  await run(
    `localStorage.setItem('loreweaver.editor.v1',JSON.stringify({highlight:true}));localStorage.setItem('loreweaver.shelf.v1',JSON.stringify({favorites:['${book.id}'],summary:false}));localStorage.setItem('loreweaver.checks.v1',JSON.stringify([{enabled:true,pack:{format:'LoreWeaverCheck',version:1,name:'专名',id:'test',terms:[['林楚','林初']],pairs:[],maxParagraph:0}}]));true`,
  );
  await open();
  await click(".createArchive");
  assert.deepEqual(await selected(), [
    "books",
    "progress",
    "shelf",
    "editor",
    "appearance",
    "layout",
    "checks",
  ]);
  await screenshot(win, "docs/backup-options.png");
  await check("models");
  await check("usage");
  await click(".confirmBackup");
  assert(
    fs.existsSync(dest),
    await run('document.querySelector(".healthAlert")?.innerText'),
  );
  const raw = JSON.parse(gunzipSync(fs.readFileSync(dest)).toString());
  assert.equal(raw.version, 3);
  const meta = JSON.parse(Buffer.from(raw.items[0].body, "base64").toString());
  assert.equal(meta.personal.appearance.saved.length, 1);
  assert(meta.personal.appearance.current.image.length > 20);
  assert(!JSON.stringify(meta).includes("secret"));
  assert.equal(meta.models.profiles[0].model, "portable-model");
  await save("恢复前的新版");
  await run(`window.desk.configure('https://example.org/v1','other-model','')`);
  await click('[data-nav="settings"]');
  await click('[data-page="appearance"]');
  await click(".lookReset");
  await click('[title="删除方案「夜航」"]');
  await click('[data-page="layout"]');
  await click(".layoutReset");
  await run(
    `localStorage.setItem('loreweaver.editor.v1',JSON.stringify({highlight:false}));localStorage.setItem('loreweaver.checks.v1','[]');localStorage.setItem('loreweaver.shelf.v1',JSON.stringify({summary:true}));true`,
  );
  await preview();
  await screenshot(win, "docs/backup-preview.png");
  assert.match(
    await run('document.querySelector(".archiveInfo").innerText'),
    /1 部作品/,
  );
  win.setSize(960, 620);
  await pause();
  assert(
    await run(
      `[...document.querySelectorAll('.backupDialog,.backupChoices,.backupBody')].every(el=>el.scrollWidth<=el.clientWidth+1)`,
    ),
  );
  await screenshot(win, "node_modules/.cache/loreweaver/backup-narrow.png");
  win.setSize(1320, 860);
  await pause();
  confirm = 0;
  await click(".confirmBackup");
  assert.equal(await title(), "恢复前的新版");
  confirm = 1;
  await restore(["shelf", "editor", "appearance", "layout", "checks"]);
  assert.equal(await title(), "恢复前的新版");
  assert.equal(await run("window.desk.config().model"), "other-model");
  assert(
    await run(
      `document.documentElement.hasAttribute('data-wallpaper')&&JSON.parse(localStorage.getItem('loreweaver.editor.v1')).highlight&&!document.querySelector('[data-nav="archive"]')&&JSON.parse(localStorage.getItem('loreweaver.shelf.v1')).favorites[0]==='${book.id}'&&JSON.parse(localStorage.getItem('loreweaver.checks.v1'))[0].pack.id==='test'`,
    ),
  );
  const folder = path.join(current, "restore-points");
  const before = fs.readdirSync(folder).find((n) => n.endsWith(".mtbak"));
  assert(before);
  input = path.join(folder, before);
  await preview();
  assert.equal(
    await run('document.querySelectorAll(".backupChoices input").length'),
    5,
  );
  await restore(["appearance", "layout"]);
  assert(
    !(await run('document.documentElement.hasAttribute("data-wallpaper")')),
  );
  assert(await run(`!!document.querySelector('[data-nav="archive"]')`));
  input = dest;
  await preview();
  await restore(["progress", "models", "usage"]);
  assert.equal(await title(), "恢复前的新版");
  assert.equal(await run("window.desk.config().model"), "portable-model");
  for (const v of [1, 2]) {
    input = path.join(app.getPath("appData"), `old-${v}.lwbak`);
    fs.writeFileSync(
      input,
      gzipSync(
        JSON.stringify({
          format: raw.format,
          version: v,
          items: raw.items.filter(
            (i) =>
              i.name !== "backup.json" && (v === 2 || i.name !== "author.json"),
          ),
        }),
      ),
    );
    await preview();
    assert.match(
      await run('document.querySelector(".archiveInfo").innerText'),
      /未记录/,
    );
    assert.deepEqual(
      await selected(),
      v === 1 ? ["books"] : ["books", "progress"],
    );
    await restore(v === 1 ? ["books"] : ["progress"]);
    assert.equal(await title(), "雾港纪事");
  }
  console.log(
    "整库迁移专项通过，含九类项目、取消、按组恢复、外观背景、模型、自动恢复点往返和旧版 v1/v2。",
  );
};
