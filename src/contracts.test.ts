import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  balance,
  creditWriting,
  newAuthor,
  settleTown,
  updateTown,
  validAuthor,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import { revision, type TownAction } from "./town";
import {
  bankruptcyMs,
  batchTicks,
  behind,
  contractTerms,
  leverages,
  mark,
  trigger,
  type ContractRequest,
} from "./contracts";
import { firms, tickMs, quote } from "./world";
import { packLibrary, unpackLibrary } from "./libraryBackup";
const start = 1997916;
const open = {
  type: "open",
  company: "MT",
  margin: 100,
  leverage: 10,
  direction: "long",
} as const;
const funded = (words = 500000) =>
  creditWriting(newAuthor(), [{ date: "2026-12-22", words, ms: 0 }]);
const book = (a: Author) => a.town!.contracts!;
function action(a: Author, request: ContractRequest, tick = start): TownAction {
  return {
    kind: "town",
    op: "contract",
    request,
    tick,
    revision: revision(a.town),
  };
}
function move(a: Author, request: ContractRequest, t = start) {
  const changed = updateTown(a, action(a, request, t), t * tickMs + 321);
  assert(validAuthor(changed));
  return changed;
}
function advance(a: Author, by = 1) {
  const next = settleTown(a, (start + by) * tickMs);
  assert(validAuthor(next));
  return next;
}
function exit(a: Author) {
  const e = book(a).history.at(-1);
  assert(e?.kind === "exit");
  return e;
}
function cash(a: Author) {
  return balance(a).ink;
}
const disaster = { ...open, company: "XH", leverage: 100, stop: 9500 };
test("每种方向与杠杆的强平价是首个触线报价，开仓和平仓按合约价值收费", () => {
  const old = funded();
  assert.deepEqual(leverages, [2, 5, 10, 20, 50, 100]);
  for (const direction of ["long", "short"] as const)
    for (const leverage of leverages) {
      const a = move(old, { ...open, direction, leverage });
      const p = book(a).positions[0],
        m = mark(p, p.entry);
      assert.equal(p.entry, 1802);
      assert.equal(m.fee, Math.ceil((100 * leverage) / 1000));
      assert.equal(cash(old) - cash(a), 100 + m.fee);
      assert.equal(trigger(p, m.liquidation), "liquidated");
      assert.equal(
        trigger(p, m.liquidation + (direction === "long" ? 1 : -1)),
        undefined,
      );
      const b = move(a, { type: "close", company: "MT" });
      assert.equal(cash(b), cash(old) - 2 * m.fee);
      assert.equal(exit(b).reason, "manual");
      assert.equal(book(a).positions.length, 1);
      assert.equal(balance(b).xp, balance(old).xp);
    }
  assert.equal(old.town, undefined);
});
test("合约拒绝过期、超支、重放、非法价格、重复仓位和错误方向", () => {
  const old = funded(),
    a = move(old, open);
  for (const bad of [
    { margin: 9 },
    { margin: 10.1 },
    { margin: 100001 },
    { leverage: 7 },
    { take: 1 },
    { take: Infinity },
    { stop: 1777.5 },
    { stop: 0 },
    { stop: 1802 },
    { stop: 1900 },
    { company: "bad" },
    { direction: "short" as const, stop: 1700 },
  ])
    assert.throws(() => move(old, { ...open, ...bad }));
  assert.throws(() => move(newAuthor(), open), /墨水/);
  assert.throws(() => move(a, open), /持仓/);
  assert.throws(() => updateTown(a, action(old, open), start * tickMs), /变化/);
  assert.throws(
    () => updateTown(old, action(old, open), (start + 1) * tickMs),
    /刷新/,
  );
  assert.throws(() => move(a, { type: "close", company: "QZ" }), /持仓/);
  assert.throws(
    () =>
      move(a, {
        type: "limits",
        company: "MT",
        stop: contractTerms(open, 1802).liquidation,
      }),
    /止损/,
  );
});
test("长期离线在首次越线时按真实报价平仓，先强平后反弹不撤销，穿仓转成独立负债", () => {
  const old = funded(),
    a = move(old, disaster),
    b = advance(a, 6);
  assert(quote(firms[5], start + 6) > book(a).positions[0].entry);
  const e = exit(b);
  assert.equal(e.reason, "liquidated");
  assert.equal(e.price, 9397);
  assert.equal(e.at, (start + 1) * tickMs);
  assert.equal(book(b).debt, 80);
  assert.equal(cash(old) - cash(b), 110);
  assert.equal(advance(b, -1), b);
  assert.equal(advance(b, 300), b);
  assert.equal(book(b).positions.length, 0);
  assert.throws(() => move(b, open), /欠款/);
  assert.throws(() => move(b, { type: "bankrupt", amount: 0 }), /余额/);
  assert.throws(() => move(b, { type: "repay", amount: 81 }));
  assert.throws(() => move(b, { type: "repay", amount: -1 }));
  const c = move(b, { type: "repay", amount: 15 });
  assert.equal(book(c).debt, 65);
  const paid = move(c, { type: "repay", amount: 65 });
  assert.equal(cash(paid), cash(old) - 190);
  assert.equal(book(paid).debt, 0);
  assert(move(paid, open));
});
test("多空止盈止损可以修改并撤销，跳价时用当期报价而非条件价", () => {
  for (const [direction, limits, reason] of [
    ["long", { stop: 1800 }, "stop"],
    ["short", { take: 1800 }, "take"],
    ["long", { take: 1805 }, "take"],
    ["short", { stop: 1805 }, "stop"],
  ] as const) {
    const a = move(funded(), { ...open, direction });
    const b = move(a, { type: "limits", company: "MT", ...limits });
    const c = move(b, { type: "limits", company: "MT" });
    assert.equal(book(advance(c, 8)).positions.length, 1);
    const e = exit(advance(b, 8));
    assert.equal(e.reason, reason);
    assert.equal(
      e.price,
      limits.stop === 1800 || limits.take === 1800 ? 1789 : 1808,
    );
  }
});
test("多个企业的分段补结与逐点检查相同，长离线分批且补结前不能手动平仓", () => {
  let a = funded();
  for (const f of firms)
    a = move(a, { ...open, company: f.id, leverage: f.id === "MT" ? 2 : 50 });
  const batch = advance(a, 110);
  let each = a;
  for (let k = 1; k <= 110; k++) each = advance(each, k);
  assert.deepEqual(book(batch), book(each));
  assert.deepEqual(balance(batch), balance(each));
  assert(book(batch).history.length > 1);
  const t = start + batchTicks + 1;
  const partial = advance(
    move(funded(), { ...open, leverage: 2 }),
    batchTicks + 1,
  );
  assert(behind(book(partial), t));
  assert.throws(
    () => move(partial, { type: "close", company: "MT" }, t),
    /补结/,
  );
  const done = advance(partial, batchTicks + 1);
  assert(!behind(book(done), t));
  assert.equal(advance(done, 10), done);
});
test("破产仅限资不抵债且已清仓，抵扣余额后冷却七天，仍可获得写作奖励", () => {
  const old = funded(10000);
  const a = advance(move(old, { ...disaster, margin: 240 }));
  assert(book(a).debt > cash(a));
  assert.throws(() => move(a, { type: "bankrupt", amount: 0 }));
  const b = move(a, { type: "bankrupt", amount: cash(a) }, start + 1);
  assert.equal(book(b).blockedUntil, (start + 1) * tickMs + 321 + bankruptcyMs);
  assert.equal(cash(b), 0);
  assert.equal(book(b).debt, 0);
  const c = creditWriting(b, [{ date: "2026-12-26", words: 15000, ms: 0 }]);
  assert(cash(c) > 100);
  assert.throws(() => move(c, open, start + 672), /保护期/);
  assert(move(c, open, start + 673));
  assert.throws(() => move(b, { type: "bankrupt", amount: 0 }));
});
test("欠款期间可卖出现货和关闭其他合约，持仓时不能破产", () => {
  const stock = (a: Author, side: "buy" | "sell", tick = start) =>
    updateTown(
      a,
      {
        kind: "town",
        op: "trade",
        company: "MT",
        units: 1,
        side,
        tick,
        revision: revision(a.town),
      },
      tick * tickMs,
    );
  const a = advance(
    move(move(stock(funded(10000), "buy"), { ...open, margin: 10 }), {
      ...disaster,
      margin: 200,
    }),
  );
  assert.throws(() => stock(a, "buy", start + 1), /欠款/);
  assert.throws(() => move(a, { type: "bankrupt", amount: cash(a) }), /平掉/);
  const b = move(a, { type: "close", company: "MT" }, start + 1);
  assert.throws(() => move(b, { type: "bankrupt", amount: cash(b) }), /平掉/);
  const c = stock(b, "sell", start + 1);
  assert(move(c, { type: "bankrupt", amount: cash(c) }, start + 1));
});
test("旧版现货账本、合约和债务可备份恢复，缺失、伪造价格或债务拒绝导入", (t) => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "lw-contracts-"));
  t.after(() => tmp.remove());
  const a = move(
    advance(move(move(funded(), open), disaster)),
    { type: "repay", amount: 5 },
    start + 1,
  );
  const bytes = packLibrary(tmp.path, a);
  const restored = JSON.parse(unpackLibrary(bytes)[0].bytes.toString());
  assert.deepEqual(restored, a);
  assert(validAuthor(restored));
  for (const corrupt of [
    (a: Author) => book(a).debt++,
    (a: Author) => book(a).positions[0].entry++,
    (a: Author) => book(a).history.splice(0, 1),
    (a: Author) => {
      delete a.town!.contracts;
    },
    (a: Author) => (book(a).positions[0].through = NaN),
    (a: Author) => book(a).blockedUntil++,
  ]) {
    const bad = structuredClone(a);
    corrupt(bad);
    assert(!validAuthor(bad));
    assert.throws(() => packLibrary(tmp.path, bad));
  }
});
test("自动强平写盘失败可重试，已触发时提交旧平仓请求只结算一次", (t) => {
  const a = move(funded(), disaster);
  let saved = a,
    fail = true;
  const store = authorStore(
    () => a,
    (b) => {
      if (fail) throw Error();
      saved = b;
    },
  );
  t.mock.method(Date, "now", () => (start + 6) * tickMs);
  const stale = action(a, { type: "close", company: "XH" }, start + 6);
  assert(store.view(stale).error);
  assert.deepEqual(store.view().data, a);
  fail = false;
  assert(store.view(stale).error);
  assert.equal(book(saved).history.length, 1);
  assert.equal(exit(saved).reason, "liquidated");
  assert.equal(store.view({ kind: "settle" }).data, saved);
  assert.equal(book(saved).debt, 80);
});
