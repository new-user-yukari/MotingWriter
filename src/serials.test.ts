import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { authorStore } from "./authorStore";
import {
  creditWriting,
  newAuthor,
  validAuthor,
  updateTown,
  settleTown,
  balance,
  type Author,
} from "./author";
import { revision, type TownAction } from "./town";
import {
  chapterFacts,
  postChapter,
  serialReport,
  serialTitleId,
  nextReading,
  pulse,
  nudges,
  titleManuscript,
  type SerialRequest,
} from "./serials";
import { termsFor, postingDay } from "./manuscripts";
import type { Book } from "./shelf";
import { wealthReport, periodReport } from "./wealth";
import { packLibrary, unpackLibrary } from "./libraryBackup";
import { dayMs } from "./worldV2";
import { startingPlan, sales, type PressRequest } from "./press";
import { chartRows } from "./pressCharts";
const t = Date.UTC(2027, 4, 6, 3),
  key = "book",
  own = serialTitleId(key);
function fixture(): Book {
  return {
    id: key,
    title: "雾港纪事",
    index: 0,
    summary: "不能参与连载的内容",
    chapters: Array.from({ length: 6 }, (_, i) => ({
      id: `part-${i}`,
      title: `第${i + 1}章`,
      text: `秘密正文${i}。\n“码头在哪里？”\n`.repeat(95),
      body: { type: "doc" },
      rough: { text: "未选择的粗稿", body: { type: "doc" } },
    })),
  };
}
const fresh = () =>
  creditWriting(newAuthor(), [{ date: "2027-5-5", words: 40000, ms: 0 }]);
const post = (
  i: number,
  paid = i > 0,
  b = fixture(),
): Extract<SerialRequest, { type: "post" }> => ({
  type: "post",
  book: b.id,
  chapter: b.chapters[i].id!,
  signature: chapterFacts(b.chapters[i]).signature,
  genre: 0,
  paid,
  pen: "南舟",
});
const submit: SerialRequest = { type: "submit", book: key };
const cmd = (a: Author, request: SerialRequest): TownAction => ({
  kind: "town",
  op: "serial",
  revision: revision(a.town),
  request,
});
function serial(a: Author, r: SerialRequest, at = t, b = fixture()) {
  return updateTown(a, cmd(a, r), at, () => b);
}
function press(a: Author, request: PressRequest, at = t) {
  return updateTown(
    a,
    { kind: "town", op: "press", request, revision: revision(a.town) },
    at,
  );
}
const first = (a: Author) => a.town!.serials![0],
  cash = (a: Author) => balance(a).ink;
const start = () => serial(fresh(), post(0));
const issued = () => serial(start(), post(1), t + 100);
const setup = () => press(issued(), { type: "found", name: "枫桥社" }, t + 100);

test("首章免费、已保存正文为准，特征不包含草稿正文、粗稿、书籍简介或编辑器数据", () => {
  const b = fixture(),
    before = structuredClone(b),
    a = serial(fresh(), post(0), t, b),
    s = first(a);
  assert.deepEqual(b, before);
  assert(validAuthor(a));
  assert.equal(cash(a), cash(fresh()));
  assert.equal(s.episodes.length, 1);
  assert.equal(s.episodes[0].ending, "question");
  assert.equal(s.episodes[0].paragraphs, 190);
  assert(s.episodes[0].speech > 0);
  assert.doesNotMatch(
    JSON.stringify(s),
    /秘密正文|未选择的粗稿|不能参与连载|"body"|"text"/,
  );
  assert.throws(() => serial(fresh(), post(0, true)), /首章免费/);
  assert.throws(() => serial(a, post(0)), /重复/);
  assert.throws(() => postChapter(undefined, post(0), t), /本账号/);
  assert.throws(() =>
    postChapter(undefined, { ...post(0), book: "../book" }, t, () =>
      assert.fail(),
    ),
  );
  const changed = fixture();
  changed.chapters[1].text = "";
  assert.throws(() => serial(a, post(1), t, changed), /正文/);
  changed.chapters[1].text = "新正文";
  assert.throws(() => serial(a, post(1), t, changed), /变化/);
  changed.chapters[1].text = changed.chapters[0].text;
  assert.throws(() => serial(a, post(1, true, changed), t, changed), /相同/);
  assert.throws(() => serial(a, { ...post(1), genre: 5 }), /连载信息/);
  assert.throws(() => serial(a, submit), /创办/);
});
test("每章五轮读者按发布时间合并，同一时刻连更、跨年离线与逐期一致，订阅零头跨章节累计", () => {
  const a = serial(issued(), post(2), t + 100);
  let step = a;
  assert.equal(nextReading(a.town?.serials), t + pulse);
  while (Number.isFinite(nextReading(step.town?.serials))) {
    const due = nextReading(step.town?.serials);
    assert.equal(settleTown(step, due - 1), step);
    step = settleTown(step, due);
    assert(validAuthor(step));
  }
  const offline = settleTown(a, Date.UTC(2200, 0, 1)),
    r = serialReport(first(step));
  assert.deepEqual(first(step), first(offline));
  assert.equal(cash(step), cash(offline));
  assert.equal(r.income, Math.floor(r.paid / 10));
  assert.equal(cash(step) - cash(fresh()), r.income);
  assert(r.income > 0);
  assert(r.followers > 0);
  assert.equal(r.rows[0].paid, 0);
  assert(r.rows[2].returning > 0);
  for (const row of r.rows) {
    assert.equal(
      row.groups.reduce((x, y) => x + y, 0),
      row.readers,
    );
    assert(row.finished <= row.readers);
    assert(nudges(row) >= 0 && nudges(row) <= row.finished);
  }
  const w = wealthReport(step, t + 2 * dayMs);
  assert.equal(w.last.net, cash(step));
  assert.equal(periodReport(w, "累计").flow.serial, r.income);
  assert.equal(settleTown(step, t), step);
  assert.equal(settleTown(step, t + 10 * dayMs), step);
  assert.throws(() => serial(step, post(3), t), /早于/);
});
test("原创送交锁定连载数据，不重复收稿和付版税，后续修稿、连更、上榜和授权共存", () => {
  const a = setup(),
    b = serial(a, submit, t + 100);
  assert.equal(cash(a), cash(b));
  assert.throws(() => serial(b, submit, t + 101), /已交/);
  const firstBook = b.town!.press!.books[0],
    snapshot = structuredClone(firstBook.original),
    m = titleManuscript(firstBook);
  assert.equal(m.title, "雾港纪事");
  assert.equal(m.author.name, "南舟");
  assert.equal(snapshot!.count, 2);
  assert.equal(termsFor(m)[0].royalty, 0);
  const c = press(b, { type: "publish", id: own, plan: startingPlan }, t + 101);
  const changed = fixture();
  changed.title = "新书名";
  changed.chapters[0].text = "已经改写";
  const d = serial(c, post(2, true, changed), t + 500, changed);
  assert(validAuthor(d));
  const e = settleTown(d, t + dayMs * 3);
  assert(validAuthor(e));
  const title = e.town!.press!.books[0];
  assert.deepEqual(title.original, snapshot);
  assert.equal(sales(title).royalty, 0);
  assert.equal(sales(title).advance, 0);
  assert(
    chartRows(e.town!.press!, t + dayMs * 3, 7).some(
      (x) => x.title === m.title && x.own,
    ),
  );
  const now = t + dayMs * 3;
  const signed = press(
    e,
    {
      type: "rights",
      id: own,
      day: postingDay(now),
      action: "license",
      kind: "audio",
    },
    now,
  );
  assert(validAuthor(signed));
  assert(cash(signed) > cash(e));
  const delayed = serial(settleTown(a, t + 3 * dayMs), submit, t + 3 * dayMs);
  assert.throws(() => serial(delayed, post(2), t + 2 * dayMs), /送交记录/);
});
test("整库备份保留连载与出版快照，重放订阅账目，拒绝重复章节及错配稿件", (ctx) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-serial-"));
  ctx.after(() => tmp.remove());
  const a = settleTown(serial(setup(), submit, t + 100), t + dayMs * 3);
  const restored = JSON.parse(
    unpackLibrary(packLibrary(tmp.path, a))[0].bytes.toString(),
  );
  assert.deepEqual(restored, a);
  const edits: ((a: Author) => void)[] = [
    (a) => (first(a).episodes[1].id = first(a).episodes[0].id),
    (a) => (first(a).episodes[0].paid = true),
    (a) => (first(a).episodes[0].through = 0),
    (a) => (first(a).episodes[1].signature = -1),
    (a) => a.town!.press!.books[0].original!.followers++,
    (a) => delete a.town!.serials,
    (a) =>
      Object.values(a.days).find((d) => d.entries.serialIncome)!.entries
        .serialIncome.ink++,
  ];
  for (const edit of edits) {
    const bad = structuredClone(a);
    edit(bad);
    assert(!validAuthor(bad));
    assert.throws(() => packLibrary(tmp.path, bad));
  }
});
test("只有发布请求读取当前账号书稿，写入失败可重试，重放请求不重复入账", (ctx) => {
  let a = fresh(),
    reads = 0,
    fail = true;
  ctx.mock.method(Date, "now", () => t);
  const store = authorStore(
    () => a,
    (b) => {
      if (fail) throw Error();
      a = b;
    },
    () => {
      reads++;
      return fixture();
    },
  );
  const r = cmd(a, post(0));
  store.view();
  store.view({ kind: "settle" });
  assert.equal(reads, 0);
  assert(store.view(r).error);
  assert(!a.town);
  fail = false;
  assert(!store.view(r).error);
  assert(store.view(r).error);
  assert.equal(reads, 2);
  assert.equal(first(a).episodes.length, 1);
  const other = authorStore(
    () => fresh(),
    () => assert.fail(),
  );
  assert(other.view(cmd(fresh(), post(0))).error);
  assert(!other.view().data!.town);
});
test("离线订阅按阅读期参与工资结算，后来的收入不会补缴已经暂停的租金", () => {
  const seed = newAuthor();
  seed.days["2027-5-5"] = {
    words: 0,
    ms: 0,
    entries: { gift: { label: "初始余额", ink: 6, xp: 0 } },
  };
  const base = press(press(seed, { type: "found", name: "小满" }), {
    type: "team",
    staff: [],
    room: 1,
    day: postingDay(t),
    repeat: 3,
  });
  function run(startAt: number) {
    let a = base;
    for (let i = 0; i < 5; i++) a = serial(a, post(i), startAt);
    const dueIncome = serialReport(first(settleTown(a, t + dayMs))).income;
    assert.equal(dueIncome, startAt === t ? 8 : 2);
    const done = settleTown(a, t + 5 * dayMs);
    assert(validAuthor(done));
    assert.deepEqual(
      done.town,
      settleTown(settleTown(a, t + dayMs), t + 5 * dayMs).town,
    );
    return done;
  }
  const early = run(t),
    late = run(t + 23 * 3600000);
  assert.equal(early.town!.press!.office!.log[1].kind, "renew");
  assert.equal(late.town!.press!.office!.log[1].kind, "short");
  assert(cash(late) >= 6);
});
