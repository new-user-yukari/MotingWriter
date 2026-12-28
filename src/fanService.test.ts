import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { authorStore } from "./authorStore";
import { balance, newAuthor, validAuthor, type Author } from "./author";
import {
  postChapter,
  chapterFacts,
  serialReport,
  type Serial,
} from "./serials";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import type { Book } from "./shelf";
import { loadProfiles } from "./profiles";
import { discussionInput, fanService, fanSampling } from "./fanService";
import {
  parseFanPosts,
  validDiscussion,
  impressions,
  type Discussion,
  type FanRequest,
} from "./fanClub";
const at = Date.UTC(2027, 4, 6, 3);
const book = (): Book => ({
  id: "book",
  title: "云上车站",
  index: 0,
  summary: "简介不能发送",
  tools: { note: "大纲不能发送" },
  chapters: ["未发前言", "夜车", "雾", "终章秘密", "未发结尾"].map(
    (title, i) => ({
      title,
      id: "c" + i,
      text: `仅限${title}的正文。`,
      body: { type: "doc" },
      rough: { text: "粗稿秘密", body: { type: "doc" } },
    }),
  ),
});
const ref = { book: "book", chapter: "c2" };
const preview: FanRequest = {
  ...ref,
  op: "preview",
  previous: true,
  profile: "main",
};
const posts = [
  {
    fan: 2,
    text: "夜车怎么没有列车员？",
    replyTo: 0,
    memory: "我在意这趟车到底有没有人驾驶。",
  },
  { fan: 4, text: "你等等，谁按的喇叭？", replyTo: 1, memory: "听到了喇叭。" },
];
const discussion = (): Discussion => ({
  version: 1,
  at,
  model: "demo",
  usage: { input: 123 },
  posts: structuredClone(posts),
  replies: [],
});
function sample(b: Book) {
  let s: Serial | undefined;
  for (const i of [1, 2, 3])
    s = postChapter(
      s,
      {
        type: "post",
        book: b.id,
        chapter: "c" + i,
        signature: chapterFacts(b.chapters[i]).signature,
        genre: 1,
        pen: "老李",
        paid: false,
      },
      at,
      () => b,
    );
  return s!;
}
function setup() {
  const b = book(),
    series = sample(b);
  let a: Author = {
      ...newAuthor(),
      town: { serials: [series], orders: [], deals: [] },
    },
    fail = false,
    calls = 0,
    opened = true;
  let profiles = loadProfiles({
    model: "demo",
    url: "http://localhost:7000/v1",
  });
  let store = authorStore(
    () => a,
    (x) => {
      if (fail) throw Error("disk");
      a = x;
    },
  );
  let release: (() => void) | undefined,
    delay = false;
  const desk = fanService({
    store: () => store,
    source: () => b,
    profiles: () => profiles,
    active: () => opened,
    run: async (p, m, opts, signal, usage) => {
      calls++;
      assert.equal(p.model, "demo");
      assert.equal(m.length, 2);
      assert(opts.max_tokens);
      if (delay)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      usage.total = 987;
      return structuredClone(posts);
    },
  });
  async function approve() {
    const result = await desk.request(preview);
    assert(result.preview);
    return { ...ref, op: "generate" as const, ticket: result.preview.ticket };
  }
  return {
    desk,
    b,
    series,
    approve,
    calls: () => calls,
    read: () => a,
    fail: (v: boolean) => (fail = v),
    changeConfig: () => (profiles = structuredClone(profiles)),
    pause: () => (delay = true),
    resume: () => release?.(),
    leave: () => (opened = false),
    replace: () =>
      (store = authorStore(
        () => a,
        () => assert.fail(),
      )),
    sign: () => store.view({ kind: "sign" }),
  };
}
test("只采用发布顺序中的本章、前文与个人记忆，排除后来章节、作者回复及所有编辑资料", () => {
  const b = book(),
    s = sample(b);
  s.episodes[0].discussion = discussion();
  s.episodes[0].discussion.replies.push({ to: 1, text: "作者透露的大结局" });
  s.episodes[2].discussion = discussion();
  s.episodes[2].discussion.posts[0].memory = "终章秘密";
  b.chapters.reverse();
  b.title = "未发表书名";
  b.chapters[2].title = "新标题";
  const result = discussionInput(s, "c2", b, true);
  assert.equal(result.summary.memories, 2);
  assert.equal(result.summary.previous, 1);
  assert.match(result.summary.prompt, /仅限夜车的正文/);
  assert.match(result.summary.prompt, /仅限雾的正文/);
  assert.match(result.summary.prompt, /到底有没有人驾驶/);
  assert.doesNotMatch(
    result.summary.prompt,
    /终章秘密|未发前言|未发结尾|粗稿秘密|大结局|不能发送|未发表书名|新标题/,
  );
  assert.doesNotMatch(
    discussionInput(s, "c2", b, false).summary.prompt,
    /仅限夜车的正文/,
  );
  b.chapters.find((c) => c.id === "c1")!.text = "后来才写的剧透";
  const skip = discussionInput(s, "c2", b, true);
  assert.equal(skip.summary.skipped, 1);
  assert(!skip.summary.prompt.includes("剧透"));
  b.chapters.find((c) => c.id === "c2")!.text = "改写版";
  assert.throws(() => discussionInput(s, "c2", b, true), /修改/);
});
test("预览不发请求，票据限定章节和配置，发出前重新核对正文", async () => {
  const x = setup(),
    go = await x.approve();
  assert.equal(x.calls(), 0);
  assert((await x.desk.request({ ...go, chapter: "c1" })).error);
  x.changeConfig();
  assert((await x.desk.request(go)).error);
  const ticket = await x.approve();
  x.b.chapters[2].text = "新写的秘密";
  assert((await x.desk.request(ticket)).error);
  assert.equal(x.calls(), 0);
  x.leave();
  assert((await x.desk.request(preview)).error);
});
test("并发和二次点击不会重复请求，后台入账保留，作者回复与评论一起随整库备份保存", async (t) => {
  const x = setup(),
    go = await x.approve(),
    prior = serialReport(x.series);
  x.pause();
  const generating = x.desk.request(go);
  assert((await x.desk.request(go)).error);
  x.sign();
  const ink = balance(x.read()).ink;
  x.resume();
  assert((await generating).updated);
  assert.equal(x.calls(), 1);
  assert((await x.desk.request(preview)).error);
  assert.equal(x.calls(), 1);
  assert(
    (await x.desk.request({ ...ref, op: "reply", to: 1, text: "等下章揭晓！" }))
      .updated,
  );
  assert(
    (await x.desk.request({ ...ref, op: "reply", to: 88, text: "无效" })).error,
  );
  assert.equal(balance(x.read()).ink, ink);
  const s = x.read().town!.serials![0],
    d = s.episodes[1].discussion!;
  assert.equal(d.replies[0].text, "等下章揭晓！");
  assert.equal(d.usage.total, 987);
  assert(validAuthor(x.read()));
  assert.equal(impressions(s, 0).size, 0);
  assert.equal(impressions(s, 1).get(2)!.number, 2);
  const after = serialReport(s);
  assert.equal(after.income, prior.income);
  assert.equal(after.followers, prior.followers);
  assert.equal(after.rating, prior.rating);
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-fans-"));
  t.after(() => tmp.remove());
  const copy = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, x.read()))[0].bytes.toString(),
  );
  assert.deepEqual(copy, x.read());
  copy.town!.serials![0].episodes[1].discussion!.posts[0].replyTo = 1;
  assert(!validAuthor(copy));
});
test("取消或切换书库时不写入迟到的结果", async () => {
  for (const replace of [false, true]) {
    const x = setup(),
      go = await x.approve();
    x.pause();
    const task = x.desk.request(go);
    if (replace) x.replace();
    else await x.desk.request({ ...go, op: "cancel" });
    x.resume();
    assert((await task).error);
    assert(!x.read().town!.serials![0].episodes[1].discussion);
  }
});
test("模型成功但写盘失败只需重试本地保存", async () => {
  const x = setup(),
    go = await x.approve();
  x.fail(true);
  assert((await x.desk.request(go)).retrySave);
  assert(!x.read().town!.serials![0].episodes[1].discussion);
  assert((await x.desk.request(preview)).retrySave);
  x.fail(false);
  assert((await x.desk.request({ ...ref, op: "save" })).updated);
  assert.equal(x.calls(), 1);
  assert(validAuthor(x.read()));
});
test("评论解析限定身份与回复方向，异常输出不作为正文落盘", () => {
  const response = JSON.stringify({ comments: posts });
  assert.deepEqual(parseFanPosts("```json\n" + response + "\n```"), posts);
  for (const change of [
    { replyTo: 2 },
    { text: "" },
    { fan: 2 },
    { fan: 7 },
    { memory: "a".repeat(201) },
  ])
    assert.throws(() =>
      parseFanPosts(
        JSON.stringify({ comments: [posts[0], { ...posts[1], ...change }] }),
      ),
    );
  assert.throws(() => parseFanPosts("随便的回复"));
  assert(!validDiscussion({ ...discussion(), usage: { total: -1 } }));
});
test("长章截取首尾并保留发送预览，输出限制兼容两种参数名", () => {
  const b = book();
  b.chapters[2].text =
    "开头" + "a".repeat(12500) + "中段秘密" + "b".repeat(12500) + "结尾";
  const x = discussionInput(sample(b), "c2", b, true);
  assert(x.summary.truncated);
  assert(!x.summary.prompt.includes("中段秘密"));
  assert(x.summary.prompt.includes("结尾"));
  assert(x.summary.input > 5000);
  const p = loadProfiles({ model: "demo", url: "http://localhost:7000/v1" })
    .profiles[0];
  assert.equal(fanSampling(p).output, 2200);
  assert.deepEqual(
    fanSampling({
      ...p,
      sampling: { max_completion_tokens: 4600, temperature: 0.75 },
    }).sampling,
    { max_completion_tokens: 3000, temperature: 0.75 },
  );
});
