import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import {
  packAccount,
  openAccount,
  applyAccount,
  describeBackup,
  importModels,
  publicModels,
} from "./accountBackup";
import { packLibrary, unpackItems } from "./libraryBackup";
import { backupGroups, selection } from "./backupTypes";
import { newAuthor } from "./author";
import { parseNovel } from "./importText";
import { loadProfiles } from "./profiles";
import { emptyUsage, addUsage } from "./usage";
import { defaultTheme } from "./appearance";
import { loadChecks } from "./checkPacks";
import { parseLayouts } from "./workspaceLayout";
import { defaultShelf } from "./shelfModel";
import { defaultPrefs } from "./editorPrefs";
import { readerDefault } from "./edition";
function fixture(t: TestContext) {
  const temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-v3-"));
  t.after(() => temp.remove());
  const base = temp.path,
    root = path.join(base, "manuscript");
  fs.mkdirSync(root);
  const book = path.join(root, "book.json"),
    progress = path.join(base, "author.json"),
    model = path.join(root, "model.json"),
    usage = path.join(base, "usage.json");
  const manuscript = { ...parseNovel("远处的灯亮了", "雾港"), id: "book" };
  const models = loadProfiles({
    url: "https://example.org/v1",
    secret: "do-not-export",
    model: "writer",
  });
  models.profiles[0].sampling = { temperature: 0.73 };
  const log = emptyUsage();
  addUsage(log, {
    at: Date.now(),
    task: "对话",
    model: "writer",
    total: 510,
    ok: true,
  });
  const local = { models, usage: log, progress: newAuthor() };
  for (const [file, data] of [
    [book, manuscript],
    [model, models],
    [usage, log],
    [progress, local.progress],
  ] as const)
    fs.writeFileSync(file, JSON.stringify(data));
  const personal = {
    editor: { writing: defaultPrefs, reader: readerDefault },
    shelf: { ...defaultShelf, favorites: ["book"] },
    appearance: {
      current: defaultTheme,
      saved: [{ name: "纸", theme: defaultTheme }],
    },
    checks: loadChecks(null),
    layout: parseLayouts(null),
  };
  const bytes = packAccount(
    root,
    { groups: backupGroups, personal },
    local,
    "0.20.1",
  );
  return {
    base,
    root,
    book,
    progress,
    model,
    usage,
    models,
    local,
    personal,
    bytes,
    archive: openAccount(bytes),
  };
}
test("v3 九项全部往返，模型路由和参数可迁移，密钥与登录数据不进入文件", (t) => {
  const f = fixture(t);
  const v = describeBackup(f.archive);
  assert.equal(v.version, 3);
  assert.equal(v.books, 1);
  assert.deepEqual(v.groups, backupGroups);
  assert.deepEqual(f.archive.meta.personal, f.personal);
  assert.equal(f.archive.meta.usage?.total, 510);
  assert.equal(f.archive.meta.models?.profiles[0].sampling.temperature, 0.73);
  const all = JSON.parse(gunzipSync(f.bytes).toString());
  for (const item of all.items)
    assert.doesNotMatch(
      Buffer.from(item.body, "base64").toString(),
      /do-not-export|"secret"|"password"/,
    );
  assert.throws(() => unpackItems(f.bytes, "LoreWeaverProject"));
  const dest = loadProfiles({
    model: "existing",
    url: "https://example.org/v1",
    secret: "local",
  });
  assert.equal(
    importModels(publicModels(f.models), dest).library.profiles[0].secret,
    "local",
  );
  dest.profiles[0].url = "https://different.example.org";
  assert.equal(
    importModels(publicModels(f.models), dest).library.profiles[0].secret,
    "",
  );
  assert.equal(
    importModels(publicModels(loadProfiles(undefined))).library.profiles[0]
      .model,
    "",
  );
});
test("只恢复进度、设置或用量，未选文件逐字不变；只恢复书稿不会覆盖配置", (t) => {
  const f = fixture(t);
  for (const file of [f.book, f.progress, f.model, f.usage])
    fs.writeFileSync(file, "untouched");
  applyAccount(f.root, f.archive, ["shelf", "editor", "layout"], f.models);
  applyAccount(f.root, f.archive, ["progress"], f.models);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(f.progress, "utf8")),
    f.local.progress,
  );
  for (const file of [f.book, f.model, f.usage])
    assert.equal(fs.readFileSync(file, "utf8"), "untouched");
  applyAccount(f.root, f.archive, ["usage"], f.models);
  assert.equal(JSON.parse(fs.readFileSync(f.usage, "utf8")).total, 510);
  applyAccount(f.root, f.archive, ["books"], f.models);
  assert.equal(JSON.parse(fs.readFileSync(f.book, "utf8")).title, "雾港");
  assert.equal(fs.readFileSync(f.model, "utf8"), "untouched");
});
test("仅配置包不能清空书架，旧版只列出实际存在的分组", (t) => {
  const f = fixture(t);
  const only = openAccount(
    packAccount(
      f.root,
      { groups: ["shelf"], personal: { shelf: f.personal.shelf } },
      f.local,
      "0.20.1",
    ),
  );
  assert.equal(only.entries.length, 0);
  assert.throws(() => applyAccount(f.root, only, ["books"], f.models));
  assert(fs.existsSync(f.book));
  const old = openAccount(packLibrary(f.root)),
    full = openAccount(packLibrary(f.root, f.local.progress));
  assert.deepEqual(old.meta.groups, ["books"]);
  assert.deepEqual(full.meta.groups, ["books", "progress"]);
  assert.equal(old.meta.created, 0);
  assert.throws(() => selection([]));
  assert.throws(() => selection(["books", "books"]));
  assert.throws(() => selection(["other"]));
  fs.unlinkSync(f.book);
  assert.deepEqual(
    openAccount(packLibrary(f.root, f.local.progress)).meta.groups,
    ["progress"],
  );
});
test("篡改清单、越界路径、伪造密钥、错误快捷键与非法外观在恢复前被拒绝", (t) => {
  const f = fixture(t);
  for (const mutate of [
    (m: any) => (m.models.profiles[0].secret = "secret"),
    (m: any) => (m.personal.editor.writing.keys.save = "bad"),
    (m: any) => (m.personal.appearance.current.image = "file:///c:/fake"),
    (m: any) => (m.personal.shelf.unexpected = "x"),
    (m: any) => (m.groups = ["shelf"]),
    (m: any) => (m.usage.recent[0].ok = "yes"),
    (m: any) => (m.models.profiles[0].url = "https://example.org/?key=secret"),
  ]) {
    const body = JSON.parse(gunzipSync(f.bytes).toString());
    const meta = structuredClone(f.archive.meta);
    mutate(meta);
    const raw = Buffer.from(JSON.stringify(meta));
    body.items[0].body = raw.toString("base64");
    body.items[0].hash = createHash("sha256").update(raw).digest("hex");
    assert.throws(() => openAccount(gzipSync(JSON.stringify(body))));
  }
  const raw = JSON.parse(gunzipSync(f.bytes).toString());
  raw.items[0].name = "../backup.json";
  assert.throws(() => openAccount(gzipSync(JSON.stringify(raw))));
});
test("安装配置失败时，书稿、养成、用量和本机原模型密钥一起回退", (t) => {
  const f = fixture(t);
  for (const file of [f.book, f.progress, f.model, f.usage])
    fs.writeFileSync(file, "prior");
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === f.usage && path.basename(path.dirname(from)) === "incoming")
      throw Error("lock");
    return rename(from, to);
  });
  assert.throws(
    () => applyAccount(f.root, f.archive, backupGroups, f.models),
    /回退/,
  );
  for (const file of [f.book, f.progress, f.model, f.usage])
    assert.equal(fs.readFileSync(file, "utf8"), "prior");
});
