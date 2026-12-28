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
  openTool,
  toolRun,
  clickTool,
  chats,
}) {
  const id = "book-" + randomUUID();
  const text = (lines) => ({
    text: lines.join("\n"),
    body: {
      type: "doc",
      content: lines.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text }],
      })),
    },
  });
  const chapter = (id, title, first, volume = "v1") => ({
    id,
    title,
    volume,
    ...text([
      first,
      ...Array.from(
        { length: 40 },
        (_, i) => `岸边的灯在水面上摇晃。第 ${i + 1} 阵风过后，雾渐渐散了。`,
      ),
    ]),
    rough: text(["粗稿 · " + first]),
  });
  const b = {
    id,
    title: "雾港 · 漫长的归途",
    index: 0,
    volumes: [
      { id: "v1", title: "第一卷 夜航" },
      { id: "v2", title: "第二卷 归途" },
    ],
    chapters: [
      chapter("a", "第一章 旧信", "林初打开父亲的信。"),
      chapter("b", "第二章 渡口", "周伯解开缆绳。"),
      chapter("c", "第三章 钟声", "河面上响起第三声钟。"),
      chapter("d", "第四章 渡口", "多年前的客票藏在旧书里。", "v2"),
      chapter("e", "第五章 归家", "她终于认出那个背影。", "v2"),
    ],
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  const reload = async () => {
    const loaded = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await loaded;
    await pause();
  };
  await reload();
  const open = async () => {
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  const ids = () =>
    run(
      `[...document.querySelectorAll('.chapterChip')].map(el=>el.dataset.id)`,
    );
  const active = () =>
    run(`document.querySelector('.chapterChip[data-active=true]').dataset.id`);
  const tab = (id) => click(`.chapterChip[data-id="${id}"] .chapterPick`);
  const menu = async (id) => {
    await run(
      `document.querySelector('.chapterChip[data-id="${id}"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:430,clientY:110}));true`,
    );
    await pause();
  };
  const dir = async (i, double = false) => {
    await run(
      `{const b=document.querySelectorAll('.row .jump')[${i}];b.click();if(${double})b.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));true}`,
    );
    await pause();
  };
  const key = async (key, options = {}) => {
    await run(
      `document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true,...${JSON.stringify(options)}}));true`,
    );
    await pause();
  };
  const insert = async (label, word) => {
    win.focus();
    wc.focus();
    await until(
      () =>
        run(
          `(()=>{const el=document.querySelector('[aria-label="${label}"]');el?.focus();return document.hasFocus()&&document.activeElement===el&&el.isContentEditable})()`,
        ),
      "无法聚焦 " + label,
    );
    await run(
      `{const el=document.querySelector('[aria-label="${label}"] p');const r=document.createRange();r.selectNodeContents(el);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);document.execCommand('insertText',false,'${word}');true}`,
    );
    await pause();
  };
  const body = () =>
    run('document.querySelector("article .ProseMirror").textContent');
  const n = chats.length;
  await open();
  await dir(1);
  await dir(2);
  assert.deepEqual(await ids(), ["a", "c"]);
  await dir(2, true);
  await dir(1);
  assert.deepEqual(await ids(), ["a", "c", "b"]);
  await insert("本章正文", "乙章新增");
  await tab("a");
  await insert("本章正文", "甲章新增");
  await tab("b");
  await click('[title="撤销"]');
  assert.doesNotMatch(await body(), /乙章新增/);
  await tab("a");
  assert.match(await body(), /甲章新增/);
  await click('[title="撤销"]');
  assert.doesNotMatch(await body(), /甲章新增/);
  await click('[title="重做"]');
  await click(".manuscriptSwitch button:last-child");
  await insert("本章粗稿", "粗稿新增");
  const cursor = await run("getSelection().anchorOffset");
  await tab("c");
  assert.doesNotMatch(await body(), /粗稿/);
  await key("ArrowLeft", { ctrlKey: true, altKey: true });
  assert.equal(await active(), "a");
  assert.match(await body(), /粗稿新增/);
  assert.equal(await run("getSelection().anchorOffset"), cursor);
  await click(".manuscriptSwitch button:first-child");
  await run(`document.querySelector('article').scrollTop=570`);
  await pause();
  const top = await run(`document.querySelector('article').scrollTop`);
  assert(top > 0);
  await key("Tab", { ctrlKey: true });
  assert.equal(await active(), "c");
  await key("ArrowLeft", { altKey: true });
  assert.equal(await active(), "a");
  assert.equal(await run(`document.querySelector('article').scrollTop`), top);
  await key("ArrowRight", { altKey: true });
  assert.equal(await active(), "c");
  await key("Tab", { ctrlKey: true, shiftKey: true });
  assert.equal(await active(), "a");
  await key("g", { ctrlKey: true });
  await toolInput(win, '[aria-label="快速跳章"]', "渡口");
  assert.equal(
    await run(`document.querySelectorAll('.chapterChoices button').length`),
    2,
  );
  await screenshot(win, "docs/quick-chapter.png");
  await key("ArrowDown");
  await key("Enter");
  assert.equal(await active(), "d");
  await click(".quickChapter");
  await toolInput(win, '[aria-label="快速跳章"]', "5");
  await key("Enter");
  assert.equal(await active(), "e");
  await menu("a");
  await click(".tabCompare");
  await until(
    () =>
      run(
        `document.querySelector('.peerTools b')?.textContent.includes('旧信')`,
      ),
    "未打开标签对照",
  );
  await click(".peerLock");
  await insert("对照章正文", "对照新增");
  await screenshot(win, "docs/chapter-compare.png");
  await tab("a");
  assert.match(await body(), /对照新增/);
  await click('[title="撤销"]');
  assert.doesNotMatch(await body(), /对照新增/);
  assert.match(await body(), /甲章新增/);
  await click(".splitToggle");
  await tab("d");
  await screenshot(win, "docs/chapter-tabs.png");
  await menu("b");
  await screenshot(win, "docs/chapter-menu.png");
  await click(".tabRight");
  assert.deepEqual(await ids(), ["a", "c", "b"]);
  assert.equal(await active(), "b");
  await menu("b");
  await click(".tabOthers");
  assert.deepEqual(await ids(), ["c", "b"]);
  await run(
    `{const a=document.querySelector('[data-id="b"].chapterChip'),b=document.querySelector('[data-id="c"].chapterChip'),dt=new DataTransfer();a.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));b.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:0}));true}`,
  );
  await pause();
  assert.deepEqual(await ids(), ["b", "c"]);
  await click(".back");
  await reload();
  await open();
  assert.deepEqual(await ids(), ["b", "c"]);
  assert.equal(await active(), "b");
  assert(
    await run(
      `!!document.querySelector('.chapterChip[data-id=c][data-pinned=true]')`,
    ),
  );
  const chat = await openTool("chat", ".tabs button:nth-child(2)");
  await dir(0);
  await dir(3);
  await tab("b");
  assert(!chat.isDestroyed());
  await until(
    () =>
      toolRun(
        chat,
        `document.querySelector('.heading').innerText.includes('第二章')`,
      ),
    "助手未同步章节",
  );
  chat.close();
  await pause();
  const find = await openTool("find");
  await toolInput(find, '[aria-label="查找内容"]', "第三声钟");
  await until(
    () => toolRun(find, `!!document.querySelector('.searchHit')`),
    "未找到引文",
  );
  // The jump closes the search window. Return from executeJavaScript before dispatching it.
  await toolRun(
    find,
    `setTimeout(()=>document.querySelector('.searchHit button').click(),25);true`,
  );
  await until(() => active().then((v) => v === "c"), "没有跳转到目标章节");
  await click(".navBack");
  assert.equal(await active(), "b");
  await click(".navNext");
  assert.equal(await active(), "c");
  const bounds = win.getBounds();
  win.setSize(975, 690);
  await pause();
  assert(
    await run(
      'document.querySelector("main").scrollWidth<=document.querySelector("main").clientWidth',
    ),
  );
  await screenshot(win, "docs/chapter-narrow.png");
  win.setBounds(bounds);
  await pause();
  await dir(4);
  await click(".row.current .remove");
  await run(
    `document.querySelector('.deleteBox .actions button:last-child').click();true`,
  );
  await pause();
  assert(!(await ids()).includes("e"));
  assert(await active());
  await click(".back");
  assert.equal(chats.length, n);
  console.log("TABS PASS");
};
