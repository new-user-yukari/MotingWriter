const { app, dialog, BrowserWindow } = require("electron");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async function ({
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
}) {
  const before = chats.length,
    id = "book-" + randomUUID(),
    title = "雾港纪事 · 灯塔";
  const text = "傍晚，港口的灯一盏一盏亮了起来。";
  const book = {
    id,
    title,
    volumes: [{ id: "v", title: "第一卷" }],
    index: 0,
    chapters: [
      {
        id: "c",
        title: "第一章 灯塔",
        volume: "v",
        body: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        },
        text,
      },
    ],
    memories: {
      "chapter:c": {
        confirmed: { stamp: "过期", fields: { 剧情摘要: "旧摘要" } },
      },
    },
  };
  assert(
    await run(
      `window.desk.save('${id}',${JSON.stringify(JSON.stringify(book))})`,
    ),
  );
  // Keep the prefix collision covered in the isolated suite too.
  if (process.argv.includes("--safety")) {
    const other = {
      ...book,
      id: "book-" + randomUUID(),
      title: title + "来信",
    };
    assert(
      await run(
        `window.desk.save('${other.id}',${JSON.stringify(JSON.stringify(other))})`,
      ),
    );
  }
  const reload = async () => {
    const load = new Promise((resolve) => wc.once("did-finish-load", resolve));
    wc.reload();
    await load;
    await pause();
    await run("window.confirm=()=>true;true");
  };
  const open = async () => {
    await click('[data-nav="backups"]');
    await until(
      () => run(`!!document.querySelector('.saveBackup')`),
      "设置未打开",
    );
  };
  const pane = (value) => click(`[data-page="${value}"]`);
  const choose = async (label, value) => {
    await run(
      `{const s=document.querySelector('[aria-label="${label}"]');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const edit = async () => {
    await run(
      `[...document.querySelectorAll('.volume')].find(v=>v.querySelector('.info strong')?.textContent==='${title}').querySelector('.editBook').click();true`,
    );
    await pause();
    await click('input[name="archived"]');
    await click(".actions .primary");
  };
  const state = () => run(`window.desk.settings({action:'info'})`);
  const close = () => click('[title="关闭设置"]');
  const dir = path.join(app.getPath("appData"), "external");
  fs.mkdirSync(dir, { recursive: true });
  await reload();
  win.setSize(1280, 840);
  win.focus();
  await pause();
  await edit();
  assert(
    !(await run(
      `[...document.querySelectorAll('.volumes .info strong')].some(el=>el.textContent==='${title}')`,
    )),
  );
  if (process.argv.includes("--safety"))
    assert(
      await run(
        `[...document.querySelectorAll('.volumes .info strong')].some(el=>el.textContent==='${title}来信')`,
      ),
    );
  await click(".toggleArchive");
  assert(
    await run(
      `[...document.querySelectorAll('.volumes .info strong')].some(el=>el.textContent==='${title}')`,
    ),
  );
  await edit();
  await open();
  assert.equal((await state()).policy.enabled, false);
  const old = dialog.showOpenDialog;
  try {
    dialog.showOpenDialog = async () => ({ filePaths: [dir] });
    await click(".pickBackup");
  } finally {
    dialog.showOpenDialog = old;
  }
  await click('input[name="enabled"]');
  await choose("备份频率", "close");
  await click(".saveBackup");
  await choose("备份作品", id);
  await click(".backupNow");
  const log = (await state()).log;
  assert(log[0]?.file, log[0]?.error);
  assert(fs.existsSync(log[0].file));
  await screenshot(win, "docs/external-backup.png");
  await click('[data-nav="settings"]');
  await pane("health");
  await click(".runCheck");
  await until(
    () => run(`!!document.querySelector('.healthSummary')`),
    "未完成健康检查",
  );
  assert(
    await run(
      `document.querySelector('.safetyBody').textContent.includes('过期摘要')`,
    ),
  );
  await screenshot(win, "docs/library-health.png");
  await pane("space");
  assert(
    await run(
      `document.querySelector('.safetyBody').textContent.includes('${title}')`,
    ),
  );
  await screenshot(win, "docs/library-space.png");
  await pane("about");
  assert(
    await run(
      `document.querySelector('.safetyLogo').textContent.trim().endsWith('v${require("./package.json").version}')`,
    ),
  );
  win.setSize(960, 680);
  await pause();
  await open();
  assert(
    await run(
      `document.querySelector('.safetyBody').scrollWidth<=document.querySelector('.safetyBody').clientWidth`,
    ),
  );
  await close();
  await run(
    `[...document.querySelectorAll('.openBook')].find(v=>v.querySelector('.info strong')?.textContent==='${title}').click();true`,
  );
  await pause();
  assert.equal((await run("window.desk.lastSession()")).interrupted?.id, id);
  await run(
    `document.querySelector('article .ProseMirror').focus();document.execCommand('insertText',false,'新章节。');true`,
  );
  await pause();
  await click(".back");
  const automatic = (await state()).log[0];
  assert(!automatic.manual && automatic.file);
  assert(!fs.existsSync(path.join(current, "writing-session.json")));
  fs.writeFileSync(
    path.join(current, "writing-session.json"),
    JSON.stringify({ id, at: Date.now() }),
  );
  await reload();
  assert(await run(`!!document.querySelector('.reviewSession')`));
  await screenshot(win, "docs/recovery-prompt.png");
  await click(".reviewSession");
  await until(
    () => win.getChildWindows().some((c) => c.isVisible()),
    "未打开历史版本",
  );
  const history = win.getChildWindows()[0];
  assert.equal(
    await toolRun(history, `document.querySelector('.toolWindow')?.dataset.id`),
    "history",
  );
  history.close();
  await pause();
  await click(".back");
  assert(!fs.existsSync(path.join(current, "writing-session.json")));
  await click('[data-nav="settings"]');
  await pane("code");
  await toolInput(win, '[name="recoveryPassword"]', "test-migration-096");
  await click(".generateRecovery");
  await until(
    () => run(`!!document.querySelector('.recoveryOutput')`),
    "未生成恢复码",
  );
  const code = await run(
    `document.querySelector('.recoveryOutput').textContent`,
  );
  assert.equal(code.length, 39);
  await close();
  await click(".accountToggle");
  await run(
    `setTimeout(()=>document.querySelector('[data-account="logout"]').click(),30);true`,
  );
  await until(() => win.isDestroyed(), "未退出账号");
  await pause();
  const login = BrowserWindow.getAllWindows()[0];
  await clickTool(login, ".forgot");
  await screenshot(login, "docs/password-reset.png");
  await toolInput(login, '[name="username"]', "林初");
  await toolInput(login, '[name="recovery"]', code);
  await toolInput(login, '[name="password"]', "new-offline-099");
  await toolInput(login, '[name="confirm"]', "new-offline-099");
  await clickTool(login, ".acctPrimary");
  await until(
    () => toolRun(login, `!!document.querySelector('[role="status"]')`),
    "重置密码未成功",
  );
  await toolInput(login, '[name="password"]', "new-offline-099");
  await toolRun(
    login,
    `setTimeout(()=>document.querySelector('.acctPrimary').click(),30);true`,
  );
  await until(() => login.isDestroyed(), "重置后登录失败");
  await pause();
  const again = BrowserWindow.getAllWindows()[0];
  assert(
    await toolRun(again, `window.desk.load().books.some(b=>b.id==='${id}')`),
  );
  assert.equal(chats.length, before);
  console.log("SAFETY PASS");
};
