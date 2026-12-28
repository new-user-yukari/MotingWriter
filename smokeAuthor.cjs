const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
module.exports = async function ({
  win,
  wc,
  run,
  click,
  pause,
  shot,
  toolInput,
  nav,
  reload,
  choose,
  solo,
  current,
}) {
  const now = new Date(),
    date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
  const data = () => run("window.desk.author().data");
  const before = await data();
  if (solo) assert.deepEqual(before.days, {}, "导入旧书不追发");
  const focus = async (q = "article .ProseMirror") => {
    await run(`document.querySelector('${q}').focus();true`);
    await pause();
  };
  await focus();
  wc.debugger.attach();
  try {
    for (const text of ["quxiao", "", "h", "hai", "hai an"])
      await wc.debugger.sendCommand("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    await wc.debugger.sendCommand("Input.insertText", { text: "海岸" });
    await pause();
    assert(await run(`document.activeElement.innerText.includes('海岸')`));
  } finally {
    wc.debugger.detach();
  }
  await wc.insertText("松 风".repeat(49));
  await pause();
  await run(
    `{const dt=new DataTransfer();dt.setData('text/plain','贴'.repeat(201));document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));true}`,
  );
  await pause();
  wc.undo();
  await pause();
  wc.redo();
  await pause();
  await click(".splitToggle");
  await focus(".roughPane .ProseMirror");
  await wc.insertText("粗稿");
  await pause();
  await click(".back");
  let a = await data();
  const start = before.days[date]?.words ?? 0;
  assert.equal(
    a.days[date]?.words,
    start + 102,
    "手打、空格、双栏、粘贴和撤销",
  );
  assert(a.days[date].ms > 0);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(current, "author.json"), "utf8")),
    a,
  );
  await nav("author");
  await click(".signToday");
  assert(await run('document.querySelector(".signToday").disabled'));
  a = await data();
  assert.equal(a.days[date].entries.sign.ink, 20);
  await run(`window.desk.author({kind:'sign'});true`);
  assert.deepEqual(await data(), a);
  await click(".authorGoal");
  await toolInput(win, ".authorGoalForm input", "100");
  await click(".authorGoalForm button");
  assert.equal((await data()).days[date].entries.goal.ink, 30);
  await click(".authorGoal");
  await toolInput(win, ".authorGoalForm input", "5000");
  await click(".authorGoalForm button");
  assert.equal((await data()).goal, 5000);
  await nav("home");
  const other = `[...document.querySelectorAll('.openBook')].find(e=>e.innerText.includes('远星来信'))`;
  await run(`${other}.click();true`);
  await pause();
  await focus();
  await wc.insertText("朝辞白帝");
  await pause();
  if (solo)
    assert(
      await run(
        `window.desk.creditWriting([{date:'${date}',words:3124,ms:3254000}])`,
      ),
    );
  await click(".back");
  assert.equal((await data()).days[date].words, start + (solo ? 3230 : 106));
  if (solo) {
    assert(await run('!!document.querySelector(".achievementToast")'));
    await shot("achievement-toast");
    await click('[aria-label="关闭成就通知"]');
  }
  await nav("author");
  await choose("佩戴称号", "1");
  await reload();
  await nav("author");
  assert.equal(
    await run(`document.querySelector('[aria-label="佩戴称号"]').value`),
    "1",
  );
  assert(await run('document.querySelector(".signToday").disabled'));
  assert(
    await run(
      `document.querySelector('[data-nav="author"]').getBoundingClientRect().bottom<=document.querySelector('.railFoot').getBoundingClientRect().top`,
    ),
  );
  if (solo) {
    const state = await data();
    assert.equal(state.days[date].entries["badge:first"].ink, 20);
    assert(await run('!!document.querySelector(".badgeNotice")'));
    await click(".badgeNotice");
    assert.equal(
      await run('document.querySelectorAll(".badgeCard").length'),
      81,
    );
    assert(await run('!document.querySelector(".badgeCount")'));
    await click('.badgeCard[data-earned="true"] .badgeFoot button');
    assert.equal((await data()).title, "first");
    await shot("achievements");
    await click(".badgeFilter button:nth-child(6)");
    assert.equal(
      await run('document.querySelectorAll(".badgeCard").length'),
      15,
    );
    await shot("achievements-economy");
    await click(".badgeFilter button:nth-child(7)");
    await choose("成就状态", "未解锁");
    assert(
      await run(
        `(()=>{const cards=[...document.querySelectorAll('.badgeCard')];return cards.length>0&&cards.every(el=>el.textContent.trim()==='？？？'&&el.querySelector('.badgeMark svg')&&el.getAttribute('aria-label')==='未解锁的隐藏成就'&&!el.matches('[title]')&&!el.querySelector('button,progress,p,small,title,[title],[aria-label]'))})()`,
      ),
    );
    await shot("achievements-hidden");
    await reload();
    await nav("author");
    assert.equal(
      await run(`document.querySelector('[aria-label="佩戴称号"]').value`),
      "badge:first",
    );
    assert(await run('!document.querySelector(".badgeNotice")'));
    const after = await data();
    assert.equal(after.days[date].entries["badge:first"].unread, false);
    assert.equal(
      Object.keys(after.days[date].entries).length,
      Object.keys(state.days[date].entries).length,
    );
  }
  await shot("author-center");
  await click('[data-author-tab="收支记录"]');
  assert(
    await run(
      `document.querySelector('.authorLedger').textContent.includes('每日签到')`,
    ),
  );
  await shot("author-ledger");
  await click('[data-author-tab="奖励规则"]');
  assert(
    await run(
      `document.querySelector('.authorRules').textContent.includes('粘贴')`,
    ),
  );
  await shot("author-rules");
  a = await data();
  await nav("settings");
  await click('[name="enableAuthor"]');
  assert(
    await run(
      `!document.querySelector('[data-nav="author"],[data-nav="fishing"],[data-nav="room"],[data-nav="town"]')`,
    ),
  );
  await nav("home");
  await run(`${other}.click();true`);
  await pause();
  await focus();
  await wc.insertText("关闭时不计");
  await pause();
  await click(".back");
  assert.deepEqual(await data(), a);
  await nav("settings");
  await click('[name="enableAuthor"]');
  await nav("author");
  win.setSize(960, 640);
  await pause();
  assert(
    await run(
      `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth`,
    ),
  );
  await shot("author-narrow");
  await click('[data-author-tab="成就图鉴"]');
  assert(
    await run(
      `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth&&document.querySelectorAll('.badgeCard').length===81`,
    ),
  );
  await shot("achievements-narrow");
  win.setSize(1320, 840);
  await nav("home");
  console.log("AUTHOR PASS");
  await require("./smokeFishing.cjs")({
    win,
    wc,
    run,
    click,
    pause,
    nav,
    reload,
    shot,
    solo,
  });
};
