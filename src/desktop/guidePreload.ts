import { contextBridge, ipcRenderer } from "electron";
import type { Course, TutorialAction, TutorialState } from "../tutorial/tutorial";
const tutorial = (
  action: TutorialAction,
  course: Course = "basic",
): Promise<TutorialState> => ipcRenderer.invoke("tutorial", action, course);
contextBridge.exposeInMainWorld("tutorial", tutorial);
function onGuideTopic(cb: (topic: string) => void) {
  const handle = (_: Electron.IpcRendererEvent, topic: string) => cb(topic);
  ipcRenderer.on("guide-topic", handle);
  ipcRenderer.send("guide-ready");
  return () => {
    ipcRenderer.off("guide-topic", handle);
  };
}
contextBridge.exposeInMainWorld("onGuideTopic", onGuideTopic);
declare global {
  interface Window {
    tutorial: typeof tutorial;
    onGuideTopic: typeof onGuideTopic;
  }
}
