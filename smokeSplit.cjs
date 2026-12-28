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
  const id = "book-" + randomUUID();
  const manuscript = (...lines) => ({
    text: lines.join("\n"),
    body: {
      type: "doc",
      content: lines.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text }],
      })),
    },
  });
  const lines = [
    "雾是从河面上漫起来的。",
    "林初沿着石阶走到底的时候，船夫正蹲在跳板上，拿一把缺了齿的木梳清理缆绳。",
    "“今天不开船。”他头也没抬。",
    "她摸出那枚铜扣，搁在他手边。",
    "梳子停了。远处的钟楼传来第二声钟响，岸灯便一盏一盏往后退去。",
  ];
  const rough = [
    "林初到渡口，雾很大。",
    "船夫拒绝开船，林初出示父亲留下的铜扣。",
    "他认出了铜扣，但不解释。",
    "第二声钟响，船提前离岸。",
  ];
  const chapter = (cid, title, ...text) => ({
    id: cid,
    volume: "v",
    title,
    ...manuscript(...text),
  });
  const b = {
    id,
    title: "雾港 · 夜航手记",
    index: 1,
    volumes: [{ id: "v", title: "第一卷 归航" }],
    chapters: [
      chapter(
        "a",
        "第1章　旧信",
        "第三声钟响之前，不要上船。",
        "父亲的信封里还压着一枚铜扣。",
      ),
      {
        ...chapter("b", "第2章　渡口", ...lines, ...lines, ...lines),
        rough: manuscript(...rough, ...rough, ...rough),
      },
      chapter("c", "第3章　塔灯", "灯塔忽然熄灭。"),
    ],
    tools: {
      "outline-b":
        "一、抵达渡口，船夫拒绝载客。\n\n二、铜扣让船夫改变主意，保留他的异常反应。\n\n三、第二声钟响，船已经离岸。",
    },
  };
  const version = (token, text) => ({
    token,
    text,
    originals: "older",
    task: {
      style: "细纲生成",
      goal: 1200,
      tolerance: 10,
      requirement: "",
      refs: [],
      picked: [],
      previous: 0,
    },
    plan: {
      data: {
        任务: "细纲生成",
        章名: b.chapters[1].title,
        本章正文: lines.join("\n"),
        本章批注: [],
        参考资料: { 本章细纲: b.tools["outline-b"] },
        目标全章字数: 1200,
        允许偏差百分比: 10,
      },
      presetName: "内置默认",
      system: "",
      label: "写入正文",
      append: false,
      toRough: false,
    },
  });
  const draft = {
    active: "second",
    versions: [
      version("first", "船夫没有看她。"),
      version("second", "船夫的目光只在铜扣上停了一瞬。"),
    ],
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  assert(
    await run(`window.desk.draftSave('${id}','b',${JSON.stringify(draft)})`),
  );
  const loaded = new Promise((resolve) => wc.once("did-finish-load", resolve));
  wc.reload();
  await loaded;
  await pause();
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  const open = async () => {
    await run(
      `window.confirm=()=>true;localStorage.removeItem('splitSource');localStorage.removeItem('splitRatio');[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  const select = async (label, value) => {
    await run(
      `{const el=document.querySelector('[aria-label="${label}"]');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const source = (s) => select("对照内容", s);
  const append = async (label, text) => {
    // Wait for the native window and the target editing view before typing.
    win.focus();
    wc.focus();
    await until(
      () =>
        run(
          `(()=>{const el=document.querySelector('[aria-label="${label}"]');el?.focus();return document.hasFocus()&&document.activeElement===el&&el.isContentEditable})()`,
        ),
      `未能聚焦${label}`,
    );
    await run(
      `{const e=document.querySelector('[aria-label="${label}"]');e.focus();const r=document.createRange();r.selectNodeContents(e);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);document.execCommand('insertText',false,${JSON.stringify(text)});true}`,
    );
    await pause();
  };
  const save = async () => {
    await run(
      `window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'s'}))`,
    );
    await pause();
  };
  const contents = (selector) =>
    run(`document.querySelector('${selector}').textContent`);
  const before = chats.length;
  await open();
  await click(".splitToggle");
  assert.equal(
    await run('document.querySelectorAll(".ProseMirror").length'),
    2,
  );
  assert(
    await run(
      `document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight`,
    ),
    "unexpected outer scrollbars",
  );
  await screenshot(win, "docs/split-pair.png");
  await run(`document.querySelector('.roughPane').scrollTop=100`);
  await pause();
  assert(
    await run(
      `document.querySelector('.roughPane').scrollTop>0&&document.querySelector('article').scrollTop===0`,
    ),
  );
  await append("本章粗稿", "补写粗稿。");
  assert(
    await run(
      `document.querySelector('.manuscriptSwitch button:last-child').ariaPressed==='true'`,
    ),
  );
  await append("本章正文", "补写正文。");
  await save();
  let data = await read();
  assert(data.chapters[1].rough.text.endsWith("补写粗稿。"));
  assert(data.chapters[1].text.endsWith("补写正文。"));
  await click('[title="撤销"]');
  assert(!(await contents(".primaryPane .ProseMirror")).includes("补写正文"));
  assert((await contents(".roughPane .ProseMirror")).includes("补写粗稿"));
  await click('[title="重做"]');
  await run(
    `document.querySelector('.compareDivider').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`,
  );
  await pause();
  assert.equal(
    await run(`document.querySelector('.compareDivider').ariaValueNow`),
    "53",
  );
  await click(".compareFlip");
  assert(
    await run(
      `document.querySelector('.primaryPane').getBoundingClientRect().x<document.querySelector('.referencePane').getBoundingClientRect().x`,
    ),
  );
  await click(".compareFlip");
  await source("outline");
  await toolInput(win, ".compareOutline", "两声钟响，船离岸。");
  assert.equal(
    await run(`document.querySelector('[aria-label="本章细纲"]').value`),
    "两声钟响，船离岸。",
  );
  await screenshot(win, "docs/split-outline.png");
  await source("previous");
  assert.match(await contents(".referencePane .ProseMirror"), /第三声钟/);
  assert.equal(
    await run(
      `document.querySelector('.referencePane .ProseMirror').isContentEditable`,
    ),
    false,
  );
  await click(".peerLock");
  await append("对照章正文", "写进第一章。");
  await save();
  data = await read();
  assert(data.chapters[0].text.endsWith("写进第一章。"));
  assert(data.chapters[1].text.endsWith("补写正文。"));
  await screenshot(win, "docs/split-chapter.png");
  await click('[title="撤销"]');
  assert(
    !(await contents(".referencePane .ProseMirror")).includes("写进第一章"),
  );
  assert((await contents("article .ProseMirror")).includes("补写正文"));
  await click('[title="重做"]');
  await click('[title="撤销对照栏修改"]');
  assert(
    !(await contents(".referencePane .ProseMirror")).includes("写进第一章"),
  );
  await click('[title="重做对照栏修改"]');
  await source("chapter");
  await select("固定对照章节", "c");
  await click(".row .jump");
  assert.match(await contents(".referencePane .ProseMirror"), /灯塔/);
  await click(".row:last-child .jump");
  assert(await run(`document.querySelectorAll('.ProseMirror').length===1`));
  await click(".row:nth-child(2 of .row) .jump");
  await source("history");
  assert.match(await contents(".referencePane .compareText"), /河面/);
  assert(!(await contents(".referencePane .compareText")).includes("补写正文"));
  await screenshot(win, "docs/split-history.png");
  await source("draft");
  await until(
    () => run(`!!document.querySelector('.draftMirror .compareText')`),
    "draft not shown",
  );
  assert.match(await contents(".draftMirror .compareText"), /铜扣/);
  await select("对照草稿版本", "first");
  assert.match(await contents(".draftMirror .compareText"), /没有看她/);
  assert.equal(
    await run(`window.desk.draftLoad('${id}','b').active`),
    "second",
  );
  await screenshot(win, "docs/split-draft.png");
  await source("pair");
  const bounds = win.getBounds();
  win.setSize(975, 690);
  await pause();
  await click(".edge.end");
  await pause();
  assert(
    await run(
      `document.querySelector('.compareDesk').classList.contains('vertical')&&document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth`,
    ),
  );
  await screenshot(win, "docs/split-narrow.png");
  win.setBounds(bounds);
  await pause();
  await run(
    `window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,shiftKey:true,key:'D'}))`,
  );
  await pause();
  assert.equal(
    await run(`document.querySelectorAll('.ProseMirror').length`),
    1,
  );
  await click(".back");
  await open();
  data = await read();
  assert(data.chapters[0].text.endsWith("写进第一章。"));
  assert.equal(data.tools["outline-b"], "两声钟响，船离岸。");
  assert(data.chapters[1].rough.text.endsWith("补写粗稿。"));
  assert(data.chapters[1].text.endsWith("补写正文。"));
  assert.equal(chats.length, before);
  await click(".back");
  console.log("SPLIT PASS");
};
