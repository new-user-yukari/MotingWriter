import { contextBridge, ipcRenderer as ipc } from "electron";
import type { ToolAction, ToolView } from "../tools/plugins";
const tool = {
  tutorialCenter: (topic?: import("../tutorial/helpTopics").HelpTopic) =>
    ipc.send("tutorial-center", topic),
  listen: (receive: (view: ToolView) => void) => {
    ipc.on("view", (_, view: ToolView) => receive(view));
    ipc.send("ready");
  },
  usage: (): import("../ai/models/usage").UsageLog => ipc.sendSync("usage-info"),
  onUsage: (cb: (log: import("../ai/models/usage").UsageLog) => void) => {
    const handle = (
      _: Electron.IpcRendererEvent,
      log: import("../ai/models/usage").UsageLog,
    ) => cb(log);
    ipc.on("usage-update", handle);
    return () => {
      ipc.off("usage-update", handle);
    };
  },
  exportCheck: (pack: import("../proof/checkPacks").CheckPack): Promise<boolean> =>
    ipc.invoke("export-check", pack),
  exportPreset: (p: import("../ai/prompts/prompts").PromptPreset): Promise<boolean> =>
    ipc.invoke("export-preset", p),
  present: () => ipc.send("present"),
  onCloseRequest: (receive: () => void) => {
    const handle = () => receive();
    ipc.on("close-request", handle);
    return () => {
      ipc.off("close-request", handle);
    };
  },
  confirmClose: () => ipc.send("confirm-close"),
  send: (action: ToolAction) => ipc.send("action", action),
};
contextBridge.exposeInMainWorld("tool", tool);
declare global {
  interface Window {
    tool: typeof tool;
  }
}
