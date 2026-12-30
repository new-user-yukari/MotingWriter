import { app, BrowserWindow, dialog, screen } from "electron";
import path from "node:path";
import fs from "node:fs";
import { readCheck, type CheckPack } from "../proof/checkPacks";
import { presetFile, type PromptPreset } from "../ai/prompts/prompts";
import {
  plugins,
  type ToolAction,
  type ToolId,
  type ToolView,
} from "../tools/plugins";

// Only the editor owns a manuscript. Tool windows receive scoped views and send
// changes back to that editor, never reading or saving a second copy of the book.
export function installToolWindows(
  owner: BrowserWindow,
  getUsage: () => import("../ai/models/usage").UsageLog,
  practiceCourse?: import("../tutorial/tutorial").Course,
  showGuide?: (topic?: unknown) => void,
) {
  const windows = new Map<ToolId, BrowserWindow>();
  const editor = owner.webContents;
  let session = "";
  function closeAll() {
    session = "";
    const children = Array.from(windows.values());
    windows.clear();
    for (const child of children) if (!child.isDestroyed()) child.destroy();
  }
  // A late teardown from an earlier writer must not close the next book's windows.
  editor.ipc.on("start-tools", (e, token: string) => {
    if (e.senderFrame !== editor.mainFrame || !token || token === session)
      return;
    closeAll();
    session = token;
  });
  editor.ipc.on("close-tools", (_, token: string) => {
    if (token && token === session) closeAll();
  });
  editor.ipc.on("close-draft", () => windows.get("draft")?.destroy());
  editor.ipc.on("close-editors", () => {
    for (const [id, child] of windows) if (id !== "history") child.destroy();
  });
  editor.on("did-start-loading", closeAll);
  owner.on("closed", closeAll);
  editor.ipc.on("tool-view", (_, state: ToolView) => {
    const child = windows.get(state.id);
    if (practiceCourse) state.practiceCourse = practiceCourse;
    if (child && !child.isDestroyed()) child.webContents.send("view", state);
  });
  editor.ipc.on("open-tool", (_, id: ToolId) => {
    // The shelf can manage account libraries without acquiring a writing session.
    if (
      (!session && id !== "prompts" && id !== "personas") ||
      !Object.hasOwn(plugins, id)
    )
      return;
    const current = windows.get(id);
    if (current && !current.isDestroyed()) {
      if (current.isMinimized()) current.restore();
      current.show();
      current.focus();
      return;
    }
    const notebook = [
      "cast",
      "lore",
      "ideas",
      "history",
      "find",
      "chat",
      "memory",
      "studio",
      "plot",
      "draft",
      "prompts",
      "personas",
    ].includes(id);
    const modal = id === "prompts" || id === "personas";
    const large = ["words", "outline", "notes"].includes(id);
    const bounds = owner.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    const [w, h] =
      id === "words" || id === "notes"
        ? [960, 720]
        : id === "plot" || id === "cast"
          ? [1160, 800]
          : id === "studio"
            ? [1090, 790]
            : id === "personas"
              ? [1000, 720]
              : id === "prompts"
                ? [1080, 780]
                : id === "lore" || id === "draft" || id === "chat"
                  ? [1240, 840]
                  : notebook
                    ? [960, 700]
                    : large
                      ? [760, 630]
                      : id === "alarm" || id === "lock"
                        ? [568, 536]
                        : [568, 460];
    const width = Math.min(w, area.width),
      height = Math.min(h, area.height);
    const x = Math.round(bounds.x + (bounds.width - width) / 2),
      y = Math.round(bounds.y + (bounds.height - height) / 2);
    const child = new BrowserWindow({
      icon: path.join(__dirname, "moting.ico"),
      parent: owner,
      modal,
      show: false,
      width,
      height,
      x: Math.max(area.x, Math.min(x, area.x + area.width - width)),
      y: Math.max(area.y, Math.min(y, area.y + area.height - height)),
      minWidth: Math.min(width, notebook ? 700 : large ? 500 : 440),
      minHeight: Math.min(height, notebook ? 480 : large ? 420 : 385),
      backgroundColor: "#fafbf8",
      title: `${plugins[id][1]} · 墨汀`,
      webPreferences: {
        session: editor.session,
        preload: path.join(__dirname, "toolPreload.cjs"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    windows.set(id, child);
    const contents = child.webContents;
    if (showGuide)
      contents.ipc.on("tutorial-center", (event, topic) => {
        if (
          event.senderFrame === contents.mainFrame &&
          windows.get(id) === child
        )
          showGuide(topic);
      });
    if (id === "prompts" || id === "words")
      contents.ipc.handle(
        id === "prompts" ? "export-preset" : "export-check",
        async (e, p: PromptPreset | CheckPack) => {
          if (e.senderFrame !== contents.mainFrame) throw Error("工具窗口无效");
          const data =
            id === "prompts"
              ? presetFile(p as PromptPreset)
              : JSON.stringify(readCheck(p), null, 2);
          const { filePath } = await dialog.showSaveDialog(child, {
            defaultPath: p.name.replace(/[\\/:*?"<>|]/g, "_") + ".json",
            filters: [
              {
                name: id === "prompts" ? "墨汀 提示词预设" : "墨汀 检查扩展",
                extensions: ["json"],
              },
            ],
          });
          if (!filePath) return false;
          if (path.extname(filePath).toLowerCase() !== ".json")
            throw Error("请选择 JSON 文件。");
          const target = path.join(
            fs.realpathSync(path.dirname(filePath)),
            path.basename(filePath),
          );
          const relative = path.relative(
            fs.realpathSync(app.getPath("userData")),
            target,
          );
          if (
            !path.isAbsolute(relative) &&
            !relative.startsWith(".." + path.sep)
          )
            throw Error("请选择应用数据目录以外的位置。");
          const temp = target + "." + crypto.randomUUID() + ".tmp";
          fs.writeFileSync(temp, data, { flag: "wx", flush: true });
          fs.renameSync(temp, target);
          return true;
        },
      );
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", (e) => e.preventDefault());
    if (id === "chat")
      contents.ipc.on("usage-info", (e) => {
        e.returnValue = getUsage();
      });
    contents.ipc.once("ready", () => {
      if (
        !editor.isDestroyed() &&
        windows.get(id) === child &&
        !child.isDestroyed()
      )
        editor.send("tool-event", id, { type: "ready" });
    });
    contents.ipc.once("present", () => {
      if (child.isDestroyed() || windows.get(id) !== child) return;
      if (
        modal ||
        id === "cast" ||
        id === "memory" ||
        id === "studio" ||
        id === "plot"
      ) {
        // Route the native close button and Alt+F4 through the same unsaved-edits dialog.
        child.on("close", (event) => {
          if (contents.isDestroyed() || contents.isCrashed()) return;
          event.preventDefault();
          contents.send("close-request");
        });
        contents.ipc.once("confirm-close", () => child.destroy());
      }
      child.show();
    });
    contents.ipc.on("action", (_, action: ToolAction) => {
      if (editor.isDestroyed() || windows.get(id) !== child) return;
      // Share the existing local source navigator with work-mode citations.
      editor.send(
        "tool-event",
        id === "chat" && action.type === "goSource" ? "find" : id,
        action,
      );
      if (
        (id === "chat" &&
          action.type === "chat" &&
          (action.action.op === "coedit" || action.action.op === "workEdit")) ||
        (id === "notes" &&
          ((action.type === "review" && action.op === "go") ||
            (action.type === "annotation" &&
              action.op === "locate" &&
              action.fromReview))) ||
        (id === "cast" && action.type === "cast" && action.op === "locate") ||
        (id === "words" &&
          (action.type === "proofJump" ||
            (action.type === "proofReview" && action.edit))) ||
        (id === "plot" &&
          action.type === "plot" &&
          (action.op === "locate" || action.op === "evidence")) ||
        (id === "find" &&
          action.type === "goSource" &&
          ["正文", "粗稿"].includes(action.row.kind))
      ) {
        child.minimize();
        owner.focus();
        return;
      }
      if (
        (action.type === "annotation" && action.op === "locate") ||
        action.type === "jump" ||
        action.type === "locate" ||
        (id === "chat" &&
          action.type === "chat" &&
          (action.action.op === "locate" ||
            action.action.op === "annotate" ||
            action.action.op === "findComment")) ||
        (!!practiceCourse && id === "chat" &&
          ((action.type === "chat" && action.action.op === "configure") ||
           (action.type === "creation" && action.command === "configure")))
      ) {
        child.close();
        owner.focus();
      }
    });
    child.on("closed", () => {
      if (windows.get(id) !== child) return;
      windows.delete(id);
      if (!editor.isDestroyed())
        editor.send("tool-event", id, { type: "closed" });
    });
    void child.loadFile(path.join(__dirname, "tool.html")).catch((error) => {
      if (child.isDestroyed()) return;
      child.destroy();
      dialog.showErrorBox("无法打开工具", String(error));
    });
  });
  return {
    modelParent: (id: ToolId) => windows.get(id),
    inBook: () => !!session,
    notifyUsage: () => {
      const child = windows.get("chat");
      if (child && !child.isDestroyed())
        child.webContents.send("usage-update", getUsage());
    },
  };
}
