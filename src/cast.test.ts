import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import { parseNovel } from "./importText";
import {
  castChapters,
  applyCast,
  emptyChange,
  emptyCast,
  castInput,
  parseCast,
  validCast,
  snapshot,
  atLocation,
  tracks,
  mergeCast,
} from "./cast";
import { castReferences } from "./castRefs";
import { emptyPlot, emptyEvent } from "./plot";
import { contextFor, makePlan, messages, type Task } from "./ai";
import { firstReading, planChat } from "./chatModel";
import { defaultPreset } from "./prompts";
import { readerBook } from "./reading";
import { fingerprint } from "./memory";
import type { Book } from "./shelf";
function sample(): Book {
  const b = parseNovel(
    "第一章 海难\n林初以为父亲去世。\n第二章 新信\n船夫站在岸上。\n第三章 重逢\n多年后，她找到父亲。",
    "雾港",
  );
  b.index = 1;
  b.collections = {
    people: [
      {
        id: "s",
        title: "船夫",
        content: "船夫资料",
        rules: { mode: "always", priority: 999 },
      },
      {
        id: "l",
        title: "林初",
        content: "主角资料",
        rules: { aliases: "小初", priority: 1 },
      },
      { id: "w", title: "白羽", content: "证人" },
      { id: "d", title: "商人", content: "停用", rules: { enabled: false } },
      { id: "m", title: "旅客", content: "手动", rules: { mode: "manual" } },
    ],
    ideas: [],
    world: [],
  };
  const c = b.chapters[1];
  c.rough = {
    body: { type: "doc" },
    text: "小初到章末才独自读信，得知父亲还活着。",
  };
  b.tools = {
    ["outline-" + c.id]: "白羽在门外等。",
    outline: "船夫没有看过信。",
  };
  b.cast = emptyCast();
  return b;
}
function cognition(
  b: Book,
  person: string,
  index: number,
  value: string,
  scene = 1,
) {
  const c = castChapters(b)[index];
  return {
    ...emptyChange(person, c.id, "认知"),
    key: "父亲的生死",
    stamp: c.stamp,
    value,
    scene,
  };
}
const task: Task = {
  style: "粗稿生成",
  goal: 1500,
  tolerance: 10,
  refs: ["人物动态"],
  picked: [],
  previous: 0,
  requirement: "",
};
function plan(b: Book, t = task) {
  return makePlan(
    b,
    t,
    [],
    contextFor(b, t.style, t.refs, t.requirement),
    defaultPreset,
  );
}

test("正文历史和在场不等于知情，章初误解与本章纠正分开，忽略未确认和后文", () => {
  const b = sample();
  b.cast!.changes = [
    { ...cognition(b, "l", 0, "相信父亲遇难"), way: "误解" },
    { ...cognition(b, "l", 1, "章末纠正", 4), way: "纠正" },
    cognition(b, "l", 2, "最终重逢"),
  ];
  b.cast!.pending = [cognition(b, "s", 1, "未确认秘密")];
  const before = JSON.stringify(b.cast);
  const answer = plan(b);
  const json = JSON.stringify(answer.data);
  assert.match(json, /相信父亲遇难/);
  assert.match(json, /顺序 4/);
  assert.match(json, /章初参考/);
  assert.match(json, /章末纠正/);
  assert.doesNotMatch(json, /最终重逢|未确认秘密/);
  assert.match(answer.system, /若有出入/);
  assert.match(answer.hints!.join(""), /知情时点/);
  assert.equal(JSON.stringify(b.cast), before);
  assert.equal(
    castReferences(b, true, task.refs, [], "").filter((r) => r.人物 === "船夫")
      .length,
    0,
  );
  assert.doesNotMatch(
    JSON.stringify(plan(b, { ...task, refs: [] }).data),
    /相信父亲遇难/,
  );
});
test("人物选择遵守作者要求、粗稿、所选大纲顺序，未选粗稿、手动和停用人物不自动带入", () => {
  const b = sample();
  b.cast!.changes = ["l", "s", "w", "d", "m"].map((x) =>
    cognition(b, x, 0, x + "认知"),
  );
  const names = (
    rough: boolean,
    requirement = "",
    refs: string[] = [],
    picked: string[] = [],
  ) => castReferences(b, rough, refs, picked, requirement).map((r) => r.人物);
  assert.deepEqual(names(true), ["林初", "白羽", "船夫"]);
  assert.deepEqual(names(true, "白羽与商人、旅客谈话"), [
    "白羽",
    "林初",
    "船夫",
  ]);
  assert.deepEqual(names(false), ["白羽", "船夫"]);
  b.tools!.outline = "小初的往事";
  assert.deepEqual(names(false, "", ["全书大纲"]), ["白羽", "林初", "船夫"]);
  assert.deepEqual(names(false, "", [], ["people:m", "people:d"]), [
    "白羽",
    "船夫",
    "旅客",
  ]);
  assert.equal(contextFor(b, "粗稿生成").人物档案[0].名称, "林初");
});
test("预算不足时精简账本，粗稿和大纲与优先人物不被挤掉", () => {
  const b = sample();
  b.cast!.changes = [
    cognition(b, "l", 0, "主角认知"),
    cognition(b, "s", 0, "旧背景".repeat(3600)),
  ];
  const short = plan(b, { ...task, smartLimit: 8000 });
  const payload = messages(short);
  assert(payload.reduce((n, m) => n + m.content.length, 0) <= 8000);
  assert.match(payload[1].content, /主角认知/);
  assert.match(payload[1].content, /小初到章末才/);
  assert.match(payload[1].content, /白羽在门外/);
  assert.doesNotMatch(payload[1].content, /旧背景/);
  assert.match(short.hints!.join(""), /省略 1 条/);
});
test("按章回看保留双向关系，回忆日序不突破披露截止章节，来源改动不使用失效记录", () => {
  const b = sample(),
    ch = castChapters(b);
  const a = {
    ...cognition(b, "l", 0, "戒备"),
    kind: "关系" as const,
    key: "",
    target: "s",
    day: "1",
  };
  const back = {
    ...a,
    id: "back",
    person: "s",
    target: "l",
    value: "保护",
    day: "2",
  };
  b.cast!.changes = [
    a,
    back,
    {
      ...a,
      id: "recall",
      day: "-7",
      chapter: ch[2].id,
      stamp: ch[2].stamp,
      value: "儿时相识",
    },
  ];
  const view = (i: number, day = "") =>
    snapshot(b.cast!, b.collections!.people, castChapters(b), ch[i].id, day);
  assert.deepEqual(
    view(1).latest.map((r) => r.value),
    ["戒备", "保护"],
  );
  assert.equal(view(1, "-2").latest.length, 0);
  assert.equal(view(2, "-2").latest[0].value, "儿时相识");
  b.chapters[0].text = "改稿";
  assert.equal(view(1).invalid.length, 2);
  assert.equal(view(1).latest.length, 0);
});
test("提取只用指定章与精选名册，逐字引文校验、去重、失效保护和审核", () => {
  const b = sample(),
    id = b.chapters[0].id!,
    input = castInput(b, id, "正文");
  assert.doesNotMatch(
    JSON.stringify(input.messages),
    /商人|旅客|船夫资料|多年后|章末才/,
  );
  const row = {
    person: "林初",
    kind: "认知",
    way: "误解",
    key: "生死",
    value: "误以为父亲遇难",
    quote: "林初以为父亲去世。",
    scene: 1,
  };
  const found = parseCast(
    JSON.stringify([
      row,
      row,
      { ...row, person: "商人" },
      { ...row, quote: "不存在" },
    ]),
    input,
  );
  b.cast = mergeCast(b.cast!, found);
  assert.equal(b.cast.pending.length, 1);
  assert.equal(b.cast.changes.length, 0);
  const change = b.cast.pending[0];
  const action = {
    type: "cast" as const,
    op: "save" as const,
    change,
    candidate: change.id,
  };
  const approved = applyCast(b, action);
  assert.equal(approved.pending.length, 0);
  assert.equal(approved.changes.length, 1);
  b.chapters[0].text = "原文改动";
  assert.throws(() => applyCast(b, action));
  assert.throws(() =>
    parseCast(JSON.stringify([{ ...row, quote: "伪造原句" }]), input),
  );
});
test("记忆来源仅取确认事实，作者设定、候选记忆和人物账本不进入初读", () => {
  const b = sample(),
    ch = castChapters(b)[0];
  b.memories = {
    ["chapter:" + ch.id]: {
      confirmed: {
        stamp: ch.stamp,
        fields: { 剧情摘要: "港口海难", 作者设定: "幕后主使" },
      },
      pending: { stamp: ch.stamp, fields: { 剧情摘要: "候选稿" } },
    },
  };
  const input = castInput(b, ch.id, "记忆");
  assert.equal(input.text, "剧情摘要：港口海难");
  b.cast!.changes = [cognition(b, "s", 0, "秘密账本")];
  const t = firstReading(b, b.chapters[1].id!);
  assert(!readerBook(b, t.reading!)?.cast);
  assert.doesNotMatch(
    JSON.stringify(planChat(b, [], t, defaultPreset, "船夫知道吗").messages),
    /秘密账本|幕后主使|候选稿|船夫资料/,
  );
});
test("行踪和物品直接读取剧情，同名歧义不自动归属，转手后原持有人不再显示", () => {
  const b = sample(),
    chapters = castChapters(b),
    people = b.collections!.people;
  const event = {
    ...emptyEvent(chapters[0].id),
    title: "上船",
    actors: ["小初"],
    place: "渡口",
    items: [{ name: "信", holder: "小初", place: "口袋", state: "完好" }],
  };
  b.plot = {
    ...emptyPlot(),
    events: [
      event,
      {
        ...event,
        id: "next",
        chapter: chapters[1].id,
        items: [{ ...event.items[0], holder: "船夫" }],
      },
    ],
  };
  const list = tracks(b, people, chapters);
  assert.equal(atLocation(list, chapters, chapters[0].id, "l").items.length, 1);
  assert.equal(atLocation(list, chapters, chapters[1].id, "l").items.length, 0);
  assert.equal(atLocation(list, chapters, chapters[1].id, "s").items.length, 1);
  assert.equal(
    tracks(
      b,
      [...people, { id: "alias", title: "小初", content: "" }],
      chapters,
    )[0].actors.length,
    0,
  );
});
test("存档拒绝无效认知，与整库备份往返兼容，合并别名及旧编辑冲突保护", (t) => {
  const b = sample(),
    c = cognition(b, "l", 0, "相信父亲已死");
  b.cast!.changes = [c];
  assert(validCast(undefined));
  assert(validCast(b.cast));
  assert(!validCast({ ...b.cast!, changes: [{ ...c, scene: -1 }] }));
  const folder = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "cast-"));
  t.after(() => folder.remove());
  fs.writeFileSync(path.join(folder.path, b.id + ".json"), JSON.stringify(b));
  assert.deepEqual(
    JSON.parse(unpackLibrary(packLibrary(folder.path))[0].bytes.toString())
      .cast,
    b.cast,
  );
  const action = {
    type: "cast" as const,
    op: "save" as const,
    change: { ...c, value: "改为怀疑" },
    previous: fingerprint(JSON.stringify(c)),
  };
  b.cast = applyCast(b, action);
  assert.throws(() => applyCast(b, action));
  const l = b.collections!.people[1];
  l.id = "new";
  l.mergedIds = ["l"];
  assert.equal(
    snapshot(b.cast, b.collections!.people, castChapters(b), b.chapters[1].id!)
      .latest[0].person,
    "new",
  );
});
