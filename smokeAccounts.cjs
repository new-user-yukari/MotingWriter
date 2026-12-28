const { app, BrowserWindow, dialog } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
module.exports = async function (login, base, full) {
  const pause = (n = 110) => new Promise((r) => setTimeout(r, n));
  async function until(check, message) {
    for (let i = 0; i < 120; i++) {
      if (await check()) return;
      await pause(65);
    }
    throw Error(message);
  }
  const run = (win, js) => win.webContents.executeJavaScript(js);
  const click = async (win, q) => {
    await run(win, `document.querySelector('${q}').click();true`);
    await pause();
  };
  const fill = async (win, name, value) => {
    await run(
      win,
      `{const t=document.querySelector('input[name="${name}"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(t,${JSON.stringify(value)});t.dispatchEvent(new Event('input',{bubbles:true}));true}`,
    );
    await pause(45);
  };
  const capture = async (win, name) => {
    win.show();
    win.focus();
    await pause(220);
    const shot = await win.webContents.capturePage();
    assert(!shot.isEmpty());
    fs.writeFileSync("docs/" + name + ".png", shot.toPNG());
  };
  const registry = () =>
    JSON.parse(fs.readFileSync(path.join(base, "accounts.json"), "utf8"));
  const credentials = "test-migration-096";
  async function transfer(source, q) {
    await run(
      source,
      `setTimeout(()=>document.querySelector('${q}').click(),30);true`,
    );
    await until(() => source.isDestroyed(), "账号窗口没有切换 " + q);
    const other = BrowserWindow.getAllWindows().find(
      (w) => !w.getParentWindow(),
    );
    assert(other);
    await until(() => other.isVisible(), "窗口不可见");
    await pause();
    return other;
  }
  const account = async (win, op) => {
    await click(win, ".accountToggle");
    return transfer(win, `[data-account="${op}"]`);
  };
  const ready = async (win) => {
    await until(() => win.isVisible(), "未显示登录页");
    await pause();
  };
  // The focused, disposable migration form is filled by the harness, not by keystrokes.
  login.webContents.on("before-input-event", (e) => e.preventDefault());
  await ready(login);
  assert(
    await run(
      login,
      `document.title.includes('墨汀')&&document.querySelector('.authBrand img').naturalWidth>0&&document.querySelector('.authBrand').innerText.includes('MoTing Writer')`,
    ),
  );
  assert(
    await run(
      login,
      `!window.desk && !!window.login && !!document.querySelector('.migration')`,
    ),
  );
  if (full) {
    await capture(login, "account-migration");
    assert(
      await run(
        login,
        `document.querySelector('.acctPrimary').disabled && !document.querySelector('[name=automatic]').checked`,
      ),
    );
  }
  await fill(login, "username", "林初");
  await fill(login, "password", credentials);
  await fill(login, "confirm", credentials);
  await click(login, "[name=migrate]");
  await click(login, "[name=remember]");
  let shelf = await transfer(login, ".acctPrimary");
  if (full) await capture(shelf, "moting-shelf");
  const root = path.join(base, "users", registry().accounts[0].id);
  assert.equal(await run(shelf, "window.desk.account().name"), "林初");
  assert.equal(
    await run(shelf, "window.desk.load().books[0].title"),
    "测试迁移",
  );
  assert.equal(await run(shelf, "window.desk.load().model"), "current");
  assert(fs.existsSync(path.join(root, "manuscript", "book.json")));
  if (full) {
    await run(
      shelf,
      `localStorage.setItem('loreweaver.editor.v1','account-A');localStorage.setItem('chapterTabs:book','from-A');true`,
    );
    await click(shelf, ".accountToggle");
    await capture(shelf, "account-menu");
    await click(shelf, '[data-account="preferences"]');
    await click(shelf, "[name=automatic]");
    await fill(shelf, "current", credentials);
    await click(shelf, ".accountDialog button[type=submit]");
    await until(() => !!registry().automatic, "无法启用自动登录");
    await pause();
    let sign = await account(shelf, "switch");
    assert(!registry().automatic);
    assert.equal(
      await run(sign, 'document.querySelector("[name=username]").value'),
      "",
    );
    await capture(sign, "account-login");
    await click(sign, ".authToggle");
    await fill(sign, "username", "渡舟");
    await fill(sign, "password", credentials);
    await fill(sign, "confirm", credentials);
    const second = await transfer(sign, ".acctPrimary");
    assert(await run(second, "!!document.querySelector('.mtWelcome[open]')"));
    await click(second, ".mtSkip");
    assert(await run(second, "!!document.querySelector('.emptyHub')"));
    await click(second, '[data-nav="room"]');
    assert(await run(second, '!!document.querySelector(".studyFrame")'));
    await click(second, ".studyLamp");
    await click(second, '[data-nav="fishing"]');
    assert(
      await run(
        second,
        "document.querySelector('.castBtn').disabled && !!document.querySelector('.fishingEmptyInk')",
      ),
    );
    await run(second, "window.desk.author({kind:'sign'});true");
    assert(
      await run(
        second,
        "!!window.desk.author({kind:'fish',op:'cast',revision:0}).data.fishing.active",
      ),
    );
    await click(second, '[data-nav="prompts"]');
    assert(
      await run(
        second,
        "!!document.querySelector('.sharedEdit') && !!document.querySelector('.hubShared')",
      ),
    );
    await click(second, '[data-nav="settings"]');
    await click(second, ".railToggle");
    await click(second, '[data-nav="home"]');
    assert(
      await run(
        second,
        `!window.login && window.desk.load().books.length===0 && !window.desk.load().model && !localStorage.getItem('chapterTabs:book') && !localStorage.getItem('loreweaver.editor.v1')`,
      ),
    );
    assert(
      await run(
        second,
        `window.desk.save('book',JSON.stringify({id:'book',title:'第二账号独有',index:0,volumes:[{id:'v',title:'第一卷'}],chapters:[{id:'c',volume:'v',title:'第一章',text:'',body:{type:'doc',content:[{type:'paragraph'}]}}]}))`,
      ),
    );
    await run(second, `localStorage.setItem('chapterTabs:book','from-B');true`);
    const outside = app.getPath("appData"),
      fileB = path.join(outside, "from-B.mtw"),
      fileA = path.join(outside, "shelf-A.mtbak");
    const original = {
      showOpenDialog: dialog.showOpenDialog,
      showSaveDialog: dialog.showSaveDialog,
      showMessageBox: dialog.showMessageBox,
    };
    dialog.showSaveDialog = async () => ({
      filePath: path.join(root, "test.mtw"),
    });
    assert(
      await run(
        second,
        `window.desk.exportProject('book',false).then(()=>false,()=>true)`,
      ),
    );
    dialog.showSaveDialog = async () => ({ filePath: fileB });
    assert.equal(
      await run(second, `window.desk.exportProject('book',false)`),
      fileB,
    );
    Object.assign(dialog, original);
    await click(second, ".accountToggle");
    await click(second, '[data-account="password"]');
    await fill(second, "current", credentials);
    await fill(second, "next", "changed-pwd-096");
    await fill(second, "confirm", "changed-pwd-096");
    await click(second, ".accountDialog button[type=submit]");
    await until(
      () => run(second, `!!document.querySelector('.acctNotice')`),
      "改密失败",
    );
    const back = await account(second, "logout");
    await fill(back, "username", "渡舟");
    await fill(back, "password", credentials);
    await click(back, ".acctPrimary");
    await until(
      () =>
        run(
          back,
          `document.querySelector('.acctError')?.textContent.includes('不正确')`,
        ),
      "旧密码竟能登录",
    );
    await fill(back, "password", "changed-pwd-096");
    const again = await transfer(back, ".acctPrimary");
    assert(
      await run(
        again,
        `window.desk.load().books[0].title==='第二账号独有' && localStorage.getItem('chapterTabs:book')==='from-B'`,
      ),
    );
    assert.equal(
      await run(again, "Object.keys(window.desk.author().data.days).length"),
      1,
    );
    assert.equal(
      await run(again, "window.desk.author().data.fishing.casts"),
      1,
    );
    assert.equal(
      await run(again, "window.desk.author().data.room.lamp"),
      false,
    );
    const first = await account(again, "switch");
    await fill(first, "username", "林初");
    await fill(first, "password", credentials);
    shelf = await transfer(first, ".acctPrimary");
    assert(
      await run(
        shelf,
        "!window.desk.author().data.fishing && !window.desk.author().data.room",
      ),
    );
    assert.equal(
      await run(shelf, "Object.keys(window.desk.author().data.days).length"),
      0,
    );
    assert(
      await run(
        shelf,
        `document.querySelector(".shelf").dataset.collapsed==="false"`,
      ),
    );
    assert(
      await run(
        shelf,
        `window.desk.load().books.length===1 && window.desk.load().books[0].title==='测试迁移' && localStorage.getItem('chapterTabs:book')==='from-A' && window.desk.load().model==='current'`,
      ),
    );
    try {
      dialog.showSaveDialog = async () => ({ filePath: fileA });
      dialog.showMessageBox = async () => ({ response: 1 });
      const snapshot = await run(shelf, "window.desk.author().data");
      await run(
        shelf,
        `window.desk.backupExport({groups:['books','progress'],personal:{}})`,
      );
      const personal = await run(
        shelf,
        `window.desk.author({kind:'sign'}).data`,
      );
      assert.notDeepEqual(personal, snapshot);
      dialog.showOpenDialog = async () => ({ filePaths: [fileB] });
      await run(shelf, `window.desk.transfer('project')`);
      assert.equal(await run(shelf, "window.desk.load().books.length"), 2);
      dialog.showOpenDialog = async () => ({ filePaths: [fileA] });
      dialog.showMessageBox = async () => ({ response: 0 });
      await run(
        shelf,
        `(async()=>{const {ticket}=await window.desk.backupPreview();const plan=await window.desk.backupPrepare(ticket,{groups:['books','progress'],personal:{}});return plan?window.desk.backupCommit(ticket):window.desk.backupCancel(ticket);})()`,
      );
      assert.equal(await run(shelf, "window.desk.load().books.length"), 2);
      dialog.showMessageBox = async () => ({ response: 1 });
      await run(
        shelf,
        `(async()=>{const {ticket}=await window.desk.backupPreview();const plan=await window.desk.backupPrepare(ticket,{groups:['books'],personal:{}});return plan?window.desk.backupCommit(ticket):window.desk.backupCancel(ticket);})()`,
      );
      assert.equal(await run(shelf, "window.desk.load().books.length"), 1);
      assert.deepEqual(await run(shelf, "window.desk.author().data"), personal);
      dialog.showMessageBox = async () => ({ response: 1 });
      await run(
        shelf,
        `(async()=>{const {ticket}=await window.desk.backupPreview();const plan=await window.desk.backupPrepare(ticket,{groups:['books','progress'],personal:{}});return plan?window.desk.backupCommit(ticket):window.desk.backupCancel(ticket);})()`,
      );
      assert.deepEqual(await run(shelf, "window.desk.author().data"), snapshot);
      assert.equal(await run(shelf, "window.desk.load().books.length"), 1);
      assert.equal(
        JSON.parse(
          fs.readFileSync(
            path.join(
              base,
              "users",
              registry().accounts[1].id,
              "manuscript",
              "book.json",
            ),
          ),
        ).title,
        "第二账号独有",
      );
    } finally {
      Object.assign(dialog, original);
    }
    await run(
      shelf,
      `localStorage.removeItem('chapterTabs:book');localStorage.removeItem('loreweaver.editor.v1');true`,
    );
    assert.equal(registry().accounts.length, 2);
    assert(!JSON.stringify(registry()).includes(credentials));
    assert.equal(
      fs.readFileSync(path.join(base, "manuscript", "model.json"), "utf8"),
      JSON.stringify({ model: "current" }),
    );
    console.log("ACCOUNTS PASS");
  }
  return { shelf, root };
};
