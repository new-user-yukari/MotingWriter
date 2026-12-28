// Reuse one disposable profile across three real Electron starts. Never load a live book.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const assert = require("node:assert/strict");
if (!process.versions.electron) {
  const { spawnSync } = require("node:child_process");
  const profile = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "lw-startup-"),
  );
  try {
    for (const step of ["fresh", "auto", "logout"]) {
      const child = spawnSync(
        require("electron"),
        [__filename, step, profile.path],
        { stdio: "inherit", windowsHide: true, timeout: 45000 },
      );
      if (child.error) throw child.error;
      assert.equal(child.status, 0, `startup step ${step}`);
    }
    console.log("ACCOUNT RESTART PASS");
  } finally {
    profile.remove();
  }
} else {
  const { app, BrowserWindow } = require("electron");
  const [step, profile] = process.argv.slice(-2);
  assert.equal(path.dirname(profile), path.resolve(os.tmpdir()));
  assert(path.basename(profile).startsWith("lw-startup-"));
  const root = path.join(profile, "MotingWriter");
  fs.mkdirSync(root, { recursive: true });
  app.disableHardwareAcceleration();
  app.setPath("appData", profile);
  app.setPath("userData", root);
  app.setPath("sessionData", root);
  const pause = () => new Promise((r) => setTimeout(r, 75));
  async function wait(fn) {
    for (let n = 0; n < 140; n++) {
      if (await fn()) return;
      await pause();
    }
    throw Error("窗口切换超时");
  }
  app.once("browser-window-created", (_, win) => {
    win.webContents.setBackgroundThrottling(false);
    win.webContents.once("did-finish-load", async () => {
      try {
        const run = (js) => win.webContents.executeJavaScript(js);
        // The test process runs hidden on Windows. Check the rendered page instead.
        await wait(() => run("!!document.querySelector('.authPage,.shelf')"));
        assert.equal(app.getPath("userData"), root);
        assert.equal(app.getPath("sessionData"), root);
        if (step === "fresh") {
          assert(
            await run(
              `!window.desk && window.login.info().first && !window.login.info().legacy`,
            ),
          );
          await run(
            `setTimeout(()=>window.login.submit({action:'register',name:'新书架',password:'offline-test-096',remember:true,automatic:true,migrate:false}),20);true`,
          );
          await wait(() => win.isDestroyed());
          const shelf = BrowserWindow.getAllWindows()[0];
          assert(
            await shelf.webContents.executeJavaScript(
              `window.desk.load().books.length===0 && window.desk.account().automatic`,
            ),
          );
        } else if (step === "auto") {
          assert(
            await run(
              `!window.login && window.desk.account().name==='新书架' && window.desk.account().automatic`,
            ),
          );
          await run(
            `setTimeout(()=>window.desk.manageAccount({action:'logout'}),20);true`,
          );
          await wait(() => win.isDestroyed());
        } else {
          assert(
            await run(
              `!window.desk && window.login.info().remembered==='新书架' && !document.querySelector('[name=password]').value && !document.querySelector('[name=automatic]').checked`,
            ),
          );
        }
        console.log("STARTUP PASS", step);
        app.exit(0);
      } catch (e) {
        console.error(e);
        app.exit(1);
      }
    });
  });
  require("./build/main.cjs");
}
