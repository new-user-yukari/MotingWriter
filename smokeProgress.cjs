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
  const ms = (text, note) => ({
    text,
    body: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: text
            ? [
                {
                  type: "text",
                  text,
                  ...(note && { marks: [{ type: "note", attrs: note }] }),
                },
              ]
            : [],
        },
      ],
    },
  });
  const b = {
    id,
    title: "雾港纪事 · 校样",
    index: 0,
    volumes: [
      { id: "v", title: "第一卷 夜航" },
      { id: "w", title: "第二卷 归途" },
    ],
    chapters: [
      {
        id: "a",
        title: "第一章 旧信",
        volume: "v",
        ...ms("船夫将一枚铜扣放在她手里。"),
        rough: ms("船夫拿出旧信。"),
      },
      {
        id: "b",
        title: "第二章 无限渡口",
        volume: "v",
        ...ms("船夫看了一眼那张船票。", { uid: "n1", memo: "核对船夫的身份" }),
        rough: ms("林初提前赶到。", {
          uid: "n2",
          memo: "调整登船顺序",
          kind: "待修改",
        }),
      },
      {
        id: "c",
        title: "第三章 潮声",
        volume: "w",
        stage: "修订中",
        ...ms("远处传来船夫的喊声。", {
          uid: "n3",
          memo: "用雾笛呼应开头",
          kind: "灵感",
        }),
      },
      { id: "d", title: "第四章 回家", volume: "w", stage: "未写", ...ms("") },
    ],
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  const read = () => run(`window.desk.load().books.find(b=>b.id==='${id}')`);
  async function open() {
    const loaded = new Promise((r) => wc.once("did-finish-load", r));
    wc.reload();
    await loaded;
    await pause();
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(el=>el.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  }
  const sel = async (w, label, value) => {
    await toolRun(
      w,
      `{const s=document.querySelector('[aria-label="${label}"]');s.value='${value}';s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await open();
  const start = chats.length;
  await click(".phaseButton");
  await click(".phaseList label:nth-child(2) input");
  await screenshot(win, "docs/progress-batch.png");
  await click(".phaseApply");
  await until(
    async () => !!(await read()).chapters[0].sealed,
    "批量定稿未写入",
  );
  assert.equal((await read()).chapters[1].sealed, true);
  assert(
    await run(
      'document.querySelector(".paper input").readOnly&&!document.querySelector(".ProseMirror").isContentEditable&&document.querySelector(".openCoedit").disabled',
    ),
  );
  await run(`localStorage.splitSource='pair'`);
  await click(".splitToggle");
  assert.equal(
    await run(
      'document.querySelectorAll(".ProseMirror[contenteditable=true]").length',
    ),
    0,
  );
  await sel(win, "对照内容", "chapter");
  await sel(win, "固定对照章节", "b");
  assert(await run(`document.querySelector('.peerLock').disabled`));
  await click(".splitToggle");
  await sel(win, "目录状态筛选", "已定稿");
  assert.equal(await run('document.querySelectorAll(".row .jump").length'), 2);
  await sel(win, "目录状态筛选", "");
  const find = await openTool("find");
  await toolInput(find, '[aria-label="查找内容"]', "船夫");
  await toolInput(find, '[aria-label="替换内容"]', "船长");
  await until(
    () =>
      toolRun(
        find,
        'document.querySelectorAll(".searchHit input:disabled").length===2',
      ),
    "查找替换未标记定稿",
  );
  await screenshot(find, "docs/progress-replace.png");
  await clickTool(find, ".applyMatches");
  await clickTool(find, ".accept");
  await until(
    async () => (await read()).chapters[2].text.includes("船长"),
    "未替换可编辑章节",
  );
  assert.equal((await read()).chapters[0].text, b.chapters[0].text);
  find.close();
  await pause();
  await run(
    `{const el=document.querySelector('article .ProseMirror p');const r=document.createRange();r.setStart(el.firstChild,3);r.setEnd(el.firstChild,7);getSelection().removeAllRanges();getSelection().addRange(r);true}`,
  );
  await pause();
  await run(
    `document.querySelector('article .ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));true`,
  );
  await pause();
  await click(".addBookmark");
  assert.equal(
    await run('document.querySelector("mark")?.dataset.kind'),
    "书签",
  );
  await click(".tabs button:nth-child(3)");
  await screenshot(win, "docs/progress-locked.png");
  const board = await openTool("notes", ".openNotes");
  const js = (s) => toolRun(board, s);
  await js("window.confirm=()=>true;true");
  assert.equal(await js('document.querySelectorAll(".card").length'), 4);
  await screenshot(board, "docs/notes-book.png");
  const pressBoard = (q) => clickTool(board, q);
  await pressBoard(".openReviewDesk");
  assert.equal(
    await js('document.querySelectorAll(".revisionTask").length'),
    1,
  );
  await pressBoard(".addReviewRound");
  await toolInput(board, '[aria-label="轮次名称"]', "第一轮 · 核对时间线");
  await pressBoard(".saveRound");
  await until(
    async () => !!(await read()).revisionDesk?.active,
    "未保存修订轮次",
  );
  await pressBoard(".roundChapter input");
  await until(
    async () => (await read()).revisionDesk.rounds[0].done.includes("a"),
    "轮次进度未保存",
  );
  await pressBoard(".reviewSnapshot");
  await until(
    async () => !!(await read()).revisionDesk.rounds[0].snapshot,
    "未创建修订快照",
  );
  await pressBoard(".roundChapter:nth-of-type(2) button");
  await screenshot(board, "docs/revision-desk.png");
  const comparison = await openTool("history", ".compareReview", board);
  assert(
    await toolRun(
      comparison,
      `!!document.querySelector('.snapshot[data-comparing="true"]')`,
    ),
  );
  comparison.close();
  await pause();
  const findAgain = await openTool(
    "find",
    ".roundLinks button:last-child",
    board,
  );
  assert(
    await toolRun(
      findAgain,
      `!!document.querySelector('[data-scope="book"][aria-pressed="true"]')`,
    ),
  );
  findAgain.close();
  await pause();
  await pressBoard(".revisionTask button:first-child");
  await pause();
  await until(
    () =>
      run(
        `document.querySelector('.manuscriptSwitch button:last-child').ariaPressed==='true' && document.querySelector('.row.current .jump span').innerText.includes('第二章') && window.getSelection().toString().includes('林初提前赶到')`,
      ),
    "修订任务定位未选中粗稿原文",
  );
  assert.equal(
    await run(
      `document.querySelector("article .ProseMirror").isContentEditable`,
    ),
    false,
  );
  await click(".navBack");
  await until(
    () =>
      run(
        `document.querySelector('.row.current .jump span').innerText.includes('第一章')`,
      ),
    "不能从修订任务返回",
  );
  await click(".openNotes");
  await until(() => !board.isMinimized(), "回到工作台时未保留修订窗口");
  assert(
    await js(
      `document.querySelector('.reviewTarget b').innerText.includes('第二章')`,
    ),
  );
  await pressBoard(".finishTask");
  await until(
    () => js('!document.querySelector(".revisionTask")'),
    "修订待办没有完成",
  );
  await sel(board, "修订任务状态", "已处理");
  await pressBoard(".finishTask");
  await sel(board, "修订任务状态", "未处理");
  assert.equal(
    await js('document.querySelectorAll(".revisionTask").length'),
    1,
  );
  await sel(board, "修订分卷", "w");
  assert.equal(
    await js('document.querySelectorAll(".revisionTask").length'),
    0,
  );
  await sel(board, "修订分卷", "");
  board.setSize(610, 540);
  await pause();
  assert(
    await js(
      `[...document.querySelectorAll('.roundDesk,.roundTools,.roundList,.reviewItems')].every(e=>e.scrollWidth<=e.clientWidth+1)`,
    ),
  );
  board.setSize(960, 720);
  await pause();
  await pressBoard(".notesViews button:first-child");
  await sel(board, "稿件筛选", "粗稿");
  assert.equal(await js('document.querySelectorAll(".card").length'), 1);
  await sel(board, "修改批注类型", "待核对");
  await clickTool(board, ".noteLabels input");
  await toolInput(board, ".card textarea", "核对登船顺序");
  await clickTool(board, ".card .primary");
  await until(
    async () =>
      !!(await read()).chapters[1].rough.body.content[0].content[0].marks[0]
        .attrs.done,
    "跨章处理未保存",
  );
  await sel(board, "处理状态", "已处理");
  await sel(board, "类型筛选", "待核对");
  assert.equal(await js('document.querySelectorAll(".card").length'), 1);
  await js(`document.querySelector('.actions button').click();true`);
  await until(
    () =>
      run(
        `document.querySelector('.manuscriptSwitch button:last-child').ariaPressed==='true' && document.querySelector('.row.current .jump span').innerText.includes('第二章')`,
      ),
    "跳转没有恢复稿件",
  );
  await click(".navBack");
  await until(
    () =>
      run(
        `document.querySelector('.row.current .jump span').innerText.includes('第一章')`,
      ),
    "未能从批注返回",
  );
  await click(".back");
  await open();
  assert(await run('!!document.querySelector(".phaseUnlock")'));
  assert.equal(
    await run('document.querySelector("mark")?.dataset.kind'),
    "书签",
  );
  await click(".phaseUnlock");
  await click(".phaseApply");
  assert.equal(
    await run('document.querySelector(".ProseMirror").isContentEditable'),
    true,
  );
  const restored = await read();
  assert.equal(restored.chapters[0].stage, "已定稿");
  assert.deepEqual(restored.revisionDesk.rounds[0].done, ["a"]);
  assert.equal(restored.chapters[0].sealed, false);
  assert.equal(restored.chapters[1].sealed, true);
  await click(".tabs button:nth-child(3)");
  const desk = await openTool("notes", ".openNotes");
  const hit = (q) => clickTool(desk, q),
    check = (code) => toolRun(desk, code);
  await hit(".openReviewDesk");
  assert(await check('!document.querySelector(".resumeReview").disabled'));
  await hit(".resumeReview");
  await until(
    () =>
      run(
        `document.querySelector('.row.current .jump span').innerText.includes('第二章')&&document.querySelector('.manuscriptSwitch button:last-child').ariaPressed==='true'`,
      ),
    "未恢复上次粗稿位置",
  );
  await click(".navBack");
  await pause();
  await click(".openNotes");
  await pause();
  await hit(".nextReview");
  await until(
    () =>
      run(
        `document.querySelector('.row.current .jump span').innerText.includes('第三章')`,
      ),
    "未跳到下一章",
  );
  await click(".navBack");
  await pause();
  await click(".openNotes");
  await pause();
  await toolInput(win, '[aria-label="章名"]', "第一章 雨夜来信");
  await until(
    () => check('!!document.querySelector(".rdPending")'),
    "已勾选章节缺少复核提醒",
  );
  const rewritten = "雨声渐密，林初把那枚铜扣攥进掌心。";
  await run(
    `{const e=document.querySelector('article .ProseMirror');e.focus();document.execCommand('selectAll');document.execCommand('insertText',false,${JSON.stringify(rewritten)});true}`,
  );
  await until(
    () =>
      run(
        `document.querySelector('article .ProseMirror').textContent===${JSON.stringify(rewritten)}`,
      ),
    "测试稿未完成改写",
  );
  await pause();
  await hit(".roundChapter button");
  await hit(".reviewOverview");
  await until(
    () => check('document.querySelectorAll(".rdTable tbody tr").length===4'),
    "快照总览缺少章节",
  );
  assert(
    await check(
      'document.querySelector(".rdTable tbody tr").innerText.includes("待复核")',
    ),
  );
  const [insertions, deletions, net] = await check(
    `Array.from(document.querySelectorAll('.rdTable tbody tr:first-child td')).slice(2,5).map(x=>Number(x.textContent))`,
  );
  assert(insertions > 0 && deletions > 0);
  assert.equal(net, insertions - deletions);
  assert.equal(net, rewritten.length - b.chapters[0].text.length);
  await screenshot(desk, "docs/revision-overview.png");
  await sel(desk, "变更类型", "有变更");
  assert.equal(
    await check('document.querySelectorAll(".rdTable tbody tr").length'),
    1,
  );
  await hit(".rdOverview .switches button:last-child");
  await until(
    () => check('!!document.querySelector(".rdTable tbody tr")'),
    "无法查看粗稿变化",
  );
  const roughComparison = await openTool(
    "history",
    ".rdTable tbody tr button",
    desk,
  );
  assert(
    await toolRun(
      roughComparison,
      `!!document.querySelector('.snapshot[data-comparing="true"] .switches button:last-child[aria-pressed="true"]')`,
    ),
  );
  roughComparison.close();
  await pause();
  await hit('[aria-label="关闭变更总览"]');
  await hit(".confirmReview");
  await until(
    () => check('!document.querySelector(".rdPending")'),
    "复核提醒未清除",
  );
  assert.deepEqual((await read()).revisionDesk.rounds[0].done, ["a"]);
  await sel(desk, "修订分卷", "v");
  await hit(".addReviewRound");
  await toolInput(desk, '[aria-label="轮次名称"]', "第二轮 · 精修开头与结尾");
  await hit(".rdModes button:last-child");
  await hit(".rdPick label:first-child input");
  await hit(".rdPick label:last-child input");
  await screenshot(desk, "docs/revision-scope.png");
  await hit(".saveRound");
  await until(
    () =>
      check(
        'document.querySelector(".roundSummary").innerText.includes("0 / 2")',
      ),
    "手选范围进度不正确",
  );
  assert.equal(
    await check(`document.querySelector('[aria-label="修订分卷"]').value`),
    "",
  );
  await sel(desk, "修订轮次", restored.revisionDesk.active);
  await until(
    () =>
      check(`document.querySelector('[aria-label="修订分卷"]').value==='v'`),
    "轮次筛选未恢复",
  );
  desk.close();
  await pause();
  assert.equal(chats.length, start);
  await click(".back");
  console.log("PROGRESS PASS");
};
