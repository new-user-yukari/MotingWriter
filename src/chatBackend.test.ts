// node_modules/.bin/esbuild src/chatBackend.test.ts --bundle --platform=node | node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { validDrafts } from "./drafts";
import { contextFor, makePlan, type Task } from "./ai";
import { defaultPreset } from "./prompts";
import {
  chatRequests,
  chatStore,
  draftStore,
  modelBase,
  type ChatMessages,
} from "./chatBackend";

test("每书独立，损坏、错书和无法无损保存的数据都不能覆盖旧记录", (t) => {
  const temp = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "loreweaver-chat-"),
  );
  const root = temp.path;
  t.after(() => temp.remove());
  const manuscript = path.join(root, "book.json");
  fs.writeFileSync(manuscript, "原稿");
  const store = chatStore(root);
  const other = "book-12345678-1234-1234-1234-123456789abc";
  const first = { threads: [{ title: "故事🌙" }] };
  assert.equal(store.load("book"), undefined);
  assert.deepEqual(fs.readdirSync(root), ["book.json"]);
  for (const bad of ["../book", "..\\model", "prompts", "", ["book"] as any]) {
    assert.equal(store.load(bad), null);
    assert.equal(store.save(bad, first), false);
  }
  assert.equal(store.save("book", first), true);
  assert.equal(store.load(other), undefined);
  assert.equal(store.save(other, ["另一本"]), true);
  assert.equal(store.save(other, ["已更新"]), true);
  for (const bad of [undefined, null, { text: undefined }, [NaN], 1n])
    assert.equal(store.save("book", bad), false);
  assert.deepEqual(chatStore(root).load("book"), first);
  const folder = path.join(root, "chats");
  const file = path.join(folder, "book.json");
  const original = fs.readFileSync(file, "utf8");
  t.mock.method(fs, "renameSync", () => {
    throw Error("写入失败");
  });
  assert.equal(store.save("book", []), false);
  assert.equal(fs.readFileSync(file, "utf8"), original);
  assert.equal(fs.readdirSync(folder).length, 2);
  t.mock.restoreAll();
  for (const bad of [
    "{",
    "null",
    "{}",
    original.replace('"book"', '"' + other + '"'),
  ]) {
    fs.writeFileSync(file, bad);
    assert.equal(store.load("book"), null);
    assert.equal(store.save("book", []), false);
    assert.equal(fs.readFileSync(file, "utf8"), bad);
  }
  assert.deepEqual(store.load(other), ["已更新"]);
  assert.equal(fs.readFileSync(manuscript, "utf8"), "原稿");
});

test("创作草稿按书和章节隔离，禁止覆盖错章、损坏或写入方向异常的版本", (t) => {
  const temp = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "loreweaver-drafts-"),
  );
  t.after(() => temp.remove());
  const chapter = "../第一卷/渡船".repeat(10);
  const store = draftStore(temp.path, chapter, validDrafts);
  const book = {
    id: "book",
    title: "渡船",
    index: 0,
    chapters: [
      { id: chapter, title: "第一章", body: { type: "doc" }, text: "" },
    ],
    tools: { ["outline-" + chapter]: "上船" },
  };
  const task: Task = {
    style: "细纲生成粗稿",
    goal: 1000,
    tolerance: 10,
    refs: [],
    picked: [],
    previous: 0,
    requirement: "",
  };
  const plan = makePlan(
    book,
    task,
    [],
    contextFor(book, task.style),
    defaultPreset,
  );
  const v = {
    token: "1",
    text: "她跳上了甲板。",
    plan,
    task,
    originals: JSON.stringify([chapter, book.chapters[0].body, null]),
  };
  const good = { active: "1", versions: [v] };
  assert.equal(store.load("book"), undefined);
  assert.equal(store.save("book", good), true);
  assert.equal(
    store.load("book-12345678-1234-1234-1234-123456789abc"),
    undefined,
  );
  assert.equal(
    draftStore(temp.path, "第二章", validDrafts).load("book"),
    undefined,
  );
  assert.equal(chatStore(temp.path).load("book"), undefined);
  for (const data of [
    { ...good, active: "2" },
    { ...good, versions: [v, v] },
    { ...good, versions: [{ ...v, plan: { ...plan, toRough: false } }] },
  ]) {
    assert.equal(store.save("book", data), false);
    assert.deepEqual(store.load("book"), good);
  }
  const folder = path.join(temp.path, "drafts");
  const file = path.join(folder, fs.readdirSync(folder)[0]);
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const bad of [
    "{",
    JSON.stringify({ ...saved, chapterId: "错章" }),
    JSON.stringify({ ...saved, data: { ...good, versions: [null] } }),
  ]) {
    fs.writeFileSync(file, bad);
    assert.equal(store.load("book"), null);
    assert.equal(store.save("book", good), false);
    assert.equal(fs.readFileSync(file, "utf8"), bad);
  }
});

test("HTTP 与 HTTPS 接口地址解析，拒绝混入凭据和参数", () => {
  assert.equal(
    modelBase("https://example.org/v1/chat/completions/"),
    "https://example.org/v1",
  );
  assert.equal(modelBase("http://[::1]:8000/"), "http://[::1]:8000");
  for (const url of [
    "http://example.org/?token=secret",
    "http://key@example.org",
    "http:example.org",
    "http:///example.org",
    "https://key@example.org",
    "https://example.org/?x=1",
    "https://example.org/v1?",
    "https://example.org/v1#",
    "file:///tmp/model",
  ])
    assert.throws(() => modelBase(url));
});

const messages: ChatMessages = [
  { role: "system", content: "写作助手" },
  { role: "assistant", content: "上一轮" },
  { role: "user", content: "继续" },
];
const event = (content: string, finish_reason?: string) =>
  "data: " +
  JSON.stringify({ choices: [{ delta: { content }, finish_reason }] });

test("SSE 按字节分片，保留中文、表情、空白和最后一个无换行事件", async () => {
  const bytes = Buffer.from(
    [
      "\ufeff: ping",
      "",
      "event: message",
      'data: {"choices":',
      'data: [{"delta":{"role":"assistant"}}]}',
      "",
      event(" 月🌙"),
      "",
      event("\n亮 "),
      "",
      'data: {"choices":[]}',
      "",
      "data: [DONE]",
    ].join("\r\n"),
  );
  const chunks: string[][] = [];
  const chat = chatRequests(
    async (input) => {
      assert.deepEqual(input, messages);
      return new Response(
        new ReadableStream({
          start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
          },
        }),
      );
    },
    (...args) => chunks.push(args),
  );
  assert.equal(await chat.ask("id", messages), " 月🌙\n亮 ");
  assert.deepEqual(chunks, [
    ["id", " 月🌙"],
    ["id", "\n亮 "],
  ]);
});

test("显式结束即可返回，兼容忽略 stream 的 JSON 响应", async () => {
  const chunks: string[] = [];
  const chat = chatRequests(
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(Buffer.from(event("完", "stop") + "\n\n"));
          },
        }),
      ),
    (_, text) => chunks.push(text),
  );
  assert.equal(await chat.ask("id", messages), "完");
  const json = chatRequests(
    async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: " 一次返回 " } }],
        }),
      ),
    (_, text) => chunks.push(text),
  );
  assert.equal(await json.ask("id", messages), " 一次返回 ");
  assert.deepEqual(chunks, ["完", " 一次返回 "]);
});

test("中断、截断、格式错误及空结果不会当作成功", async () => {
  for (const body of [
    event("半句"),
    event("半句", "length"),
    event("半句", "content_filter"),
    event("半句") + '\n\ndata: {"error":{"message":"error"}}\n\ndata: [DONE]',
    event("半句") + "\n\ndata: {\n\ndata: [DONE]",
    event("半句") + '\n\ndata: {"choices":[null]}\n\ndata: [DONE]',
    "data: [DONE]",
    '{"choices":[{"message":{"content":"半句"},"finish_reason":"length"}]}',
    '{"error":"error"}',
  ]) {
    const chat = chatRequests(
      async () => new Response(body),
      () => {},
    );
    await assert.rejects(chat.ask("id", messages));
  }
});

test("无效请求在访问模型前被拒绝", async () => {
  let calls = 0;
  const chat = chatRequests(
    async () => {
      calls++;
      return new Response();
    },
    () => {},
  );
  await assert.rejects(chat.ask(" ", messages));
  await assert.rejects(chat.ask("id", []));
  await assert.rejects(chat.ask("id", new Array(1)));
  await assert.rejects(
    chat.ask("id", [{ role: "tool", content: "test" }] as any),
  );
  assert.equal(calls, 0);
});

test("取消只影响对应请求，异常后可重用 ID，窗口关闭可全部停止", async () => {
  const seen: string[] = [];
  let notify!: () => void;
  const received = new Promise<void>((resolve) => {
    notify = resolve;
  });
  const chat = chatRequests(
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(Buffer.from(event("开头") + "\n\n"));
          },
        }),
      ),
    (id) => {
      seen.push(id);
      if (seen.length === 2) notify();
    },
  );
  const a = chat.ask("a", messages);
  const b = chat.ask("b", messages);
  await assert.rejects(chat.ask("a", messages), /进行中/);
  await received;
  chat.stop("a");
  await assert.rejects(a, /取消/);
  const again = chat.ask("a", messages);
  chat.stopAll();
  await Promise.all([assert.rejects(again, /取消/), assert.rejects(b, /取消/)]);
  assert.deepEqual(seen.sort(), ["a", "b"]);
});
