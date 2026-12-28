import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";

export type LoginRequest = {
  action: "register" | "login";
  name: string;
  password: string;
  remember: boolean;
  automatic: boolean;
  migrate: boolean;
};
export type LoginInfo = {
  first: boolean;
  remembered: string;
  legacy?: { books: number; chats: number; versions: number };
};
export type AccountInfo = {
  name: string;
  automatic: boolean;
  remember: boolean;
};
export type AccountAction =
  | { action: "password"; password: string; next: string }
  | {
      action: "preferences";
      remember: boolean;
      automatic: boolean;
      password: string;
    }
  | { action: "logout" | "switch" };
type Credential = { salt: string; hash: string };
type Account = Credential & { id: string; name: string; recovery?: Credential };
type Registry = {
  version: 1;
  accounts: Account[];
  remember?: string;
  automatic?: string;
  legacyOwner?: string;
};
export type LibrarySession = { id: string; root: string; legacy: boolean };
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const stat = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false });
function directory(folder: string) {
  const found = stat(folder);
  if (found && !found.isDirectory())
    throw Error("账号目录异常，未修改原文件。");
  return !!found;
}
function username(name: string) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 32 ||
    /[\u0000-\u001f\u007f]/.test(name)
  )
    throw Error("账号名需为 1 至 32 个字符。");
  return name.trim().normalize("NFC");
}
const key = (name: string) => name.normalize("NFKC").toLowerCase();
function checkPassword(password: string) {
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128 ||
    !password.trim()
  )
    throw Error("密码需为 8 至 128 个字符，不能全为空格。");
}
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      Buffer.from(salt, "hex"),
      32,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (error, bytes) => (error ? reject(error) : resolve(bytes)),
    ),
  );
}
async function credential(password: string): Promise<Credential> {
  checkPassword(password);
  const salt = randomBytes(16).toString("hex");
  return { salt, hash: (await derive(password, salt)).toString("hex") };
}
async function verify(account: Account | undefined, password: string) {
  if (typeof password !== "string" || password.length > 128)
    throw Error("账号或密码不正确。");
  const result = await derive(
    password,
    account?.salt ?? randomBytes(16).toString("hex"),
  );
  if (!account || !timingSafeEqual(result, Buffer.from(account.hash, "hex")))
    throw Error("账号或密码不正确。");
  return account;
}
function readRegistry(file: string, users: string): Registry {
  try {
    if (!stat(file)) {
      if (directory(users) && fs.readdirSync(users).some((n) => uuid.test(n)))
        throw Error();
      return { version: 1, accounts: [] };
    }
    if (!stat(file)?.isFile()) throw Error();
    const data: Registry = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      data?.version !== 1 ||
      !Array.isArray(data.accounts) ||
      !data.accounts.length
    )
      throw Error();
    const names = new Set<string>(),
      ids = new Set<string>();
    for (const a of data.accounts) {
      if (
        typeof a.id !== "string" ||
        !uuid.test(a.id) ||
        ids.has(a.id) ||
        a.name !== username(a.name) ||
        names.has(key(a.name)) ||
        typeof a.salt !== "string" ||
        !/^[a-f0-9]{32}$/.test(a.salt) ||
        (a.recovery !== undefined &&
          (!a.recovery ||
            typeof a.recovery.salt !== "string" ||
            typeof a.recovery.hash !== "string" ||
            !/^[0-9a-f]{32}$/.test(a.recovery.salt) ||
            !/^[0-9a-f]{64}$/.test(a.recovery.hash))) ||
        typeof a.hash !== "string" ||
        !/^[a-f0-9]{64}$/.test(a.hash)
      )
        throw Error();
      names.add(key(a.name));
      ids.add(a.id);
    }
    for (const id of [data.automatic, data.remember, data.legacyOwner])
      if (id !== undefined && !ids.has(id)) throw Error();
    return data;
  } catch {
    throw Error(
      "本地账号索引无法读取，原书稿已保留。请检查 accounts.json 和 users 目录。",
    );
  }
}
// Build a read-only list first. Older CodexNovel files are fallback sources only
// when the previous one-time migration had not yet run.
function legacyFiles(root: string, older: string) {
  const files = new Map<string, string>();
  const source = path.join(root, "manuscript");
  function walk(folder: string, rel: string) {
    if (!directory(folder)) return;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name),
        name = rel + "/" + entry.name;
      if (entry.isSymbolicLink())
        throw Error("旧书库含链接，请检查旧书稿目录后重试。");
      if (entry.isDirectory()) walk(file, name);
      else if (
        entry.isFile() &&
        entry.name !== ".legacy-checked" &&
        !entry.name.endsWith(".tmp")
      )
        files.set(name, file);
    }
  }
  walk(source, "manuscript");
  if (!stat(path.join(source, ".legacy-checked")) && directory(older))
    for (const name of ["book.json", "model.json"]) {
      const old = path.join(older, name),
        target = "manuscript/" + name;
      if (!files.has(target) && stat(old)?.isFile()) files.set(target, old);
    }
  const usage = path.join(root, "usage.json");
  if (stat(usage)) files.set("usage.json", usage);
  return files;
}
function copyVerified(files: Map<string, string>, dest: string) {
  const copied = new Map<string, string>();
  for (const [name, source] of files) {
    if (!stat(source)?.isFile()) throw Error("旧书库文件异常，迁移已取消。");
    const target = path.join(dest, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
    if (!fs.readFileSync(source).equals(fs.readFileSync(target)))
      throw Error("复制后的文件校验失败，旧书库未改动。");
    copied.set(name, target);
  }
  return copied;
}
export function accountStore(root: string, older: string) {
  const file = path.join(root, "accounts.json"),
    users = path.join(root, "users");
  directory(users);
  let data = readRegistry(file, users);
  let busy = false;
  async function exclusive<T>(run: () => Promise<T>) {
    if (busy) throw Error("正在处理账号操作，请稍候。");
    busy = true;
    try {
      return await run();
    } finally {
      busy = false;
    }
  }
  function commit(next: Registry) {
    // Never replace an index removed or changed outside this process.
    if (
      data.accounts.length &&
      JSON.stringify(readRegistry(file, users)) !== JSON.stringify(data)
    )
      throw Error("账号文件已改变，请重新启动。");
    if (!data.accounts.length && stat(file))
      throw Error("已存在账号文件，请重新启动。");
    const tmp = path.join(root, `accounts-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(tmp, JSON.stringify(next), {
        flag: "wx",
        mode: 0o600,
        flush: true,
      });
      fs.renameSync(tmp, file);
    } catch {
      if (stat(tmp)?.isFile()) fs.unlinkSync(tmp);
      throw Error("保存账号失败，请检查磁盘空间和写入权限。");
    }
    data = next;
  }
  function info(): LoginInfo {
    const first = !data.accounts.length;
    const files = first ? [...legacyFiles(root, older).keys()] : [];
    return {
      first,
      remembered: data.accounts.find((a) => a.id === data.remember)?.name ?? "",
      legacy: files.length
        ? {
            books: files.filter((n) =>
              /^manuscript\/book(?:-[a-f0-9-]{36})?\.json$/.test(n),
            ).length,
            chats: files.filter((n) => n.startsWith("manuscript/chats/"))
              .length,
            versions: files.filter(
              (n) => n.startsWith("manuscript/versions/") && n.endsWith(".gz"),
            ).length,
          }
        : undefined,
    };
  }
  function session(id: string): LibrarySession {
    const dir = path.join(users, id);
    if (
      !data.accounts.some((a) => a.id === id) ||
      !directory(users) ||
      !directory(dir) ||
      !directory(path.join(dir, "manuscript"))
    )
      throw Error("此账号的书库目录缺失，请先恢复原目录。");
    return { id, root: dir, legacy: data.legacyOwner === id };
  }
  function status(id: string): AccountInfo {
    const user = data.accounts.find((a) => a.id === id);
    if (!user) throw Error("请重新登录。");
    return {
      name: user.name,
      automatic: data.automatic === id,
      remember: data.remember === id,
    };
  }
  function preferences(id: string, remember: boolean, automatic: boolean) {
    if (typeof remember !== "boolean" || typeof automatic !== "boolean")
      throw Error("登录设置无效。");
    return {
      remember: remember || automatic ? id : undefined,
      automatic: automatic ? id : undefined,
    };
  }
  function authenticate(req: LoginRequest) {
    return exclusive(async () => {
      const name = username(req.name);
      const known = data.accounts.find((a) => key(a.name) === key(name));
      if (req.action === "login") {
        const user = await verify(known, req.password);
        const result = session(user.id);
        commit({
          ...data,
          ...preferences(user.id, req.remember, req.automatic),
        });
        return result;
      }
      if (req.action !== "register") throw Error("登录方式无效。");
      if (known) throw Error("这个账号名已被使用。");
      const id = randomUUID(),
        prefs = preferences(id, req.remember, req.automatic);
      const record = { id, name, ...(await credential(req.password)) };
      const legacy = data.accounts.length
        ? new Map<string, string>()
        : legacyFiles(root, older);
      if (legacy.size && req.migrate !== true)
        throw Error("请确认将旧书架迁入首个本地账号。");
      if (!directory(users)) fs.mkdirSync(users);
      const staging = fs.mkdtempDisposableSync(path.join(users, ".creating-"));
      const target = path.join(users, id);
      try {
        fs.mkdirSync(path.join(staging.path, "manuscript"));
        if (legacy.size) {
          const backup = fs.mkdtempSync(path.join(root, "before-accounts-"));
          copyVerified(copyVerified(legacy, backup), staging.path);
        }
        fs.renameSync(staging.path, target);
        try {
          commit({
            ...data,
            ...prefs,
            accounts: [...data.accounts, record],
            legacyOwner: legacy.size ? id : data.legacyOwner,
          });
        } catch (error) {
          fs.renameSync(target, staging.path);
          throw error;
        }
      } finally {
        if (stat(staging.path)) staging.remove();
      }
      return session(id);
    });
  }
  function recoveryCode(id: string, password: string) {
    return exclusive(async () => {
      const user = await verify(
        data.accounts.find((a) => a.id === id),
        password,
      );
      const raw = randomBytes(16).toString("hex").toUpperCase();
      const updated = { ...user, recovery: await credential(raw) };
      commit({
        ...data,
        accounts: data.accounts.map((a) => (a.id === id ? updated : a)),
      });
      return raw.match(/.{4}/g)!.join("-");
    });
  }
  function resetPassword(name: string, code: string, next: string) {
    return exclusive(async () => {
      const owner = key(username(name));
      const user = data.accounts.find((a) => key(a.name) === owner);
      const value =
        typeof code === "string" && code.length < 100
          ? code.replace(/[\s-]/g, "").toUpperCase()
          : "";
      const actual = await derive(
        value,
        user?.recovery?.salt ?? randomBytes(16).toString("hex"),
      );
      if (
        !user?.recovery ||
        !timingSafeEqual(actual, Buffer.from(user.recovery.hash, "hex"))
      )
        throw Error("账号或恢复码不正确，或该码已经失效。");
      const updated = {
        ...user,
        ...(await credential(next)),
        recovery: undefined,
      };
      commit({
        ...data,
        automatic: undefined,
        accounts: data.accounts.map((a) => (a.id === user.id ? updated : a)),
      });
    });
  }
  function manage(id: string, request: AccountAction) {
    return exclusive(async () => {
      const user = data.accounts.find((a) => a.id === id);
      if (!user) throw Error("请重新登录。");
      switch (request.action) {
        case "logout":
        case "switch":
          commit({ ...data, automatic: undefined });
          break;
        case "preferences":
          if (request.automatic && data.automatic !== id)
            await verify(user, request.password);
          commit({
            ...data,
            ...preferences(id, request.remember, request.automatic),
          });
          break;
        case "password": {
          await verify(user, request.password);
          if (request.next === request.password)
            throw Error("新密码与当前密码相同。");
          const updated = {
            ...user,
            ...(await credential(request.next)),
            recovery: undefined,
          };
          commit({
            ...data,
            accounts: data.accounts.map((a) => (a.id === id ? updated : a)),
            automatic: undefined,
          });
          break;
        }
        default:
          throw Error("账号操作无效。");
      }
      return status(id);
    });
  }
  return {
    info,
    status,
    authenticate,
    recoveryCode,
    resetPassword,
    manage,
    automatic: () => (data.automatic ? session(data.automatic) : undefined),
  };
}
