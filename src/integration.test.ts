import { httpPermissions, remoteHttp } from "./modelEndpoint";
import { publicModels, importModels } from "./accountBackup";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readUsage,
  addUsage,
  emptyUsage,
  hitRate,
  validLog,
  type Usage,
} from "./usage";
import { chatRequests } from "./chatBackend";
import {
  modelList,
  resolveConfig,
  modelFetch,
  complete,
  endpoint,
} from "./modelClient";
import { parseNovel } from "./importText";
import { memoryScopes } from "./memory";
import { planChat, newThread, firstReading, loadLibrary } from "./chatModel";
import {
  makePlan,
  contextFor,
  messages,
  fitPlan,
  selectedReferences,
  type Task,
} from "./ai";
import { defaultPreset } from "./prompts";
import { reviewPlan } from "./reading";
import { builtInPersonas } from "./personas";
const sample = [{ role: "user" as const, content: "ok" }];
test("服务端用量缺失与零命中区分，兼容两种缓存字段，汇总按参与统计的输入加权", () => {
  const a = readUsage({
      prompt_tokens: 100,
      completion_tokens: 20,
      prompt_tokens_details: { cached_tokens: 0 },
    }),
    b = readUsage({
      prompt_cache_hit_tokens: 750,
      prompt_cache_miss_tokens: 150,
      completion_tokens: 8,
    });
  assert.equal(hitRate(a.cached, a.input), "0.0%");
  assert.equal(b.total, 908);
  assert.equal(b.input, 900);
  const log = emptyUsage();
  for (const u of [
    a,
    b,
    readUsage({ prompt_tokens: 2000, completion_tokens: 1 }),
    readUsage(null),
  ])
    addUsage(log, { ...u, at: 1, task: "对话", model: "x", ok: true });
  assert.equal(log.calls, 4);
  assert.equal(log.reported, 3);
  assert.equal(log.cacheCalls, 2);
  assert.equal(log.input, 3000);
  assert.equal(hitRate(log.cached, log.cacheInput), "75.0%");
  assert.equal(hitRate(undefined, 999), "未返回");
  assert.equal(
    readUsage({ prompt_tokens: 3, prompt_tokens_details: { cached_tokens: 4 } })
      .cached,
    undefined,
  );
  assert(validLog(log));
});
test("流式显式 stop 之后仍收集 usage，不把统计写进正文，兼容 JSON 回复", async () => {
  const usage = {
    prompt_tokens: 100,
    completion_tokens: 2,
    total_tokens: 102,
    prompt_tokens_details: { cached_tokens: 60 },
  };
  const body = {
    choices: [{ message: { content: "正文" }, finish_reason: "stop" }],
  };
  for (const payload of [
    `data: ${JSON.stringify(body)}\n\ndata: ${JSON.stringify({ usage, choices: [] })}\n\ndata: [DONE]\n\n`,
    JSON.stringify({ ...body, usage }),
  ]) {
    const seen: Usage[] = [];
    let chunk = "";
    const api = chatRequests(
      async () => new Response(payload),
      (_, s) => {
        chunk += s;
      },
    );
    assert.equal(await api.ask("id", sample, (u) => seen.push(u)), "正文");
    assert.equal(chunk, "正文");
    assert.deepEqual(seen, [{ input: 100, output: 2, total: 102, cached: 60 }]);
  }
});
test("连接测试与列表同地址可复用密钥，更换路径或清空时不解密", () => {
  const saved = {
    url: "https://example.org/v1",
    model: "x",
    secret: "encrypted",
  };
  const typed = { url: saved.url + "/chat/completions/", model: "y", key: "" };
  assert.equal(resolveConfig(saved, typed, () => "old").key, "old");
  for (const draft of [
    { ...typed, url: "https://example.org/v2" },
    { ...typed, url: "https://other.invalid/v1" },
    { ...typed, url: "http://example.org/v1" },
    { ...typed, clearKey: true },
  ])
    assert.equal(
      resolveConfig(
        saved,
        draft,
        () => {
          throw Error("不应解密");
        },
        () => true,
      ).key,
      "",
    );
  assert.equal(endpoint("http://other.invalid/v1"), "http://other.invalid/v1");
  assert.equal(
    endpoint("http://localhost:8080/v1/models/"),
    "http://localhost:8080/v1",
  );
});
test("模型列表去重，流式用量可关闭，不自动重发，非流式创作记录 usage，错误不透出密钥", async (t) => {
  const config = {
    url: "https://service.invalid/v1",
    key: "secret",
    model: "a",
    streamUsage: true,
  };
  const signal = new AbortController().signal;
  const sent: any[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: any) => {
    sent.push({ url, ...init });
    if (init.method === "GET")
      return Response.json({ data: [{ id: "b" }, { id: "a" }, { id: "a" }] });
    if (JSON.parse(init.body).stream)
      return new Response("secret", { status: 400 });
    return Response.json({
      choices: [{ message: { content: "草稿" } }],
      usage: { prompt_tokens: 123, completion_tokens: 78 },
    });
  });
  assert.deepEqual(await modelList(config, signal), ["a", "b"]);
  assert.equal(sent[0].url, config.url + "/models");
  assert.equal(sent[0].redirect, "error");
  await assert.rejects(
    modelFetch(config, signal, sample, true),
    /stream_options/,
  );
  await assert.rejects(
    modelFetch({ ...config, streamUsage: false }, signal, sample, true),
    (e) => !/secret|stream_options/.test(String(e)),
  );
  let stats: Usage = {};
  assert.equal(
    await complete(config, signal, sample, (u) => (stats = u)),
    "草稿",
  );
  assert.equal(stats.total, 201);
  assert.equal(sent.length, 4);
  assert(JSON.parse(sent[1].body).stream_options.include_usage);
  assert(!JSON.parse(sent[2].body).stream_options);
});
function novel() {
  const b = parseNovel(
    "第1章 信\n" +
      "旧事".repeat(2400) +
      "\n第2章 船\n" +
      "新事".repeat(2300) +
      "\n第3章 岸\n回到岸上。\n第4章 后文\n不能透露的答案",
    "雾港",
  );
  b.index = 2;
  const s = memoryScopes(b).find((s) => s.kind === "chapter")!;
  b.memories = {
    [s.key]: {
      confirmed: {
        stamp: s.stamp,
        fields: { 剧情摘要: "可用的前章摘要", 作者设定: "隐秘设定" },
      },
      pending: { stamp: s.stamp, fields: { 剧情摘要: "候选稿内容" } },
    },
  };
  return b;
}
test("智能对话保持初读边界，只带最近完整正文和已确认摘要，过期时跳过，优先手选", () => {
  const b = novel(),
    thread = firstReading(b, b.chapters[2].id!);
  Object.assign(thread, { smart: true, limit: 8000, previous: 2, auto: false });
  const run = () => planChat(b, [], thread, defaultPreset, "回顾");
  const p = run();
  const text = JSON.stringify(p.messages);
  assert(p.used <= 8000);
  assert(text.includes(b.chapters[1].text));
  assert.match(text, /可用的前章摘要/);
  assert.doesNotMatch(text, /候选稿内容|隐秘设定|不能透露|旧事/);
  assert.match(p.allocation!.join(""), /已确认摘要/);
  b.chapters[0].text += "改";
  assert.doesNotMatch(JSON.stringify(run().messages), /可用的前章摘要/);
  thread.picked = ["chapter:" + b.chapters[0].id];
  assert(JSON.stringify(run().messages).includes(b.chapters[0].text));
  const invalid = loadLibrary(undefined)!;
  Object.assign(invalid.threads[0], { smart: "yes" });
  assert.equal(loadLibrary(invalid), null);
});
test("创作智能预算按序列化后的真实字符计数，预览、过期重算和试读均使用同一范围", () => {
  const b = novel();
  const task: Task = {
    style: "细纲生成",
    goal: 3000,
    tolerance: 10,
    requirement: "",
    previous: 2,
    refs: [],
    picked: [],
    smartLimit: 8000,
  };
  const options = contextFor(b, task.style),
    p = makePlan(b, task, [], options, defaultPreset);
  assert.equal(
    messages(p).reduce((n, m) => n + m.content.length, 0),
    p.allocation?.used,
  );
  assert(p.allocation!.used <= 8000);
  assert.match(JSON.stringify(p.data), /可用的前章摘要/);
  const refs = selectedReferences(b, options, task);
  fitPlan(b, task, p.system.length, { ...p.data, 参考资料: refs });
  assert.deepEqual(refs, p.data.参考资料);
  const r = reviewPlan(
    b,
    {
      chapterId: b.chapters[2].id!,
      readers: ["reader"],
      kinds: ["段落反应"],
      previous: 2,
      smart: true,
    },
    builtInPersonas,
    8000,
  )[0];
  assert.match(JSON.stringify(r.messages), /可用的前章摘要/);
  assert.doesNotMatch(JSON.stringify(r.messages), /隐秘设定|不能透露/);
});

test("对话采样参数仅允许受支持的数值，模型默认不发送，零值完整保留", async (t) => {
  const c = {
      url: "https://service.invalid/v1",
      model: "a",
      key: "",
      streamUsage: true,
    },
    signal = new AbortController().signal;
  const bodies: any[] = [];
  t.mock.method(globalThis, "fetch", async (_: string, init: any) => {
    bodies.push(JSON.parse(init.body));
    return new Response("{}");
  });
  await modelFetch(c, signal, sample, true);
  assert(!Object.hasOwn(bodies[0], "temperature"));
  const params = {
    temperature: 0,
    top_p: 0.85,
    frequency_penalty: -0.4,
    presence_penalty: 0,
    top_k: 24,
    min_p: 0.05,
    repetition_penalty: 1.2,
    max_completion_tokens: 1024,
  };
  await modelFetch(c, signal, sample, true, params);
  for (const [k, v] of Object.entries(params)) assert.equal(bodies[1][k], v);
  for (const bad of [
    { temperature: 2.1 },
    { top_p: -1 },
    { top_k: 1.1 },
    { temperature: NaN },
    { max_tokens: 25, max_completion_tokens: 50 },
    { model: "wrong" },
    { stream: false },
  ])
    await assert.rejects(
      modelFetch(c, signal, sample, true, bad as any),
      /参数无效/,
    );
  assert.equal(bodies.length, 2);
});
test("旧消息兼容，回复版本独立保存用量与参数，历史请求不会夹带用量", () => {
  const log = loadLibrary(undefined)!,
    t = log.threads[0];
  t.sampling = { temperature: 0.6 };
  t.posts.push(
    { id: "1", role: "user", at: 0, versions: [{ text: "提问" }] },
    {
      id: "2",
      role: "assistant",
      at: 1,
      versions: [
        { text: "旧回复" },
        {
          text: "新回复",
          usage: { input: 900, output: 20, total: 920, cached: 500 },
          sampling: { temperature: 0 },
        },
      ],
    },
  );
  assert.deepEqual(loadLibrary(JSON.parse(JSON.stringify(log))), log);
  assert.deepEqual(
    planChat(novel(), [], t, defaultPreset, "继续").messages[2],
    { role: "assistant", content: "新回复" },
  );
  assert.equal(
    loadLibrary({ ...log, threads: [{ ...t, sampling: { temperature: 3 } }] }),
    null,
  );
  t.posts[1].versions[1].usage = { input: -1 };
  assert.equal(loadLibrary(log), null);
});
test("达到输出上限仍保留已收到的文本及随后返回的用量，不计为完整回复", async () => {
  const api = chatRequests(
    async () =>
      new Response(
        'data: {"choices":[{"delta":{"content":"半句"},"finish_reason":"length"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2}}\n\ndata: [DONE]\n\n',
      ),
    (_, s) => {
      chunk += s;
    },
  );
  let chunk = "",
    stats: Usage = {};
  await assert.rejects(
    api.ask("id", sample, (u) => (stats = u)),
    /截断/,
  );
  assert.equal(chunk, "半句");
  assert.equal(stats.total, 22);
});

import {
  loadProfiles,
  modelView,
  routeFor,
  routed,
  saveProfiles,
  type ProfileInput,
} from "./profiles";
import { ServiceUnavailable } from "./modelClient";
import { combinedSampling } from "./sampling";
import {
  composePrompts,
  presetFile,
  importPreset,
  type PromptPreset,
} from "./prompts";
import { branchThread, post } from "./chatModel";
function makeLibrary() {
  const old = loadProfiles({
    model: "alpha",
    url: "https://one.invalid/v1",
    secret: "ciphertext",
  });
  const profiles: ProfileInput[] = [
    { ...modelView(old).profiles[0], key: "" },
    ...["writer", "summary", "backup"].map((name) => ({
      id: name,
      name,
      model: name,
      url: `https://${name}.invalid/v1`,
      key: "test",
      sampling: { temperature: 0.5 },
    })),
  ];
  return saveProfiles(
    old,
    profiles,
    {
      primary: "main",
      chat: "",
      creation: "writer",
      summary: "summary",
      backup: "backup",
    },
    (s) => "encrypted:" + s,
  );
}
test("旧模型配置迁移，任务独立路由，同地址不同配置不会继承密钥", () => {
  const lib = makeLibrary(),
    view = modelView(lib);
  assert.equal(lib.profiles[0].secret, "ciphertext");
  assert.equal(lib.profiles[1].secret, "encrypted:test");
  assert.equal(routeFor(lib, "故事记忆").model, "summary");
  assert.equal(routeFor(lib, "对话摘要").model, "summary");
  assert.equal(routeFor(lib, "创作").model, "writer");
  assert.equal(routeFor(lib, "模拟读者").model, "alpha");
  assert.doesNotMatch(JSON.stringify(view), /ciphertext|encrypted|secret/);
  const profiles = view.profiles.map((p) => ({ ...p, key: "" }));
  profiles[1].url = profiles[0].url;
  assert.equal(
    saveProfiles(lib, profiles, lib.routes, (s) => s).profiles[1].secret,
    "",
  );
  assert.throws(() =>
    saveProfiles(lib, profiles.slice(0, -1), lib.routes, (s) => s),
  );
  assert.deepEqual(loadProfiles(JSON.parse(JSON.stringify(lib))), lib);
});
test("只有明确设置备用时才对可恢复的服务故障切换一次，鉴权失败和取消不重试", async () => {
  const lib = makeLibrary(),
    calls: string[] = [];
  assert.equal(
    await routed(lib, "创作", async (p) => {
      calls.push(p.model);
      if (p.model === "writer") throw new ServiceUnavailable();
      return p.model;
    }),
    "backup",
  );
  assert.deepEqual(calls, ["writer", "backup"]);
  for (const error of [Error("401"), Error("停止"), Error("回复不完整")]) {
    const n = calls.length;
    await assert.rejects(
      routed(lib, "对话", async (p) => {
        calls.push(p.id);
        throw error;
      }),
    );
    assert.equal(calls.length, n + 1);
  }
  lib.routes.backup = "";
  await assert.rejects(
    routed(lib, "创作", async () => {
      throw new ServiceUnavailable("no retry");
    }),
    /no retry/,
  );
});
test("生成参数按单项覆盖，同一请求只发送一个输出上限字段", () => {
  assert.deepEqual(
    combinedSampling(
      { temperature: 1, top_p: 0.95, max_tokens: 100 },
      { temperature: 0.8, max_completion_tokens: 200 },
      { temperature: 0 },
    ),
    { temperature: 0, top_p: 0.95, max_completion_tokens: 200 },
  );
});
const personal: PromptPreset = {
  ...defaultPreset,
  id: "example",
  name: "测试编排",
  userName: "作者甲",
  system: "通用 {{book}}",
  tasks: { ...defaultPreset.tasks, 对话: "{{task}} · {{chapter}}" },
  sampling: { temperature: 0.42 },
  blocks: [
    {
      id: "b",
      name: "人物",
      position: "任务前",
      scope: "全部",
      enabled: true,
      text: "欢迎 {{user}}，我是 {{char}}",
    },
    {
      id: "a",
      name: "开头",
      position: "通用前",
      scope: "对话",
      enabled: true,
      text: "卷名 {{volume}}",
    },
    {
      id: "c",
      name: "第二条",
      position: "任务前",
      scope: "全部",
      enabled: true,
      text: "另一个条目",
    },
    {
      id: "d",
      name: "关闭",
      position: "任务后",
      scope: "全部",
      enabled: false,
      text: "不应出现",
    },
    {
      id: "e",
      name: "结尾",
      position: "系统末尾",
      scope: "创作",
      enabled: true,
      text: "只给创作",
    },
  ],
};
test("条目顺序、注入点和宏变量按任务应用，初读不发送作者预设", () => {
  const b = novel(),
    c = composePrompts(personal, "对话", b, "推理搭档");
  assert.equal(c.head[1], "通用 雾港");
  assert.equal(c.head[2], "欢迎 作者甲，我是 推理搭档");
  assert.equal(c.head[3], "另一个条目");
  assert.match(c.head[4], /对话 · 第3章/);
  const p = planChat(
    b,
    [],
    firstReading(b, b.chapters[1].id!),
    personal,
    "试读",
  );
  assert.doesNotMatch(JSON.stringify(p.messages), /作者甲|另一个条目|只给创作/);
  const t: Task = {
    style: "细纲生成",
    goal: 1000,
    tolerance: 10,
    previous: 0,
    requirement: "",
    refs: [],
    picked: [],
  };
  const plan = makePlan(b, t, [], contextFor(b, t.style), personal);
  assert.match(plan.system, /只给创作$/);
  assert.doesNotMatch(plan.system, /不应出现|卷名|推理搭档/);
  assert.deepEqual(plan.sampling, personal.sampling);
  assert.deepEqual(
    composePrompts(
      { ...personal, systemOff: true, taskOff: ["对话"], blocks: [] },
      "对话",
      b,
    ).head,
    [],
  );
});
test("单预设导入生成独立 ID、保留参数、解决重名，拒绝无效字段和格式", () => {
  const json = presetFile(personal);
  const imported = importPreset(json, [personal]);
  assert.notEqual(imported.id, personal.id);
  assert.notEqual(imported.blocks![0].id, personal.blocks![0].id);
  assert.equal(imported.name, "测试编排 (2)");
  assert.deepEqual(imported.sampling, personal.sampling);
  assert.deepEqual(
    composePrompts(imported, "对话", novel()),
    composePrompts(personal, "对话", novel()),
  );
  assert.throws(() => importPreset(json.replace("0.42", "123"), []));
  assert.throws(() => importPreset("{}", []));
});
test("分支复制所选版本，隔离晚于分支点的摘要和后文，保留初读边界及原对话", () => {
  const b = novel(),
    t = firstReading(b, b.chapters[1].id!);
  t.posts = [
    post("user", { text: "开头" }),
    post("assistant", { text: "选中的推测", usage: { total: 32 } }),
    post("user", { text: "后续" }),
  ];
  t.posts[1].versions.push({ text: "另一个版本" });
  t.summary = { through: 3, text: "后面揭晓的答案" };
  t.sampling = { temperature: 0.5 };
  const fork = branchThread(t, 1, [t]);
  assert.deepEqual(fork.reading, t.reading);
  assert.equal(fork.posts.length, 2);
  assert.equal(fork.branchOf, t.id);
  assert.equal(fork.summary, undefined);
  assert.equal(fork.posts[1].versions.length, 1);
  assert.doesNotMatch(JSON.stringify(fork), /后面揭晓|另一个版本|后续/);
  fork.posts[1].versions[0].text = "修改";
  assert.equal(t.posts[1].versions[0].text, "选中的推测");
  assert(loadLibrary({ version: 1, active: fork.id, threads: [fork] }));
  assert.throws(() => branchThread(t, 6, [t]));
});

import {
  InputMeter,
  estimatedInput,
  presetTokens,
  type TokenRow,
} from "./tokenEstimate";
import { promptSequence, promptContext } from "./prompts";
import { workPreview } from "./workAgent";
function checkTokenSums(rows: TokenRow[], total: number) {
  assert.equal(
    rows.reduce((n, row) => n + row.tokens, 0),
    total,
  );
  for (const row of rows) {
    assert(Number.isInteger(row.tokens) && row.tokens >= 0);
    if (row.children) checkTokenSums(row.children, row.tokens);
  }
}
test("本地 Token 估算复用中英文权重，分组和同名条目逐项计入，关闭项不计入", () => {
  assert.equal(estimatedInput([]), 0);
  assert.equal(
    estimatedInput([{ content: "1234567890" }, { content: "中文" }]),
    22,
  );
  assert.equal(estimatedInput([{ content: "字".repeat(1000000) }]), 1100008);
  const b = novel();
  const preset: PromptPreset = {
    ...personal,
    systemOff: true,
    taskOff: ["对话"],
    groups: [{ id: "g", name: "读稿提示", mode: "普通" }],
    blocks: [0, 1, 2].map((i) => ({
      ...personal.blocks![0],
      id: String(i),
      name: "同名",
      groupId: "g",
      text: "{{book}} {{char}}",
      enabled: i !== 2,
    })),
  };
  const seq = promptSequence(preset, "对话", promptContext(b), "林初");
  const report = presetTokens(seq, "对话");
  assert.equal(report.total, 10);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].children?.length, 2);
  assert.equal(seq[1].duplicate, 1);
  checkTokenSums(report.rows, report.total);
  assert.deepEqual(presetTokens([], "细纲生成"), { total: 0, rows: [] });
});

test("对话估算只计本次实际纳入的历史和截断后的正文，检索初次请求包含协议", () => {
  const b = novel(),
    t = newThread();
  b.chapters[b.index].text = "灯".repeat(30000);
  t.fixed = ["本章内容", "本章细纲"];
  t.auto = false;
  t.limit = 8000;
  t.posts = [
    post("user", { text: "之前的问题" }),
    post("assistant", { text: "旧回复" }),
    post("user", { text: "这次的问题" }),
    post("assistant", { text: "省略的内容".repeat(100), incomplete: true }),
  ];
  t.summary = { text: "剧情摘要", through: 2 };
  const meter = new InputMeter();
  const p = planChat(b, [], t, personal, "核对", "", false, undefined, meter);
  assert.deepEqual(p, planChat(b, [], t, personal, "核对"));
  const before = meter.report(p.messages);
  checkTokenSums(before.rows, before.total);
  assert.equal(before.total, estimatedInput(p.messages));
  const value = (name: string) =>
    before.rows.find((r) => r.label === name)!.tokens;
  assert(value("对话摘要") > 0 && value("历史消息") < 10);
  assert(value("正文与粗稿") > 6000 && value("正文与粗稿") < 8800);
  assert.doesNotMatch(
    JSON.stringify(before),
    /省略的内容|这次的问题|灯灯灯|只给创作|关闭/,
  );
  const protocol = "测试协议".repeat(30);
  meter.add("作品检索规则", protocol);
  const work = workPreview(t, protocol, p);
  const extra = meter.report(work.messages);
  assert.equal(extra.total, estimatedInput(work.messages));
  assert(extra.total > before.total);
  checkTokenSums(extra.rows, extra.total);
});

test("初读估算排除作者预设和未读正文，智能分配的摘要只计一次", () => {
  const b = novel(),
    t = firstReading(b, b.chapters[2].id!);
  Object.assign(t, { smart: true, limit: 8000, previous: 2, auto: false });
  const meter = new InputMeter();
  const p = planChat(b, [], t, personal, "回顾", "", false, undefined, meter);
  const report = meter.report(p.messages);
  assert.doesNotMatch(JSON.stringify(report), /提示词预设|不能透露|作者甲/);
  assert.equal(
    report.rows.find((r) => r.label === "故事记忆")?.children?.length,
    1,
  );
  checkTokenSums(report.rows, report.total);
});

test("创作估算使用分配后的 JSON 和展开后的提示词，不写入计划和草稿", () => {
  const b = novel(),
    meter = new InputMeter();
  const task: Task = {
    style: "粗稿生成",
    goal: 1300,
    tolerance: 10,
    previous: 2,
    refs: [],
    picked: [],
    requirement: '保留\n对话"例"',
    smartLimit: 8000,
  };
  b.chapters[b.index].rough = { text: "出发。", body: { type: "doc" } };
  const options = contextFor(b, task.style);
  const plan = makePlan(b, task, [], options, personal, [], meter);
  meter.creation(plan.data);
  const report = meter.report(messages(plan));
  assert.deepEqual(plan, makePlan(b, task, [], options, personal));
  assert.equal(report.total, estimatedInput(messages(plan)));
  assert.match(JSON.stringify(report), /本章粗稿/);
  assert.match(JSON.stringify(report), /智能前文/);
  assert.doesNotMatch(JSON.stringify(report), /开头|关闭|出发。/);
  checkTokenSums(report.rows, report.total);
});

test("远程 HTTP 的确认按完整地址与本地账号隔离，取消不解密，备份不含确认", async (t) => {
  const url = "http://sample.invalid:3002/v1";
  const draft = { url: url + "/chat/completions/", key: "", model: "demo" };
  const saved = { url, secret: "saved", model: "demo" };
  const prompts: string[] = [];
  let accept = false;
  const access = httpPermissions((target) => {
    prompts.push(target);
    return accept;
  });
  let decryptions = 0;
  const decode = () => {
    decryptions++;
    return "test-only";
  };
  for (const local of [
    "http://localhost:4000",
    "http://127.0.0.1",
    "http://[::1]/v1",
    "https://demo.invalid/v1",
  ])
    assert(!remoteHttp(local));
  assert(remoteHttp("http://localhost.example/v1"));
  assert.throws(
    () => resolveConfig(saved, draft, decode, access.approve),
    /取消/,
  );
  assert.equal(decryptions, 0);
  accept = true;
  const c = resolveConfig(saved, draft, decode, access.approve);
  assert.equal(c.key, "test-only");
  assert.deepEqual(prompts, [url, url]);
  const approvedHttp = access.forSave([url, url, "https://service.invalid/v1"]);
  assert.deepEqual(approvedHttp, [url]);
  assert.equal(prompts.length, 2);
  const second = httpPermissions(() => false);
  assert(!second.approve(url));
  second.restore([url], approvedHttp);
  assert(second.approve(url));
  assert(!second.approve(url + "/new"));
  assert(!second.approve("http://sample.invalid:3003/v1"));
  assert.throws(() => second.forSave([url + "/new"]), /取消保存/);
  const savedWithChoice = { ...loadProfiles(saved), approvedHttp };
  const portable = publicModels(savedWithChoice);
  assert(!JSON.stringify(portable).includes("approvedHttp"));
  const restored = importModels(portable);
  assert.equal(restored.library.profiles[0].url, url);
  assert.equal(restored.library.profiles[0].secret, "");
  second.restore([], undefined);
  assert(!second.approve(url));
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (u: string, init: any) => {
    calls++;
    assert.equal(u, url + "/models");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer test-only");
    return Response.json({ data: [{ id: "demo" }] });
  });
  const signal = AbortSignal.timeout(2500);
  await assert.rejects(
    modelFetch({ ...c, url: url + "/different" }, signal),
    /未确认/,
  );
  await assert.rejects(
    modelFetch({ ...c, approvedHttp: undefined }, signal),
    /未确认/,
  );
  assert.equal(calls, 0);
  assert.deepEqual(await modelList(c, signal), ["demo"]);
  assert.equal(calls, 1);
});
