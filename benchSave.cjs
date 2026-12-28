// Compare identical, durable writes on a synthetic book in the OS temp directory.
const { buildSync } = require("esbuild"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const mod = {};
new Function(
  "module",
  "require",
  buildSync({
    stdin: {
      contents: `export {manuscriptStore} from './src/manuscriptStore';export {WriterChanges} from './src/writerChanges';`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "node",
    packages: "external",
    write: false,
    format: "cjs",
  }).outputFiles[0].text,
)(mod, require);
const { manuscriptStore, WriterChanges } = mod.exports;
const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-bench-save-"));
try {
  const file = path.join(tmp.path, "book.json");
  const store = manuscriptStore(tmp.path);
  for (const count of [500, 5000]) {
    const chapters = Array.from({ length: count }, (_, i) => {
      const text = (
        "第" +
        i +
        "章。" +
        "河面上的灯光正在一点点熄灭。".repeat(160)
      ).slice(0, 2000);
      return {
        id: "c" + i,
        title: "第" + i + "章",
        volume: "v",
        text,
        body: {
          type: "doc",
          content: [...text.matchAll(/.{1,100}/g)].map(([text]) => ({
            type: "paragraph",
            content: [{ type: "text", text }],
          })),
        },
      };
    });
    const book = {
      id: "book",
      title: "雾港",
      index: 0,
      volumes: [{ id: "v", title: "卷一" }],
      chapters,
      writing: { days: {} },
    };
    const changes = new WriterChanges(book);
    changes.edit(chapters[0]);
    const median = (values) =>
      values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
    function measure(fn, disk) {
      const elapsed = [],
        rss = [];
      for (let i = 0; i < 5; i++) {
        const target = chapters[0];
        target.text += "舟";
        target.body.content.at(-1).content[0].text += "舟";
        global.gc();
        const before = process.memoryUsage().rss;
        const start = performance.now();
        fn();
        elapsed.push(performance.now() - start);
        rss.push(process.memoryUsage().rss - before);
      }
      return {
        medianMs: +median(elapsed).toFixed(2),
        bytes: fs.statSync(disk).size,
        medianRssChangeMiB: +(median(rss) / 1048576).toFixed(1),
      };
    }
    const full = measure(() => store.save(book.id, JSON.stringify(book)), file);
    const edit = measure(
      () => store.patch(book.id, changes.encode(book)),
      file + ".pending",
    );
    const start = performance.now();
    assert(store.merge("book"));
    const mergeMs = Math.round(performance.now() - start);
    assert.equal(fs.readFileSync(file, "utf8"), JSON.stringify(book));
    assert(edit.bytes < full.bytes / 50);
    console.log({ chapters: count, full, edit, mergeMs });
  }
} finally {
  tmp.remove();
}
