const assert = require("node:assert/strict");
module.exports = async function ({
  win,
  run,
  click,
  pause,
  shot,
  nav,
  reload,
  choose,
  solo,
}) {
  const read = () => run("window.desk.author().data");
  const money = (a) =>
    Object.values(a.days)
      .flatMap((d) => Object.values(d.entries))
      .reduce((n, e) => n + e.ink, 0);
  const panel = (k) => click(`[data-room-panel="${k}"]`);
  const close = () => click('[aria-label="收起书房面板"]');
  const before = await read();
  assert.equal(before.room, undefined);
  win.setSize(1320, 870);
  await nav("room");
  assert(await run(`!!document.querySelector('.studyFrame')`));
  await click(".studyHot-tank");
  assert(await run(`!!document.querySelector('.studyBlank')`));
  await close();
  await nav("home");
  await run(
    `{const books=window.desk.load().books;for(const b of books.filter(b=>['风起长安','远星来信','雾港纪事','松间旧事','北地行舟'].includes(b.title))){b.tags=['完结'];if(!window.desk.save(b.id,JSON.stringify(b)))throw Error('fixture');}true}`,
  );
  await reload();
  await nav("room");
  await click(".studyHot-books");
  assert(
    (await run(`document.querySelectorAll('[data-room-book]').length`)) >= 5,
  );
  await shot("room-books");
  await run(
    `[...document.querySelectorAll('[data-room-book]')].find(e=>e.innerText.includes('远星来信')).click();true`,
  );
  await pause();
  assert.equal(await run(`document.querySelector('.book').value`), "远星来信");
  await run(
    `{const d=new Date();window.desk.creditWriting([{date:[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-'),words:9000,ms:1000}]);true}`,
  );
  await click(".back");
  const live = (a) =>
    a.fishing.bag.filter((c) => !["boot", "tin", "branch"].includes(c.species));
  await nav("fishing");
  const call = async (m) => {
    const response = await run(
      `window.desk.author({kind:'fish',revision:window.desk.author().data.fishing.revision,...${JSON.stringify(m)}})`,
    );
    assert(!response.error, response.error);
    return response.data;
  };
  await call({ op: "equip", slot: "bait", value: "rice" });
  for (let i = 0; i < 8 && live(await read()).length < (solo ? 4 : 1); i++) {
    const a = await call({ op: "cast" });
    await new Promise((r) =>
      setTimeout(r, Math.max(0, a.fishing.active.bite - Date.now() + 120)),
    );
    await call({ op: "reel" });
  }
  const items = live(await read()).slice(0, 4);
  assert(items.length > 0);
  for (const c of items) if (!c.star) await call({ op: "star", id: c.id });
  await reload();
  await nav("room");
  await choose("书房时段", "day");
  await click(".studyHot-tank");
  for (const c of items) await click(`[data-tank-id="${c.id}"]`);
  assert.equal(
    await run(`document.querySelectorAll('.studyFrame .swimPath').length`),
    items.length,
  );
  await shot("room-tank");
  await close();
  await shot("room-day");
  await click(".startLayout");
  await shot("room-layout");
  if (solo) {
    const { x, y } = await run(
      `(()=>{const r=document.querySelector('[data-piece="awards"]').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`,
    );
    const wc = win.webContents;
    win.focus();
    await pause();
    wc.sendInputEvent({ type: "mouseMove", x, y });
    wc.sendInputEvent({
      type: "mouseDown",
      x,
      y,
      button: "left",
      clickCount: 1,
    });
    await pause();
    wc.sendInputEvent({
      type: "mouseMove",
      x: x - 32,
      y: y + 9,
      modifiers: ["leftButtonDown"],
    });
    await pause();
    wc.sendInputEvent({
      type: "mouseUp",
      x: x - 32,
      y: y + 9,
      button: "left",
      clickCount: 1,
    });
    await pause();
  }
  const key = () =>
    run(
      `document.querySelector('[data-piece="tank"]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',shiftKey:true,bubbles:true}));true`,
    );
  await key();
  await pause();
  await click(".saveLayout");
  if (solo)
    assert((await read()).room.layout.awards.x < -20, "奖杯架拖动没有保存");
  assert.equal((await read()).room.layout.tank.y, 10);
  await reload();
  await nav("room");
  assert.equal((await read()).room.layout.tank.y, 10);
  assert(
    await run(
      `document.querySelector('.studyTank').parentElement.style.transform===document.querySelector('.studyHot-tank').parentElement.style.transform`,
    ),
  );
  await click(".studyZoom");
  assert(await run(`document.querySelector('dialog.roomViewer').open`));
  await shot("room-aquarium");
  await click('[aria-label="关闭水族箱"]');
  await click(".studyHot-awards");
  await click('.studyRows button[aria-pressed="true"]');
  assert.equal((await read()).room.trophies.length, 2);
  await click('.studyRows button[aria-pressed="false"]');
  assert.equal((await read()).room.trophies.length, 3);
  await shot("room-awards");
  await close();
  await choose("书房时段", "night");
  await choose("窗外天气", "snow");
  await click(".studyHot-lamp");
  assert.equal((await read()).room.lamp, false);
  await click(".studyLamp");
  await shot("room-night");
  const old = await read();
  await panel("shop");
  await click('[data-finish="blue"]');
  assert.deepEqual(await read(), old);
  await shot("room-decor");
  await run("window.confirm=()=>false;true");
  await click(".roomApply .primary");
  assert.deepEqual(await read(), old);
  await run("window.confirm=()=>true;true");
  await click(".roomApply .primary");
  const styled = await read();
  assert.equal(money(styled), money(old) - 75);
  assert.equal(styled.room.decor.wall, "blue");
  await close();
  await reload();
  await nav("room");
  assert.deepEqual((await read()).room, styled.room);
  await nav("fishing");
  await click('[data-fish-tab="1"]');
  assert(await run(`!!document.querySelector('.fishStar[disabled]')`));
  await nav("room");
  await click(".studyHot-tank");
  await click(`[data-tank-id="${items[0].id}"]`);
  assert((await read()).fishing.bag.find((c) => c.id === items[0].id).star);
  await close();
  await choose("书房时段", "dusk");
  await choose("窗外天气", "rain");
  win.setSize(960, 640);
  await pause();
  await shot("room-narrow");
  for (const k of ["shop", "books", "tank", "awards"]) {
    await panel(k);
    assert(
      await run(
        `document.querySelector('.shelfMain').scrollWidth<=document.querySelector('.shelfMain').clientWidth&&document.body.scrollWidth<=innerWidth`,
      ),
      k + " 书房横向溢出",
    );
  }
  await nav("author");
  await click('[data-author-tab="收支记录"]');
  assert(
    await run(
      `document.querySelector('.authorLedger').innerText.includes('书房 · 购买装饰')`,
    ),
  );
  win.setSize(1320, 840);
  await nav("settings");
  await click('[name="notifyBadges"]');
  await reload();
  await nav("settings");
  assert(await run('!document.querySelector("[name=notifyBadges]").checked'));
  await click('[name="notifyBadges"]');
  await nav("backups");
  await click(".createArchive");
  assert(await run('document.querySelector("[name=includeProgress]").checked'));
  await shot("library-progress");
  await click('[title="关闭备份窗口"]');
  await nav("home");
  console.log("ROOM PASS");
};
