import test from "node:test";
import assert from "node:assert/strict";
import { Schema } from "@tiptap/pm/model";
import { inflateRawSync, crc32 } from "node:zlib";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  initialRange,
  initialOutput,
  publication,
  progressKey,
  rangeInfo,
  readAppearance,
  readerDefault,
  restoreSpot,
  selectChapters,
  validPublication,
  type FileFormat,
} from "./edition";
import { renderEdition, fileStem, writeEdition } from "./publishing";
import type { Book } from "./shelf";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*" },
    text: {},
  },
  marks: {
    note: {
      attrs: {
        uid: {},
        memo: {},
        kind: { default: "批注" },
        done: { default: false },
      },
    },
  },
});
function book(): Book {
  const ms = (text: string, mark = false) => ({
    text,
    body: schema
      .node(
        "doc",
        null,
        text
          .split("\n")
          .map((line) =>
            schema.node(
              "paragraph",
              null,
              line
                ? schema.text(
                    line,
                    mark
                      ? [
                          schema.mark("note", {
                            uid: "n",
                            memo: "作者备注 <铜扣>",
                            kind: "待修改",
                            done: true,
                          }),
                        ]
                      : [],
                  )
                : undefined,
            ),
          ),
      )
      .toJSON(),
  });
  return {
    id: "book",
    index: 0,
    title: "海 & 风",
    tools: { outline: "机密大纲" },
    volumes: [
      { id: "a", title: "甲卷" },
      { id: "b", title: "乙卷" },
    ],
    chapters: [
      {
        id: "1",
        volume: "a",
        title: "重逢",
        stage: "已定稿",
        sealed: true,
        ...ms("码头<灯> & 月✨", true),
        rough: ms("粗稿私密"),
      },
      {
        id: "2",
        volume: "a",
        title: "重逢",
        ...ms("后文\n\n<script>alert(1)</script>"),
      },
      { id: "3", volume: "b", title: "尾声", stage: "已定稿", ...ms("旧渡口") },
    ],
  };
}
function sample(format: FileFormat) {
  const b = book();
  return publication(
    b,
    initialRange(b, false),
    { ...initialOutput, format },
    schema,
  );
}
function unzip(bytes: Buffer) {
  const files = new Map<string, string>();
  let i = 0;
  while (bytes.readUInt32LE(i) === 0x04034b50) {
    const method = bytes.readUInt16LE(i + 8),
      len = bytes.readUInt32LE(i + 18),
      n = bytes.readUInt16LE(i + 26),
      start = i + 30 + n + bytes.readUInt16LE(i + 28);
    const data = bytes.subarray(start, start + len);
    const raw = method === 8 ? inflateRawSync(data) : data;
    assert.equal(crc32(raw), bytes.readUInt32LE(i + 14));
    assert.equal(raw.length, bytes.readUInt32LE(i + 22));
    files.set(bytes.toString("utf8", i + 30, i + 30 + n), raw.toString("utf8"));
    i = start + len;
  }
  const dir = i;
  let index = 0;
  while (bytes.readUInt32LE(i) === 0x02014b50) {
    const n = bytes.readUInt16LE(i + 28);
    assert.equal(
      bytes.toString("utf8", i + 46, i + 46 + n),
      [...files.keys()][index++],
    );
    assert.equal(bytes.readUInt32LE(bytes.readUInt32LE(i + 42)), 0x04034b50);
    i += 46 + n;
  }
  assert.equal(bytes.readUInt32LE(i), 0x06054b50);
  assert.equal(bytes.readUInt32LE(i + 16), dir);
  assert.equal(bytes.readUInt16LE(i + 10), files.size);
  assert.equal(index, files.size);
  assert.equal(i + 22, bytes.length);
  return files;
}
test("阅读和导出按目录 ID 选择全书、指定卷、单章、跨卷范围及已定稿", () => {
  const b = book(),
    r = initialRange(b, false);
  assert.equal(selectChapters(b, r).length, 3);
  assert.deepEqual(
    selectChapters(b, { ...r, scope: "volume" }).map((c) => c.id),
    ["1", "2"],
  );
  assert.deepEqual(
    selectChapters(b, { ...r, scope: "chapter", first: "2" }).map((c) => c.id),
    ["2"],
  );
  assert.deepEqual(
    selectChapters(b, { ...r, scope: "range", first: "2" }).map((c) => c.id),
    ["2", "3"],
  );
  assert.deepEqual(
    selectChapters(b, { ...r, finals: true }).map((c) => c.id),
    ["1", "3"],
  );
  assert.throws(() =>
    publication(
      b,
      { ...r, scope: "range", first: "3", last: "1" },
      initialOutput,
      schema,
    ),
  );
});
test("粗稿空章和正文隔离，批注默认关闭，启用时只采集所选章节的关联标记", () => {
  const b = book(),
    r = initialRange(b, true);
  assert.equal(rangeInfo(b, r).empty, 2);
  const before = JSON.stringify(b);
  const rough = publication(b, r, { ...initialOutput, notes: true }, schema);
  assert.equal(rough.chapters[1].text, "");
  assert.doesNotMatch(JSON.stringify(rough), /码头|机密大纲|作者备注/);
  const text = publication(
    b,
    { ...r, rough: false, finals: true },
    initialOutput,
    schema,
  );
  assert.doesNotMatch(JSON.stringify(text), /粗稿私密|后文|机密大纲|作者备注/);
  const notes = publication(
    b,
    { ...r, rough: false, scope: "chapter" },
    { ...initialOutput, notes: true },
    schema,
  );
  assert.match(notes.chapters[0].notes[0], /待修改 · 已处理.*作者备注/);
  assert.equal(JSON.stringify(b), before);
});
test("TXT 保留 UTF-8 BOM 和段间空行，Markdown 转义语法，HTML 仅含静态转义文本", () => {
  const text = renderEdition(sample("txt")).toString();
  assert.equal(text.charCodeAt(0), 0xfeff);
  assert.equal(text.split("甲卷").length, 2);
  assert.ok(text.includes("后文\n\n<script>"));
  const md = renderEdition(sample("md")).toString();
  assert.ok(md.includes("### 重逢"));
  assert.ok(md.includes("\\<script\\>"));
  const html = renderEdition(sample("html")).toString();
  assert.ok(html.includes('href="#ch3"'));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.doesNotMatch(html, /<script>|作者备注/);
});
test("DOCX 包的文件索引、关系、分章标题及中文转义可解包", () => {
  const zip = unzip(renderEdition(sample("docx")));
  assert.match(zip.get("_rels/.rels")!, /word\/document.xml/);
  assert.match(zip.get("word/styles.xml")!, /Heading2/);
  assert.match(zip.get("word/document.xml")!, /码头&lt;灯&gt; &amp; 月✨/);
  assert.equal(
    zip.get("word/document.xml")!.match(/pageBreakBefore/g)?.length,
    2,
  );
});
test("EPUB 3 首项未压缩、导航与阅读顺序相同，章节标题开关不泄露原章名", () => {
  const p = sample("epub");
  p.settings.volumes = false;
  p.settings.headings = false;
  const data = renderEdition(p),
    zip = unzip(data);
  assert.equal(data.readUInt16LE(8), 0);
  assert.equal([...zip.keys()][0], "mimetype");
  assert.equal(zip.get("mimetype"), "application/epub+zip");
  assert.match(
    zip.get("OEBPS/package.opf")!,
    /idref="ch1".*idref="ch2".*idref="ch3"/,
  );
  assert.match(zip.get("OEBPS/nav.xhtml")!, /ch2.xhtml/);
  assert.doesNotMatch([...zip.values()].join(""), /重逢|尾声|乙卷|作者备注/);
});
test("分章使用独立目录和有序安全文件名，重名与重复导出不覆盖原文件", async () => {
  const dir = mkdtempSync(join(tmpdir(), "novel-export-")),
    p = sample("txt");
  p.settings.split = true;
  assert.equal(fileStem("NUL"), "_NUL");
  assert.doesNotMatch(fileStem("../目录\\标题:*?<>|"), /[\\/:*?<>|]/);
  const a = await writeEdition(p, dir),
    b = await writeEdition(p, dir);
  assert.notEqual(a, b);
  assert.deepEqual(readdirSync(a), [
    "0001-重逢.txt",
    "0002-重逢.txt",
    "0003-尾声.txt",
  ]);
  assert.match(readFileSync(join(a, "0002-重逢.txt"), "utf8"), /甲卷/);
  p.settings.headings = false;
  const noNames = await writeEdition(p, dir);
  assert.deepEqual(readdirSync(noNames), ["0001.txt", "0002.txt", "0003.txt"]);
  p.settings.split = false;
  writeFileSync(join(dir, "原稿.txt"), "留存");
  await assert.rejects(writeEdition(p, join(dir, "原稿")));
  assert.equal(readFileSync(join(dir, "原稿.txt"), "utf8"), "留存");
});
test("按书、稿件、范围分开记忆进度，拒绝损坏配置或已删除章的记录", () => {
  const b = book(),
    r = initialRange(b, false),
    key = progressKey(b.id, r);
  assert.notEqual(key, progressKey("another", r));
  assert.notEqual(key, progressKey(b.id, { ...r, rough: true }));
  assert.notEqual(key, progressKey(b.id, { ...r, scope: "range" }));
  assert.notEqual(key, progressKey(b.id, { ...r, finals: true }));
  const spot = { chapter: "2", paragraph: 4, fraction: 0.3 };
  assert.deepEqual(restoreSpot(JSON.stringify(spot), b.chapters), spot);
  assert.equal(
    restoreSpot(JSON.stringify(spot), b.chapters.slice(2)),
    undefined,
  );
  assert.equal(restoreSpot("坏档", b.chapters), undefined);
  assert.deepEqual(readAppearance('{"size":300}'), readerDefault);
});
test("拒绝未知格式、空列表和夹带未勾选的批注", () => {
  const p = sample("html");
  assert.equal(validPublication({ ...p, chapters: [] }), false);
  assert.equal(
    validPublication({
      ...p,
      settings: { ...p.settings, format: "bad" as FileFormat },
    }),
    false,
  );
  p.chapters[0].notes.push("越界批注");
  assert.throws(() => renderEdition(p));
});
