import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { accountStore, type LoginRequest } from "./accounts";
function fixture(t: TestContext) {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-accounts-"));
  t.after(() => tmp.remove());
  const root = path.join(tmp.path, "current"),
    old = path.join(tmp.path, "old");
  fs.mkdirSync(root);
  fs.mkdirSync(old);
  const registry = path.join(root, "accounts.json");
  return { root, old, registry, store: () => accountStore(root, old) };
}
const user: LoginRequest = {
  action: "register",
  name: "冬 青",
  password: "local-fiction-test",
  remember: true,
  automatic: false,
  migrate: false,
};
const login: LoginRequest = { ...user, action: "login" };
test("账号登记与登录、每个密码独立加盐、拒绝重复名及并发操作", async (t) => {
  const { registry, store } = fixture(t);
  const s = store();
  assert.equal(s.info().first, true);
  await assert.rejects(s.authenticate({ ...user, password: "短" }), /密码/);
  const pending = s.authenticate(user);
  await assert.rejects(s.authenticate(user), /稍候/);
  const a = await pending;
  assert(!s.automatic());
  assert.equal(s.info().remembered, user.name);
  await assert.rejects(
    s.authenticate({ ...user, name: " 冬 青 " }),
    /已被使用/,
  );
  const b = await s.authenticate({ ...user, name: "Writer", remember: false });
  assert.notEqual(a.root, b.root);
  await assert.rejects(
    s.authenticate({ ...user, name: "ｗＲｉＴｅＲ" }),
    /已被使用/,
  );
  const text = fs.readFileSync(registry, "utf8");
  assert(!text.includes(user.password));
  const data = JSON.parse(text);
  assert.notEqual(data.accounts[0].salt, data.accounts[1].salt);
  assert.notEqual(data.accounts[0].hash, data.accounts[1].hash);
  await assert.rejects(
    s.authenticate({ ...login, password: "bad-pass" }),
    /不正确/,
  );
  assert.equal(s.info().remembered, "");
  assert.deepEqual(await s.authenticate(login), a);
});
test("可选自动登录跨启动生效，改密、主动退出及切换会关闭自动登录", async (t) => {
  const { store } = fixture(t);
  const s = store();
  const a = await s.authenticate({ ...user, automatic: true });
  assert.deepEqual(store().automatic(), a);
  await assert.rejects(
    s.manage(a.id, {
      action: "password",
      password: "bad-pass",
      next: "new-secret",
    }),
    /不正确/,
  );
  await s.manage(a.id, {
    action: "password",
    password: user.password,
    next: "new-secret",
  });
  assert.equal(store().automatic(), undefined);
  await assert.rejects(s.authenticate(login), /不正确/);
  await s.authenticate({ ...login, password: "new-secret", automatic: true });
  await s.manage(a.id, { action: "switch" });
  assert.equal(store().automatic(), undefined);
  await assert.rejects(
    s.manage(a.id, {
      action: "preferences",
      remember: true,
      automatic: true,
      password: "bad-pass",
    }),
  );
  await s.manage(a.id, {
    action: "preferences",
    remember: true,
    automatic: true,
    password: "new-secret",
  });
  assert.deepEqual(store().automatic(), a);
  await s.manage(a.id, { action: "logout" });
  assert.equal(store().automatic(), undefined);
});
test("旧书架确认后只迁入首个账号，原书稿、用量、模型和历史另有备份", async (t) => {
  const { root, old, store } = fixture(t);
  const dir = path.join(root, "manuscript");
  fs.mkdirSync(path.join(dir, "versions", "book"), { recursive: true });
  fs.writeFileSync(path.join(old, "book.json"), "旧小说");
  fs.writeFileSync(path.join(old, "model.json"), "旧模型");
  fs.writeFileSync(path.join(dir, "model.json"), "现用模型");
  fs.writeFileSync(path.join(root, "usage.json"), "用量");
  fs.writeFileSync(path.join(dir, "versions", "book", "old.gz"), "旧记录");
  const s = store();
  assert.deepEqual(s.info().legacy, { books: 1, chats: 0, versions: 1 });
  await assert.rejects(s.authenticate(user), /确认/);
  const first = await s.authenticate({ ...user, migrate: true });
  assert(first.legacy);
  assert.equal(s.info().legacy, undefined);
  const saved = fs
    .readdirSync(root)
    .find((n) => n.startsWith("before-accounts-"))!;
  for (const base of [first.root, path.join(root, saved)]) {
    assert.equal(
      fs.readFileSync(path.join(base, "manuscript/book.json"), "utf8"),
      "旧小说",
    );
    assert.equal(
      fs.readFileSync(path.join(base, "manuscript/model.json"), "utf8"),
      "现用模型",
    );
    assert.equal(
      fs.readFileSync(
        path.join(base, "manuscript/versions/book/old.gz"),
        "utf8",
      ),
      "旧记录",
    );
    assert.equal(
      fs.readFileSync(path.join(base, "usage.json"), "utf8"),
      "用量",
    );
  }
  const b = await store().authenticate({
    ...user,
    name: "writer2",
    migrate: true,
  });
  assert(!b.legacy);
  assert.deepEqual(fs.readdirSync(path.join(b.root, "manuscript")), []);
  assert.equal(fs.readFileSync(path.join(old, "book.json"), "utf8"), "旧小说");
});
test("迁移复制失败时保护原件，不登记半成品账号", async (t) => {
  const { root, old, registry, store } = fixture(t);
  fs.writeFileSync(path.join(old, "book.json"), "原书稿");
  const s = store();
  t.mock.method(fs, "copyFileSync", () => {
    throw Error("写入失败");
  });
  await assert.rejects(s.authenticate({ ...user, migrate: true }), /写入失败/);
  assert(!fs.existsSync(registry));
  assert.equal(s.info().first, true);
  assert.deepEqual(fs.readdirSync(path.join(root, "users")), []);
  assert.equal(fs.readFileSync(path.join(old, "book.json"), "utf8"), "原书稿");
});
test("损坏索引、账号目录丢失和路径异常不会重建空书库", async (t) => {
  const { registry, store } = fixture(t);
  const s = store(),
    a = await s.authenticate(user);
  fs.renameSync(path.join(a.root, "manuscript"), path.join(a.root, "stored"));
  await assert.rejects(s.authenticate(login), /目录缺失/);
  const data = JSON.parse(fs.readFileSync(registry, "utf8"));
  data.accounts[0].id = "../other";
  fs.writeFileSync(registry, JSON.stringify(data));
  assert.throws(store, /索引/);
  fs.renameSync(registry, registry + ".old");
  assert.throws(store, /索引/);
});
