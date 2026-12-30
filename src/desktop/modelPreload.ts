import { contextBridge, ipcRenderer as ipc } from "electron";
// Deliberately omit manuscript, account and generation methods here.
const bridge: Pick<
  typeof window.desk,
  "config" | "saveModels" | "probe" | "usage" | "onUsage" | "tutorialCenter"
> = {
  config: () => ipc.sendSync("configInfo"),
  saveModels: (profiles, routes) => ipc.invoke("models-save", profiles, routes),
  probe: (mode, draft) => ipc.invoke("probe", mode, draft),
  usage: () => ipc.sendSync("usage-info"),
  onUsage: (cb) => {
    const notify = (
      _: Electron.IpcRendererEvent,
      log: import("../ai/models/usage").UsageLog,
    ) => cb(log);
    ipc.on("usage-update", notify);
    return () => {
      ipc.off("usage-update", notify);
    };
  },
  tutorialCenter: (topic) => ipc.send("tutorial-center", topic),
};
contextBridge.exposeInMainWorld("desk", bridge);
