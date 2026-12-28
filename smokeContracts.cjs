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
  const start = 2004359 * 900000;
  const input = (q, v) => toolInput(win, q, v);
  const book = () => run("window.desk.author().data.town.contracts");
  const tab = (k) => click(`[data-town="${k}"]`);
  async function jump(t) {
    Date.now = () => t;
    await reload();
    await run(`Date.now=()=>${t};true`);
    await nav("town");
    await tab(5);
  }
  try {
    win.setSize(1320, 960);
    await jump(start);
    await click('[data-direction="short"]');
    await click('[data-gear="5"]');
    await input('[aria-label="合约保证金"]', "40");
    await run("window.confirm=()=>false;true");
    await click(".openContract");
    assert.equal(await book(), undefined);
    await run("window.confirm=()=>true;true");
    await click(".openContract");
    assert.equal((await book()).positions[0].direction, "short");
    await click(".editLimits");
    await input('.ctEdit [aria-label="止盈价"]', "1.00");
    await click(".saveLimits");
    assert.equal((await book()).positions[0].take, 100);
    await click(".closeContract");
    assert.equal((await book()).history[0].reason, "manual");
    await tab(2);
    await click('[data-company="GG"]');
    await click('[data-side="sell"]');
    await input('[aria-label="交易股数"]', "2");
    await click(".tradeSubmit");
    await click('[data-company="XH"]');
    await click('[data-analysis="2"]');
    assert(
      await run(
        'document.querySelector(".firmPayout").textContent.includes("上周未盈利") && !!document.querySelector(".firmShifts")',
      ),
    );
    await click(".firmShifts summary");
    await shot("market-business");
    await tab(5);
    await click('[data-gear="100"]');
    // Other desktop scenarios share this temporary wallet, including randomized fishing rewards.
    const cash = await run(
      "Object.values(window.desk.author().data.days).flatMap(d => Object.values(d.entries)).reduce((n,e) => n + e.ink, 0)",
    );
    const margin = Math.floor(cash * 0.7);
    await input('[aria-label="合约保证金"]', String(margin));
    await input('[aria-label="止损价"]', "60");
    assert(await run('document.querySelector(".openContract").disabled'));
    await input('[aria-label="止损价"]', "61.60");
    await input('[aria-label="止盈价"]', "63");
    await click(".openContract");
    const opened = await book();
    assert.equal(opened.positions[0].entry, 6192);
    await shot("contracts-position");
    win.setSize(960, 640);
    await pause();
    assert(
      await run(
        'document.querySelector(".shelfMain").scrollWidth<=document.querySelector(".shelfMain").clientWidth',
      ),
    );
    win.setSize(1320, 960);
    // The first quote is 60.74. By tick 94 the price has recovered above 61.92.
    await jump(start + 94 * 900000);
    const after = await book();
    assert.equal(after.positions.length, 0);
    assert.equal(after.history.at(-1).reason, "liquidated");
    assert.equal(after.history.at(-1).at, start + 900000);
    assert.equal(
      after.debt,
      Math.ceil((118 * margin * 100) / 6192) + Math.ceil(margin / 10) - margin,
    );
    assert(
      await run(
        '!document.querySelector(".openContract") && document.querySelector(".ctRecord").textContent.includes("强平")',
      ),
    );
    await shot("contracts-debt");
    await input('[aria-label="还款金额"]', "10");
    await click(".ctPay");
    assert.equal((await book()).debt, after.debt - 10);
    await click(".ctBankrupt");
    const cleared = await book();
    assert.equal(cleared.debt, 0);
    assert.equal(cleared.history.at(-1).kind, "bankrupt");
    await jump(start + 95 * 900000);
    assert.deepEqual(await book(), cleared);
    await shot("contracts-bankruptcy");
    await tab(3);
    await click(".assetModes button:last-child");
    assert(
      await run(
        'document.querySelector(".wealthRecords").innerText.includes("1 次") && document.querySelector(".wealthFlows").innerText.includes("破产减免")',
      ),
    );
    assert(
      await run(
        'document.querySelector(".wealthHero .wealthNumbers b").textContent==="0" && document.querySelector(".wealthHero .wealthNumbers div:last-child b").textContent==="0"',
      ),
    );
    await shot("wealth-bankruptcy");
    await tab(5);
    assert(
      await run(
        '!document.querySelector(".openContract") && document.querySelector(".contractsView").innerText.includes("暂停开仓至")',
      ),
    );
  } finally {
    Date.now = real;
    await reload();
    win.setSize(1320, 840);
  }
  console.log("CONTRACTS PASS");
};
