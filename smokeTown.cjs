const assert = require("node:assert/strict");
module.exports = async ({
  win,
  run,
  nav,
  click,
  pause,
  shot,
  toolInput,
  reload,
}) => {
  // Compare what the renderer actually shows with the OS local date in the main process.
  const local = (ms) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return (
      [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-") +
      " " +
      [pad(d.getHours()), pad(d.getMinutes())].join(":")
    );
  };
  const text = (selector) =>
    run(`document.querySelector('${selector}').textContent`);
  const read = () => run("window.desk.author().data");
  const tab = (n) => click(`[data-town="${n}"]`);
  const money = (a) =>
    Object.values(a.days)
      .flatMap((d) => Object.values(d.entries))
      .reduce((sum, v) => sum + v.ink, 0);
  // Keep spot confirmations and the eight-week dividend fixture on the same
  // timeline, independent of the real 15-minute price rollover and future IPOs.
  const realNow = Date.now;
  const base = Date.UTC(2026, 11, 25, 8, 6, 24);
  const syncClock = () => run(`Date.now=()=>${base};true`);
  try {
    Date.now = () => base;
    await syncClock();
    win.setSize(1320, 870);
    await nav("town");
    assert(await run('!!document.querySelector(".townHero")'));
    assert.match(await text(".townPage .hubTitle small"), /本机时间/);
    await shot("town-paper");
    await tab(4);
    assert(await run('!!document.querySelector(".marketOverview")'));
    await shot("market-overview");
    await click(".marketRank,.flatFirms button");
    assert(await run('!!document.querySelector(".tradePanel")'));
    await tab(1);
    await shot("town-shop");
    const before = await read();
    const buy = ".townGoods .primary:not(:disabled)";
    await run("window.confirm=()=>false;true");
    await click(buy);
    assert.deepEqual(await read(), before);
    await run("window.confirm=()=>true;true");
    await click(buy);
    const bought = await read();
    assert.equal(bought.town.deals.length, 1);
    assert(money(bought) < money(before));
    await tab(2);
    await click('[data-company="GG"]');
    await toolInput(win, '[aria-label="交易股数"]', "3");
    await shot("town-market");
    await click(".tradePanel .hubSwitch button:nth-child(3)");
    assert.equal(
      await run(
        `document.querySelector('.townChart svg path[stroke="#287a63"]').getAttribute('d').split('L').length`,
      ),
      2881,
    );
    await click(".tradePanel .hubSwitch button:first-child");
    await run("window.confirm=()=>false;true");
    await click(".tradeSubmit");
    assert.deepEqual(await read(), bought);
    await run("window.confirm=()=>true;true");
    await click(".tradeSubmit");
    const held = await read();
    assert.equal(held.town.orders.length, 1);
    const order = held.town.orders[0];
    assert.equal(money(bought) - money(held), order.gross + order.fee);
    assert.equal(order.units, 3);
    await click('[data-side="sell"]');
    await toolInput(win, '[aria-label="交易股数"]', "4");
    assert(await run('document.querySelector(".tradeSubmit").disabled'));
    await toolInput(win, '[aria-label="交易股数"]', "1");
    await click(".tradeSubmit");
    await tab(3);
    const sold = await read();
    assert.equal(sold.town.orders[1].side, "sell");
    assert.equal(sold.town.orders[1].units, 1);
    assert.equal(
      await text(".townHold:last-child .townLine + .townLine span:first-child"),
      local(sold.town.orders[1].at),
    );
    assert(!/UTC/.test(await text(".townPage")));
    assert(
      Object.values(sold.days).some((d) => d.entries["badge:economySale"]),
    );
    await shot("town-portfolio");
    await click(".townHold button.townLine");
    const panel = (i) => click(`[data-analysis="${i}"]`);
    await panel(1);
    await click(".tradePanel .hubSwitch button:nth-child(2)");
    assert(
      (await run('document.querySelectorAll(".marketCandle").length')) > 40,
    );
    for (const n of [1, 2, 4, 5, 6])
      await click(`.plotOptions label:nth-of-type(${n}) input`);
    assert(
      await run(
        `document.querySelectorAll('.marketAnalysis polyline').length===2&&!!document.querySelector('.basisMark')&&!!document.querySelector('.tradeMark')`,
      ),
    );
    assert.match(await text(".townChart .townBetween span"), /^起始 /);
    assert(
      (await text(".townChart")).includes(local(order.at).slice(5) + " 买入"),
    );
    await shot("market-candles");
    await panel(2);
    assert(
      await run(
        'document.querySelector(".firmProfile").textContent.includes("作者断更率")',
      ),
    );
    await shot("market-company");
    await panel(3);
    assert(await run('!!document.querySelector(".firmNews")'));
    await shot("market-events");
    await panel(0);
    await tab(3);
    await reload();
    await syncClock();
    await nav("town");
    await tab(3);
    assert.deepEqual((await read()).town, sold.town);
    assert(
      await run(
        'document.querySelector(".townHold button.townLine").textContent.includes("咕咕传媒")',
      ),
    );
    const later = base + 8 * 7 * 86400000;
    let settled;
    try {
      Date.now = () => later;
      settled = await run(
        'window.desk.author({kind:"settle"}).data.town.dividends',
      );
      assert.equal(settled.lines.length, 8);
      assert(settled.lines.every((row) => row.units === 2));
      assert.deepEqual(
        await run('window.desk.author({kind:"settle"}).data.town.dividends'),
        settled,
      );
      // Capture the simulated week on both sides before testing a clock rollback.
      await reload();
      await run(`Date.now = () => ${later}; true`);
      await nav("town");
      await tab(3);
      assert((await text(".townPage .hubTitle small")).includes(local(later)));
      assert.equal(
        await run('document.querySelectorAll(".payoutLine").length'),
        7,
      );
      const monday = (week) => local(week * 604800000 + 345600000);
      assert.equal(
        await text(".payoutLine + .payoutLine span:first-child"),
        monday(settled.through),
      );
      assert(
        (await text(".dividendPanel p")).includes(monday(settled.through + 1)),
      );
      await shot("market-dividends");
      const snapshot = await read();
      await click(".assetModes button:last-child");
      assert(
        await run('!!document.querySelector(".wealthCurve svg[role=img]")'),
      );
      assert((await text(".wealthStats")).includes("0 / 1"));
      for (const label of ["今日", "本周", "本月", "累计"]) {
        await click(`[data-period="${label}"]`);
        assert((await text(".wealthHero")).includes(label + "投资盈亏"));
      }
      await shot("wealth-report");
      const original = await text(".wealthCurve span");
      await run(
        'document.querySelector(".wealthCurve svg[role=img]").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}));true',
      );
      await pause();
      assert.notEqual(await text(".wealthCurve span"), original);
      win.setSize(960, 640);
      await pause();
      assert(
        await run(
          'document.querySelector(".shelfMain").scrollWidth<=document.querySelector(".shelfMain").clientWidth',
        ),
      );
      await shot("wealth-narrow");
      assert.deepEqual(await read(), snapshot);
      await click(".assetModes button:first-child");
      assert(await run('!!document.querySelector(".dividendPanel")'));
      console.log("WEALTH PASS");
    } finally {
      Date.now = () => base;
      await reload();
      await syncClock();
    }
    await nav("town");
    await tab(3);
    assert.deepEqual((await read()).town.dividends, settled);
    assert(
      (await text(".dividendPanel p")).includes(
        local((settled.through + 1) * 604800000 + 345600000),
      ),
    );
    win.setSize(960, 640);
    await pause();
    for (const n of [0, 1, 2, 3, 4, 5]) {
      await tab(n);
      assert(
        await run(
          `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth&&document.body.scrollWidth<=innerWidth`,
        ),
        "小镇窄窗口溢出 " + n,
      );
      if (n === 2) {
        await shot("town-narrow");
        for (const i of [1, 2, 3]) {
          await panel(i);
          assert(
            await run(
              `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth`,
            ),
          );
        }
      }
    }
    win.setSize(1320, 840);
    await nav("home");
  } finally {
    Date.now = realNow;
    await reload();
  }
  await require("./smokeContracts.cjs")({
    win,
    run,
    nav,
    click,
    pause,
    shot,
    toolInput,
    reload,
  });
  await require("./smokeListings.cjs")({
    win,
    run,
    nav,
    click,
    pause,
    shot,
    toolInput,
    reload,
  });
  await require("./smokeMountain.cjs")({
    win,
    run,
    nav,
    click,
    pause,
    shot,
    toolInput,
    reload,
  });
  await require("./smokeWallet.cjs")({
    win,
    run,
    nav,
    click,
    pause,
    shot,
    toolInput,
    reload,
  });
  console.log("TOWN PASS");
};
