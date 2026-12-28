import { isHelpTopic, type HelpTopic } from "../tutorial/helpTopics";
import { BrowserWindow, dialog } from "electron";
import path from "node:path";
import { tutorialStore } from "../tutorial/tutorialStore";
import {
  courses,
  isCourse,
  type TutorialAction,
  type Course,
} from "../tutorial/tutorial";

export type Practice = {
  owner: BrowserWindow;
  store: ReturnType<typeof tutorialStore>;
};
export function installTutorial(
  owner: BrowserWindow,
  root: string,
  open: (folder: string, context: Practice) => Promise<BrowserWindow>,
) {
  let center: BrowserWindow | undefined,
    practice: BrowserWindow | undefined,
    busy = false;
  function focus(win: BrowserWindow) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  function bind(win: BrowserWindow) {
    win.webContents.ipc.handle(
      "tutorial",
      async (event, action: TutorialAction, course: Course = "basic") => {
        if (!isCourse(course)) throw Error("未知练习课程。");
        const store = tutorialStore(root, course);
        if (
          owner.isDestroyed() ||
          event.senderFrame !== win.webContents.mainFrame
        )
          throw Error("请重新打开教程中心。");
        if (action === "status") return store.status();
        if (busy) throw Error("正在准备练习，请稍候。");
        if (practice && !practice.isDestroyed()) {
          focus(practice);
          if (action !== "start") throw Error("请先关闭练习窗口。");
          return store.status();
        }
        busy = true;
        try {
          if (action === "remove" || action === "reset") {
            const reset = action === "reset";
            const { response } = await dialog.showMessageBox(win, {
              type: "warning",
              message: reset
                ? "将《雾港纪事》恢复为初始内容？"
                : "删除《雾港纪事》练习副本？",
              detail: `仅清除「${courses[course].name}」的练习修改、历史版本和进度。其他课程和正式书架不受影响。`,
              buttons: ["取消", reset ? "重置示例" : "删除练习"],
              defaultId: 0,
              cancelId: 0,
            });
            if (response === 1 && !owner.isDestroyed() && !win.isDestroyed()) {
              store.remove();
              if (reset) store.prepare();
            }
          } else if (action === "start" || action === "restart") {
            practice = await open(store.prepare(action === "restart"), {
              owner,
              store,
            });
            if (!practice.isDestroyed()) {
              practice.once("closed", () => {
                practice = undefined;
                if (center && !center.isDestroyed()) focus(center);
              });
              if (center && !center.isDestroyed()) center.hide();
              focus(practice);
            }
          } else throw Error("无效的教程操作。");
          return store.status();
        } finally {
          busy = false;
        }
      },
    );
  }
  bind(owner);
  owner.on("closed", () => {
    for (const child of [practice, center])
      if (child && !child.isDestroyed()) child.destroy();
  });
  let pending: HelpTopic | undefined,
    ready = false;
  function showGuide(topic?: unknown) {
    if (owner.isDestroyed() || busy) return;
    if (topic !== undefined && !isHelpTopic(topic)) return;
    if (practice && !practice.isDestroyed()) return focus(practice);
    if (center && !center.isDestroyed()) {
      if (topic) {
        if (!ready) pending = topic;
        else center.webContents.send("guide-topic", topic);
      }
      return focus(center);
    }
    pending = topic;
    ready = false;
    const win = new BrowserWindow({
      parent: owner,
      show: false,
      icon: path.join(__dirname, "moting.ico"),
      title: "教程中心 · 墨汀",
      width: 960,
      height: 720,
      minWidth: 730,
      minHeight: 510,
      backgroundColor: "#f5f7f3",
      webPreferences: {
        session: owner.webContents.session,
        preload: path.join(__dirname, "guidePreload.cjs"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    center = win;
    bind(win);
    win.webContents.ipc.on("guide-ready", (event) => {
      if (event.senderFrame !== win.webContents.mainFrame || center !== win)
        return;
      ready = true;
      if (pending) {
        win.webContents.send("guide-topic", pending);
        pending = undefined;
      }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.once("closed", () => {
      if (center === win) center = undefined;
    });
    void win
      .loadFile(path.join(__dirname, "guide.html"))
      .then(() => {
        if (!win.isDestroyed()) focus(win);
      })
      .catch(() => {
        if (!win.isDestroyed()) {
          win.destroy();
          dialog.showErrorBox("教程中心", "加载失败，请检查客户端文件。");
        }
      });
  }
  owner.webContents.ipc.on("tutorial-center", (event, topic) => {
    if (event.senderFrame === owner.webContents.mainFrame) showGuide(topic);
  });
  return showGuide;
}
