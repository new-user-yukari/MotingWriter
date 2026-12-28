import { validRevisionDesk } from "../revision/reviewDesk";
import { validWriting } from "../editor/writingStats";
import { validStage } from "../editor/chapterProgress";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import type { Book, Chapter, Manuscript } from "../library/shelf";
import {
  reasons,
  itemNames,
  type Reason,
  type Deleted,
  type Version,
} from "../revision/revisions";

export const bookId = /^book(-[a-f0-9-]{36})?$/;
function isManuscript(value: Manuscript) {
  return value?.body?.type === "doc" && typeof value.text === "string";
}
export function validChapter(c: Chapter) {
  return (
    isManuscript(c) &&
    validStage(c) &&
    (c.rough === undefined || isManuscript(c.rough))
  );
}
// The filename is the index. A damaged snapshot never makes its neighbours unreadable.
export function parseVersion(key: string): Version | undefined {
  const match = /^(\d{13})-([a-z]+)(?:-([\w-]+))?\.gz$/.exec(key);
  if (!match || !Object.hasOwn(reasons, match[2])) return;
  const reason = match[2] as Reason;
  let target: Deleted | undefined;
  if (reason === "delete") {
    try {
      const [kind, id, title] = JSON.parse(
        Buffer.from(match[3], "base64url").toString(),
      );
      if (
        !Object.hasOwn(itemNames, kind) ||
        typeof id !== "string" ||
        typeof title !== "string"
      )
        return;
      target = { kind, id, title };
    } catch {
      return;
    }
  }
  return { key, at: +match[1], reason, target };
}
export function validLabels(data: unknown): data is Record<string, string> {
  return (
    !!data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Object.entries(data).every(
      ([key, label]) =>
        !!parseVersion(key) &&
        typeof label === "string" &&
        label.length <= 60 &&
        !!label.trim() &&
        !/[\x00-\x1f\x7f]/.test(label),
    )
  );
}
export function archive(root: string, id: string) {
  if (!bookId.test(id)) throw Error("无效书稿");
  const folder = path.join(root, "versions", id);
  const index = path.join(folder, "kept.json");
  function labels(): Record<string, string> {
    const file = fs.lstatSync(index, { throwIfNoEntry: false });
    if (!file) return {};
    if (!file.isFile()) throw Error("版本名称文件无法读取。");
    const data = JSON.parse(fs.readFileSync(index, "utf8"));
    if (!validLabels(data)) throw Error("版本名称文件损坏。");
    return data;
  }
  function keep(key: string, label: string | null) {
    if (
      typeof key !== "string" ||
      !parseVersion(key) ||
      !fs.lstatSync(path.join(folder, key), { throwIfNoEntry: false })?.isFile()
    )
      throw Error("找不到这个版本，请刷新重试。");
    const next = labels();
    if (label === null) delete next[key];
    else {
      if (typeof label !== "string") throw Error("无效的版本名。");
      next[key] = label.trim();
      if (!validLabels(next)) throw Error("版本名需为 1 至 60 个字符。");
    }
    const temp = path.join(folder, randomUUID() + ".tmp");
    fs.writeFileSync(temp, JSON.stringify(next), { flag: "wx", flush: true });
    try {
      fs.renameSync(temp, index);
    } catch (error) {
      fs.unlinkSync(temp);
      throw error;
    }
  }
  function list() {
    if (!fs.existsSync(folder)) return [];
    let kept: Record<string, string> | undefined;
    try {
      kept = labels();
    } catch {
      /* Retain all snapshots until the index is repaired. */
    }
    return fs
      .readdirSync(folder)
      .map(parseVersion)
      .filter((v): v is Version => !!v)
      .sort((a, b) => b.at - a.at)
      .map((v) =>
        !kept
          ? { ...v, labelsDamaged: true }
          : kept[v.key]
            ? { ...v, label: kept[v.key] }
            : v,
      );
  }
  function read(key: string): Book {
    if (!parseVersion(key)) throw Error("无效版本");
    const data = JSON.parse(
      gunzipSync(fs.readFileSync(path.join(folder, key))).toString(),
    );
    if (
      data.id !== id ||
      !data.chapters?.[data.index] ||
      !data.volumes?.length ||
      !validRevisionDesk(data.revisionDesk) ||
      !validWriting(data.writing) ||
      !data.chapters.every(
        (c: Book["chapters"][number]) => c.id && validChapter(c),
      )
    )
      throw Error("备份无法读取");
    return data;
  }
  function save(text: string, reason: Reason, target?: Deleted) {
    if (!Object.hasOwn(reasons, reason) || (reason === "delete") !== !!target)
      throw Error();
    const versions = list();
    const data = gzipSync(text, { level: 1 });
    if (reason === "auto" && versions.length) {
      try {
        if (fs.readFileSync(path.join(folder, versions[0].key)).equals(data))
          return;
      } catch {
        /* replace missing backup */
      }
    }
    const at = Math.max(Date.now(), (versions[0]?.at ?? 0) + 1);
    const info = target
      ? "-" +
        Buffer.from(
          JSON.stringify([target.kind, target.id, target.title.slice(0, 16)]),
        ).toString("base64url")
      : "";
    const key = `${at}-${reason}${info}.gz`;
    if (!parseVersion(key)) throw Error();
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, key);
    fs.writeFileSync(file + ".tmp", data, { flush: true });
    fs.renameSync(file + ".tmp", file);
    // Deletions have their own quota so regular backups never empty the bin.
    for (const v of versions
      .filter((v) => !v.label && !v.labelsDamaged && !!v.target === !!target)
      .slice(49)) {
      try {
        fs.unlinkSync(path.join(folder, v.key));
      } catch {
        /* retry on next save */
      }
    }
  }
  return { list, read, save, keep };
}
