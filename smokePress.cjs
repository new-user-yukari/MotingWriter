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
  choose,
}) => {
  const real = Date.now,
    at = Date.UTC(2027, 5, 3, 4),
    hour = 3600000;
  const jump = async (now) => {
    Date.now = () => now;
    await reload();
    await run(`Date.now=()=>${now};true`);
    await nav("press");
  };
  const read = () => run("window.desk.author().data.town.press");
  const tab = (t) => click(`[data-press="${t}"]`);
  const fit = async () =>
    assert(
      await run(
        `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth && document.body.scrollWidth<=innerWidth`,
      ),
      "出版社横向溢出",
    );
  try {
    win.setSize(1360, 984);
    await nav("home");
    await click(".volume .openBook");
    assert(
      await run(
        `window.desk.creditWriting([{date:'2027-6-3',words:145000,ms:0}])`,
      ),
    );
    await click(".back");
    await jump(at);
    await toolInput(win, '[aria-label="出版社名称"]', "松间出版社");
    await shot("press-found");
    await click(".pressFoundButton");
    assert.equal((await read()).name, "松间出版社");
    assert.equal(
      await run('document.querySelectorAll(".pressList button").length'),
      3,
    );
    await click(".pressList button:nth-child(2)");
    await click(".pressTerms button:nth-child(2)");
    await shot("press-inbox");
    await run("window.confirm=()=>false;true");
    await click(".pressSign");
    assert.equal((await read()).books.length, 0);
    await run("window.confirm=()=>true;true");
    await click(".pressSign");
    assert.equal((await read()).books[0].term, 1);
    await choose("首印数量", "50");
    await choose("编辑校对", "1");
    await choose("宣传预算", "10");
    await choose("纸书定价", "14");
    await click(".readerHint summary");
    assert.equal(
      await run('document.querySelectorAll(".readerDates>div").length'),
      3,
    );
    await choose("上市时间", "24");
    assert(
      await run(
        'document.querySelector(".readerDates .selected").innerText.includes("24 小时后")',
      ),
    );
    await choose("上市时间", "0");
    await shot("press-dates");
    await click(".readerHint summary");
    await shot("press-studio");
    await click(".pressPublish");
    assert.equal((await read()).books[0].edition.plan.paper, 14);
    Date.now = () => at + hour / 4;
    await run(
      `Date.now=()=>${at + hour / 4};window.dispatchEvent(new Event('focus'));true`,
    );
    await pause();
    assert.equal((await read()).books[0].edition.through, 1);
    await tab("来稿箱");
    await click(".pressMarket");
    assert(await run('!!document.querySelector(".auctionRights")'));
    await click('[data-venue="现货钱包"]');
    await toolInput(win, '[aria-label="BTC 现货数量"]', "0.0200");
    await click(".spotSubmit");
    await click('[data-venue="拍卖行"]');
    await click(".auctionTypes button:last-child");
    assert(await run('!!document.querySelector(".auctionRights")'));
    await toolInput(win, '[aria-label="竞拍上限"]', "0.0120");
    await click(".bidSubmit");
    assert(
      await run(
        `window.desk.author().data.town.wallet.log.at(-1).request.item.startsWith('rights-')`,
      ),
    );
    await shot("press-auction");
    await jump(at + 3 * hour);
    await tab("制作室");
    assert(
      await run(
        `document.querySelector('.pressStudio').innerText.includes('免预付和版税')`,
      ),
    );
    await choose("首印数量", "200");
    await choose("封面设计", "1");
    await click(".pressPublish");
    assert.equal((await read()).books.length, 2);
    await jump(at + 3 * 24 * hour);
    await tab("发行与库存");
    const before = await read();
    assert.equal(before.books[0].edition.through, 13);
    assert(
      await run(
        `(()=>{const bars=[...document.querySelectorAll('.pressChart i')];return bars.length===24&&bars.every(el=>Math.abs(el.getBoundingClientRect().height-el.parentElement.clientHeight*parseFloat(el.style.height)/100)<1)&&new Set(bars.map(el=>el.offsetHeight)).size>2})()`,
      ),
      "分期销量柱高与销售记录不符",
    );
    await shot("press-sales");
    await click(".readerFeedback summary");
    assert.equal(
      await run('document.querySelectorAll(".readerVoice").length'),
      4,
    );
    await shot("press-reviews");
    await click(".readerFeedback summary");
    await choose("加印数量", "100");
    await click(".pressReprint");
    assert.equal((await read()).books[1].edition.reprints[0].copies, 100);
    await tab("经营报表");
    await shot("press-report");
    await click("button.pressRow");
    assert(await run('!!document.querySelector(".pressSales")'));
    await tab("读者市场");
    const allCharts = () => click('[data-reader="charts"]');
    assert.equal(
      await run('document.querySelectorAll(".readerSpark").length'),
      6,
    );
    await shot("reader-market");
    await click('[data-genre="3"]');
    await click(".readerFocus button");
    assert.equal(
      await run('document.querySelector(".readerCharts select").value'),
      "3",
    );
    await choose("榜单题材", "-1");
    assert.equal(
      await run('document.querySelectorAll("button.readerMyBook").length'),
      2,
    );
    await shot("reader-charts");
    await click('[data-format="电子版"]');
    await click('[data-days="1"]');
    await click(".readerOwn");
    assert(
      await run(
        '!!document.querySelector("button.readerMyBook") && !document.querySelector("div.readerRank:not(.readerHead)")',
      ),
    );
    await click("button.readerMyBook");
    assert(await run('!!document.querySelector(".pressSales")'));
    win.setSize(960, 640);
    await pause();
    await tab("来稿箱");
    await fit();
    await shot("press-narrow");
    await click(".pressSign");
    await fit();
    await tab("发行与库存");
    await fit();
    await tab("经营报表");
    await fit();
    await tab("读者市场");
    await fit();
    await shot("reader-narrow");
    await allCharts();
    await fit();
    await click(".readerHouses summary");
    await fit();
    await shot("reader-ranking-narrow");
    await jump(at + 9 * 24 * hour);
    const finished = await read();
    assert(
      finished.books
        .filter((b) => b.edition)
        .every((b) => b.edition.through === 29),
    );
    await jump(at);
    assert.deepEqual(await read(), finished);
    await tab("读者市场");
    await allCharts();
    assert.equal(
      await run('document.querySelectorAll("button.readerMyBook").length'),
      0,
    );
    console.log("READER MARKET PASS");
    const hiredAt = at + 12 * 24 * hour;
    win.setSize(1360, 984);
    await jump(hiredAt);
    await tab("社务管理");
    const officeTab = (n) => click(`[data-office-tab="${n}"]`);
    const selectApplicant = (n) =>
      click(`.officeCandidate:nth-child(${n}) button`);
    assert.equal(
      await run('document.querySelectorAll("[data-candidate]").length'),
      6,
    );
    await selectApplicant(1);
    assert.equal(
      await run(
        'document.querySelectorAll("[data-candidate]:disabled").length',
      ),
      5,
    );
    await click('[data-office="1"]');
    await selectApplicant(3);
    await selectApplicant(5);
    await choose("团队续费", "3");
    await shot("office-recruit");
    await run("window.confirm=()=>false;true");
    await click(".officeSubmit");
    assert.equal((await read()).office, undefined);
    await run("window.confirm=()=>true;true");
    await click(".officeSubmit");
    const ledger = async () => (await read()).office.log;
    assert.equal((await ledger()).length, 1);
    assert.equal((await ledger())[0].rent, 6);
    assert.equal(
      await run('document.querySelectorAll(".officeMember").length'),
      3,
    );
    await choose("部门预览题材", "3");
    await shot("office-team");
    const staffLabel = await run(
      'document.querySelector("[data-transfer]").getAttribute("aria-label")',
    );
    await choose(staffLabel, "1");
    await click(".officeSubmit");
    assert.equal((await ledger()).at(-1).wages, 0);
    await choose(staffLabel, "0");
    await click(".officeSubmit");
    await tab("制作室");
    assert(await run('!!document.querySelector(".officeApplied")'));
    await choose("首印数量", "100");
    await shot("office-edition");
    await click(".pressPublish");
    assert.equal((await read()).books.at(-1).edition.rules, 3);
    await tab("经营报表");
    assert(
      await run(
        'document.querySelector(".officeCosts").innerText.includes("工资")',
      ),
    );
    win.setSize(960, 640);
    await pause();
    await tab("社务管理");
    await fit();
    await shot("office-narrow");
    await officeTab(1);
    await fit();
    await officeTab(0);
    await click("[data-dismiss]");
    await click(".officeSubmit");
    assert.equal((await ledger()).at(-1).staff.length, 2);
    win.setSize(1360, 984);
    await jump(hiredAt + 5 * 24 * hour);
    await tab("社务管理");
    await officeTab(2);
    await shot("office-ledger");
    const after = await ledger();
    assert.equal(after.filter((e) => e.kind === "renew").length, 3);
    assert.equal(after.at(-1).kind, "end");
    await jump(hiredAt + 24 * hour);
    assert.deepEqual(await ledger(), after);
    await jump(hiredAt + 6 * 24 * hour);
    await tab("社务管理");
    await click(".officeSubmit");
    assert.equal((await ledger()).at(-1).kind, "plan");
    await click('[data-office="2"]');
    await officeTab(1);
    for (let i = 1; i <= 6; i++) {
      if (
        await run(
          'document.querySelectorAll("[data-candidate][aria-pressed=true]").length + document.querySelectorAll("[data-candidate]:disabled").length===6',
        )
      )
        break;
      if (
        await run(
          `document.querySelector('.officeCandidate:nth-child(${i}) button').ariaPressed==='false'`,
        )
      )
        await selectApplicant(i);
    }
    await click(".officeSubmit");
    const prior = (await ledger()).at(-1);
    assert.equal(prior.staff.length, 6);
    const exchange = await run(
      `(()=>{const el=document.querySelector('[data-transfer]');return {label:el.getAttribute('aria-label'),value:el.querySelector('option[value^="swap-"]').value,id:Number(el.dataset.transfer)}})()`,
    );
    await choose(exchange.label, exchange.value);
    await click(".officeSubmit");
    const swapped = (await ledger()).at(-1),
      pair = Number(exchange.value.slice(5));
    const dept = (x, id) => x.staff.find((a) => a.id === id).dept;
    assert.equal(swapped.wages + swapped.rent, 0);
    assert.equal(dept(swapped, exchange.id), dept(prior, pair));
    assert.equal(dept(swapped, pair), dept(prior, exchange.id));
    console.log("PRESS OFFICE PASS");
    const ipTime = at + 32 * 24 * hour,
      ipTab = (i) => click(`[data-ip="${i}"]`);
    await jump(ipTime);
    await tab("发行与库存");
    await click(".ipGo");
    assert.equal(
      await run('document.querySelectorAll("[data-license]").length'),
      2,
    );
    await shot("press-copyright");
    await run("window.confirm=()=>false;true");
    await click('[data-license="audio"]');
    assert.equal((await read()).books.at(-1).rights, undefined);
    await run("window.confirm=()=>true;true");
    await click('[data-license="audio"]');
    assert((await read()).books.at(-1).rights.audio.fee > 0);
    await ipTab(1);
    await click('[data-adapt="series"]');
    await shot("press-screen");
    await click('[data-sign-film="joint"]');
    assert.equal((await read()).books.at(-1).rights.screen.format, "series");
    await ipTab(2);
    await click(".ipEnter");
    assert.equal((await read()).books.at(-1).rights.award.at, ipTime);
    await click(".pressList button:nth-child(2)");
    assert(await run('!!document.querySelector(".ipNominee")'));
    await ipTab(1);
    await click('[data-sign-film="license"]');
    await ipTab(2);
    await click(".ipNominee");
    assert(await run('!!document.querySelector(".ipPrize")'));
    await jump(ipTime + 24 * hour);
    await tab("版权中心");
    await ipTab(1);
    await shot("press-filming");
    win.setSize(960, 640);
    await pause();
    for (const i of [0, 1, 2]) {
      await ipTab(i);
      await fit();
    }
    await shot("press-award-narrow");
    win.setSize(1360, 984);
    await jump(ipTime + 8 * 24 * hour);
    await tab("版权中心");
    await ipTab(2);
    await click(".ipJury summary");
    assert.equal(
      await run('document.querySelectorAll(".ipJury .pressLine").length'),
      7,
    );
    await shot("press-award");
    await ipTab(1);
    await shot("press-premiere");
    const paid = (await read()).books;
    assert(paid.at(-1).rights.screen.result.share > 0);
    assert.equal(paid.at(-2).rights.screen.result.share, 0);
    await tab("经营报表");
    assert(
      await run(
        'document.querySelector(".ipCosts").innerText.includes("影视分成")',
      ),
    );
    await shot("press-ip-report");
    await jump(ipTime);
    assert.deepEqual((await read()).books, paid);
    await jump(ipTime + 10 * 24 * hour);
    assert.deepEqual((await read()).books, paid);
    console.log("PRESS RIGHTS PASS");
  } finally {
    Date.now = real;
    win.setSize(1320, 840);
    await reload();
  }
  console.log("PRESS PASS");
};
