import { BrowserWindow, screen } from "electron";
import path from "node:path";
import type { ModelView, ProfileInput, Routes } from "../ai/models/profiles";
import type { ModelInput, ProbeResult } from "../ai/models/modelClient";
import type { ModelTask } from "../ai/models/modelPicker";
import type { UsageLog } from "../ai/models/usage";

// Only this local settings page can probe an endpoint or edit profiles. A tool
// can ask the owner to show it, but has no access to the settings IPC handlers.
export async function openModelWindow(
  parent: BrowserWindow,
  task: ModelTask,
  api: {
    config: ModelView;
    usage: () => UsageLog;
    save: (profiles: ProfileInput[], routes: Routes) => ModelView;
    probe: (mode: "list" | "test", draft: ModelInput) => Promise<ProbeResult>;
    guide?: (topic?: unknown) => void;
  },
) {
  const area = screen.getDisplayMatching(parent.getBounds()).workArea;
  const win = new BrowserWindow({
    parent,
    modal: true,
    show: false,
    title: "模型设置 · 墨汀",
    icon: path.join(__dirname, "moting.ico"),
    width: Math.min(area.width, 1120),
    height: Math.min(area.height, 810),
    minWidth: Math.min(area.width, 820),
    minHeight: Math.min(area.height, 510),
    webPreferences: {
      session: parent.webContents.session,
      preload: path.join(__dirname, "modelPreload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.on("will-navigate", (e) => e.preventDefault());
  let saved: ModelView | undefined;
  const closed = new Promise<ModelView | undefined>((resolve) =>
    win.once("closed", () => resolve(saved)),
  );
  wc.ipc.on("configInfo", (e) => {
    if (e.senderFrame === wc.mainFrame) e.returnValue = api.config;
  });
  wc.ipc.on("usage-info", (e) => {
    if (e.senderFrame === wc.mainFrame) e.returnValue = api.usage();
  });
  wc.ipc.on("tutorial-center", (e, topic) => {
    if (e.senderFrame === wc.mainFrame) api.guide?.(topic);
  });
  wc.ipc.handle("models-save", (e, profiles, routes) => {
    if (e.senderFrame !== wc.mainFrame || saved)
      throw Error("请重新打开模型设置。");
    saved = api.save(profiles, routes);
    return saved;
  });
  wc.ipc.handle("probe", async (e, mode, input) => {
    if (e.senderFrame !== wc.mainFrame) throw Error("无法测试模型。");
    const result = await api.probe(mode, input);
    if (!win.isDestroyed()) wc.send("usage-update", api.usage());
    return result;
  });
  try {
    await win.loadFile(path.join(__dirname, "models.html"), {
      query: { task },
    });
    if (!win.isDestroyed()) win.show();
  } catch (e) {
    if (!win.isDestroyed()) win.destroy();
    throw e;
  }
  return closed;
}
