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
  const real = Date.now;
  const get = () => run("window.desk.author().data.town.contracts");
  const input = (label, v) => toolInput(win, `[aria-label="${label}"]`, v);
  const start = 1810127476,
    spike = 1811408278;
  const jump = async (sec) => {
    const t = sec * 1000;
    Date.now = () => t;
    await reload();
    await run(`Date.now=()=>${t};true`);
    await nav("town");
    await click('[data-town="6"]');
  };
  try {
    win.setSize(1360, 994);
    await jump(start);
    assert.equal(await run('document.querySelectorAll(".btcBar").length'), 48);
    assert.equal(
      await run('document.querySelector("[data-btc-price]").dataset.btcPrice'),
      "6076534",
    );
    for (const n of [5, 15, 60, 300, 900, 3600, 86400]) {
      await click(`[data-frame="${n}"]`);
      assert(
        await run(
          '!document.querySelector(".btcPlot").innerHTML.match(/NaN|Infinity/)',
        ),
      );
    }
    await click('[data-frame="15"]');
    await input("BTC 杠杆", "201");
    assert(await run('document.querySelector(".btcOpen").disabled'));
    await click('[data-btc-gear="200"]');
    await input("BTC 保证金", "100");
    await shot("mountain-exchange");
    await click(".flashToggle");
    assert((await run('document.querySelectorAll(".flashRow").length')) > 0);
    await click(".flashRow");
    assert(
      await run(
        '!!document.querySelector(".eventReview")&&!!document.querySelector(".flashPin")',
      ),
    );
    assert.equal(
      await run('document.querySelector("[data-btc-price]").dataset.btcPrice'),
      "6076534",
    );
    await click(".eventReview button");
    assert(await run('!document.querySelector(".eventReview")'));
    await run("window.confirm=()=>false;true");
    await click(".btcOpen");
    assert(!(await get()).positions.some((p) => p.company === "BTC"));
    await run("window.confirm=()=>true;true");
    await click(".btcOpen");
    assert.equal(
      (await get()).positions.find((p) => p.company === "BTC").leverage,
      200,
    );
    await click(".btcEdit");
    await input("止盈价", "61000");
    await input("止损价", "60600");
    await click(".btcSave");
    assert.equal(
      (await get()).positions.find((p) => p.company === "BTC").stop,
      6060000,
    );
    // Stay on the mounted exchange to verify the one-second update and candle close.
    Date.now = () => (start + 1) * 1000;
    await run(`Date.now=()=>${(start + 1) * 1000};true`);
    for (let i = 0; i < 10; i++) {
      await pause();
      if (
        await run(
          'document.querySelector("[data-btc-price]").dataset.btcPrice==="6077615"',
        )
      )
        break;
    }
    assert(
      await run(
        'document.querySelector("[data-btc-price]").dataset.btcPrice==="6077615"&&document.querySelector(".btcOhlc").textContent.includes("收 60776.15")',
      ),
    );
    await jump(start + 1);
    assert(
      await run(
        'document.querySelector(".btcHolding .ctFigures div:nth-child(4) b").innerText==="0"',
      ),
    );
    assert.equal(
      (await get()).positions.find((p) => p.company === "BTC").take,
      6100000,
    );
    await shot("mountain-position");
    await click('[data-town="5"]');
    assert(
      await run(
        'document.querySelector(".contractsView").innerText.includes("股票合约")',
      ),
    );
    await click('[data-town="3"]');
    await click(".assetModes button:last-child");
    assert(await run('!!document.querySelector(".wealthHero")'));
    await click('[data-town="6"]');
    await click(".btcClose");
    assert.equal((await get()).history.at(-1).reason, "manual");
    await click('.btcOrder [data-direction="short"]');
    await input("BTC 杠杆", "37");
    await click(".btcOpen");
    assert.equal(
      (await get()).positions.find((p) => p.company === "BTC").direction,
      "short",
    );
    await click(".btcClose");
    win.setSize(960, 640);
    await pause();
    assert(
      await run(
        'document.querySelector(".shelfMain").scrollWidth<=document.querySelector(".shelfMain").clientWidth',
      ),
    );
    await shot("mountain-narrow");
    win.setSize(1360, 994);
    const whale = 1810174634;
    await jump(whale + 25);
    assert(
      await run(
        'document.querySelector(".flashTape").dataset.active==="true" && document.querySelector(".flashToggle").textContent.includes("巨鲸抛售")',
      ),
    );
    await shot("mountain-shock");
    await click(".flashToggle");
    await shot("mountain-tape");
    await click(".flashRow");
    assert(
      await run(
        'document.querySelector(".eventReadout").innerText.includes("巨鲸抛售")',
      ),
    );
    await jump(whale + 400);
    await click(".flashToggle");
    await click(".flashRow");
    await shot("mountain-replay");
    await click(".eventReview button");
    await jump(whale - 1);
    await click('[data-btc-gear="200"]');
    await input("BTC 保证金", "50");
    await click(".btcOpen");
    await jump(whale + 400);
    const eventExit = (await get()).history.at(-1);
    assert.equal(eventExit.reason, "liquidated");
    assert.equal(eventExit.at, whale * 1000);
    assert(
      await run(
        'document.querySelector(".flashCoincidence").textContent.includes("巨鲸抛售")',
      ),
    );
    await click('[data-town="5"]');
    await click(".ctPay");
    assert.equal((await get()).debt, 0);
    console.log("MOUNTAIN EVENTS PASS");
    await jump(spike);
    await click('[data-btc-gear="200"]');
    await input("BTC 保证金", "100");
    await click(".btcOpen");
    await jump(spike + 86400);
    const settled = await get();
    assert.equal(settled.history.at(-1).reason, "liquidated");
    assert.equal(settled.history.at(-1).at, (spike + 1) * 1000);
    assert.equal(settled.history.at(-1).price, 5829528);
    assert(settled.debt > 0);
    assert(await run('document.querySelector(".btcOpen").disabled'));
    await shot("mountain-liquidation");
    await jump(spike + 86401);
    assert.deepEqual(await get(), settled);
    await click('[data-town="5"]');
    await click(".ctPay");
    assert.equal((await get()).debt, 0);
    await click('[data-town="6"]');
    assert(await run('!document.querySelector(".btcOpen").disabled'));
  } finally {
    Date.now = real;
    await reload();
    win.setSize(1320, 840);
  }
  console.log("MOUNTAIN PASS");
};
