import { test } from "node:test";
import assert from "node:assert/strict";
import { directoryGroups } from "./directory";
import { memoryParts, memoryScopes, emptyOptions } from "./memory";
import { chapterMatches } from "./chapterSession";
import { chatSources } from "./chatSources";
import { lookup, takeResources } from "./lookup";
import { emptyEvent, emptyPlot, validPlot } from "./plot";
import {
  defaultPreset,
  composePrompts,
  promptSequence,
  promptContext,
  type PromptPreset,
} from "./prompts";
import { Schema } from "@tiptap/pm/model";
import { scan } from "./search";
import type { Book } from "./shelf";
function sample(n = 8): Book {
  const chapters = Array.from({ length: n }, (_, i) => {
    const text = `第${i + 1}章的正文。`;
    return {
      id: "c" + i,
      title: `第${i + 1}章`,
      volume: "v" + Math.floor(i / 50),
      text,
      body: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      },
    };
  });
  return {
    id: "book",
    title: "雾港",
    index: n - 1,
    chapters,
    volumes: Array.from({ length: Math.ceil(n / 50) }, (_, i) => ({
      id: "v" + i,
      title: `第${i + 1}卷`,
    })),
    collections: {
      people: [
        {
          id: "a",
          title: "林初",
          content: "码头的领航员",
          rules: { aliases: "青鹭" },
        },
      ],
      world: [],
      ideas: [],
    },
    memories: {},
  };
}
function remembered(b: Book, i: number, text: string) {
  const key = "chapter:c" + i,
    scope = memoryScopes(b).find((x) => x.key === key)!;
  b.memories![key] = {
    confirmed: {
      stamp: scope.stamp,
      fields: { 剧情摘要: text, 未来构思: "不应透露的秘密" },
    },
  };
}
test("长目录一次分卷，折叠和筛选保持真实序号，隐藏定稿仍保护整卷", () => {
  const b = sample(5000);
  b.chapters[4567].stage = "已定稿";
  b.chapters[4567].sealed = true;
  const a = directoryGroups(b.volumes!, b.chapters, ["v0"], "");
  assert.equal(a.size, 5050);
  assert.equal(a.groups[1].start, 1);
  assert.equal(a.groups[1].indices[0], 50);
  const byStage = directoryGroups(b.volumes!, b.chapters, [], "已定稿");
  assert.equal(byStage.size, 101);
  assert.deepEqual(byStage.groups[91].indices, [4567]);
  assert(
    directoryGroups(b.volumes!, b.chapters, ["v91"], "写作中").groups[91]
      .locked,
  );
  assert.equal(chapterMatches(b, "＃４５６８")[0].id, "c4567");
});
test("近期三章只读取所需范围，改名和正文修改立即使记忆过期，粗稿不影响", () => {
  const b = sample(100);
  remembered(b, 98, "准确记忆");
  remembered(b, 70, "很早的事");
  Object.defineProperty(b.chapters[0], "text", {
    get: () => {
      throw Error("读取了范围外正文");
    },
  });
  const parts = () => memoryParts(b, { ...emptyOptions, recent: 3 });
  assert.equal(parts().length, 1);
  b.chapters[98].rough = { text: "粗稿", body: { type: "doc" } };
  assert.equal(parts().length, 1);
  b.chapters[98].title += "改";
  assert.equal(parts().length, 0);
  b.chapters[98].title = "第99章";
  b.chapters[98].text += "改";
  assert.equal(parts().length, 0);
});
test("确认记忆支持人物别名，精确短语优先，初读不借用私有别名或后文章节", () => {
  const b = sample(12);
  remembered(b, 0, "林初保管银质船票");
  for (let i = 1; i < 11; i++) remembered(b, i, "银质箱子");
  remembered(b, 11, "青鹭后文");
  const opts = { ...emptyOptions, search: true };
  assert.equal(memoryParts(b, opts, "青鹭")[0].source.id, "memory:chapter:c0");
  assert.equal(memoryParts(b, opts, "青鹭", true).length, 0);
  const result = memoryParts(b, opts, "银质船票");
  assert.equal(result.length, 6);
  assert.equal(result[0].source.id, "memory:chapter:c0");
  assert.doesNotMatch(JSON.stringify(result), /不应透露/);
  b.collections!.people[0].rules!.enabled = false;
  assert.equal(memoryParts(b, opts, "青鹭").length, 0);
});
test("智能前文保留手选原文与记忆，仅抑制自动重复片段", () => {
  const b = sample();
  b.chapters[6].text = "码头钥匙";
  remembered(b, 6, "短消息");
  const memories = memoryParts(b, { ...emptyOptions, recent: 1 });
  const a = chatSources(b, [], [], ["chapter:c6"], "码头钥匙", true, 2000, {
    smart: true,
    previous: 2,
    memories,
  });
  assert(a.text.includes("码头钥匙"));
  assert(a.text.includes("短消息"));
  assert.match(a.allocation!.join(""), /字符/);
  const only = chatSources(b, [], [], [], "码头钥匙", true, 2000, {
    smart: true,
    memories,
  });
  assert(only.text.includes("短消息"));
  assert(!only.text.includes("码头钥匙"));
});
test("选中人物别名可联查剧情线与完整伏笔，卷章范围和受限工具不能扩大检索权限", () => {
  const b = sample();
  const p = (b.plot = emptyPlot());
  p.lines.push({
    id: "a",
    name: "夜航线",
    note: "离港后的航程",
    done: false,
    color: "松绿",
  });
  p.events.push(
    {
      ...emptyEvent("c0", "埋设"),
      id: "x",
      title: "藏起钥匙",
      lines: ["a"],
      actors: ["林初"],
    },
    { ...emptyEvent("c4", "推进"), title: "锁有划痕", parent: "x" },
    { ...emptyEvent("c5", "回收"), title: "船舱的真相", parent: "x" },
  );
  assert(validPlot(p));
  const q = { scope: "", kind: "", term: "青鹭" },
    rows = lookup(b, null, q);
  assert.equal(rows.filter((x) => x.kind === "伏笔").length, 3);
  assert(rows.some((x) => x.kind === "剧情线"));
  assert.equal(rows.filter((r) => r.via?.includes("关联伏笔")).length, 2);
  assert(
    !lookup(b, null, { ...q, scope: "c:c0" }).some((x) =>
      x.title.includes("真相"),
    ),
  );
  assert(!lookup(b, null, q, () => true).some((x) => x.via));
  const key = rows.find((x) => x.title.includes("真相"))!.key;
  assert(takeResources(b, { threads: [] } as any, q, [key]).includes("真相"));
  p.events[2].parent = "";
  p.events[2].kind = "事件";
  assert.throws(() => takeResources(b, { threads: [] } as any, q, [key]));
});
test("查找预筛不能漏掉跨样式文字、大小写、粗稿或标记位置", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*" },
      text: {},
    },
    marks: { bold: {} },
  });
  const b = sample();
  b.chapters[1].body = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "船A" },
          { type: "text", text: "bc", marks: [{ type: "bold" }] },
        ],
      },
    ],
  };
  b.chapters[3].rough = {
    text: "Abc",
    body: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Abc" }] },
      ],
    },
  };
  const q = { term: "abc", scope: "book" as const, exact: false };
  assert.equal(scan(b, schema, q).page().total, 1);
  assert.equal(scan(b, schema, q, true).page().total, 1);
  assert.equal(scan(b, schema, { ...q, exact: true }).page().total, 0);
});
test("预设检查与正式编排共用任务、变量和开关，提示重复但不改变发送内容", () => {
  const b = sample(),
    p: PromptPreset = {
      ...defaultPreset,
      system: "书名 {{book}}",
      blocks: [
        {
          id: "1",
          name: "重复",
          scope: "全部",
          position: "任务前",
          enabled: true,
          text: "书名 雾港",
        },
        {
          id: "2",
          name: "关",
          scope: "对话",
          position: "任务前",
          enabled: false,
          text: "关",
        },
        {
          id: "3",
          name: "尾",
          scope: "创作",
          position: "系统末尾",
          enabled: true,
          text: "{{chapter}} / {{volume}}",
        },
      ],
    };
  const rows = promptSequence(p, "细纲生成", promptContext(b)),
    sent = composePrompts(p, "细纲生成", b);
  assert.equal(rows[1].duplicate, 1);
  assert.deepEqual(
    sent.head,
    rows.filter((r) => !r.tail).map((r) => r.text),
  );
  assert.deepEqual(sent.tail, ["第8章 / 第1卷"]);
  assert.deepEqual(composePrompts(p, "对话", b).tail, []);
});
