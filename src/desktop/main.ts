import { installTutorial, type Practice } from "./tutorialWindows";
import { httpPermissions } from "../ai/models/modelEndpoint";
import { manuscriptStore } from "../storage/manuscriptStore";
import { themeFile } from "../appearance/appearance";
import { fanService } from "../publishing/fanService";
import { parseFanPosts, type FanRequest } from "../publishing/fanClub";
import type { SerialSource } from "../publishing/serials";
import { visibleCards } from "../leisure/blackjack";
import { authorStore } from "../author/authorStore";
import { Worker } from "node:worker_threads";
import { safetyStore, type SafetyAction } from "../storage/safety";
import {
  accountStore,
  type AccountAction,
  type LoginRequest,
  type LibrarySession,
} from "../library/accounts";
import { validWriting } from "../editor/writingStats";
import { formats, validPublication, type Publication } from "../edition/edition";
import {
  profileDirectory,
  projectOpenFilters,
  projectSaveFilters,
  projectExtension,
} from "./appFiles";
import { exportProject, importProject, openProject } from "../storage/projectFile";
import { editionName, writeEdition, fileStem } from "../edition/publishing";
import {
  loadProfiles,
  saveProfiles,
  modelView,
  routeFor,
  routed,
  type Profile,
  type ProfileInput,
  type Routes,
} from "../ai/models/profiles";
import { commandFile, type QuickEdit } from "../ai/creation/quickEdits";
import { combinedSampling, type Sampling } from "../ai/models/sampling";
import { addUsage, emptyUsage, validLog, type Usage } from "../ai/models/usage";
import {
  resolveConfig,
  publicConfig,
  modelFetch,
  modelList,
  complete,
  type ModelInput,
} from "../ai/models/modelClient";
import { limit } from "../storage/libraryBackup";
import { backupService } from "../storage/backupService";
import { personaState } from "../ai/prompts/personaStore";
import { promptState } from "../ai/prompts/promptStore";
import { validDrafts } from "../ai/creation/drafts";
import { archive, bookId, validChapter } from "../storage/archive";
import {
  chatRequests,
  chatStore,
  draftStore,
  modelTimeoutMs,
  type ChatMessages,
} from "../ai/chat/chatBackend";
import { openModelWindow } from "./modelWindow";
import { taskLabels, toolModelTasks, type ModelTask } from "../ai/models/modelPicker";
import type { ToolId } from "../tools/plugins";
import { installToolWindows } from "./toolWindows";
import {
  app,
  BrowserWindow,
  dialog,
  safeStorage,
  shell,
  Menu,
  Notification,
} from "electron";
import fs from "node:fs";
import path from "node:path";

// Resolve pre-rename libraries before opening a session or acquiring the lock.
if (!app.commandLine.hasSwitch("user-data-dir")) {
  const profile = profileDirectory(app.getPath("appData"));
  fs.mkdirSync(profile, { recursive: true });
  app.setPath("userData", profile);
  app.setPath("sessionData", profile);
}
app.setName("墨汀");
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(async () => {
      Menu.setApplicationMenu(null);
      const root = app.getPath("userData");
      const store = accountStore(
        root,
        path.join(app.getPath("appData"), "CodexNovel", "manuscript"),
      );
      let active: BrowserWindow | undefined;
      app.on("second-instance", () => {
        if (!active || active.isDestroyed()) return;
        if (active.isMinimized()) active.restore();
        active.show();
        active.focus();
      });
      async function display(win: BrowserWindow, page: string) {
        const previous = active;
        const editor = win.webContents;
        editor.setWindowOpenHandler(() => ({ action: "deny" }));
        editor.on("will-navigate", (e) => e.preventDefault());
        editor.session.setPermissionRequestHandler((_w, _p, done) =>
          done(false),
        );
        try {
          await win.loadFile(path.join(__dirname, page));
        } catch (error) {
          if (!win.isDestroyed()) win.destroy();
          throw error;
        }
        if (win.isDestroyed()) return;
        if (previous?.isDestroyed()) {
          win.destroy();
          return;
        }
        active = win;
        if (previous) previous.destroy();
        win.show();
        win.focus();
      }
      async function showLogin(switching = false) {
        const initial = store.info();
        const login = new BrowserWindow({
          icon: path.join(__dirname, "moting.ico"),
          show: false,
          width: 940,
          height: 750,
          minWidth: 700,
          minHeight: 580,
          backgroundColor: "#f5f5ed",
          webPreferences: {
            partition: "login",
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            preload: path.join(__dirname, "loginPreload.cjs"),
          },
        });
        const wc = login.webContents;
        let opening = false;
        wc.ipc.on("login-info", (e) => {
          e.returnValue = {
            ...initial,
            remembered: switching ? "" : initial.remembered,
          };
        });
        wc.ipc.handle("reset-password", async (e, name, code, password) => {
          if (e.senderFrame !== wc.mainFrame || active !== login || opening)
            return "请重新打开登录页。";
          try {
            await store.resetPassword(name, code, password);
            return "";
          } catch (error) {
            return error instanceof Error ? error.message : "密码重置失败。";
          }
        });
        wc.ipc.handle("login-submit", async (e, req: LoginRequest) => {
          if (e.senderFrame !== wc.mainFrame || active !== login || opening)
            return "正在进入书架，请稍候。";
          opening = true;
          try {
            const session = await store.authenticate(req);
            if (!login.isDestroyed())
              await showWorkspace(
                session,
                req.action === "register" && !session.legacy,
              );
            return "";
          } catch (error) {
            opening = false;
            return error instanceof Error ? error.message : "无法进入书架。";
          }
        });
        await display(login, "login.html");
      }
      function externalDestination(target: string) {
        const real = fs.existsSync(target)
          ? fs.realpathSync(target)
          : path.join(
              fs.realpathSync(path.dirname(target)),
              path.basename(target),
            );
        const relative = path.relative(fs.realpathSync(root), real);
        if (
          !path.isAbsolute(relative) &&
          relative !== ".." &&
          !relative.startsWith(".." + path.sep)
        )
          throw Error("请将文件保存到 墨汀 应用数据目录以外的位置。");
      }
      async function showWorkspace(
        account: LibrarySession,
        welcome = false,
        practice?: Practice,
      ): Promise<BrowserWindow> {
        const dir = path.join(account.root, "manuscript");
        const manuscripts = manuscriptStore(dir);
        let recoveryWarning = "";
        const settings = path.join(dir, "model.json");
        function write(target: string, data: string) {
          fs.writeFileSync(target + ".tmp", data, { flush: true });
          fs.renameSync(target + ".tmp", target);
        }
        const read = (p: string) =>
          fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
        const http = httpPermissions((url) => {
          if (practice || win.isDestroyed() || active !== win || leaving)
            return false;
          return (
            dialog.showMessageBoxSync(win, {
              type: "warning",
              title: "墨汀 · 远程 HTTP 接口",
              message: "允许通过未加密的 HTTP 发送数据吗？",
              detail: `${url}\n\n网络途中的其他人可能读取或修改 API 密钥、提示词、对话和书稿。建议优先使用 HTTPS。此地址用作备用模型时也可能收到请求。\n\n保存设置后，仅当前账号会记住这个地址的选择。`,
              buttons: ["取消", "允许此地址"],
              defaultId: 0,
              cancelId: 0,
              noLink: true,
            }) === 1
          );
        });
        let library = loadProfiles(undefined),
          modelsDamaged = false;
        try {
          const raw = read(settings);
          library = loadProfiles(raw);
          http.restore(
            library.profiles.map((p) => p.url),
            raw?.approvedHttp,
          );
        } catch {
          modelsDamaged = true;
        }
        const info = () => modelView(library, modelsDamaged);
        function persist(profiles: ProfileInput[], routes: Routes) {
          if (practice) throw Error("练习模式不配置模型。");
          if (modelsDamaged) throw Error("模型配置无法读取，已保护原文件。");
          const next = saveProfiles(library, profiles, routes, (key) =>
            safeStorage.encryptString(key).toString("base64"),
          );
          const urls = next.profiles.map((p) => p.url);
          const approvedHttp = http.forSave(urls);
          write(
            settings,
            JSON.stringify(
              approvedHttp.length ? { ...next, approvedHttp } : next,
            ),
          );
          http.restore(urls, approvedHttp);
          library = next;
          return info();
        }
        const ids = () => {
          const books = fs
            .readdirSync(dir)
            .filter((name) => /^book(-[a-f0-9-]{36})?\.json$/.test(name))
            .map((name) => name.slice(0, -5));
          // Make orphaned backups discoverable even after the original file goes missing.
          const versions = path.join(dir, "versions");
          if (fs.existsSync(versions))
            try {
              for (const id of fs.readdirSync(versions))
                if (
                  bookId.test(id) &&
                  !books.includes(id) &&
                  archive(dir, id).list().length
                )
                  books.push(id);
            } catch {
              /* The shelf still works if backups are unavailable. */
            }
          return books;
        };
        const win = new BrowserWindow({
          ...(practice ? { parent: practice.owner, modal: true } : {}),
          icon: path.join(__dirname, "moting.ico"),
          show: false,
          width: 1320,
          height: 860,
          minWidth: 960,
          minHeight: 620,
          backgroundColor: "#fffefa",
          webPreferences: {
            // Only the migrated account retains the previous localStorage partition.
            partition: practice
              ? `practice-${crypto.randomUUID()}`
              : account.legacy
                ? undefined
                : `persist:lw-${account.id}`,
            preload: path.join(__dirname, "preload.cjs"),
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        });
        const ipc = win.webContents.ipc;
        let initialStep = practice?.store.status().step ?? 0;
        ipc.on("tutorial-mode", (e) => {
          e.returnValue = {
            practice: !!practice,
            welcome,
            step: initialStep,
            course: practice?.store.course ?? "basic",
          };
          welcome = false;
        });
        let showGuide: ReturnType<typeof installTutorial> | undefined;
        if (practice) {
          ipc.on("tutorial-step", (e, n) => {
            try {
              if (e.senderFrame !== win.webContents.mainFrame) throw Error();
              practice.store.advance(n);
              initialStep = n;
              e.returnValue = true;
            } catch {
              e.returnValue = false;
            }
          });
        } else
          showGuide = installTutorial(win, account.root, (folder, context) =>
            showWorkspace(
              { ...account, root: folder, legacy: false },
              false,
              context,
            ),
          );
        const lifetime = new AbortController();
        const stop = () => lifetime.abort();
        win.on("closed", stop);
        const signalFor = (timeout: number) =>
          AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeout)]);
        let leaving = false;
        ipc.handle("export-look", async (e, data: unknown) => {
          if (
            e.senderFrame !== win.webContents.mainFrame ||
            active !== win ||
            leaving
          )
            throw Error("请在当前账号导出外观方案。");
          const file = themeFile(data);
          const { filePath } = await dialog.showSaveDialog(win, {
            title: "导出外观方案",
            defaultPath: fileStem(file.name) + ".json",
            filters: [{ name: "墨汀 外观方案", extensions: ["json"] }],
          });
          if (!filePath) return false;
          if (path.extname(filePath).toLowerCase() !== ".json")
            throw Error("请选择 JSON 文件。");
          externalDestination(filePath);
          const temp = filePath + "." + crypto.randomUUID() + ".tmp";
          try {
            await fs.promises.writeFile(temp, JSON.stringify(file, null, 2), {
              flag: "wx",
              flush: true,
            });
            await fs.promises.rename(temp, filePath);
          } finally {
            await fs.promises.unlink(temp).catch(() => {});
          }
          return true;
        });
        ipc.handle("recovery-code", async (e, password) => {
          if (
            e.senderFrame !== win.webContents.mainFrame ||
            active !== win ||
            leaving ||
            tools.inBook()
          )
            throw Error("请在当前账号的书架操作。");
          return store.recoveryCode(account.id, password);
        });
        ipc.on("account-info", (e) => {
          e.returnValue = store.status(account.id);
        });
        ipc.handle("account-action", async (e, request: AccountAction) => {
          if (
            e.senderFrame !== win.webContents.mainFrame ||
            active !== win ||
            leaving
          )
            throw Error("请在当前账号的书架操作。");
          const exit =
            request?.action === "switch" || request?.action === "logout";
          if (exit) {
            if (tools.inBook()) throw Error("请先保存作品并返回书架。");
            leaving = true;
          }
          try {
            const status = await store.manage(account.id, request);
            if (exit && !win.isDestroyed())
              await showLogin(request.action === "switch");
            return status;
          } finally {
            leaving = false;
          }
        });
        const authorFile = path.join(account.root, "author.json");
        const serialSource: SerialSource = (id) => {
          if (!bookId.test(id) || tools.inBook()) return;
          try {
            const file = path.join(dir, id + ".json");
            if (!fs.lstatSync(file).isFile()) return;
            const book = read(file);
            if (
              typeof book?.title !== "string" ||
              !Array.isArray(book.chapters) ||
              !book.chapters.every(validChapter)
            )
              return;
            return { ...book, id };
          } catch {
            return;
          }
        };
        const readAuthor = () =>
          authorStore(
            () => (fs.existsSync(authorFile) ? read(authorFile) : undefined),
            (data) => write(authorFile, JSON.stringify(data)),
            serialSource,
          );
        let author = readAuthor();
        ipc.on("author-info", (e, action) => {
          if (practice) {
            e.returnValue = {};
            return;
          }
          e.returnValue =
            e.senderFrame === win.webContents.mainFrame && !leaving
              ? visibleCards(author.view(action))
              : { error: "请在当前账号操作。" };
        });
        ipc.on("author-writing", (e, batch) => {
          e.returnValue =
            e.senderFrame === win.webContents.mainFrame &&
            !leaving &&
            tools.inBook() &&
            (practice ? true : author.record(batch));
        });
        const usageFile = path.join(account.root, "usage.json");
        let usage = emptyUsage(),
          damaged = false;
        try {
          if (fs.existsSync(usageFile)) {
            const previous = read(usageFile);
            if (validLog(previous)) usage = previous;
            else damaged = true;
          }
        } catch {
          damaged = true;
        }
        if (damaged) usage.unsaved = true;
        const tools = installToolWindows(
          win,
          () => usage,
          practice?.store.course,
          showGuide,
        );
        const safety = safetyStore(account, root);
        let chosen = "",
          opened = "",
          timer: ReturnType<typeof setInterval> | undefined;
        function stopTimer() {
          clearInterval(timer);
          timer = undefined;
          opened = "";
        }
        win.on("closed", stopTimer);
        win.webContents.on("render-process-gone", stopTimer);
        win.webContents.on("did-start-loading", stopTimer);
        function automatic(id: string, trigger: "timer" | "close") {
          try {
            manuscripts.merge(id);
          } catch (error) {
            recoveryWarning = `最新书稿尚未合并，已取消外部备份。${String(error)}`;
            if (Notification.isSupported())
              new Notification({
                title: "墨汀 · 外部备份未完成",
                body: recoveryWarning,
              }).show();
            return;
          }
          const result = safety.backup(id, trigger);
          if (
            result?.error &&
            safety.view().policy.notify &&
            Notification.isSupported()
          ) {
            try {
              new Notification({
                title: "墨汀 · 外部备份失败",
                body: `《${result.title}》请在书架的设置中查看记录。`,
              }).show();
            } catch {
              /* The log is also visible on the shelf. */
            }
          }
        }
        ipc.on("writing-session", (e, action, id) => {
          if (e.senderFrame !== win.webContents.mainFrame) {
            e.returnValue = false;
            return;
          }
          try {
            if (action === "info") {
              const { policy, log, error } = safety.view();
              e.returnValue = {
                interrupted: safety.interrupted(),
                warning:
                  recoveryWarning ||
                  error ||
                  (policy.notify && log[0]?.error
                    ? `《${log[0].title}》外部备份失败，请检查备份目录。`
                    : undefined),
              };
            } else if (typeof id === "string" && bookId.test(id)) {
              if (action === "begin") {
                stopTimer();
                opened = id;
                const { policy } = safety.view();
                if (policy.enabled && policy.mode === "interval")
                  timer = setInterval(() => {
                    if (opened === id && !leaving) automatic(id, "timer");
                  }, policy.minutes * 60000);
                safety.begin(id);
              } else if (action === "end" && id === opened) {
                stopTimer();
                safety.end(id);
                automatic(id, "close");
              } else if (action === "dismiss" && !opened) safety.end(id);
              else {
                e.returnValue = false;
                return;
              }
              e.returnValue = true;
            } else e.returnValue = false;
          } catch {
            e.returnValue = false;
          }
        });
        ipc.handle("book-settings", async (e, action: SafetyAction) => {
          if (
            e.senderFrame !== win.webContents.mainFrame ||
            active !== win ||
            leaving ||
            tools.inBook()
          )
            throw Error("请在当前书架操作。");
          const state = safety.view();
          const info = {
            ...state,
            version: read(path.join(__dirname, "../package.json")).version,
            root: dir,
          };
          switch (action.action) {
            case "info":
              return info;
            case "choose": {
              const result = await dialog.showOpenDialog(win, {
                title: "选择外部备份目录",
                properties: ["openDirectory", "createDirectory"],
              });
              const folder = result.filePaths[0];
              if (!folder) return { ...info, cancelled: true };
              externalDestination(folder);
              chosen = safety.checked(fs.realpathSync(folder));
              return { ...info, directory: chosen };
            }
            case "save": {
              if (
                action.directory !== state.directory &&
                action.directory !== chosen
              )
                throw Error("请先选择备份目录。");
              const saved = safety.configure(action.policy, action.directory);
              chosen = "";
              return { ...info, ...saved };
            }
            case "now": {
              const result = safety.backup(action.id, "manual");
              return { ...info, ...safety.view(), result };
            }
            case "folder": {
              const issue = await shell.openPath(
                safety.checked(state.directory),
              );
              if (issue) throw Error("无法打开备份目录。");
              return info;
            }
            default:
              throw Error("无效操作。");
          }
        });
        ipc.handle("inspect-library", async (e, deep) => {
          if (
            e.senderFrame !== win.webContents.mainFrame ||
            active !== win ||
            leaving ||
            tools.inBook()
          )
            throw Error("请在当前书架操作。");
          return new Promise((resolve, reject) => {
            const worker = new Worker(
              path.join(__dirname, "inspectionWorker.cjs"),
              { workerData: { root: dir, deep: deep === true } },
            );
            const cancel = () => {
              void worker.terminate();
            };
            lifetime.signal.addEventListener("abort", cancel, { once: true });
            worker.once("message", resolve);
            worker.once("error", reject);
            worker.once("exit", () => {
              lifetime.signal.removeEventListener("abort", cancel);
              reject(Error("检查未完成，请重试。"));
            });
          });
        });
        win.webContents.ipc.on("usage-info", (e) => {
          e.returnValue = usage;
        });
        async function measure<T>(
          task: string,
          model: string,
          run: (observe: (u: Usage) => void) => Promise<T>,
          last: Usage = {},
        ) {
          let ok = false;
          try {
            const text = await run((u) => {
              Object.assign(last, u);
            });
            ok = true;
            return text;
          } finally {
            if (!lifetime.signal.aborted) {
              addUsage(usage, { at: Date.now(), task, model, ok, ...last });
              if (!damaged)
                try {
                  delete usage.unsaved;
                  write(usageFile, JSON.stringify(usage));
                } catch {
                  usage.unsaved = true;
                }
              if (!win.isDestroyed()) {
                win.webContents.send("usage-update", usage);
                tools.notifyUsage();
              }
            }
          }
        }
        ipc.on("notify", (_, body) => {
          if (Notification.isSupported())
            new Notification({ title: "墨汀", body }).show();
          if (!win.isFocused()) win.flashFrame(true);
        });
        win.webContents.ipc.on("configInfo", (e) => {
          e.returnValue = info();
        });
        const personaFile = path.join(dir, "personas.json");
        win.webContents.ipc.on("personas", (e, book, change) => {
          if (e.senderFrame !== win.webContents.mainFrame) {
            e.returnValue = null;
            return;
          }
          try {
            const raw = fs.existsSync(personaFile)
              ? read(personaFile)
              : undefined;
            e.returnValue = personaState(book, raw, change, (data) =>
              write(personaFile, data),
            );
          } catch {
            e.returnValue = null;
          }
        });
        const promptFile = path.join(dir, "prompts.json");
        win.webContents.ipc.on("prompts", (e, book, change) => {
          try {
            const raw = fs.existsSync(promptFile)
              ? read(promptFile)
              : undefined;
            e.returnValue = promptState(book, raw, change, (data) =>
              write(promptFile, data),
            );
          } catch {
            e.returnValue = null;
          }
        });
        ipc.on("load", (e) => {
          // Also covers a renderer restart without relaunching Electron.
          try {
            recoveryWarning = manuscripts.recover() || recoveryWarning;
          } catch (err) {
            recoveryWarning = String(err);
          }
          e.returnValue = {
            books: ids().map((id) => {
              try {
                if (fs.existsSync(path.join(dir, id + ".json.pending")))
                  throw Error("待合并的增量记录");
                const book = read(path.join(dir, id + ".json"));
                if (
                  !Array.isArray(book?.chapters) ||
                  typeof book.title !== "string" ||
                  (book.tags !== undefined &&
                    (!Array.isArray(book.tags) ||
                      !book.tags.every(
                        (v: unknown) => typeof v === "string",
                      ))) ||
                  (book.summary !== undefined &&
                    typeof book.summary !== "string") ||
                  !book.chapters[book.index] ||
                  !validWriting(book.writing) ||
                  !book.chapters.every(validChapter)
                )
                  throw Error();
                return { ...book, id };
              } catch {
                return { id, broken: true };
              }
            }),
            url: info().url,
            model: info().model,
            hasKey: info().hasKey,
          };
        });
        win.webContents.ipc.on("versions", (e, id) => {
          try {
            e.returnValue = archive(dir, id).list();
          } catch {
            e.returnValue = null;
          }
        });
        ipc.on("keep-version", (e, id, key, label) => {
          try {
            if (e.senderFrame !== win.webContents.mainFrame) throw Error();
            archive(dir, id).keep(key, label);
            e.returnValue = true;
          } catch {
            e.returnValue = false;
          }
        });
        win.webContents.ipc.on("version", (e, id, key) => {
          try {
            e.returnValue = archive(dir, id).read(key);
          } catch {
            e.returnValue = null;
          }
        });
        win.webContents.ipc.on("checkpoint", (e, id, text, reason, target) => {
          try {
            archive(dir, id).save(text, reason, target);
            e.returnValue = true;
          } catch {
            e.returnValue = false;
          }
        });
        ipc.on("save-delta", (e, id, raw) => {
          try {
            if (
              e.senderFrame !== win.webContents.mainFrame ||
              opened !== id ||
              leaving
            )
              throw Error();
            manuscripts.patch(id, raw);
            e.returnValue = true;
          } catch {
            e.returnValue = false;
          }
        });
        ipc.on("save", (e, id, data) => {
          try {
            if (!bookId.test(id)) throw Error();
            manuscripts.save(id, data);
            e.returnValue = true;
          } catch {
            e.returnValue = false;
          }
        });
        win.webContents.ipc.handle(
          "export-project",
          async (event, id: string, includePreset: boolean) => {
            if (
              typeof includePreset !== "boolean" ||
              event.senderFrame !== win.webContents.mainFrame ||
              typeof id !== "string" ||
              !bookId.test(id)
            )
              throw Error("请在写作台导出作品。");
            manuscripts.merge(id);
            const file = path.join(dir, id + ".json");
            if (!fs.lstatSync(file).isFile()) throw Error("作品文件无效。");
            const { filePath } = await dialog.showSaveDialog(win, {
              title: "保存完整作品",
              filters: projectSaveFilters,
              defaultPath:
                fileStem(read(file).title || "未命名作品") + projectExtension,
            });
            if (!filePath) return "";
            externalDestination(filePath);
            return exportProject(dir, id, filePath, includePreset);
          },
        );
        win.webContents.ipc.handle("library-transfer", async (e, mode) => {
          if (
            e.senderFrame !== win.webContents.mainFrame ||
            active !== win ||
            leaving ||
            tools.inBook()
          )
            throw Error("仅书架可操作。");
          if (mode === "project") {
            const { filePaths } = await dialog.showOpenDialog(win, {
              title: "导入墨汀作品",
              filters: projectOpenFilters,
              properties: ["openFile"],
            });
            if (!filePaths.length) return "";
            const stat = fs.statSync(filePaths[0]);
            if (!stat.isFile() || stat.size > limit)
              throw Error("作品文件无效或过大。");
            const project = openProject(fs.readFileSync(filePaths[0]));
            const { book, entries } = project;
            const { response } = await dialog.showMessageBox(win, {
              type: "question",
              message: `导入《${book.title}》？`,
              detail: `${book.chapters.length} 章 · ${entries.filter((e) => e.name.startsWith("versions/") && e.name.endsWith(".gz")).length} 份历史版本。\n将在书架新建一部作品，保留已有作品和预设。文件可能包含私人对话和自定义提示词，请确认来源可信。`,
              buttons: ["取消", "确认导入"],
              defaultId: 1,
              cancelId: 0,
            });
            if (response !== 1) return "";
            const added = importProject(dir, project);
            return `已将《${added.title}》添加到书架。`;
          }
          throw Error("无效操作。");
        });
        backupService(
          win,
          dir,
          read(path.join(__dirname, "../package.json")).version,
          () => active === win && !leaving && !tools.inBook(),
          externalDestination,
          (groups) => {
            const progress = groups.includes("progress")
              ? author.view()
              : undefined;
            if (progress && (!progress.data || progress.error))
              throw Error("养成存档无法读取，请先取消勾选养成进度。");
            if (groups.includes("models") && modelsDamaged)
              throw Error("模型配置损坏，请先取消勾选模型配置。");
            if (groups.includes("usage") && (damaged || usage.unsaved))
              throw Error("用量记录未能安全读取，请先取消勾选用量。");
            return {
              progress: progress?.data,
              models: groups.includes("models") ? library : undefined,
              usage: groups.includes("usage") ? usage : undefined,
            };
          },
          () => library,
          (groups, result) => {
            if (groups.includes("progress") || groups.includes("books"))
              fanDesk.clear();
            if (groups.includes("progress")) author = readAuthor();
            if (result.models) {
              library = result.models;
              http.restore([], undefined);
              modelsDamaged = false;
            }
            if (result.usage) {
              usage = result.usage;
              damaged = false;
            }
          },
        );
        ipc.handle("folder", () => shell.openPath(dir));
        win.webContents.ipc.handle(
          "export",
          async (event, edition: Publication) => {
            if (
              event.senderFrame !== win.webContents.mainFrame ||
              !validPublication(edition)
            )
              throw Error("请在写作台核对导出内容。");
            const { format, split } = edition.settings;
            const target = split
              ? (
                  await dialog.showOpenDialog(win, {
                    title: "选择分章导出位置",
                    properties: ["openDirectory", "createDirectory"],
                  })
                ).filePaths[0]
              : (
                  await dialog.showSaveDialog(win, {
                    title: "导出作品",
                    defaultPath: editionName(edition) + "." + format,
                    filters: [{ name: formats[format], extensions: [format] }],
                  })
                ).filePath;
            if (!target) return "";
            externalDestination(target);
            return writeEdition(edition, target);
          },
        );
        function decrypt(secret: string) {
          try {
            return safeStorage.decryptString(Buffer.from(secret, "base64"));
          } catch {
            throw Error("本机无法读取旧密钥，请重新填写。");
          }
        }
        const connection = (profile: Profile) =>
          resolveConfig(
            profile,
            { ...publicConfig(profile), key: "" },
            decrypt,
            http.approve,
          );
        win.webContents.ipc.handle(
          "models-save",
          (e, profiles: ProfileInput[], routes: Routes) => {
            if (e.senderFrame !== win.webContents.mainFrame)
              throw Error("仅写作台可配置模型");
            return persist(profiles, routes);
          },
        );
        win.webContents.ipc.handle(
          "config",
          (
            e,
            url: string,
            model: string,
            key: string,
            streamUsage = true,
            clearKey = false,
          ) => {
            if (e.senderFrame !== win.webContents.mainFrame)
              throw Error("仅写作台可配置模型");
            const chat = routeFor(library, "对话");
            return persist(
              info().profiles.map((p) =>
                p.id === chat.id
                  ? { ...p, url, model, key, streamUsage, clearKey }
                  : { ...p, key: "" },
              ),
              library.routes,
            );
          },
        );
        async function probe(mode: "list" | "test", draft: ModelInput) {
          try {
            if (practice) throw Error("练习模式不会连接模型。");
            const saved = library.profiles.find((p) => p.id === draft.id) ?? {
              url: "",
              model: "",
              secret: "",
            };
            const c = resolveConfig(saved, draft, decrypt, http.approve),
              signal = signalFor(30000);
            if (mode === "list") {
              const models = await modelList(c, signal);
              return {
                models,
                message: `已获取 ${models.length} 个模型。可从列表选择，或手动输入名称。`,
              };
            }
            if (mode !== "test" || !c.model) throw Error("请填写模型名称。");
            const start = Date.now();
            const test = chatRequests(
              (messages) => modelFetch(c, signal, messages, true),
              () => {},
            );
            await measure("连接测试", c.model, (observe) =>
              test.ask(
                "probe",
                [{ role: "user", content: "仅回复 OK" }],
                observe,
              ),
            );
            return {
              message: `连接成功 · ${c.model} · ${Date.now() - start} ms。保存设置后生效。`,
            };
          } catch (error) {
            return {
              message: error instanceof Error ? error.message : "连接失败。",
              error: true,
            };
          }
        }
        ipc.handle("probe", (e, mode, draft: ModelInput) => {
          if (e.senderFrame !== win.webContents.mainFrame)
            throw Error("仅写作台可测试模型");
          return probe(mode, draft);
        });
        let editingModels = false;
        ipc.handle(
          "open-model-settings",
          async (e, task: ModelTask, source?: ToolId) => {
            if (
              practice ||
              e.senderFrame !== win.webContents.mainFrame ||
              active !== win ||
              leaving ||
              !Object.hasOwn(taskLabels, task) ||
              (source !== undefined && !toolModelTasks[source]?.includes(task))
            )
              throw Error("当前无法打开模型设置。");
            const parent =
              source === undefined ? win : tools.modelParent(source);
            if (!parent || parent.isDestroyed() || editingModels) return;
            const before = library;
            editingModels = true;
            try {
              return await openModelWindow(parent, task, {
                config: info(),
                usage: () => usage,
                probe,
                guide: showGuide,
                save(profiles, routes) {
                  if (
                    library !== before ||
                    leaving ||
                    active !== win ||
                    parent.isDestroyed()
                  )
                    throw Error("配置已变化，请重新打开模型设置。");
                  return persist(profiles, routes);
                },
              });
            } finally {
              editingModels = false;
            }
          },
        );
        win.webContents.ipc.handle(
          "ask",
          (e, messages: ChatMessages, sampling?: Sampling) => {
            if (e.senderFrame !== win.webContents.mainFrame)
              throw Error("仅写作台可调用模型");
            if (practice) throw Error("练习模式不会调用模型。");
            return routed(library, "创作", (p, fallback) =>
              measure(fallback ? "创作 · 备用" : "创作", p.model, (observe) =>
                complete(
                  connection(p),
                  signalFor(modelTimeoutMs),
                  messages,
                  observe,
                  combinedSampling(p.sampling, sampling),
                ),
              ),
            );
          },
        );
        const editor = win.webContents;
        const fanDesk = fanService({
          store: () => author,
          source: serialSource,
          profiles: () => library,
          active: () =>
            active === win &&
            !leaving &&
            !tools.inBook() &&
            !lifetime.signal.aborted,
          run: (p, messages, sampling, signal, stats) =>
            measure(
              "连载读者评论",
              p.model,
              async (observe) => {
                const text = await complete(
                  connection(p),
                  AbortSignal.any([signal, signalFor(modelTimeoutMs)]),
                  messages,
                  observe,
                  sampling,
                );
                return parseFanPosts(text);
              },
              stats,
            ),
        });
        win.on("closed", fanDesk.clear);
        ipc.handle("serial-fans", (e, request: FanRequest) =>
          e.senderFrame === win.webContents.mainFrame && !practice
            ? fanDesk.request(request)
            : { error: "请在当前账号的书架操作。" },
        );
        const chats = chatStore(dir);
        editor.ipc.on("draftLoad", (e, id, chapter) => {
          const data =
            e.senderFrame === editor.mainFrame
              ? draftStore(dir, chapter, validDrafts).load(id)
              : null;
          e.returnValue = data === undefined ? { missing: true } : { data };
        });
        editor.ipc.on("draftSave", (e, id, chapter, data) => {
          e.returnValue =
            e.senderFrame === editor.mainFrame &&
            draftStore(dir, chapter, validDrafts).save(id, data);
        });
        const requests = chatRequests(
          (messages, signal, sampling) =>
            modelFetch(
              connection(routeFor(library, "对话")),
              signal,
              messages,
              true,
              sampling,
            ),
          (id, delta) => {
            if (!editor.isDestroyed()) editor.send("chatChunk", id, delta);
          },
        );
        editor.ipc.on("chatLoad", (e, id) => {
          const data =
            e.senderFrame === editor.mainFrame ? chats.load(id) : null;
          // Never send a bare undefined through synchronous IPC.
          e.returnValue = data === undefined ? { missing: true } : { data };
        });
        editor.ipc.on("chatSave", (e, id, data) => {
          e.returnValue =
            e.senderFrame === editor.mainFrame && chats.save(id, data);
        });
        editor.ipc.handle("quick-export", async (e, command: QuickEdit) => {
          if (e.senderFrame !== editor.mainFrame)
            throw Error("仅写作台可导出指令。");
          const content = commandFile(command);
          const { filePath } = await dialog.showSaveDialog(win, {
            defaultPath: command.name.replace(/[\\/:*?"<>|]/g, "_") + ".json",
            filters: [{ name: "快捷改稿指令", extensions: ["json"] }],
          });
          if (!filePath) return false;
          const output = path.join(
            fs.realpathSync(path.dirname(filePath)),
            path.basename(filePath),
          );
          const rel = path.relative(
            fs.realpathSync(app.getPath("userData")),
            output,
          );
          if (!path.isAbsolute(rel) && !rel.startsWith(".." + path.sep))
            throw Error("请选择应用数据目录以外的位置。");
          fs.writeFileSync(output, content, { flag: "wx" });
          return true;
        });
        editor.ipc.handle(
          "chatAsk",
          async (e, id, messages, task, sampling, profile) => {
            const stats: Usage = {};
            let usedModel = "",
              applied: Sampling = {};
            if (e.senderFrame !== editor.mainFrame)
              throw Error("仅主窗口可发起对话");
            try {
              if (practice) throw Error("练习模式不会调用模型。");
              const label = [
                "模拟读者",
                "小说分析",
                "剧情提取",
                "连续性审查",
                "人物提取",
                "局部改写",
                "协同改稿",
                "故事记忆",
                "对话摘要",
                "人格完善",
                "AI 补查",
              ].includes(task)
                ? task
                : "对话";
              const override = (label === "协同改稿" || label === "局部改写") && profile;
              if (override && !library.profiles.some((p) => p.id === override))
                throw Error("指定的模型配置已移除，请重新选择。");
              const config = override
                ? {
                    ...library,
                    routes: { ...library.routes, creation: override },
                  }
                : library;
              const text = await routed(config, label, (p, fallback) => {
                usedModel = p.model;
                applied = combinedSampling(
                  p.sampling,
                  task === "对话" ? sampling : undefined,
                );
                return measure(
                  fallback ? label + " · 备用" : label,
                  p.model,
                  (observe) =>
                    requests.ask(
                      id,
                      messages,
                      observe,
                      applied,
                      (input, signal, params) =>
                        modelFetch(
                          connection(p),
                          AbortSignal.any([signal, lifetime.signal]),
                          input,
                          true,
                          params,
                        ),
                    ),
                  stats,
                );
              });
              return {
                text,
                usage: stats,
                model: usedModel,
                sampling: applied,
              };
            } catch (e) {
              return {
                error: e instanceof Error ? e.message : "对话请求失败",
                usage: stats,
                model: usedModel,
                sampling: applied,
              };
            }
          },
        );
        editor.ipc.on("chatStop", (e, id) => {
          if (e.senderFrame === editor.mainFrame) requests.stop(id);
        });
        editor.on("did-start-loading", requests.stopAll);
        editor.on("render-process-gone", requests.stopAll);
        editor.on("destroyed", requests.stopAll);
        if (practice) {
          editor.setWindowOpenHandler(() => ({ action: "deny" }));
          editor.on("will-navigate", (e) => e.preventDefault());
          editor.session.setPermissionRequestHandler((_w, _p, done) =>
            done(false),
          );
          try {
            await win.loadFile(path.join(__dirname, "index.html"));
          } catch (error) {
            if (!win.isDestroyed()) win.destroy();
            throw error;
          }
        } else await display(win, "index.html");
        return win;
      }
      let automatic: LibrarySession | undefined;
      try {
        automatic = store.automatic();
      } catch {
        /* Another account can still sign in. */
      }
      if (automatic) await showWorkspace(automatic);
      else await showLogin();
    })
    .catch((e) => {
      dialog.showErrorBox("无法启动，请检查本地文件", String(e));
      app.quit();
    });
