import { articles, searchGuide, matchesGuide } from "./guideContent";
import { helpTopics, isHelpTopic } from "./helpTopics";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import { tutorialStore } from "./tutorialStore";
import {
  demoView,
  isDemoCourse,
  demoDrafts,
  demoReply,
  splitFacts,
} from "./tutorialDemo";
import { defaultPreset, type PromptPreset } from "./prompts";
import { practiceBook } from "./practiceBook";
import { courseIds, courses, lessons, type Course } from "./tutorial";
import { reached } from "./practiceGoals";
import { editRound } from "./reviewDesk";
import { emptyEvent } from "./plot";
import { validateItem } from "./libraryBackup";
import { memoryScopes, verified } from "./memory";

test("示例稿支持完整作品格式，内容、记忆、人物、伏笔均引用本稿", () => {
  const book = practiceBook();
  validateItem(
    { name: "book.json", bytes: Buffer.from(JSON.stringify(book)) },
    "LoreWeaverProject",
  );
  assert.equal(book.volumes?.length, 2);
  assert.equal(book.chapters.length, 6);
  const ids = book.chapters.map((c) => c.id);
  const scopes = memoryScopes(book).filter((s) => s.kind === "chapter");
  assert.equal(scopes.length, 6);
  for (const scope of scopes) assert(verified(book, scope));
  for (const c of book.chapters) {
    assert(c.rough?.text);
    assert(book.tools?.["outline-" + c.id]);
  }
  for (const c of book.cast!.changes) {
    assert(ids.includes(c.chapter));
    assert(book.collections!.people.some((p) => p.id === c.person));
    assert.equal(
      scopes.find((s) => s.key === "chapter:" + c.chapter)?.stamp,
      c.stamp,
    );
  }
  assert.equal(book.plot!.lines.length, 2);
  for (const e of book.plot!.events) assert(ids.includes(e.chapter));
  const pending = book.plot!.events.filter(
    (e) =>
      e.kind === "埋设" &&
      !book.plot!.events.some((x) => x.kind === "回收" && x.parent === e.id),
  );
  assert.equal(pending.length, 1);
});

test("首次访问无副本，各账号独立，重学保留稿件，删除不改正式书稿", () => {
  const tmp = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "moting-tutorial-"),
  );
  try {
    const a = path.join(tmp.path, "a"),
      b = path.join(tmp.path, "b");
    for (const folder of [a, b])
      fs.mkdirSync(path.join(folder, "manuscript"), { recursive: true });
    const real = path.join(a, "manuscript", "book.json");
    fs.writeFileSync(real, "正式作品");
    const one = tutorialStore(a),
      two = tutorialStore(b);
    assert(!one.status().exists);
    assert.deepEqual(fs.readdirSync(a), ["manuscript"]);
    const file = path.join(one.prepare(), "manuscript", "book.json");
    assert(!two.status().exists);
    const old = fs.readFileSync(file, "utf8");
    one.advance(3);
    assert.equal(tutorialStore(a).status().step, 3);
    assert.throws(() => one.advance(lessons.length + 1));
    assert.throws(() => one.advance(-1));
    two.prepare();
    two.advance(lessons.length);
    one.prepare(true);
    assert.equal(one.status().step, 0);
    assert.equal(fs.readFileSync(file, "utf8"), old);
    one.remove();
    assert(!one.status().exists);
    assert.equal(two.status().step, lessons.length);
    assert.equal(fs.readFileSync(real, "utf8"), "正式作品");
    assert.throws(() => one.advance(2));
  } finally {
    tmp.remove();
  }
});

test("课程沿用原有基础练习目录，重学、删除和重置互相隔离", () => {
  const temp = fs.mkdtempDisposableSync(
    path.join(os.tmpdir(), "moting-lessons-"),
  );
  try {
    const basic = tutorialStore(temp.path);
    assert.equal(basic.prepare(), path.join(temp.path, "practice-v1"));
    basic.advance(7);
    for (const id of courseIds.slice(1)) {
      const store = tutorialStore(temp.path, id);
      assert.equal(store.status().exists, false);
      const folder = store.prepare();
      store.advance(2);
      assert.throws(() => store.advance(courses[id].steps.length + 1));
      validateItem(
        {
          name: "book.json",
          bytes: fs.readFileSync(path.join(folder, "manuscript", "book.json")),
        },
        "LoreWeaverProject",
      );
    }
    const plot = tutorialStore(temp.path, "plot");
    plot.remove();
    plot.prepare();
    assert.equal(plot.status().step, 0);
    assert.equal(tutorialStore(temp.path, "cast").status().step, 2);
    assert.equal(basic.status().step, 7);
    assert.throws(() => tutorialStore(temp.path, "../manuscript" as Course));
  } finally {
    temp.remove();
  }
});

test("伏笔课核对推进、回收两种事件的章节和关联线索", () => {
  const book = practiceBook("plot");
  const events = book.plot!.events;
  const e = {
    ...emptyEvent(book.chapters[1].id!, "推进"),
    title: "三角缺口",
    parent: events[0].id,
  };
  events.push(e);
  assert(!reached(book, "advance"));
  e.chapter = book.chapters[2].id!;
  assert(reached(book, "advance"));
  assert(!reached(book, "resolve"));
  e.kind = "回收";
  assert(!reached(book, "resolve"));
  e.chapter = book.chapters[5].id!;
  assert(reached(book, "resolve"));
  e.parent = events[1].id;
  assert(!reached(book, "resolve"));
});

test("人物课核对知情者和章节，改动粗稿不会代替第二章正文", () => {
  const book = practiceBook("cast");
  assert(!reached(book, "knows"));
  const row = book.cast!.changes[1];
  row.way = "亲历";
  row.value = "沈砚";
  assert(!reached(book, "knows"));
  row.chapter = book.chapters[2].id!;
  assert(reached(book, "knows"));
  row.person = book.collections!.people[1].id;
  assert(!reached(book, "knows"));
  const c = book.chapters[1];
  c.rough!.text = "船长，船怎么开了？";
  assert(!reached(book, "address"));
  c.text = c.text.replace("沈砚", "船长");
  assert(reached(book, "address"));
});

test("记忆课仅确认当前版本的第二章剧情摘要", () => {
  const book = practiceBook("memory");
  const key = "chapter:" + book.chapters[1].id;
  const stamp = memoryScopes(book).find((i) => i.key === key)!.stamp;
  assert(!reached(book, "candidate"));
  const entry = { stamp, fields: { 剧情摘要: "岸灯移动" } };
  book.memories![key] = { pending: entry };
  assert(reached(book, "candidate"));
  assert(!reached(book, "confirmed"));
  book.memories![key] = { confirmed: entry };
  assert(reached(book, "confirmed"));
  book.chapters[1].text += "变更";
  assert(!reached(book, "confirmed"));
});

test("修订课核对选中范围、正文与复核状态", () => {
  const b = practiceBook("repair");
  const c = b.chapters[5];
  b.revisionDesk = editRound(b, {
    op: "create",
    name: "第一卷",
    scope: { kind: "volume", volume: b.volumes![0].id },
  });
  assert(!reached(b, "round"));
  b.revisionDesk = editRound(b, { op: "create", name: "全书" });
  assert(reached(b, "round"));
  c.rough!.text = "第六章的粗稿";
  assert(!reached(b, "rewrite"));
  c.text = c.text.replace(/窗缝里[^\n]+/, "一蓬灯灰落到了纸上。");
  assert(reached(b, "rewrite"));
  assert(!reached(b, "checked"));
  b.revisionDesk = editRound(b, {
    op: "mark",
    id: b.revisionDesk.active,
    chapter: c.id!,
    done: true,
  });
  assert(reached(b, "checked"));
  c.text += "再改";
  assert(!reached(b, "checked"));
});

test("只有三门教学演示启用预写内容，用独立示例接口和第二章练习", () => {
  assert.deepEqual(courseIds.filter(isDemoCourse), [
    "model",
    "create",
    "prompt",
  ]);
  for (const course of courseIds.filter(isDemoCourse)) {
    const settings = demoView(course);
    assert.equal(settings.demo, course);
    assert.equal(settings.hasKey, false);
    assert.equal(settings.profiles.length, 1);
    assert.equal(new URL(settings.url).hostname, "demo.invalid");
    assert.equal(settings.routes.backup, "");
    assert.equal(settings.summaryModel, "");
    const book = practiceBook(course);
    assert.equal(book.index, 1);
    assert(book.tools?.["outline-" + book.chapters[1].id]);
    assert(!demoDrafts.includes(book.chapters[1].text));
  }
  assert.equal(new Set(demoDrafts).size, 2);
});

test("提示词演示仅在启用的通用或对话提示词里识别示例短语", () => {
  const p: PromptPreset = {
    ...defaultPreset,
    id: "lesson",
    system: "请将事实和推测分段。",
  };
  assert(!splitFacts(defaultPreset));
  assert(splitFacts(p));
  assert(!splitFacts({ ...p, systemOff: true }));
  const task: PromptPreset = {
    ...p,
    systemOff: true,
    tasks: { ...p.tasks, 对话: p.system },
  };
  assert(splitFacts(task));
  assert(!splitFacts({ ...task, taskOff: ["对话"] }));
  const answer = demoReply(p, false);
  assert(answer.includes("教学演示"));
  assert(answer.includes("事实\n"));
  assert(answer.includes("推测\n"));
  assert(!answer.includes("细纲"));
  assert(demoReply(defaultPreset, true).includes("细纲"));
  assert.notEqual(demoReply(defaultPreset, false), answer);
});

test("即时帮助与所有文章一一对应，保留阅读记录使用的原有标识", () => {
  const keys = new Set(articles.map((a) => a[0]));
  assert.equal(keys.size, articles.length);
  for (const key of Object.keys(helpTopics)) {
    assert(isHelpTopic(key));
    assert(keys.has(key));
  }
  assert(!isHelpTopic("__proto__"));
  assert(!isHelpTopic("unknown"));
  assert.equal(articles.filter((a) => a[1] === 6).length, 9);
  for (const id of [
    "begin",
    "marks",
    "repair",
    "cast",
    "plot",
    "memory",
    "model",
    "create",
    "prompt",
    "export",
    "backup",
    "lost",
    "account",
    "quiet",
  ])
    assert(keys.has(id));
});
test("教程搜索支持多关键词、别名和全半角，标题优先", () => {
  for (const [q, id] of [
    ["  ＢＴＣ 钱包 ", "wallet"],
    ["鱼卖不掉", "room"],
    ["Ｔｏｐ　Ｐ", "sampling"],
    ["爆仓", "contracts"],
    ["二十一点", "cards"],
    ["AI 连不上", "connection"],
    ["伏笔", "plot"],
    ["Token 缓存", "tokens"],
    ["墨水 迁移", "restore"],
    ["负数", "stats"],
    ["注册不存在的词", ""],
  ]) {
    assert.equal(searchGuide(q, [])[0]?.[0] ?? "", id, q);
  }
  assert(matchesGuide("ai 比稿", ["AI 创作", "比稿"]));
  assert(!matchesGuide("  ", ["AI 创作"]));
  assert.equal(searchGuide("鱼篓 xyz", []).length, 0);
});
