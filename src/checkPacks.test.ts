import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkLibrary,
  loadChecks,
  readCheck,
  blankCheck,
  type CheckPack,
} from "./checkPacks";
import { checkExtensions } from "./checkExtensions";
import { analyze, goodOptions } from "./proof";
const spelling: CheckPack = {
  ...blankCheck,
  id: "harbor",
  name: "雾港专名",
  terms: [
    ["林楚", "林初"],
    ["旧港", "旧港城"],
    ["A.*", "A1"],
  ],
};
const enabled = (pack: CheckPack) => ({ pack, enabled: true });
const part = (text: string, id = "a") => ({ id, title: "第一章", text });
const run = (text: string, pack = spelling) =>
  checkExtensions([part(text)], [enabled(pack)]);

test("术语按原文字面匹配，优先保护正确写法，定位沿用 UTF-16 偏移", () => {
  const result = run("🌙林楚在旧港城看见A.*。A123 旧港 林楚。");
  assert.equal(result.total, 3);
  assert.equal(result.groups[0].text, "林楚 → 林初");
  assert.equal(result.groups[0].count, 2);
  assert.equal(result.groups[0].hits[0].at, 2);
  assert.equal(result.groups.find((g) => g.text.startsWith("旧港"))?.count, 1);
  assert.equal(result.groups.find((g) => g.text.startsWith("A.*"))?.count, 1);
});
test("跨段对白、嵌套标点与章节边界，不允许跨章闭合", () => {
  const checks = loadChecks(null);
  assert.equal(
    checkExtensions(
      [part("“读《夜航》吧。\n“天快黑了。”\n（【旧港】）")],
      checks,
    ).total,
    0,
  );
  const result = checkExtensions(
    [part("“未完。"), part("下一章。”", "b")],
    checks,
  );
  assert.deepEqual(
    result.groups.map((g) => g.hits[0].id),
    ["a", "b"],
  );
  assert.equal(result.groups[0].hits[0].text, "“");
  assert.equal(
    checkExtensions([part("（《交叉）》")], checks).groups.length,
    2,
  );
});
test("长段落忽略空白，表情按一个字符计算，摘录保持可定位", () => {
  const p = { ...spelling, terms: [], maxParagraph: 10 };
  const text = " 一二三四五六七八九🌙 \n  一二三四五六七八九🌙十";
  const { hits, count } = run(text, p).groups[0];
  assert.equal(count, 1);
  assert.equal(hits[0].at, text.lastIndexOf("一"));
  assert.equal(hits[0].text, "一二三四五六七八九🌙十");
});
test("重复规则只算一次，禁用的规则跳过，保留前 20 处摘录", () => {
  const copy = { ...spelling, id: "copy" };
  const r = checkExtensions(
    [part("林楚".repeat(37))],
    [enabled(spelling), enabled(copy)],
  );
  assert.equal(r.groups[0].count, 37);
  assert.equal(r.groups[0].hits.length, 20);
  assert.equal(
    checkExtensions(
      [part("林楚")],
      [...loadChecks(null), { pack: spelling, enabled: false }],
    ).total,
    0,
  );
  assert.throws(() => checkExtensions([part("林楚")], []));
});
test("扩展格式校验、跨包冲突、数据往返及旧检查模式", () => {
  const state = [...loadChecks(null), enabled(spelling)];
  assert.deepEqual(loadChecks(JSON.stringify(state)), state);
  for (const patch of [
    { id: "../a" },
    { version: 2 },
    { format: "js" },
    { script: "alert(0)" },
    { terms: [] },
    { terms: [["词", "词"]] },
    { pairs: ["““"] },
    { pairs: ["AB"] },
    { maxParagraph: 1 },
    { maxParagraph: 1.2 },
    { name: "\nbad" },
  ])
    assert.throws(() => readCheck({ ...spelling, ...patch }));
  for (const patch of [
    { id: spelling.id },
    { terms: [["林楚", "林初一"]] },
    { terms: [["林初", "林楚"]] },
    { pairs: ["“》"] },
  ])
    assert.throws(() =>
      checkLibrary([
        ...state,
        { enabled: true, pack: { ...spelling, id: "new", ...patch } },
      ]),
    );
  assert.equal(
    goodOptions({ scope: "book", mode: "扩展检查", threshold: 1, length: 0 }),
    true,
  );
  assert.equal(
    analyze([part("一阵风一阵风。")], {
      scope: "chapter",
      mode: "重复短语",
      length: 3,
      threshold: 2,
    }).groups[0].count,
    2,
  );
});

import { proofParts, type ProofOptions } from "./proof";
import { characterNames } from "./consistency";
import { parseNovel } from "./importText";
const repeatOptions: ProofOptions = {
  mode: "一致性",
  scope: "book",
  check: "重复段落",
  length: 20,
  threshold: 2,
};
const similarOptions: ProofOptions = {
  ...repeatOptions,
  check: "跨章相似",
  threshold: 80,
};
const nameOptions: ProofOptions = {
  ...repeatOptions,
  check: "人物称呼",
  length: 0,
  threshold: 1,
};
const quay = "夜航船缓缓离开了石头砌成的旧码头，渡口的最后一盏灯却还亮着。";
test("重复段落忽略空白并保留原文位置，短对白和标点差异不合并", () => {
  const variant = quay.replace("渡口", "渡 口");
  const a = part(`🌙\n　${quay}  \r\n是。\n是。\n　${variant}`);
  const result = analyze(
    [a, part(quay.replace("，", "。"), "b")],
    repeatOptions,
  );
  assert.equal(result.total, 1);
  assert.equal(result.groups[0].count, 2);
  assert.deepEqual(
    result.groups[0].hits.map((h) => h.line),
    [2, 5],
  );
  for (const h of result.groups[0].hits)
    assert.equal(a.text.slice(h.at, h.at + h.text.length), h.text);
  assert.equal(
    analyze([part((quay + "\n").repeat(112))], repeatOptions).groups[0].hits
      .length,
    20,
  );
});
test("跨章相似不重复报告完全相同的段落，保留不同章节的原文并执行门槛", () => {
  const changed = quay.replace("石头", "石砖").replace("最后", "最远");
  assert.equal(analyze([part(quay + "\n" + changed)], similarOptions).total, 0);
  assert.equal(analyze([part(quay), part(quay, "b")], similarOptions).total, 0);
  const list = [part(quay), part(changed, "b")];
  const report = analyze(list, similarOptions);
  assert.equal(report.total, 1);
  assert(report.groups[0].score! >= 80);
  assert.deepEqual(
    report.groups[0].hits.map((h) => h.text),
    [quay, changed],
  );
  assert.equal(analyze(list, { ...similarOptions, threshold: 95 }).total, 0);
  assert(!goodOptions({ ...similarOptions, scope: "chapter" }));
  assert(!goodOptions({ ...similarOptions, threshold: 0 }));
});
test("重复文本同书多次出现时可从另一章寻找相似段落，不会误配本章", () => {
  const changed = quay.replace("亮着", "闪烁");
  const r = analyze(
    [part(quay + "\n" + changed), part(quay, "b")],
    similarOptions,
  );
  assert.equal(r.total, 1);
  assert.notEqual(r.groups[0].hits[0].id, r.groups[0].hits[1].id);
});
test("人物称呼优先长名、跳过同名和单字、每种称呼保留定位样例", () => {
  const names = [
    { title: "林初", forms: ["林初", "小初", "掌柜", "初"] },
    { title: "林初雪", forms: ["林初雪", "掌柜"] },
  ];
  const check = (text: string) =>
    analyze([part(text)], nameOptions, [], undefined, names);
  assert.equal(check("林初雪 初 掌柜 小初").total, 0);
  const a = check("林初雪和掌柜\n" + "林初".repeat(35) + "🌙小初");
  assert.equal(a.total, 1);
  assert.equal(a.groups[0].count, 36);
  assert.deepEqual(a.groups[0].variants, [
    { name: "林初", count: 35 },
    { name: "小初", count: 1 },
  ]);
  assert.equal(a.groups[0].hits[1].text, "小初");
  assert.equal(a.groups[0].hits[1].line, 2);
  assert(analyze([part("小初")], nameOptions).hint);
});
test("一致性检查只读本轮对应稿件和启用人物的名字，保留原始书稿", () => {
  const b = parseNovel("第一章 搭船\n青石板\n第二章 旧船\n朝雾", "雾港");
  b.collections = {
    world: [],
    ideas: [],
    people: [
      {
        id: "p",
        title: "林初",
        content: "无关的秘密",
        rules: { aliases: "小初、林姑娘" },
      },
      { id: "q", title: "停用", content: "", rules: { enabled: false } },
    ],
  };
  b.chapters[0].rough = { text: "粗稿", body: { type: "doc" } };
  b.revisionDesk = {
    active: "r",
    rounds: [
      {
        id: "r",
        name: "试读",
        done: [],
        scope: { kind: "manual", ids: [b.chapters[0].id!] },
      },
    ],
  };
  const old = structuredClone(b);
  assert.deepEqual(
    proofParts(b, true, "round").map((p) => p.text),
    ["粗稿"],
  );
  assert.deepEqual(characterNames(b), [
    { title: "林初", forms: ["林初", "小初", "林姑娘"] },
  ]);
  assert.deepEqual(b, old);
});
