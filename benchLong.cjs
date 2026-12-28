// Repeatable in-memory long-book measurements. No real account, file I/O or model.
const { buildSync } = require("esbuild"),
  assert = require("node:assert/strict");
const mod = {};
new Function(
  "module",
  "require",
  buildSync({
    stdin: {
      contents: `export {Directory} from './src/directory';export {lookup} from './src/lookup';export {memoryParts,memoryScopes,emptyOptions} from './src/memory';export {chatSources} from './src/chatSources';export {scan} from './src/search';`,
      resolveDir: process.cwd(),
    },
    jsx: "automatic",
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
  }).outputFiles[0].text,
)(mod, require);
const {
  Directory,
  lookup,
  memoryParts,
  memoryScopes,
  emptyOptions,
  chatSources,
  scan,
} = mod.exports;
const { createElement } = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
const { Schema } = require("@tiptap/pm/model");
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*" },
    text: {},
  },
});
for (const size of [500, 5000]) {
  const needle = "银质船票";
  const volumes = Array.from({ length: size / 50 }, (_, i) => ({
    id: "v" + i,
    title: `第${i + 1}卷`,
  }));
  const chapters = Array.from({ length: size }, (_, i) => {
    const text = (
      "第" +
      (i + 1) +
      "章，" +
      (i === size - 2 ? needle : "") +
      "河面上的灯光正在一点点熄灭，摆渡人收起了长篙。".repeat(120)
    ).slice(0, 2000);
    return {
      id: "c" + i,
      volume: "v" + Math.floor(i / 50),
      title: `第${i + 1}章`,
      text,
      body: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      },
    };
  });
  const book = {
    id: "book",
    title: "舟",
    volumes,
    chapters,
    index: size - 1,
    memories: {},
  };
  for (const s of memoryScopes(book))
    if (s.kind === "chapter")
      book.memories[s.key] = {
        confirmed: {
          stamp: s.stamp,
          fields: {
            剧情摘要:
              s.end === size - 2 ? "找到了银质船票。" : "船夫收起长篙。",
          },
        },
      };
  const result = { chars: size * 2000 };
  function time(key, test, repeats = 5) {
    const times = [];
    for (let i = 0; i <= repeats; i++) {
      const start = performance.now();
      test();
      if (i) times.push(performance.now() - start);
    }
    result[key] = Number(
      times.sort((a, b) => a - b)[Math.floor(repeats / 2)].toFixed(2),
    );
  }
  time(
    "directorySSR",
    () => {
      const html = renderToStaticMarkup(createElement(Directory, { book }));
      result.rows = (html.match(/class="jump"/g) ?? []).length;
      assert(html.includes("current"));
    },
    3,
  );
  time("recentMemory", () =>
    assert.equal(memoryParts(book, { ...emptyOptions, recent: 3 }).length, 3),
  );
  time("queryMemory", () =>
    assert.equal(
      memoryParts(book, { ...emptyOptions, search: true }, needle).length,
      1,
    ),
  );
  time("lookup", () =>
    assert(
      lookup(book, null, { term: needle, kind: "", scope: "" }).some(
        (r) => r.kind === "正文",
      ),
    ),
  );
  time("find", () =>
    assert.equal(
      scan(book, schema, { term: needle, exact: false, scope: "book" }).page()
        .total,
      1,
    ),
  );
  time("chatRecall", () =>
    assert(
      chatSources(book, [], [], [], needle, true, 5000).text.includes(needle),
    ),
  );
  console.log(result);
}
