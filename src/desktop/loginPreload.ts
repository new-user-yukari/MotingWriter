import { contextBridge, ipcRenderer as ipc } from "electron";
import type { LoginInfo, LoginRequest } from "../library/accounts";
const login = {
  reset: (name: string, code: string, password: string): Promise<string> =>
    ipc.invoke("reset-password", name, code, password),
  info: (): LoginInfo => ipc.sendSync("login-info"),
  submit: (request: LoginRequest): Promise<string> =>
    ipc.invoke("login-submit", request),
};
contextBridge.exposeInMainWorld("login", login);
declare global {
  interface Window {
    login: typeof login;
  }
}
