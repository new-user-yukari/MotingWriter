const assert = require("node:assert/strict");
const { app, dialog } = require("electron");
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
  toolRun,
  clickTool,
  openTool,
  current,
  payloads,
}) => {
  const start = payloads.length;
  const book = await run("window.desk.load().books[0]");
  const manuscript = (text) => ({
    text,
    body: {
      type: "doc",
      content: text.split("\n").map((line) => ({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      })),
    },
  });
  const chapters = [
    {
      id: "ch1",
      title: "第一章　雾港来信",
      ...manuscript("林初在渡口等了整整一夜。\n“你听见第二声钟了吗？"),
      rough: manuscript("林楚在钟楼等人。"),
    },
    {
      id: "ch2",
      title: "第二章　钟声",
      ...manuscript(
        "渡船驶出旧港。林楚站在甲板上，信封里只夹着一张地图。\n林楚沿着潮湿的石阶走到尽头，雾港市的灯终于亮了。\n雾港的夜色静得有些奇怪。".repeat(
          2,
        ),
      ),
    },
  ];
  fs.writeFileSync(
    path.join(current, "manuscript", book.id + ".json"),
    JSON.stringify({ ...book, title: "雾港纪事", chapters, index: 0 }),
  );
  const loaded = new Promise((done) => wc.once("did-finish-load", done));
  wc.reload();
  await loaded;
  await pause();
  await click(".openBook");
  let child = await openTool("words");
  const read = (code) => toolRun(child, code),
    press = (q) => clickTool(child, q),
    input = (label, value) =>
      toolInput(child, `[aria-label="${label}"]`, value);
  const has = (q) => read(`!!document.querySelector('${q}')`);
  const upload = async (data) => {
    await read(
      `{const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(JSON.stringify(data))}],'pack.json',{type:'application/json'}));const f=document.querySelector('[aria-label="导入检查扩展"]');f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const scope = async (value) => {
    await read(
      `{const e=document.querySelector('[aria-label="检查范围"]');e.value='${value}';e.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const check = async () => {
    await press(".proofRun");
    await until(
      () => has(".proofHit"),
      "未找到扩展结果 " + (await read("document.body.innerText")),
    );
  };
  const fit = async () =>
    assert.deepEqual(
      await read(
        `[...document.querySelectorAll('body,.body,.checkManager,.packRow,.packEditor[open],.proofDesk')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)`,
      ),
      [],
    );
  await read("window.confirm=()=>true;true");
  await press('[data-proof="扩展检查"]');
  await press(".packNew");
  await input("扩展名称", "雾港纪事 · 专名核对");
  await input("术语统一", "林楚 = 林初\n雾港市 = 雾港");
  await input("段落字数上限", "24");
  await screenshot(child, "docs/checks-editor.png");
  await press(".packSubmit");
  assert.equal(await read('document.querySelectorAll(".packRow").length'), 3);
  await fit();
  await screenshot(child, "docs/checks-manager.png");
  const prior = dialog.showSaveDialog;
  const dest = path.join(path.dirname(app.getPath("userData")), "checks.json");
  dialog.showSaveDialog = async () => ({ filePath: dest, canceled: false });
  try {
    await press('.packRow:last-of-type [title="导出扩展"]');
    await until(() => fs.existsSync(dest), "未导出扩展");
  } finally {
    dialog.showSaveDialog = prior;
  }
  const data = JSON.parse(fs.readFileSync(dest, "utf8"));
  assert.equal(data.format, "LoreWeaverCheck");
  assert.equal(data.terms[0][1], "林初");
  assert(!JSON.stringify(data).includes("第二声钟"));
  await press('[title="移除扩展"]');
  await upload({ ...data, script: "forbidden" });
  assert(await has(".checkManager [role=alert]"));
  assert.equal(await read('document.querySelectorAll(".packRow").length'), 2);
  await upload(data);
  assert(await has(".packEditor[open]"));
  await press(".packSubmit");
  assert.equal(await read('document.querySelectorAll(".packRow").length'), 3);
  await press('[aria-label="启用雾港纪事 · 专名核对"]');
  await scope("book");
  await check();
  assert.equal(await read('document.querySelectorAll(".proofTerm").length'), 1);
  await press(".manageChecks");
  await press('[aria-label="启用雾港纪事 · 专名核对"]');
  await until(
    async () => !(await has(".manageChecks")),
    "修改检查扩展后未清除结果",
  );
  await check();
  assert.equal(await read('document.querySelectorAll(".proofTerm").length'), 4);
  assert.match(
    await read('document.querySelector(".proofTerm").textContent'),
    /林楚 → 林初4/,
  );
  assert(!(await has(".reviewHits")));
  await screenshot(child, "docs/checks-results.png");
  await press(".proofHit");
  assert.equal(await run("getSelection().toString()"), "林楚");
  await click('[data-tool="words"]');
  await press(".manageChecks");
  child.setSize(520, 490);
  await pause();
  await fit();
  await screenshot(child, "node_modules/.cache/loreweaver/check-narrow.png");
  child.close();
  await pause();
  child = await openTool("words");
  await press('[data-proof="扩展检查"]');
  assert(await has('[aria-label="启用雾港纪事 · 专名核对"]:checked'));
  await check();
  await run(
    `{const editor=document.querySelector('.ProseMirror');editor.focus();document.execCommand('insertText',false,'改');true}`,
  );
  await until(() => has(".proofHit:disabled"), "稿件修改后旧摘录仍可点击");
  await press('[data-proof="重复短语"]');
  await input("最低次数", "2");
  await press(".proofRun");
  await until(() => has(".proofHit"), "原重复检查不可用");
  await click(".manuscriptSwitch button:last-child");
  await press('[data-proof="扩展检查"]');
  await scope("book");
  await check();
  assert.equal(await read('document.querySelectorAll(".proofTerm").length'), 1);
  assert.match(
    await read('document.querySelector(".proofHit").innerText'),
    /林楚在钟楼等人/,
  );
  assert.equal(payloads.length, start);
  child.close();
  await pause();
  await click(".back");
  const dock = "夜航船缓缓离开了石头砌成的旧码头，渡口的最后一盏灯却还亮着。";
  const echo = "风从舷窗的缝隙钻进来，桌上那张写着船期的纸轻轻翻了个面。";
  const modified = dock.replace("石头", "石砖").replace("最后", "最远");
  const sample = {
    ...book,
    title: "雾港纪事 · 修订",
    volumes: [{ id: "v", title: "第一卷 夜航" }],
    index: 0,
    collections: {
      people: [
        {
          id: "person",
          title: "林初",
          content: "渡口的守灯人",
          rules: { aliases: "阿初、林姑娘" },
        },
      ],
      world: [],
      ideas: [],
    },
    revisionDesk: {
      active: "r",
      rounds: [
        {
          id: "r",
          name: "一校 · 渡口",
          scope: { kind: "manual", ids: ["first", "last"] },
          done: [],
        },
      ],
    },
    chapters: [
      {
        id: "first",
        volume: "v",
        title: "第一章　离岸",
        ...manuscript(`林初收好船票，站到甲板中央。\n${dock}\n${echo}`),
      },
      {
        id: "other",
        volume: "v",
        title: "第二章　未选章节",
        ...manuscript(echo),
      },
      {
        id: "last",
        volume: "v",
        title: "第三章　回港",
        ...manuscript(
          `“阿初，等一等。”船夫喊道。\n${modified}\n${echo}\n林姑娘没有回头。`,
        ),
      },
    ],
  };
  await run(
    `window.desk.save('${book.id}',${JSON.stringify(JSON.stringify(sample))})`,
  );
  const again = new Promise((done) => wc.once("did-finish-load", done));
  wc.reload();
  await again;
  await pause();
  await click(".openBook");
  await click(".tabs button:nth-child(3)");
  const board = await openTool("notes", ".openNotes");
  await clickTool(board, ".openReviewDesk");
  child = await openTool("words", ".openConsistency", board);
  await until(
    () => has('[data-proof="一致性"][aria-pressed="true"]'),
    "没有打开一致性检查",
  );
  assert.equal(
    await read(`document.querySelector('[aria-label="检查范围"]').value`),
    "round",
  );
  const kind = async (name) => {
    await read(
      `{const e=document.querySelector('[aria-label="一致性项目"]');e.value=${JSON.stringify(name)};e.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  await check();
  assert.equal(await read(`document.querySelectorAll('.proofHit').length`), 2);
  await scope("book");
  await check();
  assert.equal(await read(`document.querySelectorAll('.proofHit').length`), 3);
  await scope("round");
  await kind("人物称呼");
  await check();
  assert.match(
    await read(`document.querySelector('.variantCounts').textContent`),
    /林初.*阿初.*林姑娘/,
  );
  await screenshot(child, "docs/consistency-names.png");
  await kind("跨章相似");
  await check();
  await fit();
  assert(await has(".consistencyCard .proofHit mark"));
  await screenshot(child, "docs/consistency-compare.png");
  child.setSize(520, 520);
  await pause();
  await fit();
  child.setSize(960, 720);
  await pause();
  await press(".consistencyCard:last-child .proofHit");
  await pause();
  await until(
    () => run(`getSelection().toString()===${JSON.stringify(modified)}`),
    "无法回到相似段落",
  );
  await click('[data-tool="words"]');
  await press(".consistencyCard:last-child .proofTask");
  await until(
    () =>
      run(
        `document.querySelector('[aria-label="批注类型"]').value==='待核对' && document.querySelector('[aria-label="正文批注"]').value.includes('第一章')`,
      ),
    "校对批注未填入",
  );
  assert.equal(
    await toolRun(board, `document.querySelectorAll('.revisionTask').length`),
    0,
  );
  await run(
    `Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='保存批注').click()`,
  );
  await until(
    () =>
      toolRun(board, `document.querySelectorAll('.revisionTask').length===1`),
    "保存后未显示修订任务",
  );
  assert.equal(
    await run(`document.querySelector('article .ProseMirror').textContent`),
    sample.chapters[2].text.replaceAll("\n", ""),
  );
  assert.equal(payloads.length, start);
  child.close();
  board.close();
  console.log(
    "一致性检查通过，已核对限定轮次、整段重复、称呼、相似段落定位及创建修订任务。",
  );
  console.log(
    "检查扩展专项通过，含新建、启停、JSON 往返、拒绝未知字段、重新打开、全书检查、原文跳转、失效保护与旧检查兼容。",
  );
};
