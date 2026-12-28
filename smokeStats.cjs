const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
module.exports = async function ({
  win,
  wc,
  run,
  click,
  pause,
  until,
  screenshot,
  toolInput,
  chats,
}) {
  const id = "book-" + randomUUID(),
    start = chats.length;
  const ms = (text) => ({
    text,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    },
  });
  const days = {};
  for (const [d, n] of [
    [1, 1260],
    [2, 858],
    [3, -320],
    [6, 2040],
    [7, 134],
    [8, 452],
    [10, 1960],
    [11, 0],
    [12, -258],
    [15, 708],
    [17, 1450],
    [19, 946],
    [20, 1290],
    [21, 322],
    [22, 1478],
  ]) {
    days[`2026-12-${d}`] = {
      body: {
        added: Math.max(0, n) + 156,
        removed: Math.max(0, -n) + 156,
        ms: Math.abs(n) * 1750 + 300000,
        ai: 0,
      },
      ...([6, 10, 22].includes(d) ? { finalized: [`c${d}`] } : {}),
    };
  }
  days["2026-11-23"] = {
    body: { added: 50, removed: 175, ms: 1200000, ai: 0 },
  };
  days["2026-12-23"] = {
    body: { added: 178, removed: 384, ms: 1320000, ai: 56 },
  };
  const b = {
    id,
    title: "雾港纪事 · 冬潮",
    index: 0,
    volumes: [{ id: "v", title: "第一卷　夜航" }],
    writing: { days },
    chapters: [
      {
        id: "a",
        title: "第四章　潮声",
        volume: "v",
        ...ms("潮水慢慢退了"),
        rough: ms("旧信"),
      },
      ...[6, 10, 22].map((d) => ({
        id: `c${d}`,
        title: `第${d}章　渡口`,
        volume: "v",
        stage: "已定稿",
        ...ms("海风吹过码头。".repeat(680)),
      })),
    ],
  };
  assert(
    await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`),
  );
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  const shelf = `[...document.querySelectorAll('.openBook')].find(e=>e.innerText.includes('${b.title}'))`;
  const open = async () => {
    const loaded = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await loaded;
    await pause();
    await run(
      `window.RealDate=Date;window.testDay=23;window.epoch=RealDate.now();window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[Date.now()]))}static now(){return +new RealDate(2026,11,testDay,12)+(RealDate.now()-epoch)}};window.confirm=()=>true;${shelf}.click();true`,
    );
    await pause();
  };
  const text = (q) => run(`document.querySelector('${q}').textContent`);
  const check = async (n) => {
    assert.equal(await text(".dailyTotal"), `今日净增 ${n} 字`);
    assert.equal(
      await run(`document.querySelector('.dailyTotal').dataset.negative`),
      String(n < 0),
    );
  };
  const replace = async (value) => {
    await run(
      `{const e=[...document.querySelectorAll('.ProseMirror')].find(e=>e.checkVisibility());e.focus();document.execCommand('selectAll');document.execCommand('insertText',false,'${value}');true}`,
    );
    await pause();
  };
  const close = () => click('[title="关闭写作日历"]');
  win.setSize(1320, 840);
  win.show();
  win.focus();
  await open();
  await check(-206);
  await replace("雾");
  await check(-211);
  await click('[title="撤销"]');
  await check(-206);
  await click('[title="重做"]');
  await check(-211);
  await click(".dailyTotal");
  assert.equal(await text(".wcNet strong"), "-211");
  await click(".setTarget");
  await toolInput(win, ".bookTarget input", "-1");
  assert(await run('document.querySelector(".saveTarget").disabled'));
  await toolInput(win, ".bookTarget input", "50000");
  await click(".saveTarget");
  assert.equal(
    await run('document.querySelector(".bookTarget progress").max'),
    50000,
  );
  await screenshot(win, "docs/stats-calendar.png");
  await click('[data-day="2026-12-11"]');
  assert.equal(await text(".wcNet strong"), "0");
  await click('[data-day="2026-12-9"]');
  assert.match(await text(".wcEmpty"), /没有正文/);
  await click(".wcToday");
  await click('[title="上个月"]');
  assert.equal(await text(".wcMonthNet"), "-125");
  await click('[title="下个月"]');
  assert.equal(await text(".wcNet strong"), "-211");
  win.setSize(960, 720);
  await pause();
  assert(
    await run(
      `(()=>{const d=document.querySelector('.writingCalendar');return d.scrollWidth<=d.clientWidth && [...d.querySelectorAll('.wcDates b')].every(t=>t.scrollWidth<=t.clientWidth)})()`,
    ),
  );
  await close();
  await click(".manuscriptSwitch button:last-child");
  await check(0);
  await replace("旧");
  await check(-1);
  await click(".openCalendar");
  assert.equal(await text(".wcNet strong"), "-1");
  await click('[data-scope="both"]');
  assert.equal(await text(".wcNet strong"), "-212");
  await close();
  await click(".back");
  assert(
    await run(
      `${shelf}.querySelector('.bookProgress').innerText.includes('今日净增 -211 字')`,
    ),
  );
  const saved = (await read()).writing;
  assert.equal(saved.target, 50000);
  assert(saved.days["2026-12-23"].rough.ms > 0);
  await open();
  await check(-211);
  await run('window.testDay=24;window.dispatchEvent(new Event("focus"));true');
  await until(
    async () => (await text(".dailyTotal")) === "今日净增 0 字",
    "跨日统计未重新开始",
  );
  await replace("雾退了");
  await check(2);
  await click(".dailyTotal");
  assert.equal(await text('[data-day="2026-12-23"] b'), "-211");
  assert.equal(await text(".wcNet strong"), "+2");
  await close();
  await click(".back");
  assert.equal((await read()).writing.days["2026-12-24"].body.added, 2);
  assert.equal(chats.length, start);
  await run("window.Date=RealDate;true");
  console.log("STATS PASS");
};
