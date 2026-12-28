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
  const real = Date.now,
    tab = (n) => click(`[data-town="${n}"]`),
    read = () => run("window.desk.author().data");
  const exit = Date.UTC(2027, 4, 7);
  async function go(t) {
    Date.now = () => t;
    await reload();
    await run(`Date.now=()=>${t};true`);
    await nav("town");
  }
  try {
    win.setSize(1320, 975);
    await nav("home");
    await click(".volume .openBook");
    assert(
      await run(
        `window.desk.creditWriting([{date:'2027-5-3',words:50000,ms:0}])`,
      ),
    );
    await click(".back");
    await go(exit - 3 * 86400000 - 900000);
    await tab(2);
    await click('[data-company="QZ.1"]');
    assert(
      await run(
        'document.querySelector(".listingNotice").textContent.includes("ST")',
      ),
    );
    await toolInput(win, '[aria-label="交易股数"]', "3");
    await click(".tradeSubmit");
    assert.equal((await read()).town.orders.at(-1).company, "QZ.1");
    await tab(5);
    await click(".openContract");
    assert.equal((await read()).town.contracts.positions[0].company, "QZ.1");
    await go(exit - 12 * 3600000);
    await tab(2);
    await click('[data-company="QZ.1"]');
    assert(
      await run(
        'document.querySelector(".tradeSubmit").disabled&&document.querySelector(".listingNotice").textContent.includes("强制退市")',
      ),
    );
    await click('[data-side="sell"]');
    assert(await run('!document.querySelector(".tradeSubmit").disabled'));
    await shot("listing-notice");
    await tab(4);
    await click(".listingBoard summary");
    assert.equal(
      await run('document.querySelectorAll(".listingRows button").length'),
      8,
    );
    await shot("listing-board");
    await click(".listingBoard .assetModes button:nth-child(2)");
    assert.equal(
      await run('document.querySelectorAll(".poolRows span").length'),
      40,
    );
    await shot("listing-pool");
    win.setSize(960, 640);
    await pause();
    assert(
      await run(
        'document.querySelector(".shelfMain").scrollWidth<=document.querySelector(".shelfMain").clientWidth',
      ),
    );
    win.setSize(1320, 975);
    await go(exit);
    const cleared = await read();
    assert.equal(cleared.town.orders.at(-1).exit, "distress");
    assert.equal(cleared.town.orders.at(-1).units, 3);
    assert.equal(cleared.town.contracts.history.at(-1).reason, "delisted");
    await tab(4);
    await click(".listingBoard summary");
    await click(".listingBoard .assetModes button:last-child");
    assert(
      await run(
        'document.querySelector(".pastListing").parentNode.innerText.includes("鸣溪渔具")',
      ),
    );
    await shot("listing-history");
    await tab(2);
    await click('[data-company="QZ.2"]');
    assert(
      await run(
        'document.querySelector(".listingNotice").textContent.includes("新股") && !document.querySelector(".townChart").innerHTML.match(/NaN|Infinity/)',
      ),
    );
    await click('[data-analysis="1"]');
    assert.equal(
      await run('document.querySelectorAll(".marketCandle").length'),
      1,
    );
    await click(".tradeSubmit");
    assert.equal((await read()).town.orders.at(-1).company, "QZ.2");
    await go(exit + 96 * 900000);
    await tab(3);
    assert.equal(
      (await read()).town.orders.filter((o) => o.exit && o.company === "QZ.1")
        .length,
      1,
    );
    assert(
      await run(
        'document.querySelector(".townHold").innerText.includes("山岚钓具")',
      ),
    );
    await shot("listing-cleared");
  } finally {
    Date.now = real;
    await reload();
    win.setSize(1320, 840);
  }
  console.log("LISTINGS PASS");
};
