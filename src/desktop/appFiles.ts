import fs from "node:fs";
import path from "node:path";

// Keep one storage root for accounts, Electron sessions and the instance lock.
// An empty Electron-created directory is not evidence of an existing library.
export function profileDirectory(appData: string) {
  const current = path.join(appData, "MotingWriter");
  const previous = path.join(appData, "LoreWeaver");
  for (const file of ["accounts.json", "users", "manuscript"]) {
    for (const dir of [current, previous]) {
      if (fs.lstatSync(path.join(dir, file), { throwIfNoEntry: false }))
        return dir;
    }
  }
  return current;
}

export const projectExtension = ".mtw";
export const backupExtension = ".mtbak";
export const projectSaveFilters = [
  { name: "墨汀作品文件", extensions: ["mtw"] },
];
export const projectOpenFilters = [
  { name: "墨汀作品文件（含旧版）", extensions: ["mtw", "lw"] },
];
export const backupSaveFilters = [
  { name: "墨汀整库备份", extensions: ["mtbak"] },
];
export const backupOpenFilters = [
  { name: "墨汀整库备份（含旧版）", extensions: ["mtbak", "lwbak"] },
];

// A save dialog authorizes replacing only the path the author selected.
export function outputPath(file: string, kind: "project" | "backup") {
  const extension = kind === "project" ? projectExtension : backupExtension;
  const legacy = kind === "project" ? ".lw" : ".lwbak";
  const ext = path.extname(file).toLowerCase();
  if (ext === extension) return file;
  if (
    ext &&
    ext !== legacy &&
    (kind === "backup" || ext === backupExtension || ext === ".lwbak")
  )
    throw Error(`请保存为 ${extension} 文件。`);
  const target =
    (ext === legacy ? file.slice(0, -legacy.length) : file) + extension;
  if (fs.lstatSync(target, { throwIfNoEntry: false }))
    throw Error(`同名 ${extension} 文件已存在，请选择其他文件名。`);
  return target;
}
