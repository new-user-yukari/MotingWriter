import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { projectExtension } from "../desktop/appFiles";
import { bookId } from "./archive";
import { fileStem } from "../edition/publishing";
import { packProject, openProject } from "./projectFile";
import { checkDir } from "./libraryBackup";
import { localDay } from "../editor/counts";
import type { LibrarySession } from "../library/accounts";

export type Policy = {
  enabled: boolean;
  mode: "daily" | "close" | "interval";
  minutes: number;
  keep: number;
  changed: boolean;
  notify: boolean;
};
export const defaults: Policy = {
  enabled: false,
  mode: "daily",
  minutes: 60,
  keep: 30,
  changed: true,
  notify: true,
};
export type BackupEvent = {
  at: number;
  title: string;
  id: string;
  file?: string;
  error?: string;
  manual: boolean;
};
export type SafetyView = {
  policy: Policy;
  directory: string;
  log: BackupEvent[];
  error?: string;
};
type Copy = {
  format?: "mtw";
  at: number;
  id: string;
  title: string;
  token: string;
  hash: string;
  size: number;
  manual: boolean;
};
type Config = SafetyView & { copies: Copy[] };
export type Interrupted = { id: string; at: number };
export type SafetyAction =
  | { action: "info" | "choose" | "folder" }
  | { action: "save"; policy: Policy; directory: string }
  | { action: "now"; id: string };
const stat = (p: string) => fs.lstatSync(p, { throwIfNoEntry: false });
const hash = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");
function policyValid(p: Policy) {
  return (
    !!p &&
    [p.enabled, p.changed, p.notify].every((b) => typeof b === "boolean") &&
    ["daily", "close", "interval"].includes(p.mode) &&
    Number.isInteger(p.minutes) &&
    p.minutes >= 1 &&
    p.minutes <= 1440 &&
    Number.isInteger(p.keep) &&
    p.keep >= 1 &&
    p.keep <= 365
  );
}
function writeJSON(file: string, data: unknown) {
  const temp = file + "." + randomUUID() + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data), { flag: "wx", flush: true });
  try {
    fs.renameSync(temp, file);
  } catch (e) {
    fs.unlinkSync(temp);
    throw e;
  }
}
function regular(p: string) {
  if (!stat(p)?.isFile()) throw Error("文件缺失或不是普通文件。");
  return fs.readFileSync(p);
}
const validId = (id: unknown): id is string =>
  typeof id === "string" && bookId.test(id);
function readConfig(file: string): Config {
  if (!stat(file))
    return { policy: { ...defaults }, log: [], copies: [], directory: "" };
  const config: Config = JSON.parse(regular(file).toString());
  if (
    !policyValid(config.policy) ||
    typeof config.directory !== "string" ||
    (config.directory && !path.isAbsolute(config.directory)) ||
    !Array.isArray(config.log) ||
    !Array.isArray(config.copies) ||
    !config.copies.every(
      (c) =>
        validId(c.id) &&
        (c.format === undefined || c.format === "mtw") &&
        typeof c.title === "string" &&
        Number.isSafeInteger(c.at) &&
        typeof c.token === "string" &&
        /^[0-9a-f-]{36}$/.test(c.token) &&
        typeof c.hash === "string" &&
        /^[0-9a-f]{64}$/.test(c.hash) &&
        Number.isSafeInteger(c.size) &&
        typeof c.manual === "boolean",
    ) ||
    !config.log.every(
      (e) =>
        e &&
        validId(e.id) &&
        typeof e.title === "string" &&
        Number.isSafeInteger(e.at) &&
        (!e.error || typeof e.error === "string") &&
        (!e.file || typeof e.file === "string"),
    )
  )
    throw Error("备份设置异常");
  return config;
}
function timestamp(ms: number) {
  const d = new Date(ms);
  return [
    d.getFullYear(),
    d.getMonth() + 1,
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}
export function safetyStore(account: LibrarySession, appRoot: string) {
  const manuscript = path.join(account.root, "manuscript"),
    file = path.join(account.root, "external-backup.json"),
    journal = path.join(account.root, "writing-session.json");
  let config: Config;
  try {
    config = readConfig(file);
  } catch {
    config = {
      policy: { ...defaults },
      log: [],
      directory: "",
      copies: [],
      error: "备份设置文件无法读取，已暂停外部备份并保留原文件。",
    };
  }
  function view(): SafetyView {
    const { policy, directory, log, error } = config;
    return {
      policy: { ...policy },
      directory,
      log: log.map((e) => ({ ...e })),
      error,
    };
  }
  function commit(next: Config) {
    if (config.error) throw Error(config.error);
    writeJSON(file, next);
    config = next;
  }
  function checked(dir: string) {
    if (!dir || !path.isAbsolute(dir) || !checkDir(dir))
      throw Error("备份目录不可用，请检查磁盘或重新选择目录。");
    const real = fs.realpathSync(dir),
      rel = path.relative(fs.realpathSync(appRoot), real);
    if (
      !path.isAbsolute(rel) &&
      rel !== ".." &&
      !rel.startsWith(".." + path.sep)
    )
      throw Error("请选择应用数据目录以外的位置。");
    if (path.resolve(dir) !== real)
      throw Error("备份目录位置已改变，请重新选择。");
    return real;
  }
  function configure(policy: Policy, directory: string) {
    if (!policyValid(policy)) throw Error("请检查备份间隔和保留数量。");
    if (policy.enabled || directory !== config.directory) checked(directory);
    commit({
      ...config,
      policy: { ...policy },
      directory,
      copies: directory === config.directory ? config.copies : [],
    });
    return view();
  }
  function destination(copy: Copy, create = false) {
    let dir = checked(config.directory);
    for (const segment of [
      `${copy.format === "mtw" ? "MotingWriter" : "LoreWeaver"}-${account.id.slice(0, 13)}`,
      `${fileStem(copy.title.slice(0, 32))}-${copy.id.slice(0, 18)}`,
    ]) {
      dir = path.join(dir, segment);
      if (!checkDir(dir) && create) fs.mkdirSync(dir);
    }
    return path.join(
      dir,
      `${copy.manual ? "手动" : "自动"}-${timestamp(copy.at)}-${copy.token.slice(0, 13)}${copy.format === "mtw" ? projectExtension : ".lw"}`,
    );
  }
  function intact(c: Copy) {
    const target = destination(c),
      info = stat(target);
    return (
      !!info?.isFile() &&
      info.size === c.size &&
      hash(regular(target)) === c.hash
    );
  }
  function clean(id: string) {
    const expired = config.copies
      .filter((c) => c.id === id && !c.manual)
      .slice(config.policy.keep);
    if (!expired.length) return;
    const retired = new Set<Copy>();
    for (const c of expired) {
      // Only prune entries recorded by this account whose stored bytes still match.
      if (c.format === "mtw" && intact(c)) fs.unlinkSync(destination(c));
      retired.add(c);
    }
    commit({ ...config, copies: config.copies.filter((c) => !retired.has(c)) });
  }
  function backup(
    id: string,
    trigger: "close" | "timer" | "manual",
    at = Date.now(),
  ): BackupEvent | undefined {
    if (!validId(id)) throw Error("无效书稿。");
    const manual = trigger === "manual",
      p = config.policy;
    if (
      !manual &&
      (!p.enabled || (trigger === "timer" && p.mode !== "interval"))
    )
      return;
    const last = config.copies.find((c) => c.id === id);
    let title = id;
    try {
      if (config.error) throw Error(config.error);
      const source = JSON.parse(
        regular(path.join(manuscript, id + ".json")).toString(),
      );
      if (typeof source.title === "string")
        title = source.title || "未命名作品";
      checked(config.directory);
      const previous = last && intact(last) ? last : undefined;
      if (!manual && previous && at >= previous.at) {
        if (
          p.mode === "daily" &&
          !previous.manual &&
          localDay(new Date(previous.at)) === localDay(new Date(at))
        )
          return;
        if (p.mode === "interval" && at - previous.at < p.minutes * 60000)
          return;
      }
      const bytes = packProject(manuscript, id, true),
        digest = hash(bytes);
      if (!manual && p.changed && previous?.hash === digest) return;
      const entry: Copy = {
        format: "mtw",
        id,
        title,
        token: randomUUID(),
        at,
        hash: digest,
        size: bytes.length,
        manual,
      };
      const target = destination(entry, true),
        temp = target + ".tmp";
      fs.writeFileSync(temp, bytes, { flag: "wx", flush: true });
      try {
        const written = regular(temp);
        if (
          hash(written) !== digest ||
          openProject(written).book.id !== id ||
          stat(target)
        )
          throw Error("外部备份校验失败。");
        fs.renameSync(temp, target);
      } catch (e) {
        if (stat(temp)?.isFile()) fs.unlinkSync(temp);
        throw e;
      }
      const result = { at, id, title, file: target, manual };
      commit({
        ...config,
        copies: [entry, ...config.copies],
        log: [result, ...config.log].slice(0, 100),
      });
      if (!manual) clean(id);
      return result;
    } catch (e) {
      const result = {
        at,
        id,
        title,
        manual,
        error: e instanceof Error ? e.message : "外部备份失败。",
      };
      try {
        commit({ ...config, log: [result, ...config.log].slice(0, 100) });
      } catch {
        /* No writable settings file. */
      }
      return result;
    }
  }
  function interrupted(): Interrupted | undefined {
    try {
      const entry = JSON.parse(regular(journal).toString());
      if (validId(entry.id) && Number.isSafeInteger(entry.at))
        return { id: entry.id, at: entry.at };
    } catch {
      /* no prior session */
    }
  }
  function begin(id: string) {
    if (!validId(id)) throw Error("无效书稿。");
    writeJSON(journal, { id, at: Date.now() });
  }
  function end(id: string) {
    if (interrupted()?.id === id) fs.unlinkSync(journal);
  }
  return { view, configure, backup, checked, begin, end, interrupted };
}
