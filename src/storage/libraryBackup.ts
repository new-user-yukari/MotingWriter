import { validRevisionDesk } from "../revision/reviewDesk";
import { validAuthor, type Author } from "../author/author";
import { validWriting } from "../editor/writingStats";
import fs from "node:fs";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash, randomUUID } from "node:crypto";
import type { Book } from "../library/shelf";
import {
  archive,
  bookId,
  validChapter,
  validLabels,
  parseVersion,
} from "./archive";
import { loadLibrary } from "../ai/chat/chatModel";
import { validDrafts } from "../ai/creation/drafts";
import { personaState } from "../ai/prompts/personaStore";
import { promptState } from "../ai/prompts/promptStore";
import { checkCommands } from "../ai/creation/quickEdits";
import { validBatchLog } from "../ai/chat/batchWriting";
import { validWorkLog } from "../ai/chat/workData";
import { validCast } from "../story/cast";
import { validPlot } from "../story/plot";
import { validStudio } from "../story/studio";
import { validMemories } from "../story/memory";

const allowed =
  /^(?:(?:book(?:-[a-f0-9-]{36})?|prompts|personas)\.json|chats\/book(?:-[a-f0-9-]{36})?\.json|drafts\/book(?:-[a-f0-9-]{36})?\.[a-f0-9]{64}\.json|versions\/book(?:-[a-f0-9-]{36})?\/(?:kept\.json|\d{13}-[a-z]+(?:-[\w-]+)?\.gz))$/;
export const limit = 384 * 1024 * 1024;
export type Item = { name: string; bytes: Buffer };
const digest = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
export function checkDir(folder: string) {
  const stat = fs.lstatSync(folder, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory())
    throw Error("书稿目录包含非普通目录，操作已取消。");
  return !!stat;
}
export function ownedBy(name: string, id: string) {
  return (
    name === `${id}.json` ||
    name === `chats/${id}.json` ||
    name.startsWith(`drafts/${id}.`) ||
    name.startsWith(`versions/${id}/`)
  );
}
function names(root: string, id?: string) {
  const result: string[] = [];
  function walk(rel: string) {
    const folder = path.join(root, rel);
    if (!checkDir(folder)) return;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const key = rel ? rel + "/" + entry.name : entry.name;
      if (!rel && key.endsWith(".json.pending")) {
        const owner = key.slice(0, -".json.pending".length);
        if (bookId.test(owner) && (!id || id === owner))
          throw Error(
            "有尚未合并的自动保存记录，请在写作台保存或重新打开书架再试。",
          );
      }
      if (
        id &&
        ![
          "versions",
          "chats",
          "drafts",
          `versions/${id}`,
          "prompts.json",
          "personas.json",
        ].includes(key) &&
        !ownedBy(key, id)
      )
        continue;
      if (
        ["versions", "chats", "drafts"].includes(key) ||
        (rel === "versions" && bookId.test(entry.name))
      )
        walk(key);
      else if (allowed.test(key)) {
        if (!entry.isFile() || entry.isSymbolicLink())
          throw Error("书稿目录包含链接，操作已取消。");
        result.push(key);
      }
    }
  }
  walk("");
  return result;
}
function checkBook(b: Book) {
  if (
    typeof b.title !== "string" ||
    (b.summary !== undefined && typeof b.summary !== "string") ||
    (b.tags !== undefined &&
      (!Array.isArray(b.tags) ||
        !b.tags.every((t) => typeof t === "string"))) ||
    (b.collections !== undefined &&
      ![b.collections.world, b.collections.people, b.collections.ideas].every(
        (list) =>
          Array.isArray(list) &&
          list.every(
            (e) =>
              typeof e?.id === "string" &&
              typeof e.title === "string" &&
              typeof e.content === "string",
          ),
      )) ||
    (b.cover !== undefined &&
      b.cover !== "" &&
      (typeof b.cover !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,/i.test(b.cover))) ||
    (b.workOrigin !== undefined &&
      (typeof b.workOrigin !== "string" || !bookId.test(b.workOrigin))) ||
    !Array.isArray(b.volumes) ||
    !b.volumes.length ||
    !b.volumes.every(
      (v) => typeof v?.id === "string" && v.id && typeof v.title === "string",
    ) ||
    new Set(b.volumes.map((v) => v.id)).size !== b.volumes.length ||
    new Set(b.chapters.map((c) => c.id)).size !== b.chapters.length ||
    !b.chapters.every(
      (c) =>
        typeof c.id === "string" &&
        c.id &&
        typeof c.title === "string" &&
        b.volumes!.some((v) => v.id === c.volume),
    )
  )
    throw Error("书名、封面或卷章资料无效，无法导入这部作品。");
}
export function validateItem({ name, bytes }: Item, format: PackageFormat) {
  try {
    if (name.startsWith("versions/") && name.endsWith("/kept.json")) {
      if (
        !validLabels(
          JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
        )
      )
        throw Error();
      return;
    }
    const version = name.startsWith("versions/");
    const raw = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        version ? gunzipSync(bytes, { maxOutputLength: limit }) : bytes,
      ),
    );
    if (name === "author.json") {
      if (format !== "LoreWeaver" || !validAuthor(raw)) throw Error();
    } else if (name === "prompts.json")
      promptState("book", raw, undefined, () => {});
    else if (name === "personas.json")
      personaState("book", raw, undefined, () => {});
    else if (name.startsWith("drafts/") || name.startsWith("chats/")) {
      const draft = name.startsWith("drafts/");
      if (!draft && raw.chapterId !== undefined) throw Error();
      if (!bookId.test(raw.bookId) || raw.version !== 1 || !raw.data)
        throw Error();
      if (draft) {
        if (
          typeof raw.chapterId !== "string" ||
          !raw.chapterId ||
          name !==
            `drafts/${raw.bookId}.${digest(Buffer.from(raw.chapterId))}.json` ||
          !validDrafts(raw.data)
        )
          throw Error();
      } else if (name !== `chats/${raw.bookId}.json` || !loadLibrary(raw.data))
        throw Error();
    } else {
      const id = version ? name.split("/")[1] : name.slice(0, -5);
      if (format === "LoreWeaverProject") {
        if (raw.id !== id || (version && !parseVersion(name.split("/")[2])))
          throw Error();
        checkBook(raw);
      }
      if (
        (raw.id !== undefined && raw.id !== id) ||
        !Number.isSafeInteger(raw.index) ||
        !Array.isArray(raw.chapters) ||
        !raw.chapters[raw.index] ||
        !raw.chapters.every(validChapter) ||
        (raw.quickEdits !== undefined && !!checkCommands(raw.quickEdits)) ||
        !validRevisionDesk(raw.revisionDesk) ||
        !validWriting(raw.writing) ||
        !validWorkLog(raw.workLog) ||
        !validBatchLog(raw.batchEdit) ||
        !validCast(raw.cast) ||
        !validPlot(raw.plot) ||
        !validStudio(raw.studio) ||
        !validMemories(raw.memories)
      )
        throw Error();
    }
  } catch {
    throw Error("备份中的数据无法验证，已取消操作。文件 " + name);
  }
}
export function readItems(root: string, id?: string, includePreset = true) {
  let total = 0;
  return names(root, id)
    .filter((name) => !id || includePreset || name !== "prompts.json")
    .map((name) => {
      const file = path.join(root, name);
      total += fs.statSync(file).size;
      if (total > limit * 0.7)
        throw Error(
          id
            ? "作品过大，请先手动备份书稿目录。"
            : "整库过大，请先手动备份书稿目录。",
        );
      return { name, bytes: fs.readFileSync(file) };
    });
}
type PackageFormat = "LoreWeaver" | "LoreWeaverProject";
export function packItems(
  entries: Item[],
  format: PackageFormat,
  metadata?: Buffer,
) {
  if (!entries.length && !metadata) throw Error("暂时没有可备份的数据。");
  const items = entries.map((item) => {
    validateItem(item, format);
    return {
      name: item.name,
      body: item.bytes.toString("base64"),
      hash: digest(item.bytes),
    };
  });
  if (metadata) {
    if (format !== "LoreWeaver") throw Error("单书不支持账号备份资料。");
    items.unshift({
      name: "backup.json",
      body: metadata.toString("base64"),
      hash: digest(metadata),
    });
  }
  const version = metadata
    ? 3
    : entries.some((e) => e.name === "author.json")
      ? 2
      : 1;
  const text = JSON.stringify({ format, version, items });
  if (Buffer.byteLength(text) > limit) throw Error("文件过大，无法打包。");
  return gzipSync(text, { level: 3 });
}
export function packLibrary(root: string, progress?: Author) {
  const entries = readItems(root);
  if (progress)
    entries.push({
      name: "author.json",
      bytes: Buffer.from(JSON.stringify(progress)),
    });
  return packItems(entries, "LoreWeaver");
}
export function unpackLibrary(data: Buffer) {
  return unpackItems(data, "LoreWeaver");
}
export function unpackItems(data: Buffer, format: PackageFormat): Item[] {
  return decodePackage(data, format, false).entries;
}
export function decodePackage(
  data: Buffer,
  format: PackageFormat,
  allowAccount: boolean,
): { version: number; entries: Item[]; metadata?: Buffer } {
  if (data.length > limit) throw Error("文件过大。");
  let raw;
  try {
    raw = JSON.parse(gunzipSync(data, { maxOutputLength: limit }).toString());
  } catch {
    throw Error("无法解压备份文件。");
  }
  if (
    raw?.format !== format ||
    (raw.version !== 1 &&
      !(
        format === "LoreWeaver" &&
        (raw.version === 2 || (allowAccount && raw.version === 3))
      )) ||
    !Array.isArray(raw.items) ||
    !raw.items.length
  )
    throw Error(
      format === "LoreWeaverProject"
        ? "请选择墨汀单本作品文件（.mtw 或旧版 .lw）。"
        : "请选择墨汀整库备份（.mtbak 或旧版 .lwbak）。",
    );
  const seen = new Set<string>();
  const full = raw.version === 2;
  const modern = raw.version === 3;
  const entries: Item[] = raw.items.map((entry: any) => {
    const { name, body, hash } = entry ?? {};
    if (
      typeof name !== "string" ||
      (!allowed.test(name) &&
        !((full || modern) && name === "author.json") &&
        !(modern && name === "backup.json")) ||
      seen.has(name) ||
      typeof body !== "string"
    )
      throw Error("备份文件名无效或重复。");
    seen.add(name);
    const bytes = Buffer.from(body, "base64");
    if (digest(bytes) !== hash) throw Error("备份数据校验失败。");
    if (name !== "backup.json") validateItem({ name, bytes }, format);
    return { name, bytes };
  });
  if (full && !seen.has("author.json")) throw Error("完整存档缺少作者数据。");
  const metadata = entries.find((item) => item.name === "backup.json")?.bytes;
  if (modern && !metadata) throw Error("缺少备份清单。");
  return {
    version: raw.version,
    entries: entries.filter((e) => e.name !== "backup.json"),
    metadata,
  };
}
export function exportLibrary(root: string, target: string, progress?: Author) {
  writePackage(root, target, packLibrary(root, progress));
}
export function writePackage(root: string, target: string, bytes: Buffer) {
  const relative = path.relative(
    fs.realpathSync(root),
    path.join(fs.realpathSync(path.dirname(target)), path.basename(target)),
  );
  if (!path.isAbsolute(relative) && !relative.startsWith(".." + path.sep))
    throw Error("请把备份保存到书稿目录外。");
  const temp = target + "." + randomUUID() + ".tmp";
  fs.writeFileSync(temp, bytes, { flag: "wx", flush: true });
  try {
    fs.renameSync(temp, target);
  } catch (error) {
    fs.unlinkSync(temp);
    throw error;
  }
}
// Stage beside the library, retain the original data for rollback. No arbitrary paths or settings from the package.
export function restoreLibrary(
  root: string,
  data: Buffer,
  withProgress = false,
) {
  const entries = unpackLibrary(data);
  const full = withProgress && entries.some((e) => e.name === "author.json");
  const incoming = full
    ? entries
    : entries.filter((e) => e.name !== "author.json");
  if (!incoming.length)
    throw Error("此存档只有养成进度，没有可单独恢复的书稿。");
  const existing = names(root);
  if (full) {
    if (path.basename(root) !== "manuscript")
      throw Error("请在账号书稿目录中恢复。");
    const file = path.join(path.dirname(root), "author.json");
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw Error("作者存档路径异常，已取消恢复。");
    if (stat) existing.push("author.json");
  }
  return install(root, incoming, existing, false, full ? ["author.json"] : []);
}
export function installItems(
  root: string,
  entries: Item[],
  existing: string[],
  project = false,
) {
  return install(root, entries, existing, project, []);
}
// Only the main process can create these fixed destinations. Never resolve
// filesystem paths supplied by a portable preferences object.
export function installSelection(
  root: string,
  books: Item[] | undefined,
  extras: Partial<Record<"author.json" | "usage.json" | "model.json", Buffer>>,
) {
  if (path.basename(root) !== "manuscript")
    throw Error("请在账号书稿目录中恢复。");
  if (books?.some((e) => !allowed.test(e.name)))
    throw Error("书稿文件名无效。");
  const existing = books ? names(root) : [];
  const incoming = [...(books ?? [])];
  const extraNames = Object.keys(extras);
  for (const [name, bytes] of Object.entries(extras)) {
    if (
      !["author.json", "usage.json", "model.json"].includes(name) ||
      !Buffer.isBuffer(bytes)
    )
      throw Error("账号文件无效。");
    const stat = fs.lstatSync(
      path.join(name === "model.json" ? root : path.dirname(root), name),
      { throwIfNoEntry: false },
    );
    if (stat && !stat.isFile()) throw Error("账号文件路径异常。");
    if (stat) existing.push(name);
    incoming.push({ name, bytes });
  }
  if (!incoming.length && !existing.length) return "";
  return install(root, incoming, existing, false, extraNames);
}
function install(
  root: string,
  entries: Item[],
  existing: string[],
  project: boolean,
  extras: string[],
) {
  const accepted = (name: string) =>
    allowed.test(name) || extras.includes(name);
  if (
    entries.some((e) => !accepted(e.name)) ||
    existing.some((n) => !accepted(n))
  )
    throw Error("无效的书库文件名。");
  const workspace = fs.mkdtempDisposableSync(
    path.join(path.dirname(root), "MotingWriter-restore-"),
  );
  const work = workspace.path;
  function cleanup() {
    try {
      workspace.remove();
    } catch {
      /* Files already installed or rolled back. */
    }
  }
  const before = path.join(work, "original"),
    stage = path.join(work, "incoming");
  // The model file stays in manuscript. Usage and progress belong to its parent.
  const location = (folder: string, name: string) =>
    path.join(
      folder === root && (name === "author.json" || name === "usage.json")
        ? path.dirname(root)
        : folder,
      name,
    );
  const move = (src: string, dest: string, name: string) => {
    const target = location(dest, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(location(src, name), target);
  };
  try {
    for (const { name, bytes } of entries) {
      const file = path.join(stage, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes, { flag: "wx", flush: true });
    }
  } catch (error) {
    cleanup();
    throw error;
  }
  const saved: string[] = [],
    installed: string[] = [];
  try {
    for (const name of existing) {
      move(root, before, name);
      saved.push(name);
    }
    for (const { name } of entries) {
      move(stage, root, name);
      installed.push(name);
    }
  } catch {
    try {
      for (const name of installed.reverse()) move(root, stage, name);
      for (const name of saved) move(before, root, name);
    } catch {
      throw Error("回退未完成，恢复前的数据保存在 " + before);
    }
    cleanup();
    throw Error("写入失败，已回退到原来的书架。");
  }
  if (project || !existing.length) {
    cleanup();
    return "";
  }
  return before;
}
