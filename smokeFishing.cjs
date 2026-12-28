const assert = require("node:assert/strict");
module.exports = async function ({
  win,
  wc,
  run,
  click,
  pause,
  nav,
  reload,
  shot,
  solo,
}) {
  const read = () => run("window.desk.author().data");
  const money = (a) =>
    Object.values(a.days)
      .flatMap((d) => Object.values(d.entries))
      .reduce((sum, e) => sum + e.ink, 0);
  const phase = () => run('document.querySelector(".lakeCard")?.dataset.phase');
  const space = async () => {
    await run(
      `document.querySelector('.castBtn').focus();document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true,cancelable:true}));true`,
    );
    await pause();
  };
  const tab = (n) => click(`[data-fish-tab="${n}"]`);
  const start = await read();
  assert(money(start) >= 20);
  assert.equal(start.fishing, undefined);
  win.setSize(1320, 870);
  await nav("fishing");
  await pause();
  assert.equal(await phase(), "idle");
  await shot("fishing-lake");
  const reel = async () => {
    const end = Date.now() + 6300;
    while ((await phase()) === "wait" && Date.now() < end)
      await new Promise((r) => setTimeout(r, 55));
    assert.equal(await phase(), "bite");
    await shot("fishing-bite");
    await space();
    assert.equal(await phase(), "landed");
    assert(await run(`!!document.querySelector('.caughtBanner')`));
  };
  await run(
    `document.querySelector('.castBtn').click();document.querySelector('.castBtn').click();true`,
  );
  await pause();
  assert.equal(await phase(), "wait");
  assert.equal(money(await read()), money(start) - 10);
  await shot("fishing-cast");
  await reel();
  await click(".fishStar");
  await shot("fishing-catch");
  assert(await run(`document.querySelector('.fishSell').disabled`));
  const first = await read();
  assert(first.fishing.bag[0].star);
  assert.equal(first.fishing.casts, 1);
  await space();
  assert.equal(await phase(), "wait");
  if (solo) {
    await reload();
    await nav("fishing");
  }
  await reel();
  assert.equal((await read()).fishing.bag.length, 2);
  await tab(1);
  await shot("fishing-bag");
  const before = await read();
  const awards = (a) =>
    Object.values(a.days)
      .flatMap((d) => Object.entries(d.entries))
      .filter(([k]) => k.startsWith("badge:angle"))
      .reduce((n, [, e]) => n + e.ink, 0);
  assert(awards(before) >= 10);
  assert.equal(money(before), money(start) - 20 + awards(before));
  await run("window.confirm=()=>false;true");
  await click(".sellBatch");
  assert.deepEqual(await read(), before);
  await run("window.confirm=()=>true;true");
  await click(".sellBatch");
  const sold = await read();
  assert.deepEqual(sold.fishing.bag, first.fishing.bag);
  assert.deepEqual(sold.fishing.records, before.fishing.records);
  assert(money(sold) >= money(before));
  assert(await run('document.querySelector(".sellBatch").disabled'));
  await click(".fishStar");
  await click(".fishSell");
  assert.equal((await read()).fishing.bag.length, 0);
  await tab(2);
  assert.equal(await run(`document.querySelectorAll('.fishTile').length`), 36);
  assert.equal(
    await run(`document.querySelectorAll('.fishRecord').length`),
    Object.keys(sold.fishing.records).length,
  );
  await shot("fishing-guide");
  await nav("author");
  await click('[data-author-tab="收支记录"]');
  assert(
    await run(
      `document.querySelector('.authorLedger').innerText.includes('钓鱼 · 抛竿')&&document.querySelector('.authorLedger').innerText.includes('-20')&&document.querySelector('.authorLedger').innerText.includes('钓鱼 · 出售渔获')`,
    ),
  );
  const complete = await read();
  await reload();
  await nav("fishing");
  assert.deepEqual((await read()).fishing, complete.fishing);
  win.setSize(960, 640);
  await pause();
  await shot("fishing-narrow");
  for (const n of [0, 1, 2, 3]) {
    await tab(n);
    assert(
      await run(
        `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth`,
      ),
    );
  }
  win.setSize(1320, 840);
  await nav("home");
  if (solo) {
    await run(
      `[...document.querySelectorAll('.openBook')].find(e=>e.innerText.includes('远星来信')).click();true`,
    );
    await pause();
    const d = new Date(),
      key = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
    assert(
      await run(
        `window.desk.creditWriting([{date:'${key}',words:18000,ms:0}])`,
      ),
    );
    await click(".back");
    await nav("fishing");
    const beforeGear = await read();
    const slot = (k) => click(`[data-slot="${k}"]`),
      item = (k) => click(`[data-item="${k}"]`);
    await tab(3);
    await shot("fishing-waters");
    await run("window.confirm=()=>false;true");
    await item("creek");
    assert.deepEqual(await read(), beforeGear);
    await run("window.confirm=()=>true;true");
    await item("creek");
    await slot("rod");
    await item("willow");
    await shot("fishing-rods");
    await slot("bait");
    await item("glow");
    await shot("fishing-baits");
    await click(".toWater");
    assert.equal(money(await read()), money(beforeGear) - 160);
    assert(
      await run(
        `document.querySelector('.castBtn').textContent.includes('14')`,
      ),
    );
    await shot("fishing-creek");
    await space();
    assert.equal(money(await read()), money(beforeGear) - 174);
    assert(await run('document.querySelector(".gearShortcut").disabled'));
    await reload();
    await nav("fishing");
    await reel();
    assert.equal((await read()).fishing.bag[0].water, "creek");
    await click(".lakeLocation:not(.gearShortcut)");
    await item("bay");
    await slot("bait");
    await item("atlas");
    await click(".toWater");
    assert(await run('!document.querySelector(".fishJump,.caughtBanner")'));
    await shot("fishing-bay");
    await space();
    await reel();
    const latest = await read();
    assert.equal(latest.fishing.bag[0].water, "bay");
    assert(latest.days[key].entries["badge:angleTravel"]);
    assert.equal(latest.days[key].entries.fishBait.ink, -7);
    assert.equal(latest.days[key].entries.fishWater.ink, -240);
    assert.equal(latest.days[key].entries.fishRod.ink, -80);
    await tab(2);
    await run(
      `{const s=document.querySelector('[aria-label="钓场筛选"]');s.value='creek';s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
    assert.equal(
      await run('document.querySelectorAll(".fishTile").length'),
      12,
    );
    await nav("author");
    await click('[data-author-tab="成就图鉴"]');
    await click(".badgeFilter button:nth-child(5)");
    await shot("fishing-badges");
    assert.equal(
      await run('document.querySelectorAll(".badgeCard").length'),
      9,
    );
    await nav("home");
  }
  console.log("FISHING PASS");
};
