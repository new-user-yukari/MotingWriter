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
  const read = () => run("window.desk.author().data");
  const log = async () => (await read()).town.wallet?.log ?? [];
  const jump = async (at) => {
    Date.now = () => at;
    await reload();
    await run(`Date.now=()=>${at};true`);
    await nav("town");
    await click('[data-town="6"]');
  };
  const venue = (name) => click(`[data-venue="${name}"]`);
  const input = (label, value) =>
    toolInput(win, `[aria-label="${label}"]`, value);
  const fit = async () =>
    assert(
      await run(
        'document.querySelector(".shelfMain").scrollWidth<=document.querySelector(".shelfMain").clientWidth && document.body.scrollWidth<=innerWidth',
      ),
    );
  const start = Date.UTC(2027, 5, 1, 4),
    end = Date.UTC(2027, 5, 1, 6);
  try {
    win.setSize(1360, 984);
    await nav("home");
    await click(".volume .openBook");
    assert(
      await run(
        `window.desk.creditWriting([{date:'2027-6-1',words:68000,ms:0}])`,
      ),
    );
    await click(".back");
    await jump(start);
    await venue("现货钱包");
    await input("BTC 现货数量", "0.00001");
    assert(await run('document.querySelector(".spotSubmit").disabled'));
    await input("BTC 现货数量", "0.0200");
    await run("window.confirm=()=>false;true");
    await click(".spotSubmit");
    assert.equal((await log()).length, 0);
    await run("window.confirm=()=>true;true");
    await click(".spotSubmit");
    assert.equal((await log()).at(-1).units, 200);
    await click('[data-spot="sell"]');
    await input("BTC 现货数量", "0.0010");
    await click(".spotSubmit");
    assert.equal((await log()).at(-1).units, -10);
    assert(await run('document.querySelector(".summitNav").clientHeight<55'));
    await shot("btc-wallet");
    await venue("夜市");
    assert.equal(
      await run('document.querySelectorAll(".printCard").length'),
      3,
    );
    await click('[data-print-buy="view-0-1"]');
    await click('[data-print-buy="view-3-0"]');
    await click('[data-show-print="view-3-0"]');
    assert(
      await run(
        'document.querySelector(\'[data-show-print="view-3-0"]\').ariaPressed==="true"',
      ),
    );
    assert(
      await run(
        'Array.from(document.querySelectorAll(".windowPrint")).every(p=>p.clientHeight>70 && Math.abs(p.clientWidth/p.clientHeight-16/9)<0.04)',
      ),
    );
    await shot("night-market");
    await reload();
    await nav("room");
    assert(
      await run(
        "!!document.querySelector('.studyScene [data-print=\"view-3-0\"]')",
      ),
    );
    await shot("night-room");
    await jump(start);
    await venue("拍卖行");
    await input("竞拍上限", "0.0120");
    await click(".bidSubmit");
    assert.equal((await log()).at(-1).request.type, "bid");
    await input("委托保留价", "0.0005");
    await click(".listSubmit");
    assert.equal((await log()).at(-1).request.type, "list");
    assert(
      await run(
        'document.querySelector(".auctionLot .windowPrint").clientHeight>180',
      ),
    );
    await shot("auction-hall");
    await venue("现货钱包");
    await click('[data-spot="sell"]');
    await input("BTC 现货数量", "0.0031");
    assert(await run('document.querySelector(".spotSubmit").disabled'));
    win.setSize(960, 640);
    await pause();
    for (const name of ["现货钱包", "夜市", "拍卖行"]) {
      await venue(name);
      await fit();
      if (name === "夜市") await shot("night-narrow");
    }
    win.setSize(1360, 984);
    await jump(end + 1000);
    const after = await log();
    assert.equal(after.filter((e) => e.request.type === "hammer").length, 2);
    assert.equal(after.at(-2).winner, "我");
    assert(after.at(-1).units > 0);
    await venue("现货钱包");
    await shot("btc-wallet-log");
    await venue("夜市");
    assert(
      await run(
        "!!document.querySelector('[data-show-print=\"view-3-3\"]')&&!document.querySelector('[data-show-print=\"view-0-1\"]')",
      ),
    );
    await click('[data-town="3"]');
    await click(".assetModes button:last-child");
    assert(
      await run(
        'document.querySelector(".wealthView").innerText.includes("藏品收支")',
      ),
    );
    await jump(start);
    assert.deepEqual(await log(), after);
    await jump(end + 24000);
    assert.deepEqual(await log(), after);
  } finally {
    Date.now = real;
    await reload();
    win.setSize(1320, 840);
  }
  console.log("WALLET & AUCTION PASS");
};
