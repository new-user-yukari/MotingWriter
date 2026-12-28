const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { app, dialog } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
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
  const id = "book-" + randomUUID(),
    calls = chats.length;
  const ms = (...lines) => ({
    text: lines.join("\n"),
    body: {
      type: "doc",
      content: lines.map((t) => ({
        type: "paragraph",
        content: [
          {
            type: "text",
            text: t,
            ...(t === "第三声钟响了。"
              ? {
                  marks: [
                    {
                      type: "note",
                      attrs: {
                        uid: "n",
                        memo: "请核对钟声",
                        kind: "书签",
                        done: false,
                      },
                    },
                  ],
                }
              : {}),
          },
        ],
      })),
    },
  });
  const b = {
    id,
    title: "雾港纪事 · 潮汐",
    volumes: [
      { id: "v", title: "第一卷　旧港" },
      { id: "w", title: "第二卷　归途" },
    ],
    index: 0,
    chapters: [
      {
        id: "a",
        title: "第1章　渡口",
        volume: "v",
        ...ms(
          "雾从水面升起。",
          "船夫收起跳板，摇了摇头。",
          "第三声钟响了。",
          "她低下头，重新看了一眼那张船票。",
        ),
        rough: ms("船夫知道这条船早已停航。"),
      },
      {
        id: "b",
        title: "第7章　失踪的来信",
        volume: "v",
        ...ms("旧信悄然滑落。"),
      },
      { id: "c", title: "番外　铜铃", volume: "v", ...ms("铜铃声回荡。") },
      { id: "d", title: "第9章　归乡", volume: "w", ...ms("他终于回来了。") },
    ],
    tools: { "outline-a": "林初在渡口听见第三声钟。" },
  };
  assert(
    await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`),
  );
  const read = () => run(`window.desk.load().books.find(e=>e.id==='${id}')`);
  async function open() {
    const ready = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await ready;
    await pause();
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click();true`,
    );
    await pause();
  }
  async function choose(label, val) {
    await run(
      `{const e=document.querySelector('[aria-label="${label}"]');e.value=${JSON.stringify(val)};e.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  }
  async function context(i, a, z) {
    await run(
      `{const e=document.querySelector('article .ProseMirror');e.focus();const t=e.querySelector('p:nth-child(${i})').firstChild;const n=t.nodeType===3?t:t.firstChild;getSelection().setBaseAndExtent(n,${a},n,${z});true}`,
    );
    await pause();
    await run(
      `document.querySelector('article .ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));true`,
    );
    await pause();
  }
  const select = (i) => click(`.phaseList label:nth-child(${i}) input`);
  const act = async (name) => {
    await choose("章节操作", name);
    await click(".planOpen");
  };
  const commit = async () => {
    const issue = await run(
      `document.querySelector('.chapterPlan [role=alert]')?.innerText`,
    );
    assert(!issue, issue);
    await click(".commitPlan");
    assert(await run(`!document.querySelector('.chapterPlan')`));
  };
  win.setSize(1320, 840);
  win.show();
  win.focus();
  await open();
  await context(3, 0, 0);
  await click(".splitHere");
  await toolInput(win, '[aria-label="新章章名"]', "第2章　第三声钟");
  await choose("细纲处理", "copy");
  await screenshot(win, "docs/chapter-split.png");
  await commit();
  let saved = await read();
  assert.equal(saved.chapters.length, 5);
  assert.equal(
    saved.chapters[1].text,
    "第三声钟响了。\n她低下头，重新看了一眼那张船票。",
  );
  assert.equal(
    saved.tools["outline-" + saved.chapters[1].id],
    b.tools["outline-a"],
  );
  assert.equal(
    await run(`document.querySelector('article mark').title`),
    "请核对钟声",
  );
  await click(".phaseButton");
  await select(1);
  await act("merge");
  await commit();
  saved = await read();
  assert.equal(saved.chapters[0].text, b.chapters[0].text);
  assert.equal(saved.tools["outline-a"], b.tools["outline-a"]);
  assert.equal(saved.chapters.length, 4);
  await context(1, 0, 2);
  await click(".chapterCmd");
  await choose("选段目标章节", "b");
  await commit();
  saved = await read();
  assert(saved.chapters[1].text.endsWith("雾从"));
  assert.equal(
    await run(`document.querySelector('.dailyTotal').innerText`),
    "今日净增 0 字",
  );
  await click(".phaseButton");
  await click(".phaseAll input");
  await choose("章节操作", "number");
  await screenshot(win, "docs/chapter-manage.png");
  await click(".planOpen");
  await choose("编号格式", "zh");
  await screenshot(win, "docs/chapter-number.png");
  await commit();
  saved = await read();
  assert(saved.chapters[3].title.startsWith("第三章"));
  assert.equal(saved.chapters[2].title, b.chapters[2].title);
  await click(".phaseButton");
  await select(3);
  await act("export");
  assert(
    await run(
      `!document.querySelector('.editionDialog option[value=lw]') && document.querySelector('.ednSummary').innerText.includes('2 章')`,
    ),
  );
  const oldSave = dialog.showSaveDialog,
    dest = path.join(app.getPath("appData"), "chapters.txt");
  try {
    dialog.showSaveDialog = async () => ({ filePath: dest });
    await click(".publishNow");
    await until(() => fs.existsSync(dest), "章节未导出");
    const body = fs.readFileSync(dest, "utf8");
    assert.match(body, /铜铃声回荡/);
    assert.doesNotMatch(body, /旧信悄然/);
  } finally {
    dialog.showSaveDialog = oldSave;
  }
  await click('[aria-label="关闭范围设置"]');
  await click(".phaseButton");
  await act("insert");
  await choose("插入位置", "before");
  await toolInput(win, '[aria-label="新章章名"]', "序章");
  await commit();
  assert.equal((await read()).chapters[0].title, "序章");
  await click(".phaseButton");
  await select(3);
  await act("move");
  await choose("移至分卷", "w");
  await commit();
  saved = await read();
  assert.equal(saved.chapters.at(-1).id, "b");
  assert.equal(saved.chapters.at(-2).title, "序章");
  await click(".phaseButton");
  await select(5);
  await act("delete");
  await commit();
  assert.equal((await read()).chapters.length, 3);
  assert.match(
    await run(`document.querySelector('.dailyTotal').innerText`),
    /-/,
  );
  const bin = await openTool("history");
  await clickTool(bin, ".recycle");
  await clickTool(bin, ".recoverItem");
  await clickTool(bin, ".accept");
  await until(async () => (await read()).chapters.length === 5, "批量恢复失败");
  bin.close();
  await pause();
  await click(".back");
  await open();
  saved = await read();
  assert.equal(saved.chapters.at(-1).id, "b");
  assert.equal(saved.chapters.at(-2).title, "序章");
  assert.equal(
    await run(`document.querySelector('.dailyTotal').innerText`),
    "今日净增 0 字",
  );
  await click(".back");
  assert.equal(chats.length, calls);
  console.log("CHAPTERS PASS");
};
