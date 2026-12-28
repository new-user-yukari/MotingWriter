import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { safetyStore, defaults } from "./safety";
import { inspectLibrary } from "./libraryHealth";
import { archive } from "./archive";
import { parseNovel } from "./importText";
import { defaultPreset } from "./prompts";
import { openProject } from "./projectFile";
import { emptyEvent, emptyPlot } from "./plot";
import { accountStore } from "./accounts";
import { chatStore } from "./chatBackend";
import { loadLibrary } from "./chatModel";
function fixture(t: TestContext) {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-safety-"));
  t.after(() => tmp.remove());
  const root = path.join(tmp.path, "app"),
    folder = path.join(tmp.path, "external");
  fs.mkdirSync(folder);
  fs.mkdirSync(root);
  const id = randomUUID(),
    account = { id, root: path.join(root, "users", id), legacy: false },
    dir = path.join(account.root, "manuscript");
  fs.mkdirSync(dir, { recursive: true });
  const b = parseNovel(
    "第1章 雨声\n窗外下着雨。\n第2章 风声\n没有人回来。",
    "雾港纪事",
  );
  const save = () =>
    fs.writeFileSync(path.join(dir, b.id + ".json"), JSON.stringify(b));
  save();
  const startup = () => safetyStore(account, root);
  const service = startup();
  return {
    service,
    account,
    root,
    dir,
    base: fs.realpathSync(folder),
    b,
    save,
    startup,
  };
}
test("恢复码仅保存校验值，重新生成、成功重置和修改密码会撤销原码", async (t) => {
  const { root: base } = fixture(t);
  const root = path.join(base, "registry");
  fs.mkdirSync(root);
  const store = accountStore(root, path.join(root, "old"));
  const req = {
    action: "register",
    name: "林初",
    password: "fog-test-01",
    automatic: true,
    remember: true,
    migrate: false,
  } as const;
  const account = await store.authenticate(req);
  await assert.rejects(store.recoveryCode(account.id, "bad-pass"));
  const first = await store.recoveryCode(account.id, req.password),
    second = await store.recoveryCode(account.id, req.password);
  assert.notEqual(first, second);
  assert(
    !fs
      .readFileSync(path.join(root, "accounts.json"), "utf8")
      .includes(second.replaceAll("-", "")),
  );
  await assert.rejects(store.resetPassword("林初", first, "new-password"));
  await assert.rejects(store.resetPassword("林初", second, "短"));
  await store.resetPassword("林初", second.toLowerCase(), "new-password");
  assert(!store.automatic());
  await assert.rejects(store.resetPassword("林初", second, "newer-password"));
  await assert.rejects(store.authenticate({ ...req, action: "login" }));
  assert.equal(
    (
      await store.authenticate({
        ...req,
        action: "login",
        password: "new-password",
      })
    ).id,
    account.id,
  );
  const third = await store.recoveryCode(account.id, "new-password");
  await store.manage(account.id, {
    action: "password",
    password: "new-password",
    next: "changed-password",
  });
  await assert.rejects(store.resetPassword("林初", third, "newer-password"));
});
test("外部备份默认关闭，按本机日期检查变化，模型配置不进入 LW", (t) => {
  const { service, b, base, save, dir, startup } = fixture(t);
  const day = new Date(2026, 6, 10, 12).getTime();
  assert.equal(service.backup(b.id, "close"), undefined);
  service.configure({ ...defaults, enabled: true }, base);
  fs.writeFileSync(path.join(dir, "model.json"), "private");
  const preset = {
    ...defaultPreset,
    id: "local",
    name: "个人预设",
    privateBase: ["通用"],
    system: "自用内容",
  };
  fs.writeFileSync(
    path.join(dir, "prompts.json"),
    JSON.stringify({ presets: [preset], selected: { [b.id]: preset.id } }),
  );
  const first = service.backup(b.id, "close", day)!;
  assert(!first.error, first.error);
  const result = openProject(fs.readFileSync(first.file!));
  assert.equal(result.book.id, b.id);
  const shared = result.entries.find((e) => e.name === "prompts.json")!;
  assert.deepEqual(JSON.parse(shared.bytes.toString()).presets, [preset]);
  assert(!result.entries.some((e) => e.name === "model.json"));
  assert.equal(service.backup(b.id, "timer", day), undefined);
  assert.equal(service.backup(b.id, "close", day + 86400000), undefined);
  b.summary = "有修改";
  save();
  assert.equal(service.backup(b.id, "close", day + 1000), undefined);
  assert(startup().backup(b.id, "close", day + 86400000)?.file);
});
test("按间隔触发，立即备份不受轮换影响，排除外部改写和手工文件", (t) => {
  const { service, b, base } = fixture(t);
  const time = Date.now();
  service.configure(
    {
      ...defaults,
      mode: "interval",
      minutes: 1,
      keep: 1,
      changed: false,
      enabled: true,
    },
    base,
  );
  const manual = service.backup(b.id, "manual", time)!;
  assert.equal(service.backup(b.id, "timer", time + 1000), undefined);
  const first = service.backup(b.id, "timer", time + 60000)!;
  assert(first.file);
  fs.writeFileSync(first.file, "手工修改");
  const other = path.join(path.dirname(first.file), "作者自己导出的.lw");
  fs.writeFileSync(other, "手动导出");
  const second = service.backup(b.id, "timer", time + 120000)!;
  assert(second.file);
  const last = service.backup(b.id, "timer", time + 180000)!;
  assert(last.file);
  assert(!fs.existsSync(second.file));
  assert(fs.existsSync(manual.file!));
  assert.equal(fs.readFileSync(first.file, "utf8"), "手工修改");
  assert.equal(fs.readFileSync(other, "utf8"), "手动导出");
});
test("无效配置、磁盘断开和损坏稿件不导致历史备份丢失", (t) => {
  const { service, base, b, root, dir } = fixture(t);
  assert.throws(() =>
    service.configure({ ...defaults, enabled: true }, fs.realpathSync(root)),
  );
  assert.throws(() => service.configure({ ...defaults, keep: 0 }, base));
  service.configure({ ...defaults, mode: "close", enabled: true }, base);
  const saved = service.backup(b.id, "manual")!;
  fs.writeFileSync(path.join(dir, b.id + ".json"), "bad");
  assert(service.backup(b.id, "close")?.error);
  assert(fs.existsSync(saved.file!));
  fs.renameSync(base, base + "-unmounted");
  assert(service.backup(b.id, "manual")?.error);
  assert(!fs.existsSync(base));
  assert.equal(service.view().log.length, 3);
});
test("写作会话异常结束可在重启后识别，不会清除其他书的记录", (t) => {
  const { service, b, startup } = fixture(t);
  service.begin(b.id);
  const restarted = startup();
  assert.equal(restarted.interrupted()?.id, b.id);
  restarted.end("book");
  assert(restarted.interrupted());
  restarted.end(b.id);
  assert.equal(startup().interrupted(), undefined);
});
test("健康检查和容量统计只读，不跟随无关文件，识别过期摘要、目录与剧情、标记及版本损坏", (t) => {
  const { dir, b, save } = fixture(t);
  assert.deepEqual(inspectLibrary(dir).issues, []);
  b.chapters[1].title = "第1章 重号";
  b.plot = emptyPlot();
  b.plot.events.push({ ...emptyEvent("missing"), title: "未关联事件" });
  b.memories = {
    ["chapter:" + b.chapters[0].id]: {
      confirmed: { stamp: "过期", fields: { 剧情摘要: "旧摘要" } },
    },
  };
  b.chapters[0].body.attrs = {
    detached: [{ uid: "u", text: "句子", memo: "批注" }],
  };
  save();
  const source = fs.readFileSync(path.join(dir, b.id + ".json"));
  assert(chatStore(dir).save(b.id, loadLibrary(undefined)));
  const store = archive(dir, b.id);
  store.save(source.toString(), "manual");
  store.keep(store.list()[0].key, "保留");
  fs.writeFileSync(
    path.join(dir, "versions", b.id, "1234567890123-manual.gz"),
    "broken",
  );
  const result = inspectLibrary(dir);
  const kinds = result.issues.map((i) => i.group);
  for (const group of [
    "版本历史",
    "剧情管理",
    "章节目录",
    "批注与书签",
    "故事记忆",
  ])
    assert(kinds.includes(group), JSON.stringify(result));
  const space = inspectLibrary(dir, false);
  assert.equal(space.books.length, 1);
  assert(space.books[0].chats && space.books[0].versions);
  assert.equal(space.books[0].manuscript, source.length);
  assert.deepEqual(fs.readFileSync(path.join(dir, b.id + ".json")), source);
});
test("首次打开前也能从旧书架备份，不改写原文件", (t) => {
  const { dir, base, service } = fixture(t);
  const legacy = JSON.stringify({
    title: "旧书",
    index: 0,
    chapters: [
      {
        title: "章节",
        text: "",
        body: { type: "doc", content: [{ type: "paragraph" }] },
      },
    ],
  });
  fs.writeFileSync(path.join(dir, "book.json"), legacy);
  service.configure({ ...defaults }, base);
  const result = service.backup("book", "manual");
  assert(result?.file, result?.error);
  assert.equal(openProject(fs.readFileSync(result.file)).book.id, "book");
  assert.equal(fs.readFileSync(path.join(dir, "book.json"), "utf8"), legacy);
});

import { profileDirectory, outputPath } from "./appFiles";
test("墨汀新安装使用独立目录，旧账号或未迁移书库仍从原处读取", (t) => {
  const { root } = fixture(t);
  const previous = path.join(root, "LoreWeaver"),
    current = path.join(root, "MotingWriter");
  assert.equal(profileDirectory(root), current);
  fs.mkdirSync(current);
  fs.mkdirSync(path.join(previous, "manuscript"), { recursive: true });
  assert.equal(profileDirectory(root), previous);
  fs.writeFileSync(path.join(previous, "accounts.json"), "{}");
  fs.mkdirSync(path.join(current, "users"));
  assert.equal(profileDirectory(root), previous);
  fs.writeFileSync(path.join(current, "accounts.json"), "{}");
  assert.equal(profileDirectory(root), current);
});
test("新导出名兼容旧后缀和无后缀，改名时不覆盖用户已有文件", (t) => {
  const { base } = fixture(t);
  const name = path.join(base, "修订稿");
  for (const [kind, legacy, next] of [
    ["project", ".lw", ".mtw"],
    ["backup", ".lwbak", ".mtbak"],
  ] as const) {
    assert.equal(outputPath(name, kind), name + next);
    assert.equal(outputPath(name + legacy.toUpperCase(), kind), name + next);
    assert.equal(
      outputPath(name + next.toUpperCase(), kind),
      name + next.toUpperCase(),
    );
    fs.writeFileSync(name + next, "原文件");
    assert.throws(() => outputPath(name + legacy, kind), /已存在/);
    assert.equal(fs.readFileSync(name + next, "utf8"), "原文件");
  }
  assert.throws(() => outputPath(name + ".mtbak", "project"));
  assert.throws(() => outputPath(name + ".mtw", "backup"));
});
test("旧版外部备份仍参加变更核对，新版轮换只清理本账号生成的 MTW", (t) => {
  const { service, account, b, base, save, startup } = fixture(t);
  const now = Date.now();
  service.configure(
    { ...defaults, enabled: true, mode: "close", keep: 1, changed: true },
    base,
  );
  const first = service.backup(b.id, "close", now)!.file!;
  assert.match(first, /MotingWriter-.*\.mtw$/);
  const old = first
    .replace("MotingWriter-", "LoreWeaver-")
    .replace(/\.mtw$/, ".lw");
  fs.mkdirSync(path.dirname(old), { recursive: true });
  fs.copyFileSync(first, old);
  const file = path.join(account.root, "external-backup.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  delete data.copies[0].format;
  data.log[0].file = old;
  fs.writeFileSync(file, JSON.stringify(data));
  const restarted = startup();
  assert.equal(restarted.backup(b.id, "close", now + 1000), undefined);
  b.summary = "新修改";
  save();
  const latest = restarted.backup(b.id, "close", now + 2000)!.file!;
  assert.match(latest, /\.mtw$/);
  assert.equal(openProject(fs.readFileSync(old)).book.id, b.id);
  assert.equal(openProject(fs.readFileSync(latest)).book.summary, "新修改");
  assert.equal(restarted.view().log[1].file, old);
});
