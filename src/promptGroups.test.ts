import { test } from "node:test";
import assert from "node:assert/strict";
import {
  groupIssue,
  changeGroup,
  setScope,
  assignGroup,
  toggleBlock,
  toggleGroup,
  dissolveGroup,
  textChoices,
  type Arrangement,
} from "./promptGroups";
import {
  composePrompts,
  defaultPreset,
  presetFile,
  presetIssue,
  importPreset,
  promptSequence,
  type PromptBlock,
  type PromptPreset,
} from "./prompts";
import { promptState } from "./promptStore";
import { parseNovel } from "./importText";
const book = parseNovel("林初看着渡口。", "雾港");
const preset = (a: Arrangement): PromptPreset => ({
  ...defaultPreset,
  ...a,
  name: "测试分组",
  id: "grouped",
});
const block = (id: string): PromptBlock => ({
  id,
  name: id,
  text: id,
  scope: "全部",
  position: "任务前",
  enabled: true,
});
const regular = (): Arrangement => ({
  groups: [{ id: "one", name: "同组", mode: "普通" }],
  blocks: [
    { ...block("A"), groupId: "one" },
    block("B"),
    { ...block("C"), groupId: "one" },
  ],
});
const render = (a: Arrangement) =>
  composePrompts(
    { ...preset(a), systemOff: true, taskOff: ["对话"] },
    "对话",
    book,
  ).head;

test("普通组开关、组内独立调整与解散均保留跨组编排顺序", () => {
  const a = regular();
  assert.deepEqual(render(a), ["A", "B", "C"]);
  const b = toggleGroup(a, "one", false);
  assert.deepEqual(render(b), ["B"]);
  const c = toggleBlock(b, "C", true);
  assert.deepEqual(render(c), ["B", "C"]);
  assert.deepEqual(render(dissolveGroup(c, "one")), ["B", "C"]);
  assert.deepEqual(render(a), ["A", "B", "C"]);
  assert.deepEqual(render(toggleGroup(c, "one", true)), ["A", "B", "C"]);
});
test("新预设没有预置分组，互斥组可由用户新建、选择和关闭", () => {
  const initial = JSON.parse(presetFile(defaultPreset)).preset;
  assert.equal(initial.groups, undefined);
  assert.equal(initial.blocks, undefined);
  const a = changeGroup(
    { groups: [], blocks: [block("短评"), block("详评")] },
    { id: "reply", name: "讨论篇幅", mode: "互斥" },
  );
  const b = assignGroup(assignGroup(a, "短评", "reply"), "详评", "reply");
  assert.deepEqual(render(b), []);
  const c = toggleBlock(toggleBlock(b, "短评", true), "详评", true);
  assert.deepEqual(render(c), ["详评"]);
  assert.deepEqual(render(toggleGroup(c, "reply", false)), []);
  const preview = promptSequence(preset(c), "对话", {
    book: "雾港",
    volume: "渡口",
    chapter: "夜航",
  });
  assert.equal(preview.find((r) => r.group === "讨论篇幅")?.text, "详评");
});
test("联动条目同步开关和任务，保留不同位置，移入后继承已有范围", () => {
  const a = regular();
  a.blocks[2].position = "系统末尾";
  const b = changeGroup(a, { ...a.groups[0], mode: "联动" });
  const c = setScope(b, "C", "创作");
  assert.equal(c.blocks[0].scope, "创作");
  assert.deepEqual(render(c), ["B"]);
  const plan = composePrompts(preset(c), "粗稿生成", book);
  assert.equal(plan.head[1], "A");
  assert.deepEqual(plan.tail, ["C"]);
  const d = toggleBlock(c, "A", false);
  assert.equal(d.blocks[2].enabled, false);
  const e = assignGroup(d, "B", "one");
  assert.equal(e.blocks[1].scope, "创作");
  assert.equal(e.blocks[1].enabled, false);
  assert.equal(groupIssue(toggleBlock(e, "C", true)), "");
  assert.deepEqual(render(assignGroup(c, "A", "")), ["B"]);
});
test("切换组类型不会意外开启条目，存储拒绝多选互斥组、联动不一致或悬空分组", () => {
  const a = regular();
  const exclusive = changeGroup(a, { ...a.groups[0], mode: "互斥" });
  assert.deepEqual(render(exclusive), ["B"]);
  assert.equal(assignGroup(exclusive, "B", "one").blocks[1].enabled, false);
  const c = changeGroup(toggleBlock(a, "C", false), {
    ...a.groups[0],
    mode: "联动",
  });
  assert.deepEqual(render(c), ["B"]);
  for (const invalid of [
    { ...exclusive, blocks: a.blocks },
    { ...a, groups: [] },
    { ...a, groups: [...a.groups, ...a.groups] },
    { ...c, blocks: toggleBlock(a, "A", false).blocks },
    { ...c, blocks: setScope(a, "A", "对话").blocks },
  ]) {
    assert(groupIssue(invalid));
    assert.throws(() =>
      promptState(
        "book",
        undefined,
        { action: "save", preset: preset(invalid) },
        () => assert.fail(),
      ),
    );
  }
});
test("旧版预设保持 v1，分组 JSON v2 重建引用，保留变量展开和未启用正文", () => {
  const p = preset(regular());
  p.blocks![0].text = "{{book}}";
  p.blocks![2].enabled = false;
  const file = presetFile(p);
  assert.equal(JSON.parse(file).version, 2);
  const next = importPreset(file, [p]);
  assert.equal(next.name, "测试分组 (2)");
  assert.notEqual(next.groups![0].id, p.groups![0].id);
  assert.equal(next.blocks![2].groupId, next.groups![0].id);
  assert.deepEqual(
    composePrompts(next, "对话", book),
    composePrompts(p, "对话", book),
  );
  const raw = JSON.parse(file);
  raw.preset.groups[0].id = "missing";
  assert.throws(() => importPreset(JSON.stringify(raw), []));
  const old = presetFile({ ...defaultPreset, blocks: [block("A")] });
  assert.equal(JSON.parse(old).version, 1);
  assert(!importPreset(old, []).groups);
  let stored = "";
  promptState(
    "book",
    undefined,
    { action: "save", preset: p },
    (v) => (stored = v),
  );
  const loaded = promptState("book", JSON.parse(stored), undefined, () =>
    assert.fail(),
  );
  assert.equal(loaded.activeId, p.id);
  assert.deepEqual(loaded.presets[1].groups, p.groups);
});
test("单条文件读取仅提取名称和文本，不继承角色、开关、顺序或脚本", () => {
  const source = {
    prompts: [
      { name: "分隔", content: "" },
      {
        name: "组合",
        role: "system",
        enabled: true,
        content: "模板 {{book}}",
        script: "unused",
      },
    ],
    extensions: { helper: "unused" },
  };
  assert.deepEqual(textChoices("test.json", JSON.stringify(source)), [
    { name: "组合", text: "模板 {{book}}" },
  ]);
  assert.equal(textChoices("text.txt", "\uFEFF新段落")[0].text, "新段落");
  assert.throws(() => textChoices("test.json", "{}"));
  assert.equal(
    textChoices("local.json", presetFile(preset(regular()))).length,
    3,
  );
});

test("完整导出和导入保留三种组、空组、展开状态、跨组顺序和关闭条目", () => {
  const mixed: Arrangement = {
    groups: [
      { id: "x", name: "场景细节", mode: "普通", expanded: false },
      { id: "y", name: "讨论篇幅", mode: "互斥", expanded: true },
      { id: "z", name: "引文", mode: "联动", expanded: false },
      { id: "blank", name: "待整理", mode: "普通", expanded: true },
    ],
    blocks: [
      { ...block("景物"), groupId: "x", enabled: false },
      { ...block("引用前"), groupId: "z", scope: "对话" },
      block("通用项"),
      { ...block("简短"), groupId: "y", enabled: false },
      { ...block("详细"), groupId: "y" },
      { ...block("引用后"), groupId: "z", scope: "对话", position: "系统末尾" },
    ],
  };
  const p = preset(mixed),
    text = presetFile(p),
    copy = importPreset(text, [p]);
  assert.equal(copy.name, "测试分组 (2)");
  assert.deepEqual(
    copy.groups?.map(({ id, ...g }) => g),
    mixed.groups.map(({ id, ...g }) => g),
  );
  assert.equal(presetFile({ ...copy, name: p.name }), text);
  for (const task of ["对话", "细纲生成"] as const)
    assert.deepEqual(
      composePrompts(copy, task, book),
      composePrompts(p, task, book),
    );
  const slots = copy.blocks!.map(
    (b) => copy.groups?.find((g) => g.id === b.groupId)?.name,
  );
  assert.deepEqual(slots, [
    "场景细节",
    "引文",
    undefined,
    "讨论篇幅",
    "讨论篇幅",
    "引文",
  ]);
});
test("仅含空组的预设可往返，非法展开状态、重名或丢失关联时拒绝导入", () => {
  const text = presetFile(
    preset({
      groups: [{ id: "one", name: "自定组", mode: "普通", expanded: true }],
      blocks: [],
    }),
  );
  assert.equal(importPreset(text, []).groups![0].expanded, true);
  for (const bad of ["true", 0, {}]) {
    const raw = JSON.parse(text);
    raw.preset.groups[0].expanded = bad;
    assert.throws(() => importPreset(JSON.stringify(raw), []));
  }
  const raw = JSON.parse(text);
  raw.preset.groups.push({ ...raw.preset.groups[0], id: "g2" });
  assert.throws(() => importPreset(JSON.stringify(raw), []));
});

import { initialShare, sharePreset } from "./promptShare";

test("分享默认去除私人项与作者称呼，按原编排保留所选项、空组和开关", () => {
  const p = preset(regular());
  p.groups!.push(
    { id: "empty", name: "空组", mode: "普通" },
    { id: "B", name: "秘密组名", mode: "联动" },
  );
  p.blocks!.push({ ...block("秘密条目"), groupId: "B", private: true });
  p.userName = "私人笔名";
  p.privateBase = ["通用", "细纲续写"];
  p.system = "秘密通用";
  p.tasks = { ...p.tasks, 细纲续写: "秘密续写", 对话: "关闭的对话" };
  p.taskOff = ["对话"];
  p.blocks![2].enabled = false;
  p.blocks![2].text = "关闭的正文";
  const original = structuredClone(p);
  const result = sharePreset(p, initialShare());
  const file = presetFile(result.copy);
  assert.doesNotMatch(file, /秘密|私人笔名/);
  assert.equal(result.disabled, 2);
  assert.equal(JSON.parse(file).version, 3);
  const copy = importPreset(file, []);
  assert.equal(copy.system, "");
  assert.equal(copy.tasks.细纲续写, "");
  assert.equal(copy.tasks.对话, "关闭的对话");
  assert.deepEqual(
    copy.groups!.map((g) => g.name),
    ["同组", "空组"],
  );
  assert.deepEqual(
    copy.blocks!.map((b) => b.name),
    ["A", "B", "C"],
  );
  assert.deepEqual(composePrompts(copy, "对话", book).head, ["A", "B"]);
  const filtered = sharePreset(p, {
    ...initialShare(),
    onlyEnabled: true,
    skipped: new Set(["block:A", "group:empty"]),
  });
  assert.deepEqual(filtered.copy.groups, []);
  assert.doesNotMatch(presetFile(filtered.copy), /秘密|关闭的|私人笔名/);
  assert.deepEqual(
    filtered.copy.blocks!.map((b) => b.id),
    ["B"],
  );
  assert.deepEqual(p, original);
});

test("私人标记随主动附带的 JSON 和账号存储往返，启用状态与请求不变", () => {
  const p = preset(regular());
  p.privateBase = ["通用", "对话"];
  p.blocks![0].private = true;
  p.userName = "私人笔名";
  const { copy, personal } = sharePreset(p, {
    ...initialShare(),
    includePrivate: true,
    includeAuthor: true,
  });
  assert.equal(personal, 3);
  const file = presetFile(copy);
  const imported = importPreset(file, []);
  let stored = "";
  promptState(
    "book",
    undefined,
    { action: "save", preset: imported },
    (s) => (stored = s),
  );
  const restored = promptState("book", JSON.parse(stored), undefined, () =>
    assert.fail(),
  ).presets[1];
  assert.equal(restored.userName, p.userName);
  assert.deepEqual(restored.privateBase, p.privateBase);
  assert.equal(restored.blocks![0].private, true);
  assert.deepEqual(
    composePrompts(restored, "对话", book),
    composePrompts(p, "对话", book),
  );
  assert.equal(sharePreset(restored, initialShare()).copy.blocks?.length, 2);
  const raw = JSON.parse(file);
  raw.preset.privateBase = ["非法"];
  assert.throws(() => importPreset(JSON.stringify(raw), []));
  raw.preset.privateBase = [];
  raw.preset.blocks[0].private = "false";
  assert.throws(() => importPreset(JSON.stringify(raw), []));
});

test("空白模板所有正文留空、开关关闭，保留分组规则、任务范围、位置和名称", () => {
  const p = preset({
    groups: [
      { id: "a", name: "配对", mode: "联动", expanded: true },
      { id: "b", name: "篇幅", mode: "互斥" },
    ],
    blocks: [
      { ...block("前置"), groupId: "a", scope: "创作", text: "私有正文1" },
      {
        ...block("后置"),
        groupId: "a",
        scope: "创作",
        position: "系统末尾",
        text: "私有正文2",
      },
      { ...block("精简"), groupId: "b", text: "私有正文3" },
    ],
  });
  p.userName = "私人称呼";
  const options = { ...initialShare(), template: true, includeAuthor: true };
  assert.equal(
    sharePreset(p, { ...options, skipped: new Set(["block:前置"]) })
      .partialLink,
    true,
  );
  const file = presetFile(sharePreset(p, options).copy);
  assert.doesNotMatch(file, /私人称呼|私有正文|中文小说写作助手/);
  const copy = importPreset(file, []);
  assert.equal(copy.system, "");
  assert.ok(Object.values(copy.tasks).every((t) => t === ""));
  assert.ok(copy.blocks!.every((b) => !b.enabled && !b.text));
  assert.deepEqual(
    copy.groups!.map((g) => [g.name, g.mode]),
    [
      ["配对", "联动"],
      ["篇幅", "互斥"],
    ],
  );
  assert.deepEqual(
    copy.blocks!.map((b) => [b.name, b.scope, b.position]),
    p.blocks!.map((b) => [b.name, b.scope, b.position]),
  );
  assert.deepEqual(composePrompts(copy, "细纲生成", book), {
    head: [],
    tail: [],
  });
  assert.ok(presetIssue({ ...copy, systemOff: false }, []));
  assert.ok(presetIssue({ ...copy, taskOff: [] }, []));
  assert.equal(presetIssue(copy, []), "");
});

import { revisionDiff, restoreRevision } from "./presetHistory";
import { autoPresetLimit, type PromptChange } from "./prompts";

test("仅修改并保存才产生自动历史，命名快照可保存编辑稿并独立轮换，不改变选用关系", () => {
  const p = preset(regular());
  let raw: any,
    writes = 0;
  const run = (c?: PromptChange) =>
    promptState("shelf", raw, c, (data) => {
      raw = JSON.parse(data);
      writes++;
    });
  const list = () => run({ action: "history", op: "list", id: p.id }).history!;
  run({ action: "save", preset: p });
  run({ action: "save", preset: p });
  assert.equal(list().length, 0);
  assert.equal(writes, 2);
  const snapshot = { ...p, system: "私用快照" };
  run({
    action: "history",
    op: "snapshot",
    id: p.id,
    label: " 第一版 ",
    preset: snapshot,
  });
  assert.equal(list()[0].label, "第一版");
  assert.equal(run().history, undefined);
  assert.equal(run().presets[1].system, p.system);
  assert.doesNotMatch(presetFile(run().presets[1]), /私用快照/);
  for (let i = 0; i < autoPresetLimit + 3; i++)
    run({ action: "save", preset: { ...p, system: "编辑" + i } });
  const all = list();
  assert.equal(all.length, autoPresetLimit + 1);
  assert.equal(all[0].preset.system, "编辑" + (autoPresetLimit + 1));
  assert.equal(all.at(-1)?.preset.system, "私用快照");
  assert.deepEqual(raw.selected, {});
  assert.throws(() =>
    run({
      action: "history",
      op: "snapshot",
      id: p.id,
      label: "  ",
      preset: p,
    }),
  );
  assert.throws(() => run({ action: "history", op: "list", id: "default" }));
  const other = { ...p, id: "other", name: "另一份" };
  run({ action: "save", preset: other });
  assert.throws(() =>
    run({ action: "history", op: "remove", id: other.id, key: all[0].key }),
  );
  run({ action: "history", op: "remove", id: p.id, key: all[0].key });
  assert.equal(list().length, autoPresetLimit);
  run({ action: "delete", id: p.id });
  assert(!raw.history);
  assert.doesNotMatch(JSON.stringify(raw), /私用快照/);
});
test("恢复整份会移除新增参数和分组，原版本仍能回退，损坏历史禁止覆盖", () => {
  const old = { ...defaultPreset, id: "grouped", name: "早期" };
  const newer = {
    ...preset(regular()),
    privateBase: ["通用" as const],
    sampling: { top_p: 0.5 },
    userName: "笔名",
    taskOff: ["对话" as const],
  };
  let raw: any;
  const run = (c?: PromptChange) =>
    promptState("book", raw, c, (data) => (raw = JSON.parse(data)));
  run({ action: "save", preset: old });
  run({ action: "save", preset: newer });
  const revisions = () =>
    run({ action: "history", op: "list", id: old.id }).history!;
  const copy = restoreRevision(newer, revisions()[0].preset).preset;
  run({ action: "save", preset: copy });
  assert.deepEqual(run().presets[1], old);
  assert.deepEqual(revisions()[0].preset, newer);
  assert.equal(run().activeId, old.id);
  raw.history[0].preset.blocks[0].groupId = "missing";
  const original = structuredClone(raw);
  assert.throws(() => run({ action: "delete", id: old.id }));
  assert.deepEqual(raw, original);
});
test("差异覆盖名称、顺序、分组、开关、私人标记和参数，恢复单条不覆盖其他修改", () => {
  const source = preset(regular()),
    current = structuredClone(source);
  current.groups![0].mode = "互斥";
  current.blocks![0].enabled = false;
  current.blocks![0].private = true;
  current.blocks!.reverse();
  current.blocks![1].text = "保留";
  current.sampling = { temperature: 1 };
  current.name = "改名";
  current.systemOff = true;
  current.privateBase = ["通用"];
  current.tasks.对话 = "新任务";
  const keys = revisionDiff(source, current).map((x) => x.key);
  for (const key of [
    "base:通用",
    "base:对话",
    "group:one",
    "block:A",
    "block:B",
    "block:C",
    "sampling",
    "name",
  ])
    assert(keys.includes(key));
  const one = restoreRevision(current, source, { block: "A" });
  assert.match(one.note!, /互斥/);
  assert.equal(one.preset.blocks![0].enabled, false);
  assert.equal(one.preset.blocks![0].private, undefined);
  assert.equal(one.preset.blocks!.find((b) => b.id === "B")!.text, "保留");
  assert.equal(one.preset.blocks!.find((b) => b.id === "C")!.enabled, true);
  assert.equal(presetIssue(one.preset, []), "");
  const base = restoreRevision(current, source, { base: "通用" }).preset;
  assert(!base.privateBase && !base.systemOff);
  assert.equal(base.tasks.对话, "新任务");
  assert.deepEqual(base.blocks, current.blocks);
  assert.throws(() => restoreRevision(current, { ...source, id: "different" }));
});
test("已删除条目可恢复，联动组遵从当前范围，同名新组不会错误接收旧条目", () => {
  const p = preset(regular());
  const now = structuredClone(p);
  now.blocks!.shift();
  now.groups![0].mode = "联动";
  now.blocks![1].scope = "创作";
  const restored = restoreRevision(now, p, { block: "A" });
  assert.equal(restored.preset.blocks![0].scope, "创作");
  assert.equal(presetIssue(restored.preset, []), "");
  assert.deepEqual(
    restoreRevision(restored.preset, now, { block: "A" }).preset.blocks,
    now.blocks,
  );
  const empty = { ...now, groups: [], blocks: [] };
  assert.deepEqual(
    restoreRevision(empty, p, { block: "A" }).preset.groups,
    p.groups,
  );
  const clash = restoreRevision(
    { ...empty, groups: [{ ...p.groups![0], id: "new" }] },
    p,
    { block: "A" },
  );
  assert.equal(clash.preset.blocks![0].groupId, undefined);
  assert.equal(presetIssue(clash.preset, []), "");
});
