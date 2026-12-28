import {
  dialog,
  shell,
  type BrowserWindow,
  type IpcMainInvokeEvent,
} from "electron";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  backupLabels,
  selection,
  selectPersonal,
  type BackupRequest,
  type BackupGroup,
} from "./backupTypes";
import {
  openAccount,
  describeBackup,
  packAccount,
  applyAccount,
  type Contents,
  type LocalAccount,
} from "./accountBackup";
import {
  checkDir,
  limit,
  readItems,
  writePackage,
  validateItem,
} from "./libraryBackup";
import {
  backupSaveFilters,
  backupOpenFilters,
  backupExtension,
  outputPath,
} from "../desktop/appFiles";
import type { Profiles } from "../ai/models/profiles";

export function backupService(
  win: BrowserWindow,
  root: string,
  version: string,
  ready: () => boolean,
  external: (file: string) => void,
  snapshot: (groups: BackupGroup[]) => LocalAccount,
  models: () => Profiles,
  refresh: (
    groups: BackupGroup[],
    result: ReturnType<typeof applyAccount>,
  ) => void,
) {
  const ipc = win.webContents.ipc;
  const folder = path.join(path.dirname(root), "restore-points");
  function recoveryDir() {
    if (!checkDir(folder)) fs.mkdirSync(folder);
    return folder;
  }
  function assertShelf(e: IpcMainInvokeEvent) {
    if (
      win.isDestroyed() ||
      e.senderFrame !== win.webContents.mainFrame ||
      !ready()
    )
      throw Error("请在当前账号的书架操作。");
  }
  let preview:
    | {
        ticket: string;
        archive: Contents;
        plan?: {
          groups: BackupGroup[];
          progress?: LocalAccount["progress"];
          calls?: number;
        };
      }
    | undefined;
  let busy = false;
  let committed = "";
  ipc.on("backup-reload", (e, ticket: string) => {
    if (
      !committed ||
      ticket !== committed ||
      win.isDestroyed() ||
      e.senderFrame !== win.webContents.mainFrame ||
      !ready()
    )
      return;
    committed = "";
    win.webContents.reload();
  });
  win.webContents.on("did-start-loading", () => {
    committed = "";
    preview = undefined;
  });
  async function exclusive<T>(e: IpcMainInvokeEvent, job: () => Promise<T>) {
    assertShelf(e);
    if (busy) throw Error("上一次操作尚未完成。");
    busy = true;
    try {
      return await job();
    } finally {
      busy = false;
    }
  }
  ipc.handle("backup-folder", (e) => {
    assertShelf(e);
    return shell.openPath(recoveryDir());
  });
  ipc.handle("backup-export", (e, request: BackupRequest) =>
    exclusive(e, async () => {
      const groups = selection(request.groups);
      const { filePath } = await dialog.showSaveDialog(win, {
        title: "备份所选项目",
        filters: backupSaveFilters,
        defaultPath: `墨汀-${new Date().toISOString().slice(0, 10)}${backupExtension}`,
      });
      if (!filePath) return "";
      assertShelf(e);
      const target = outputPath(filePath, "backup");
      external(target);
      writePackage(
        root,
        target,
        packAccount(root, request, snapshot(groups), version),
      );
      return target;
    }),
  );
  ipc.handle("backup-preview", (e) =>
    exclusive(e, async () => {
      if (preview?.plan) throw Error("请先完成当前恢复。");
      preview = undefined;
      const { filePaths } = await dialog.showOpenDialog(win, {
        title: "选择备份并预览",
        filters: backupOpenFilters,
        properties: ["openFile"],
      });
      if (!filePaths.length) return null;
      assertShelf(e);
      const file = filePaths[0],
        stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.size > limit)
        throw Error("备份过大或文件无效。");
      const archive = openAccount(fs.readFileSync(file));
      const ticket = randomUUID();
      // Keep exactly the validated contents until the user confirms or cancels.
      preview = { ticket, archive };
      return { ...describeBackup(archive), file: path.basename(file), ticket };
    }),
  );
  ipc.handle("backup-cancel", (e, ticket) => {
    assertShelf(e);
    if (preview?.ticket === ticket) preview = undefined;
  });
  ipc.handle("backup-prepare", (e, ticket: string, request: BackupRequest) =>
    exclusive(e, async () => {
      const current = preview;
      if (!current || current.ticket !== ticket || current.plan)
        throw Error("预览已过期，请重新选择文件。");
      const { archive } = current;
      const groups = selection(request.groups, archive.meta.groups);
      const warning = [
        groups.map((k) => backupLabels[k]).join("、"),
        groups.includes("books") &&
          (describeBackup(archive).books
            ? "书稿库会整体替换，包括当前作品、历史版本、预设和对话。"
            : "此备份的书稿库为空，继续将清空当前书架。"),
        groups.includes("models") &&
          "仅相同编号和地址的接口沿用本机密钥。请核实接口地址后再发送书稿。",
        "恢复前先备份所选项目。若原书稿损坏，将单独保留原始文件。未选择的项目不变。",
      ]
        .filter(Boolean)
        .join("\n");
      const answer = await dialog.showMessageBox(win, {
        type: "warning",
        message: "确认替换当前账号的所选数据？",
        detail: warning,
        buttons: ["取消", "备份并恢复"],
        defaultId: 0,
        cancelId: 0,
      });
      if (answer.response !== 1) return null;
      assertShelf(e);
      if (preview !== current) throw Error("请重新预览备份。");
      const local = snapshot(groups);
      const base = path.join(
        recoveryDir(),
        `恢复前-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`,
      );
      let before = base + backupExtension;
      // A damaged book cannot go into a validated archive. Keep a raw copy so
      // a corrupt local manuscript never prevents restoring a healthy backup.
      let data: Buffer | undefined;
      try {
        data = packAccount(root, request, local, version);
      } catch (error) {
        if (!groups.includes("books")) throw error;
        const originals = readItems(root);
        if (
          !originals.some((item) => {
            try {
              validateItem(item, "LoreWeaver");
              return false;
            } catch {
              return true;
            }
          })
        )
          throw error;
        const rest = groups.filter((k) => k !== "books");
        if (rest.length)
          data = packAccount(
            root,
            { ...request, groups: rest },
            local,
            version,
          );
        fs.mkdirSync(base);
        for (const item of originals) {
          const target = path.join(base, item.name);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, item.bytes, { flag: "wx", flush: true });
        }
        before =
          (data ? before + "\n" : "") + "损坏的书稿库已按原文件保留在 " + base;
      }
      if (data) {
        writePackage(root, base + backupExtension, data);
        if (!fs.readFileSync(base + backupExtension).equals(data))
          throw Error("恢复点写入校验失败，已取消恢复。");
      }
      current.plan = {
        groups,
        progress: local.progress,
        calls: local.usage?.calls,
      };
      return {
        personal: selectPersonal(archive.meta.personal, groups),
        before,
      };
    }),
  );
  ipc.handle("backup-commit", (e, ticket: string) => {
    assertShelf(e);
    const current = preview;
    if (!current || current.ticket !== ticket || !current.plan || busy)
      throw Error("恢复确认已失效。");
    preview = undefined;
    const { groups, progress, calls } = current.plan;
    const now = snapshot(groups);
    if (progress !== now.progress || calls !== now.usage?.calls)
      throw Error("备份后账号数据有变化，请重新确认。");
    const result = applyAccount(root, current.archive, groups, models());
    refresh(groups, result);
    committed = ticket;
    return true;
  });
}
