import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import {
  packLibrary,
  unpackLibrary,
  restoreLibrary,
  unpackItems,
} from "./libraryBackup";
import {
  newAuthor,
  creditWriting,
  updateAuthor,
  validAuthor,
  updateFishing,
  grantAchievements,
} from "./author";
import { authorStore } from "./authorStore";
import { parseNovel } from "./importText";
import { validLayout, constrain, position } from "./roomLayout";
import { recordComparison } from "./fishing";
import { parseShelf } from "./shelfModel";
const date = "2026-12-23";
function sample() {
  let a = grantAchievements(
    creditWriting(newAuthor(), [{ date, words: 6200, ms: 12000 }]),
    undefined,
    date,
  );
  a = updateAuthor(a, { kind: "sign" }, date);
  a = updateFishing(
    a,
    { kind: "fish", op: "cast", revision: 0 },
    100000,
    () => 0,
  );
  a = updateFishing(
    a,
    { kind: "fish", op: "reel", revision: 1 },
    102510,
    () => 0.35,
  );
  a = updateFishing(a, { kind: "fish", op: "star", id: 1, revision: 2 });
  a = updateAuthor(a, { kind: "room", op: "fish", id: 1, revision: 0 }, date);
  a = updateAuthor(
    a,
    {
      kind: "room",
      op: "layout",
      value: { tank: { x: -150, y: 20 } },
      revision: 1,
    },
    date,
  );
  return a;
}
function fixture(t: import("node:test").TestContext) {
  const tmp = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "lw-account-snapshot-"),
  );
  t.after(() => tmp.remove());
  const root = path.join(tmp.path, "manuscript");
  fs.mkdirSync(root);
  const book = { ...parseNovel("潮水涨了", "第一部"), id: "book" };
  const bookFile = path.join(root, "book.json"),
    authorFile = path.join(tmp.path, "author.json");
  fs.writeFileSync(bookFile, JSON.stringify(book));
  fs.writeFileSync(authorFile, JSON.stringify(newAuthor()));
  fs.writeFileSync(path.join(root, "model.json"), "local-key");
  return { root, book, bookFile, authorFile };
}
test("完整备份同时恢复书架、墨水、鱼篓、成就和房间位置，保留旧文件并排除凭据", (t) => {
  const { root, book, bookFile, authorFile } = fixture(t);
  const a = sample(),
    bytes = packLibrary(root, a);
  assert(validAuthor(a));
  assert.deepEqual(
    unpackLibrary(bytes).map((v) => v.name),
    ["book.json", "author.json"],
  );
  assert.throws(() => unpackItems(bytes, "LoreWeaverProject"));
  fs.writeFileSync(bookFile, "original");
  const backup = restoreLibrary(root, bytes, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(bookFile, "utf8")), book);
  assert.deepEqual(JSON.parse(fs.readFileSync(authorFile, "utf8")), a);
  assert.equal(
    fs.readFileSync(path.join(backup, "book.json"), "utf8"),
    "original",
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(backup, "author.json"), "utf8")),
    newAuthor(),
  );
  assert(!fs.existsSync(path.join(root, "author.json")));
  assert.equal(
    fs.readFileSync(path.join(root, "model.json"), "utf8"),
    "local-key",
  );
});
test("旧版备份与只恢复书稿的选项保留账号进度，单本文件拒绝养成存档", (t) => {
  const { root, authorFile } = fixture(t);
  const old = packLibrary(root),
    full = packLibrary(root, sample());
  assert.equal(JSON.parse(gunzipSync(old).toString()).version, 1);
  const keep = fs.readFileSync(authorFile);
  restoreLibrary(root, old, true);
  restoreLibrary(root, full, false);
  assert.deepEqual(fs.readFileSync(authorFile), keep);
});
test("校验损坏的养成数据、伪造版本及重复条目，在任何恢复写入前拒绝", (t) => {
  const { root, authorFile, bookFile } = fixture(t);
  const raw = JSON.parse(gunzipSync(packLibrary(root, sample())).toString());
  const [book, author] = raw.items;
  const bad = Buffer.from(
    JSON.stringify({ ...sample(), room: { revision: 0 } }),
  );
  fs.writeFileSync(bookFile, "keep book");
  fs.writeFileSync(authorFile, "keep author");
  for (const v of [
    { ...raw, version: 1 },
    { ...raw, items: [book] },
    { ...raw, items: [author, author] },
    { ...raw, items: [book, { ...author, name: "../author.json" }] },
    { ...raw, items: [book, { ...author, hash: "bad" }] },
    {
      ...raw,
      items: [
        book,
        {
          ...author,
          body: bad.toString("base64"),
          hash: createHash("sha256").update(bad).digest("hex"),
        },
      ],
    },
  ]) {
    assert.throws(() =>
      restoreLibrary(root, gzipSync(JSON.stringify(v)), true),
    );
    assert.equal(fs.readFileSync(bookFile, "utf8"), "keep book");
    assert.equal(fs.readFileSync(authorFile, "utf8"), "keep author");
  }
});
test("模拟安装作者账本失败，书稿和旧账本一起回滚", (t) => {
  const { root, bookFile, authorFile } = fixture(t);
  const bytes = packLibrary(root, sample());
  fs.writeFileSync(bookFile, "old book");
  fs.writeFileSync(authorFile, "old author");
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === authorFile && path.basename(path.dirname(from)) === "incoming")
      throw Error("lock");
    return rename(from, to);
  });
  assert.throws(() => restoreLibrary(root, bytes, true), /回退/);
  assert.equal(fs.readFileSync(bookFile, "utf8"), "old book");
  assert.equal(fs.readFileSync(authorFile, "utf8"), "old author");
});
test("布局保存、重置、范围限制与非法坐标拦截", () => {
  const a = sample();
  assert.equal(position(a.room?.layout, "tank").x, -150);
  assert.deepEqual(constrain("desk", -1234, 8.6), { x: -280, y: 9 });
  assert(!validLayout({ desk: { x: 1000, y: 0 } }));
  assert(!validLayout({ desk: { x: 2, y: NaN } }));
  assert(!validLayout({ bad: { x: 0, y: 1 } } as never));
  assert.throws(() =>
    updateAuthor(a, {
      kind: "room",
      op: "layout",
      revision: 2,
      value: { tank: { x: 10000, y: 0 } },
    }),
  );
  const b = updateAuthor(a, {
    kind: "room",
    op: "layout",
    revision: 2,
    value: {},
  });
  assert.equal(position(b.room?.layout, "tank").x, 0);
  assert.deepEqual(b.room?.fish, a.room?.fish);
});
test("成就只通知新入账条目，保留未读，写入失败不弹通知", () => {
  let fail = true;
  const store = authorStore(
    () => creditWriting(newAuthor(), [{ date, ms: 0, words: 1000 }]),
    () => {
      if (fail) throw Error();
    },
  );
  const action = { kind: "sign" } as const;
  assert(store.view(action).error);
  fail = false;
  assert.deepEqual(store.view(action).unlocked, ["first"]);
  assert.equal(store.view(action).unlocked, undefined);
  assert.equal(
    store.view().data?.days[Object.keys(store.view().data!.days).at(-1)!]
      .entries["badge:first"]?.unread,
    true,
  );
  assert.equal(parseShelf('{"notifyBadges":false}').notifyBadges, false);
});
test("首次渔获、刷新、追平、低于纪录与旧记录分别显示", () => {
  const c = sample().fishing!.bag[0];
  assert.match(recordComparison(c, c.grams), /初次/);
  assert.match(
    recordComparison({ ...c, priorBest: c.grams - 3 }, c.grams),
    /重了 3 克/,
  );
  assert.match(recordComparison({ ...c, priorBest: c.grams }, c.grams), /追平/);
  assert.match(
    recordComparison({ ...c, priorBest: c.grams + 1 }, c.grams + 1),
    /还差 1 克/,
  );
  assert.match(
    recordComparison({ ...c, priorBest: undefined }, c.grams),
    /同种纪录/,
  );
});
