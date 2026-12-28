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
  chats,
}) {
  const id = "book-" + randomUUID();
  const ms = (lines) => ({
    text: lines.join("\n"),
    body: {
      type: "doc",
      content: lines.map((s, i) => ({
        type: "paragraph",
        content: s
          ? [
              {
                type: "text",
                text: s,
                ...(i === 2 && {
                  marks: [
                    {
                      type: "note",
                      attrs: { uid: "test", memo: "核对铜扣", kind: "待核对" },
                    },
                  ],
                }),
              },
            ]
          : [],
      })),
    },
  });
  const lines = [
    "　　雾从河面升起。  ",
    "船夫   解开缆绳。",
    "  这枚铜扣还在。  ",
    "",
    "",
    "林初回过头，看见船夫站在雾中。",
    ...Array.from(
      { length: 20 },
      (_, i) => `第${i + 1}声钟响，灯影在水里碎开。`,
    ),
  ];
  const b = {
    id,
    title: "雾港 · 码头的钟声",
    index: 0,
    volumes: [{ id: "v", title: "第一卷" }],
    chapters: [
      {
        id: "a",
        title: "第一章 夜航",
        volume: "v",
        ...ms(lines),
        rough: ms(["粗稿一", "粗稿二"]),
      },
      {
        id: "b",
        title: "第二章 来信",
        volume: "v",
        ...ms(["定稿不能修改。"]),
        stage: "已定稿",
        sealed: true,
      },
    ],
  };
  const n = chats.length;
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  const read = () => run(`window.desk.load().books.find(c=>c.id==='${id}')`);
  const open = async () => {
    const loaded = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await loaded;
    await pause();
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  const key = async (key, mods = {}) => {
    await run(
      `document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true,...${JSON.stringify(mods)}}));true`,
    );
    await pause();
  };
  const select = async (i, from = 0, to = from, side = "article") => {
    win.focus();
    wc.focus();
    await until(
      () =>
        run(
          `(()=>{const el=document.querySelector('${side} .ProseMirror');el.focus();return document.hasFocus()&&document.activeElement===el})()`,
        ),
      "未聚焦",
    );
    await run(
      `{const root=document.querySelector('${side} .ProseMirror p:nth-child(${i})');const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const text=w.nextNode();const sel=getSelection();sel.setBaseAndExtent(text,${from},text,${to});true}`,
    );
    await pause();
  };
  const input = async (ch, composing = false) => {
    const result = await run(
      `document.activeElement.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertText',data:${JSON.stringify(ch)},isComposing:${composing},bubbles:true,cancelable:true}))`,
    );
    await pause();
    return result;
  };
  const first = () =>
    run('document.querySelector("article .ProseMirror p").textContent');
  const body = () =>
    run(
      `[...document.querySelectorAll('article .ProseMirror p')].map(el=>el.textContent)`,
    );
  const undo = () => click('[title="撤销"]');
  await open();
  await select(1, 2);
  assert(await input("“", true));
  assert.equal(await first(), lines[0]);
  assert.equal(await input("“"), false);
  assert((await first()).includes("“”"));
  await key("Backspace");
  assert.equal(await first(), lines[0]);
  await select(2, 0, 2);
  await input("「");
  assert((await body())[1].startsWith("「船夫」"));
  await undo();
  assert.equal((await body())[1], lines[1]);
  await select(2, 1);
  await key("ArrowUp", { altKey: true });
  assert.equal(await first(), lines[1]);
  await undo();
  assert.equal(await first(), lines[0]);
  await select(3, 1);
  await key("ArrowDown", { altKey: true, shiftKey: true });
  assert.equal((await body())[3], lines[2]);
  assert.equal(
    await run('document.querySelectorAll("article mark").length'),
    1,
  );
  await undo();
  await select(3, 1);
  await key("k", { ctrlKey: true, shiftKey: true });
  assert(!(await body()).includes(lines[2]));
  assert(await run('!!document.querySelector(".pendingNote")'));
  await undo();
  assert.equal((await body())[2], lines[2]);
  await click(".openEditorDesk");
  await click('[data-pref="highlight"]');
  await click('[data-pref="plain"]');
  await screenshot(win, "docs/editor-settings.png");
  await click('[data-editor-page="快捷键"]');
  await click('[data-key="jump"]');
  await key("f", { ctrlKey: true });
  assert.match(
    await run('document.querySelector(".edFooter").innerText'),
    /都用了/,
  );
  await key("F6");
  await screenshot(win, "docs/editor-keys.png");
  await click(".saveEditorPrefs");
  await key("F6");
  assert(await run('!!document.querySelector(".chapterPalette[open]")'));
  await click('[title="关闭快速跳章"]');
  await select(2, 0);
  await run(
    `{const dt=new DataTransfer();dt.setData('text/plain','纯文本');dt.setData('text/html','<strong>富文本</strong>');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));true}`,
  );
  await pause();
  assert((await body())[1].startsWith("纯文本"));
  assert(!(await run('!!document.querySelector("article strong")')));
  await undo();
  await select(1, 0);
  await key("p", { ctrlKey: true, shiftKey: true });
  await screenshot(win, "docs/editor-tidy.png");
  assert.match(
    await run('document.querySelector(".editorDesk").innerText'),
    /跳过 1/,
  );
  await click(".applyTidy");
  assert.equal(await first(), "雾从河面升起。");
  assert.equal((await body())[2], lines[2]);
  assert.equal((await body()).length, lines.length - 1);
  assert(
    await run(`window.desk.versions('${id}').some(v=>v.reason==='format')`),
  );
  await undo();
  assert.deepEqual(await body(), lines);
  await select(1);
  const find = await openTool("find");
  await toolInput(find, '[aria-label="查找内容"]', "船夫");
  await until(
    () => run('document.querySelectorAll("article .writerMatch").length===2'),
    "查找未高亮",
  );
  find.close();
  await until(
    () => run('document.querySelectorAll("article .writerMatch").length===0'),
    "高亮未清除",
  );
  await select(12, 2);
  await key("t", { ctrlKey: true, shiftKey: true });
  await until(
    () =>
      run(
        '!!document.querySelector("article .typewriterOn .writingParagraph")',
      ),
    "未开启打字机模式",
  );
  const gap = await run(
    `(()=>{const a=document.querySelector('article').getBoundingClientRect(),p=getSelection().getRangeAt(0).getBoundingClientRect();return Math.abs(a.top+a.height/2-p.top-p.height/2)})()`,
  );
  assert(gap < 40, "打字机行偏移 " + gap);
  await screenshot(win, "docs/editor-typewriter.png");
  await key("t", { ctrlKey: true, shiftKey: true });
  await run(`localStorage.splitSource='pair'`);
  await click(".splitToggle");
  await select(2, 1, 1, ".roughPane");
  await key("ArrowUp", { altKey: true });
  assert.equal(
    await run('document.querySelector(".roughPane p").textContent'),
    "粗稿二",
  );
  assert.deepEqual(await body(), lines);
  await undo();
  await click(".splitToggle");
  await click(".manuscriptSwitch button:first-child");
  await click(".row:last-child .jump");
  assert(
    await run(
      '!document.querySelector("article .ProseMirror").isContentEditable',
    ),
  );
  await click(".openEditorDesk");
  assert(
    await run('document.querySelector("[data-paragraph=remove]").disabled'),
  );
  await click('[title="关闭编辑设置"]');
  await click(".back");
  await open();
  await key("F6");
  assert(await run('!!document.querySelector(".chapterPalette[open]")'));
  await click('[title="关闭快速跳章"]');
  assert.equal((await read()).chapters[1].text, b.chapters[1].text);
  assert.equal(chats.length, n);
  await click(".back");
  console.log("EDITOR PASS");
};
