import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  newAuthor,
  updateAuthor,
  updateFishing,
  validAuthor,
  creditWriting,
  type Author,
} from "./author";
import { authorStore } from "./authorStore";
import {
  castCost,
  biteWindow,
  perfectWindow,
  price,
  catalog,
  grades,
  drawCatch,
  byId,
  weight,
  type FishMove,
  inhabits,
  chances,
  costFor,
} from "./fishing";
import {
  baits,
  waters,
  rods,
  defaultSetup,
  type Bait,
  type Water,
  type Setup,
} from "./tackle";
import { badges, earned } from "./achievements";
import { grantAchievements } from "./author";
import { localDay } from "./counts";
const now = +new Date(2026, 11, 24, 12);
const start = () =>
  updateAuthor(newAuthor(), { kind: "sign" }, localDay(new Date(now)));
function act(a: Author, m: FishMove, at = now, rolls = [0]) {
  let i = 0;
  return updateFishing(
    a,
    { ...m, kind: "fish", revision: a.fishing?.revision ?? 0 },
    at,
    () => rolls[i++] ?? 0,
  );
}
const cast = (a = start(), at = now) => act(a, { op: "cast" }, at);
function catchOne(a: Author, rolls = [0.35, 0.1, 0.8], at = now) {
  const b = cast(a, at);
  return act(b, { op: "reel" }, b.fishing!.active!.bite + 50, rolls);
}
test("首次抛竿兼容旧账号，只扣墨水，不影响经验和手打统计", () => {
  const a = creditWriting(start(), [
    { date: "2026-12-24", words: 301, ms: 16000 },
  ]);
  const snapshot = structuredClone(a);
  const b = cast(a);
  assert.deepEqual(a, snapshot);
  assert.equal(balance(b).ink, balance(a).ink - castCost);
  assert.equal(balance(a).xp, balance(b).xp);
  assert.equal(b.days["2026-12-24"].words, 301);
  assert(validAuthor(b));
  assert(validAuthor(a));
  assert.throws(() => cast(b));
  assert.throws(() => cast(newAuthor()));
  const restored = JSON.parse(JSON.stringify(b));
  const c = act(restored, { op: "reel" }, b.fishing!.active!.bite);
  assert(validAuthor(c));
  assert.equal(c.fishing!.bag.length, 1);
  assert.throws(() => act(c, { op: "reel" }));
  assert.throws(() =>
    updateFishing(c, { kind: "fish", revision: 0, op: "cast" }),
  );
});
test("等待、精准、普通与超时边界，提前或超时空竿不重复扣款", () => {
  const a = cast(),
    bite = a.fishing!.active!.bite;
  for (const [offset, result] of [
    [-1, "early"],
    [0, "perfect"],
    [perfectWindow - 1, "perfect"],
    [perfectWindow, "caught"],
    [biteWindow - 1, "caught"],
    [biteWindow, "late"],
  ] as const) {
    const b = act(a, { op: "reel" }, bite + offset);
    assert(validAuthor(b));
    assert.equal(b.fishing!.result, result);
    assert.equal(balance(b).ink, 10);
    assert.equal(
      b.fishing!.bag.length,
      Number(["perfect", "caught"].includes(result)),
    );
  }
  assert.throws(() => act(a, { op: "expire" }, bite));
  const expired = act(a, { op: "expire" }, bite + 100000);
  const second = cast(expired);
  assert.equal(balance(second).ink, 0);
  assert.throws(() => cast(act(second, { op: "reel" })));
});
test("六档品质共 36 种渔获，每种都能钓到，售价与重量边界一致", () => {
  assert.equal(byId.size, 36);
  assert.equal(catalog.length, 36);
  for (const water of Object.keys(waters) as Water[]) {
    let chance = 0;
    for (const [tier, g] of grades.entries()) {
      const pool = catalog.filter(
        (f) => f.grade === tier && inhabits(f, water),
      );
      assert(pool.length);
      for (const [i, f] of pool.entries())
        for (const size of [0, 0.999999]) {
          const rolls = [(chance + 0.1) / 1000, (i + 0.1) / pool.length, size];
          const c = drawCatch(1, now, false, () => rolls.shift()!, {
            ...defaultSetup,
            water,
          });
          assert.equal(c.species, f.id);
          assert.equal(c.grams, size ? f.high : f.low);
          assert.equal(price(c), size ? g.max : g.min);
        }
      chance += g.chance;
    }
    assert.equal(chance, 1000);
  }
  assert.equal(weight(10000), "10 千克");
  assert.equal(weight(1001), "1.001 千克");
  assert.equal(weight(80), "80 克");
});
test("普通与精准均保持平均售价低于每竿消耗，精准只提升重量", () => {
  let normal = 0,
    better = 0;
  for (let k = 0; k < 1000; k++)
    for (let n = 0; n < 100; n++) {
      const draw = (p: boolean) => {
        const rolls = [(k + 0.5) / 1000, (k % 10) / 10, (n + 0.5) / 100];
        return drawCatch(1, now, p, () => rolls.shift()!);
      };
      const a = draw(false),
        b = draw(true);
      assert.equal(a.species, b.species);
      assert(b.grams >= a.grams);
      normal += price(a);
      better += price(b);
    }
  assert(normal < better && better / 100000 < castCost);
});
test("重复钓获保留首次时间、数量和最重值，全部售出仍保留图鉴", () => {
  const a = catchOne(start());
  const c = a.fishing!.bag[0];
  const b = catchOne(a, [0.35, 0.1, 0.1], now + 10000);
  const f = b.fishing!;
  assert.equal(f.records[c.species].first, c.at);
  assert.equal(f.records[c.species].best, c.grams);
  assert.equal(f.records[c.species].count, 2);
  const sold = act(b, { op: "sell", ids: [1, 2] });
  assert(validAuthor(sold));
  assert.deepEqual(sold.fishing!.records, f.records);
  assert.equal(sold.fishing!.bag.length, 0);
  assert.equal(
    balance(sold).ink,
    f.bag.reduce((sum, x) => sum + price(x), 0),
  );
  assert.equal(f.bag.length, 2);
  assert.throws(() => act(sold, { op: "sell", ids: [1] }));
});
test("收藏保护与无效批量出售整笔拒绝，取消收藏后按实际售价入账", () => {
  const a = catchOne(catchOne(start()), [0.999, 0.8, 0.8]);
  const b = act(a, { op: "star", id: 1 });
  const old = structuredClone(b);
  for (const ids of [[], [1], [2, 1], [2, 2], [2, 3]])
    assert.throws(() => act(b, { op: "sell", ids }));
  assert.deepEqual(old, b);
  const c = act(b, { op: "sell", ids: [2] });
  assert.equal(c.fishing!.bag[0].star, true);
  assert(validAuthor(c));
  const d = act(act(c, { op: "star", id: 1 }), { op: "sell", ids: [1] });
  assert.equal(
    balance(d).ink,
    b.fishing!.bag.map(price).reduce((a, b) => a + b),
  );
  assert(validAuthor(d));
});
test("跨午夜扣款与出售分日记账，当日可以负收支，零价杂物可以清理", () => {
  const t = +new Date(2026, 11, 25, 23, 59, 59);
  const a = catchOne(start(), [0.5, 0.2, 0.6], t);
  const b = act(a, { op: "sell", ids: [1] }, t + 5000);
  assert.equal(balance(b, "2026-12-25").ink, -10);
  assert.equal(balance(b, "2026-12-26").ink, price(a.fishing!.bag[0]));
  assert(validAuthor(b));
  const c = act(
    catchOne(b, [0, 0, 0], t + 10000),
    { op: "sell", ids: [2] },
    t + 20000,
  );
  assert(validAuthor(c));
  assert.equal(c.fishing!.bag.length, 0);
});
test("损坏的鱼篓和异常扣款受保护，旧账本不允许任意负奖励", () => {
  const a = catchOne(start()),
    f = a.fishing!;
  for (const bad of [
    { ...a, fishing: undefined },
    { ...a, fishing: { ...f, bag: [...f.bag, ...f.bag] } },
    { ...a, fishing: { ...f, records: {} } },
    { ...a, fishing: { ...f, casts: -1 } },
    { ...a, fishing: { ...f, bag: [{ ...f.bag[0], species: "unknown" }] } },
  ])
    assert(!validAuthor(bad));
  const b = start();
  b.days["2026-12-24"].entries.fake = { label: "非法扣款", ink: -1, xp: 0 };
  assert(!validAuthor(b));
});
test("写盘失败回滚扣款与出售，重试只结算一次，账号独立", () => {
  let a = start(),
    fail = true;
  const store = authorStore(
    () => a,
    (d) => {
      if (fail) throw Error();
      a = d;
    },
  );
  const action = { kind: "fish", op: "cast", revision: 0 } as const;
  assert(store.view(action).error);
  assert.equal(balance(store.view().data!).ink, 20);
  fail = false;
  assert(!store.view(action).error);
  assert.equal(balance(a).ink, 10);
  assert(store.view(action).error);
  a = catchOne(start());
  const other = authorStore(
    () => a,
    (d) => {
      if (fail) throw Error();
      a = d;
    },
  );
  fail = true;
  const sell = { kind: "fish", op: "sell", ids: [1], revision: 2 } as const;
  assert(other.view(sell).error);
  assert.equal(a.fishing!.bag.length, 1);
  fail = false;
  assert(!other.view(sell).error);
  assert.equal(a.fishing!.bag.length, 0);
  assert(other.view(sell).error);
  assert.equal(balance(store.view().data!).ink, 10);
});
const funded = () =>
  creditWriting(start(), [{ date: "2026-12-24", words: 100000, ms: 0 }]);
const equip = (a: Author, slot: keyof Setup, value: string, buy = false) =>
  act(a, { op: "equip", slot, value, buy });
test("0.12.0 旧鱼篓、售出后的图鉴、已抛的竿和首次成就补发兼容", () => {
  const a = catchOne(start());
  const f = a.fishing!;
  delete f.gear;
  delete f.visited;
  delete f.precision;
  delete f.misses;
  delete f.bag[0].water;
  assert(validAuthor(a));
  const b = act(a, { op: "sell", ids: [1] });
  assert(validAuthor(b));
  const next = grantAchievements(b);
  assert(earned(next).has("angleFirst"));
  assert(!earned(next).has("anglePerfect"));
  assert.equal(grantAchievements(next), next);
  const c = cast(next);
  assert.equal(costFor(c.fishing!), 10);
  const loaded = JSON.parse(JSON.stringify(c));
  const d = act(loaded, { op: "reel" }, c.fishing!.active!.bite + 2499);
  assert.equal(d.fishing!.result, "caught");
  assert.equal(d.fishing!.bag[0].water, "lake");
  assert(validAuthor(d));
});
test("钓场和鱼竿一次付费，不能跳过解锁或重复扣款，价格和存档一致", () => {
  const old = funded();
  const water = equip(old, "water", "bay", true),
    a = equip(water, "rod", "willow", true);
  const value = balance(old).ink - 240;
  assert.equal(balance(a).ink, value);
  assert(validAuthor(a));
  assert.throws(() => equip(start(), "water", "bay", true));
  assert.throws(() => equip(a, "rod", "moon"));
  assert.throws(() => equip(a, "rod", "willow", true));
  assert.throws(() => equip(a, "bait", "unknown"));
  assert.throws(() => equip(a, "water", "toString", true));
  const back = equip(
    equip(equip(equip(a, "rod", "bamboo"), "water", "lake"), "rod", "willow"),
    "water",
    "bay",
  );
  assert.equal(balance(back).ink, value);
  assert(validAuthor(back));
  const bad = structuredClone(back);
  bad.fishing!.gear!.rods.push("swift");
  assert(!validAuthor(bad));
  const broken = structuredClone(back);
  broken.days["2026-12-24"].entries.fishWater.ink = -1;
  assert(!validAuthor(broken));
});
test("四根鱼竿的等待、精准与超时窗口独立，已抛出不能换装备", () => {
  for (const key of Object.keys(rods) as (keyof typeof rods)[]) {
    const b = cast(equip(funded(), "rod", key, key !== "bamboo"));
    const bite = b.fishing!.active!.bite;
    assert.equal(bite - now, rods[key].wait);
    assert.throws(() => equip(b, "rod", "bamboo"));
    assert.throws(() => equip(b, "water", "creek", true));
    assert.throws(() => equip(b, "bait", "rice"));
    assert.equal(
      act(b, { op: "reel" }, bite + rods[key].perfect - 1).fishing!.result,
      "perfect",
    );
    assert.equal(
      act(b, { op: "reel" }, bite + rods[key].perfect).fishing!.result,
      "caught",
    );
    assert.equal(
      act(b, { op: "reel" }, bite + rods[key].window).fishing!.result,
      "late",
    );
    assert.throws(() => act(b, { op: "expire" }, bite + rods[key].window - 1));
  }
});
test("鱼饵按竿扣费，空竿也消耗；余额不足时不扣款，可切回素饵", () => {
  const a = equip(start(), "bait", "glow");
  assert.equal(balance(a).ink, 20);
  const b = cast(a);
  assert.equal(balance(b).ink, 6);
  assert(validAuthor(b));
  assert.equal(b.days["2026-12-24"].entries.fishBait.ink, -4);
  const c = act(b, { op: "reel" });
  assert.equal(balance(c).ink, 6);
  assert.equal(c.fishing!.gear!.uses.glow, 1);
  const d = act(cast(), { op: "reel" });
  assert.equal(balance(d).ink, 10);
  const e = equip(d, "bait", "atlas");
  assert.throws(() => cast(e));
  assert.equal(balance(cast(equip(e, "bait", "plain"))).ink, 0);
  const bad = structuredClone(b);
  bad.fishing!.gear!.uses.glow = 0;
  assert(!validAuthor(bad));
});
test("每个钓场各档都有目标，专属种类不串场，寻踪饵优先补齐相同品质", () => {
  for (const water of Object.keys(waters) as Water[]) {
    const pool = catalog.filter((f) => inhabits(f, water));
    assert.equal(pool.length, water === "lake" ? 24 : 12);
    if (water !== "lake")
      assert.equal(pool.filter((f) => f.home === water).length, 6);
    const records: Record<
      string,
      { first: number; count: number; best: number }
    > = {};
    const common = pool.filter((f) => f.grade === 1);
    for (const f of common) {
      const c = drawCatch(
        1,
        now,
        false,
        () => 0.16,
        { water, bait: "atlas", rod: "bamboo" },
        records,
      );
      assert(!records[c.species]);
      assert.equal(byId.get(c.species)!.grade, 1);
      records[c.species] = { first: now, count: 1, best: c.grams };
    }
    const fallback = drawCatch(
      1,
      now,
      false,
      () => 0.16,
      { water, bait: "atlas", rod: "bamboo" },
      records,
    );
    assert(records[fallback.species]);
  }
});
test("三处钓场四类鱼饵的品质概率、含饵成本和精准收竿平均收益", () => {
  for (const bait of Object.keys(baits) as Bait[]) {
    const odds = chances(bait);
    assert.equal(
      odds.reduce((a, b) => a + b, 0),
      1000,
    );
    assert.equal(
      odds.slice(3).reduce((a, b) => a + b, 0),
      bait === "glow" ? 210 : 120,
    );
    for (const water of Object.keys(waters) as Water[]) {
      let income = 0;
      const counts = grades.map(() => 0);
      for (let i = 0; i < 1000; i++)
        for (let j = 0; j < 20; j++) {
          const rolls = [(i + 0.5) / 1000, 0.45, (j + 0.5) / 20];
          const landed = drawCatch(i + 1, now, true, () => rolls.shift()!, {
            water,
            bait,
            rod: "moon",
          });
          counts[byId.get(landed.species)!.grade]++;
          income += price(landed);
        }
      assert.deepEqual(
        counts,
        odds.map((n) => n * 20),
      );
      assert(income / 20000 < castCost + baits[bait].cost);
    }
  }
});
test("12 项钓鱼成就可全部获得，重载不重发，售出和切换钓具不影响旧称号", () => {
  let a = grantAchievements(funded());
  for (let n = 0; n < 5; n++) a = act(cast(a), { op: "reel" });
  for (const water of Object.keys(waters) as Water[]) {
    a = equip(a, "water", water, water !== "lake");
    let offset = 0;
    for (const [tier, g] of grades.entries()) {
      const pool = catalog.filter(
        (f) => inhabits(f, water) && f.grade === tier,
      );
      for (let i = 0; i < pool.length; i++)
        a = catchOne(a, [(offset + 0.5) / 1000, (i + 0.5) / pool.length, 0.5]);
      offset += g.chance;
    }
  }
  for (let i = 0; i < 55; i++) a = catchOne(a);
  for (const c of a.fishing!.bag.slice(0, 10))
    a = act(a, { op: "star", id: c.id });
  assert(validAuthor(a));
  const b = grantAchievements(a);
  const awards = badges.filter((x) => x.id.startsWith("angle"));
  assert.equal(awards.length, 12);
  assert(awards.every((x) => earned(b).has(x.id)));
  assert.equal(
    balance(b).ink - balance(a).ink,
    awards.reduce((n, x) => n + x.ink, 0),
  );
  const c = updateAuthor(b, { kind: "title", value: "angleTravel" });
  const d = act(c, {
    op: "sell",
    ids: c.fishing!.bag.filter((x) => !x.star).map((x) => x.id),
  });
  assert.equal(grantAchievements(d), d);
  assert(validAuthor(JSON.parse(JSON.stringify(d))));
  assert.equal(d.title, "angleTravel");
});
test("购买写盘失败保持原有装备和余额，过期的购买请求不会扣款", () => {
  let a = funded(),
    fail = true;
  const old = balance(a);
  const store = authorStore(
    () => a,
    (next) => {
      if (fail) throw Error();
      a = next;
    },
  );
  const buy = {
    kind: "fish",
    op: "equip",
    slot: "rod",
    value: "moon",
    buy: true,
    revision: 0,
  } as const;
  assert(store.view(buy).error);
  assert.deepEqual(balance(a), old);
  assert(!a.fishing);
  fail = false;
  assert(!store.view(buy).error);
  assert.equal(store.view().data?.fishing?.gear?.rod, "moon");
  const after = balance(a);
  assert(store.view(buy).error);
  assert.deepEqual(balance(a), after);
});
