const assert = require("node:assert/strict");
const { dialog, app } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
module.exports = async ({
  run,
  click,
  pause,
  until,
  screenshot,
  toolInput,
  toolRun,
  clickTool,
  openTool,
  payloads,
  url,
}) => {
  await run(`window.desk.configure('${url}','demo','')`);
  await click(".openBook");
  const chat = await openTool("chat", ".tabs button:nth-child(2)");
  const open = () => openTool("prompts", '[title="管理提示词预设"]', chat);
  let editor = await open();
  const press = (q) => clickTool(editor, q),
    read = (js) => toolRun(editor, js),
    input = (selector, value) => toolInput(editor, selector, value);
  const select = async (q, index) => {
    await read(
      `{const el=document.querySelector('${q}');el.selectedIndex=${index};el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const exists = (q) => read(`!!document.querySelector('${q}')`);
  const value = (q) => read(`document.querySelector('${q}').value`);
  const fit = async () =>
    assert.deepEqual(
      await read(
        `[...document.querySelectorAll('body,.promptLayout,.presetEditor,.groupHeader,.blockHeading,.promptGroupDialog[open],.shareChoices,.shareFilters,.shareTools,.shareSection,.presetVersions,.revisionSelectors,.revisionSides,.presetName')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)`,
      ),
      [],
    );
  const upload = async (q, text) => {
    await read(
      `{const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(text)}],'preset.json',{type:'application/json'}));const el=document.querySelector('${q}');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const save = async () => {
    await press(".savePreset");
    await until(
      () =>
        read(
          'document.querySelector(".savePreset").disabled&&!document.querySelector(".presetList i")',
        ),
      "预设未保存",
    );
  };
  const close = async () => {
    editor.close();
    await until(() => editor.isDestroyed(), "预设窗口未关闭");
  };
  const choice = '[aria-label="读稿重点选项"]',
    lengthChoice = '[aria-label="回复篇幅选项"]';
  const selected = (q) => read(`document.querySelector('${q}').selectedIndex`);
  await press(".editBlocks");
  assert(!(await exists(".promptGroup,.groupTarget")));
  await press(".addPreset");
  await input("#presetName", "雾港 · 写作与校对");
  assert(!(await exists(".promptGroup,.groupTarget")));
  await screenshot(editor, "docs/groups-empty.png");
  async function makeGroup(name, mode, items) {
    await press(".addGroup");
    await input('[aria-label="分组名称"]', name);
    await press(`[data-mode="${mode}"]`);
    await press(".submitGroup");
    for (const label of items) {
      await press('.promptGroup:last-child [title="组内新增条目"]');
      await input(
        '.promptGroup:last-child .promptBlock:last-child [aria-label="条目名称"]',
        label,
      );
    }
  }
  await makeGroup("读稿重点", "互斥", ["环境", "时间", "地理"]);
  assert.equal(await value(choice), "");
  assert.equal(
    await read('document.querySelectorAll(".promptGroup .promptBlock").length'),
    3,
  );
  await input(
    ".promptBlock:first-of-type textarea",
    "环境示例：保留场景中的环境声。",
  );
  await read(
    `{const el=document.querySelector('[aria-label="条目正文文件"]');el.click=()=>{};true}`,
  );
  await press('.promptBlock:nth-of-type(2) [title="载入条目正文"]');
  await upload(
    '[aria-label="条目正文文件"]',
    JSON.stringify({
      prompts: [
        { name: "环境", content: "未选的样例" },
        {
          name: "时间 · 修订",
          role: "assistant",
          enabled: true,
          content: "时间示例：核对每一处时间线索。",
        },
      ],
      extensions: { script: "never" },
    }),
  );
  await input('[aria-label="筛选文件条目"]', "时间");
  await press(".useBlockText");
  assert.equal(await value(choice), "");
  await input(
    ".promptBlock:last-child textarea",
    "地理示例：检查渡口的地理位置。",
  );
  await select(choice, 1);
  await select(choice, 2);
  assert.deepEqual(
    await read(
      `[...document.querySelectorAll('.promptBlock [aria-label="启用条目"]')].map(e=>e.checked)`,
    ),
    [false, true, false],
  );
  await fit();
  await read('document.querySelector(".presetEditor").scrollTop=0;true');
  await screenshot(editor, "docs/groups-choice.png");
  await press(".foldGroup");
  await makeGroup("回复篇幅", "互斥", ["精简", "详细"]);
  await input(
    ".promptBlock:first-of-type textarea",
    "精简示例：先用一句话说清结论。",
  );
  await input(".promptBlock:last-child textarea", "详细示例：按章节梳理证据。");
  await select(lengthChoice, 1);
  assert.equal(await selected(choice), 2);
  await press('[title="回复篇幅"]');
  await press(".addGroup");
  await input('[aria-label="分组名称"]', "线索检查");
  await press('[data-mode="联动"]');
  await press(".submitGroup");
  const link = '.promptGroup[data-kind="联动"]';
  for (const [label, text] of [
    ["检查开始", "本轮请核对下列线索。"],
    ["检查结束", "最后列出仍待核实的细节。"],
  ]) {
    await press(link + ' [title="组内新增条目"]');
    await input(
      link + ' .promptBlock:last-child [aria-label="条目名称"]',
      label,
    );
    await input(link + " .promptBlock:last-child textarea", text);
  }
  await select(link + ' .promptBlock:last-child [aria-label="注入位置"]', 3);
  await select(link + ' .promptBlock [aria-label="适用任务"]', 2);
  assert.equal(
    await value(link + ' .promptBlock:last-child [aria-label="适用任务"]'),
    "对话",
  );
  await press(link + ' .promptBlock [aria-label="启用条目"]');
  assert(!(await exists(link + " input:checked")));
  await press(link + " .flipGroup");
  assert.equal(
    await read(`document.querySelectorAll('${link} input:checked').length`),
    2,
  );
  await press(link + " .foldGroup");
  await press(".addGroup");
  await input('[aria-label="分组名称"]', "读稿偏好");
  await press(".submitGroup");
  await press(".addBlock");
  await input('.promptBlock [aria-label="条目名称"]', "保留悬念");
  await input(".promptBlock textarea", "作者未揭晓的内容，标为待确认。");
  await select(".promptBlock .groupTarget", 4);
  await read('document.querySelector(".presetEditor").scrollTop=0;true');
  await pause();
  await screenshot(editor, "docs/groups-overview.png");
  await press(".presetInspect");
  const preview = await read(
    'document.querySelector(".promptSequence").innerText',
  );
  assert.match(preview, /时间示例/);
  assert.doesNotMatch(preview, /环境示例|地理示例|未选的样例/);
  assert.match(preview, /检查结束/);
  const beforeInspect = payloads.length;
  await press(".tokenAnalysis > summary");
  await read(
    `Array.from(document.querySelectorAll('.tokenSection')).find(e=>e.querySelector('.tokenLabel').textContent.includes('线索检查')).querySelector('summary').click()`,
  );
  await pause();
  const visibleTokens = await read(
    `document.querySelector('.tokenAnalysis').textContent`,
  );
  assert.match(visibleTokens, /预设占用.*Token/);
  assert.match(visibleTokens, /检查开始/);
  assert.match(visibleTokens, /检查结束/);
  assert.doesNotMatch(visibleTokens, /环境|地理|详细/);
  assert.equal(beforeInspect, payloads.length);
  await screenshot(editor, "docs/tokens-preset.png");
  await press(".previewHead button");
  await save();
  const oldRequests = payloads.length;
  const showHistory = async () => {
    await press(".openPresetHistory");
    await until(
      () => exists('.presetVersions [aria-label="快照名称"]'),
      "未打开预设历史",
    );
  };
  const capture = async (label) => {
    await input('[aria-label="快照名称"]', label);
    await press(".takeSnapshot");
    await until(
      () =>
        read(
          `document.querySelector('[aria-label="恢复来源"]')?.selectedOptions[0]?.textContent.includes('${label}')`,
        ),
      "快照未保存",
    );
  };
  const closeHistory = () => press('[aria-label="关闭预设历史"]');
  await showHistory();
  await capture("雾港 · 初始读稿规则");
  await closeHistory();
  assert(!(await exists(".presetList i")));
  await press('[title="读稿重点"]');
  assert(!(await exists(".presetList i")));
  const timeText = ".promptGroup .promptBlock:nth-of-type(2) textarea";
  const priorText = await value(timeText);
  await input(timeText, "时间示例：按事件发生的先后排序，并列出原文依据。");
  await input(
    ".promptBlock:first-of-type textarea",
    "环境示例：保留场景中的环境声，补充风向变化。",
  );
  await showHistory();
  await capture("雾港 · 修改中的版本");
  await closeHistory();
  assert(await exists(".presetList i"));
  await save();
  await showHistory();
  await select('[aria-label="恢复来源"]', 2);
  await select('[aria-label="对比版本"]', 2);
  assert(!(await exists(".restorePart")));
  await select('[aria-label="对比版本"]', 0);
  await read(
    `Array.from(document.querySelectorAll('.revisionHead button:first-child')).find(e=>e.innerText.includes('时间')).click()`,
  );
  await pause();
  assert(await exists(".revisionSides mark"));
  await fit();
  await screenshot(editor, "docs/preset-history.png");
  await read(
    `Array.from(document.querySelectorAll('.revisionHead')).find(e=>e.innerText.includes('时间')).querySelector('.restorePart').click()`,
  );
  await pause();
  await press(".applyRevision");
  assert.equal(await value(timeText), priorText);
  assert.match(await value(".promptBlock:first-of-type textarea"), /风向变化/);
  assert(await exists(".presetList i"));
  await save();
  await close();
  editor = await open();
  await press(".editBlocks");
  await showHistory();
  await select('[aria-label="恢复来源"]', 3);
  await press(".restoreAll");
  await press(".applyRevision");
  assert(await exists(".presetList i"));
  await save();
  await press('[title="读稿重点"]');
  assert.doesNotMatch(
    await value(".promptBlock:first-of-type textarea"),
    /风向变化/,
  );
  assert.equal(payloads.length, oldRequests);
  await press(".promptBlock .promptPrivacy");
  await save();
  assert(await exists('.promptPrivacy[aria-pressed="true"]'));
  await press(".exportPreset");
  await fit();
  await screenshot(editor, "docs/preset-share.png");
  const jsonPreview = () =>
    read('document.querySelector(".shareFile").textContent');
  await press(".previewShare");
  assert.doesNotMatch(await jsonPreview(), /环境示例/);
  await press(".previewShare");
  await press(".shareTools button:last-child");
  assert(await exists(".saveShare:disabled"));
  await press(".shareTools button:first-of-type");
  await press('[aria-label="选择分组「回复篇幅」"]');
  await press('[aria-label="导出「检查结束」"]');
  await press(".shareFilters label:first-child input");
  await press(".previewShare");
  const selectedFile = await jsonPreview();
  assert.doesNotMatch(selectedFile, /环境示例|地理示例|回复篇幅|检查结束/);
  assert.match(selectedFile, /时间示例/);
  const partialPath = path.join(app.getPath("appData"), "selection.json");
  const previous = dialog.showSaveDialog;
  try {
    dialog.showSaveDialog = async () => ({ filePath: partialPath });
    await press(".saveShare");
    await until(() => fs.existsSync(partialPath), "选择性导出失败");
    assert.equal(fs.readFileSync(partialPath, "utf8"), selectedFile);
  } finally {
    dialog.showSaveDialog = previous;
  }
  assert(!(await exists(".presetList i")));
  await press(".exportPreset");
  await press(".shareFilters label:nth-child(2) input");
  await press(".previewShare");
  const empty = JSON.parse(await jsonPreview()).preset;
  assert.equal(empty.system, "");
  assert.equal(empty.blocks.length, 7);
  assert(empty.blocks.every((b) => b.text === "" && !b.enabled));
  await press('[aria-label="关闭导出"]');
  await press(".promptBlock .promptPrivacy");
  await save();
  editor.setSize(720, 570);
  await pause();
  await fit();
  await screenshot(editor, "node_modules/.cache/loreweaver/groups-narrow.png");
  const original = dialog.showSaveDialog;
  const dest = path.join(app.getPath("appData"), "groups.json");
  dialog.showSaveDialog = async () => ({ filePath: dest });
  try {
    await press(".exportPreset");
    await fit();
    await screenshot(editor, "node_modules/.cache/loreweaver/share-narrow.png");
    await press(".saveShare");
    await until(() => fs.existsSync(dest), "导出分组失败");
  } finally {
    dialog.showSaveDialog = original;
  }
  const raw = fs.readFileSync(dest, "utf8");
  const exported = JSON.parse(raw);
  assert.equal(exported.version, 2);
  assert.deepEqual(
    exported.preset.groups.map((g) => [g.name, g.mode, g.expanded]),
    [
      ["读稿重点", "互斥", true],
      ["回复篇幅", "互斥", false],
      ["线索检查", "联动", false],
      ["读稿偏好", "普通", true],
    ],
  );
  assert.equal(exported.preset.blocks.length, 8);
  assert(!raw.includes("never"));
  assert.doesNotMatch(raw, /初始读稿规则|修改中的版本|风向变化/);
  await close();
  const ask = async (message) => {
    const before = payloads.length;
    await toolInput(chat, ".talkInput", message);
    await clickTool(chat, ".talkSend");
    await until(() => payloads.length > before, "未收到测试对话");
    await until(
      () => toolRun(chat, '!!document.querySelector(".talkSend")'),
      "测试对话未完成",
    );
    return payloads.at(-1).messages[0].content;
  };
  const sent = await ask("讨论渡口。");
  assert.match(sent, /时间示例/);
  assert.match(sent, /精简示例/);
  assert.doesNotMatch(sent, /详细示例/);
  assert.match(sent, /本轮请核对/);
  assert.match(sent, /最后列出仍待核实/);
  assert.doesNotMatch(sent, /环境示例|地理示例/);
  editor = await open();
  await press(".editBlocks");
  assert.equal(
    await read(`document.querySelector('${choice}').selectedIndex`),
    2,
  );
  await select(choice, 0);
  assert.equal(await selected(lengthChoice), 1);
  await save();
  await close();
  const independent = await ask("讨论灯塔。");
  assert.match(independent, /精简示例/);
  assert.doesNotMatch(independent, /时间示例|详细示例/);
  editor = await open();
  await press(".editBlocks");
  await select(lengthChoice, 0);
  await save();
  await close();
  assert.doesNotMatch(
    await ask("讨论钟声。"),
    /时间示例|环境示例|地理示例|精简示例|详细示例/,
  );
  editor = await open();
  await upload(".presetFiles input", raw);
  assert.deepEqual(
    await read(
      `[...document.querySelectorAll('.foldGroup')].map(btn=>[btn.title,btn.getAttribute('aria-expanded')])`,
    ),
    [
      ["读稿重点", "true"],
      ["回复篇幅", "false"],
      ["线索检查", "false"],
      ["读稿偏好", "true"],
    ],
  );
  assert.equal(await selected(lengthChoice), 1);
  assert.equal(
    await read(`document.querySelector('${choice}').selectedIndex`),
    2,
  );
  await press(".flatToggle");
  assert.equal(
    await read(`document.querySelectorAll('.promptBlock').length`),
    8,
  );
  await press(".flatToggle");
  await read("window.confirm=()=>true;true");
  await press(link + ' [title="编辑分组"]');
  await press(".dissolveGroup");
  assert.equal(
    await read('document.querySelectorAll(".promptGroup").length'),
    3,
  );
  await save();
  await close();
  chat.close();
  console.log(
    "提示词分组专项通过：互斥、联动、分组移动、单条文本载入、编排预览、保存重开、导入导出、关闭后请求核对。",
  );
};
