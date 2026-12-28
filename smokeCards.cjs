const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
module.exports = async ({
  win,
  wc,
  run,
  click,
  pause,
  until,
  screenshot,
  toolInput,
  current,
  payloads,
}) => {
  const before = payloads.length;
  const data = () => run("window.desk.author().data");
  const saved = () =>
    JSON.parse(fs.readFileSync(path.join(current, "author.json"), "utf8"));
  const open = async () => {
    await click('[data-nav="town"]');
    await click('[data-town="7"]');
  };
  const fit = async () =>
    assert.deepEqual(
      await run(
        `[...document.querySelectorAll('body,.shelfMain,.cardHall,.bjControls,.bjFelt,.bjDialog[open]')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)`,
      ),
      [],
    );
  await run('window.desk.author({kind:"sign"});true');
  const reload = async () => {
    const loaded = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await loaded;
    await pause();
    await open();
  };
  await reload();
  const ink = await run(
    'Number(document.querySelector(".townWallet").innerText.replace(/[^0-9]/g,""))',
  );
  assert(ink >= 20);
  await toolInput(win, '[aria-label="本次带入额度"]', "20");
  await toolInput(win, '[aria-label="本局下注"]', "5");
  await fit();
  await screenshot(win, "docs/card-hall.png");
  const original = Math.random;
  // Choose only the shuffle draws in the disposable main process, never the installed app.
  const first = [7, 5, 20, 9, 2, 1, 8, 46, 10, 0, 4, 22];
  let i = 0;
  try {
    Math.random = () => {
      const n = i++;
      return n < first.length ? (first[n] + 0.25) / (312 - n) : original();
    };
    await click(".bjDeal");
  } finally {
    Math.random = original;
  }
  assert.deepEqual(saved().town.cards.active.draws, first.slice(0, 4));
  assert.equal((await data()).town.cards.active.draws[3], -1);
  assert((await data()).town.cards.shoe.every((n) => n === -1));
  assert.equal(
    await run(`document.querySelectorAll('.bjDealer .bjBack').length`),
    1,
  );
  await click('[data-move="split"]');
  const live = saved().town.cards;
  assert.equal(live.active.moves[0], "split");
  await reload();
  assert.deepEqual(saved().town.cards, live);
  await click('[data-move="double"]');
  assert.equal(await run('document.querySelectorAll(".bjHand").length'), 2);
  await fit();
  await screenshot(win, "docs/card-split.png");
  await click('[data-move="stand"]');
  const after = saved().town.cards;
  assert.equal(after.stats.rounds, 1);
  assert.equal(after.stats.profit2, 30);
  assert(!after.active);
  assert.equal(after.session.remaining2, 70);
  assert.equal(
    await run(`document.querySelectorAll('.bjDealer .bjBack').length`),
    0,
  );
  await click(".bjDeal");
  assert(await run("!!document.querySelector('[data-move=\"insurance\"]')"));
  await click('[data-move="insurance"]');
  assert.equal(saved().town.cards.stats.ties, 1);
  await click(".bjHistory");
  await fit();
  await screenshot(win, "docs/card-history.png");
  await click(".bjRecord:last-child");
  assert.equal(
    await run('document.querySelectorAll(".bjReplay .bjHand").length'),
    1,
  );
  await click(".bjReplay .bjFlex:last-child button:last-child");
  assert.equal(
    await run('document.querySelectorAll(".bjReplay .bjHand").length'),
    2,
  );
  await screenshot(win, "docs/card-replay.png");
  await click('[aria-label="关闭牌馆弹窗"]');
  await click(".bjLeave");
  assert(!saved().town.cards.session);
  const remaining = saved().town.cards.shoe.length;
  win.setSize(900, 660);
  await pause();
  await fit();
  await run(
    `{const s=document.querySelector('[aria-label="选择牌桌"]');s.value='3';s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
  );
  await pause();
  assert(await run('document.querySelector(".bjDeal").disabled'));
  assert.equal(saved().town.cards.shoe.length, remaining);
  // The card round and BTC spot purchase must both appear in the same account's
  // gallery, without awarding the stock sale badge or revealing hidden goals.
  const order = await run(
    `window.desk.author({kind:'town',op:'wallet',revision:${saved().town.cards.revision},request:{type:'buy',units:1,sec:Math.floor(Date.now()/1000)}})`,
  );
  assert(!order.error, order.error);
  assert(order.unlocked?.includes("economyBtcBuy"));
  assert(!order.unlocked.includes("economySale"));
  await reload();
  await click('[data-nav="author"]');
  await click('[data-author-tab="成就图鉴"]');
  assert.equal(await run('document.querySelectorAll(".badgeCard").length'), 81);
  await click(".badgeFilter button:nth-child(6)");
  assert.equal(await run('document.querySelectorAll(".badgeCard").length'), 15);
  assert(
    await run(
      `["山下第一笔","夜航初客"].every(name=>Array.from(document.querySelectorAll('.badgeCard[data-earned="true"] strong')).some(t=>t.textContent===name))`,
    ),
  );
  assert(
    await run(
      `["山风有信","收帆靠岸","一窗三景","初入市场"].every(name=>Array.from(document.querySelectorAll('.badgeCard[data-earned="false"] strong')).some(t=>t.textContent===name))`,
    ),
  );
  await fit();
  win.setSize(1350, 960);
  await pause();
  await screenshot(win, "docs/economy-btc.png");
  await click(".badgeFilter button:nth-child(7)");
  assert.equal(await run('document.querySelectorAll(".badgeCard").length'), 21);
  assert(
    await run(
      `Array.from(document.querySelectorAll('.badgeCard[data-secret="true"]')).every(card=>card.textContent.trim()==='？？？'&&!card.querySelector('p,progress,small,title,[title]'))`,
    ),
  );
  assert.equal(payloads.length, before);
  console.log("CARD HALL PASS");
};
