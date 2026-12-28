import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { manuscriptStore } from "./manuscriptStore";
import { WriterChanges, maxDeltaChapters } from "./writerChanges";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import { packProject, openProject } from "./projectFile";
import { parseNovel } from "./importText";
import { startWriting } from "./writingStats";
import type { Book } from "./shelf";
function text(s: string) {
  return {
    text: s,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: s }] }],
    },
  };
}
function make(t: TestContext) {
  const dir = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-fast-"));
  t.after(() => dir.remove());
  const book: Book = { ...parseNovel("初稿", "测试"), id: "book" };
  book.chapters = Array.from({ length: 190 }, (_, i) => ({
    ...book.chapters[0],
    ...text("原文" + i),
    id: "c" + i,
  }));
  startWriting(book);
  const db = manuscriptStore(dir.path),
    changes = new WriterChanges(book);
  const file = path.join(dir.path, "book.json"),
    pending = file + ".pending";
  const full = () => {
    db.save(book.id, JSON.stringify(book));
    changes.checkpoint();
  };
  full();
  const patch = () => db.patch(book.id, changes.encode(book)!);
  return {
    root: dir.path,
    db,
    book,
    changes,
    file,
    pending,
    full,
    patch,
    read: () => JSON.parse(fs.readFileSync(file, "utf8")),
  };
}
test("跨章编辑正文、粗稿与标题后强制退出，下一次打开合并最后一次增量，保留位置和写作记录", (t) => {
  const f = make(t);
  const { book, changes } = f;
  Object.assign(book.chapters[0], text("正文\n🌊"));
  changes.edit(book.chapters[0]);
  f.patch();
  book.index = 2;
  book.chapters[2].rough = text("粗稿");
  book.chapters[2].title = "第三章";
  changes.edit(book.chapters[2]);
  book.lastWrittenAt = 123;
  book.writing!.target = 12345;
  f.patch();
  assert.equal(f.read().chapters[0].text, "原文0");
  assert(fs.statSync(f.pending).size < fs.statSync(f.file).size / 3);
  assert.equal(manuscriptStore(f.root).recover(), "");
  assert.deepEqual(f.read(), JSON.parse(JSON.stringify(book)));
  assert(!fs.existsSync(f.pending));
  assert.equal(f.db.merge("book"), false);
});
test("只切章不复制正文，手动完整保存清除增量，旧增量不能覆盖新文件", (t) => {
  const f = make(t);
  f.book.index = 75;
  f.patch();
  assert.equal(JSON.parse(f.changes.encode(f.book)!).chapters.length, 0);
  const old = fs.readFileSync(f.pending);
  f.book.title = "新书名";
  f.full();
  assert(!fs.existsSync(f.pending));
  fs.writeFileSync(f.pending, old);
  assert.match(f.db.recover(), /核对/);
  assert.equal(f.read().title, "新书名");
  assert(fs.readdirSync(f.root).some((n) => n.endsWith(".conflict")));
});
test("损坏记录、错误编号与越界章节无法进入书稿，异常版本保留待核对", (t) => {
  const f = make(t);
  f.patch();
  const previous = fs.readFileSync(f.pending);
  const d = JSON.parse(f.changes.encode(f.book)!);
  for (const data of [
    { ...d, index: -1 },
    { ...d, count: 1, index: 1 },
    { ...d, chapters: [{ index: 0, chapter: {} }] },
    { ...d, writing: { days: [] } },
  ])
    assert.throws(() => f.db.patch("book", JSON.stringify(data)));
  assert.throws(() => f.db.patch("../book", JSON.stringify(d)));
  assert.deepEqual(fs.readFileSync(f.pending), previous);
  fs.writeFileSync(
    f.pending,
    previous.toString().replace('"index":0', '"index":3'),
  );
  assert.match(f.db.recover(), /核对/);
  assert.equal(f.read().index, 0);
});
test("模拟写入失败，上一份增量和原稿都能重试，单书和整库导出包含合并后的文字", (t) => {
  const f = make(t);
  Object.assign(f.book.chapters[1], text("保留修改"));
  f.changes.edit(f.book.chapters[1]);
  f.patch();
  const last = fs.readFileSync(f.pending);
  assert.throws(() => packProject(f.root, "book"), /尚未合并/);
  assert.throws(() => packLibrary(f.root), /尚未合并/);
  const rename = fs.renameSync;
  const mock = t.mock.method(
    fs,
    "renameSync",
    (source: string, dest: string) => {
      if (dest === f.pending || dest === f.file)
        throw Object.assign(Error("磁盘忙"), { code: "EBUSY" });
      return rename(source, dest);
    },
  );
  assert.throws(f.patch);
  assert.throws(() => f.db.recover(), /重试/);
  assert.deepEqual(fs.readFileSync(f.pending), last);
  mock.mock.restore();
  assert(f.db.merge("book"));
  assert.equal(
    openProject(packProject(f.root, "book")).book.chapters[1].text,
    "保留修改",
  );
  assert.equal(
    JSON.parse(unpackLibrary(packLibrary(f.root))[0].bytes.toString())
      .chapters[1].text,
    "保留修改",
  );
});
test("旧书缺卷、非稿件改动、结构变更及大批修改触发完整保存", (t) => {
  const f = make(t);
  const { book, changes } = f;
  assert.equal(
    new WriterChanges({ ...book, volumes: [] }).encode(book),
    undefined,
  );
  changes.requireFull();
  assert.equal(changes.encode(book), undefined);
  changes.checkpoint();
  for (const chapter of book.chapters.slice(0, maxDeltaChapters + 1))
    changes.edit(chapter);
  assert.equal(changes.encode(book), undefined);
  changes.checkpoint();
  changes.edit(book.chapters[0]);
  book.chapters.shift();
  assert.equal(changes.encode(book), undefined);
});
