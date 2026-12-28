const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { dialog } = require("electron");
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
  current,
}) {
  const id = "book-" + randomUUID();
  const ms = (lines) => ({
    text: lines.join("\n"),
    body: {
      type: "doc",
      content: lines.map((t) => ({
        type: "paragraph",
        content: t ? [{ type: "text", text: t }] : [],
      })),
    },
  });
  const repeated = "河上没有风。";
  const lines = [
    repeated,
    "林初把那枚铜扣搁在窗台上。铜扣边缘磨得发亮，背面刻着两个小字。",
    "“你还记得从前的渡口吗？”",
    repeated,
    "周伯没答话。远处的钟楼响了一声，停了很久，才接着响第二声。",
    "她握紧手里的票，第一次看清了背面那个熟悉的名字。",
    "“等第三声。”老人说。",
  ];
  const b = {
    id,
    title: "雾港纪事 · 渡口",
    index: 0,
    volumes: [
      { id: "v1", title: "第一卷　夜航" },
      { id: "v2", title: "第二卷　归途" },
    ],
    tools: { outline: "作者私密大纲" },
    chapters: Array.from({ length: 18 }, (_, i) => ({
      id: "c" + i,
      volume: i < 8 ? "v1" : "v2",
      title:
        ["第一章　旧信", "第二章　渡口", "第三章　回声"][i] ??
        `第${i + 1}章　灯影`,
      ...ms(i === 0 ? lines : [`第${i + 1}章的潮水渐渐退了。`, ...lines]),
      ...(i === 0
        ? { rough: ms(["粗稿尚未决定。"]), stage: "已定稿", sealed: true }
        : {}),
      ...(i === 8 ? { stage: "已定稿" } : {}),
    })),
  };
  await run(`window.desk.save('${id}',${JSON.stringify(JSON.stringify(b))})`);
  await run(
    `{const preset={...window.desk.prompts('${id}').presets[0],id:'fixture-${id}',name:'预设演练-${id}',system:'私人测试正文',privateBase:['通用']};window.desk.prompts('${id}',{action:'save',preset})}`,
  );
  const read = () => run(`window.desk.load().books.find(c=>c.id==='${id}')`);
  const open = async () => {
    const loaded = new Promise((resolve) =>
      wc.once("did-finish-load", resolve),
    );
    wc.reload();
    await loaded;
    await pause();
    await run(
      `window.confirm=()=>true;[...document.querySelectorAll('.openBook')].find(e=>e.innerText.includes('${b.title}')).click()`,
    );
    await pause();
  };
  const choose = async (label, val) => {
    await run(
      `{const s=document.querySelector('[aria-label="${label}"]');s.value=${JSON.stringify(val)};s.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await pause();
  };
  const selectText = async (i, a, n) => {
    await run(
      `{const p=document.querySelector('.readLeaf[data-chapter="c0"] p[data-p="${i}"]');const r=document.createRange();r.setStart(p.firstChild,${a});r.setEnd(p.firstChild,${a + n});getSelection().removeAllRanges();getSelection().addRange(r);p.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));true}`,
    );
    await pause();
  };
  const n = chats.length;
  await open();
  await click(".openReading");
  await click(".readStart");
  assert.equal(await run('document.querySelectorAll(".readLeaf").length'), 7);
  assert.equal(
    await run(
      '!!document.querySelector(".continuousRead [contenteditable=true]")',
    ),
    false,
  );
  await selectText(3, 0, repeated.length);
  await click(".readAnnotate");
  await toolInput(win, '[aria-label="通读批注"]', "第二次出现的句子要核对。");
  await screenshot(win, "docs/reader-note.png");
  await click(".readSave");
  await until(
    () => run('!!document.querySelector(".readLeaf p[data-p=\\"3\\"] mark")'),
    "未标注重复原文的第二处",
  );
  const a = (await read()).chapters[0];
  assert.equal(
    a.body.content[3].content[0].marks[0].attrs.memo,
    "第二次出现的句子要核对。",
  );
  assert(!a.body.content[0].content[0].marks);
  assert.equal(a.text, lines.join("\n"));
  assert.equal(a.sealed, true);
  await selectText(1, 3, 4);
  await click(".readBookmark");
  assert.equal(
    (await read()).chapters[0].body.content[1].content[1].marks[0].attrs.kind,
    "书签",
  );
  await click('[title="收起批注"]');
  await screenshot(win, "docs/continuous-reading.png");
  await click(".readLook");
  await click(".showReadingNotes");
  assert.equal(
    await run('document.querySelectorAll(".readerFlow mark").length'),
    0,
  );
  await run(
    `[...document.querySelectorAll('.readControls button')].find(e=>e.innerText==='夜间').click()`,
  );
  await pause();
  await choose("阅读行距", "2.25");
  await screenshot(win, "docs/reader-settings.png");
  await click(".readLook");
  await run(
    `document.querySelector('.readerFlow').scrollTop=document.querySelector('.readerFlow').scrollHeight;true`,
  );
  await until(
    () => run('!!document.querySelector(".readLeaf[data-chapter=c10]")'),
    "滚动时没有加载后续章节",
  );
  await choose("通读目录", "c8");
  await until(
    () => run('document.querySelector(".readBottom select").value==="c8"'),
    "无法切到第二卷",
  );
  await click(".readNext");
  assert.equal(
    await run('document.querySelector(".readBottom select").value'),
    "c9",
  );
  await click(".readPrev");
  await run(`document.querySelector('.readerFlow').scrollTop+=140;true`);
  await pause();
  await click(".readClose");
  assert.equal((await read()).index, 0);
  await click(".back");
  await open();
  await click(".openReading");
  assert.match(
    await run('document.querySelector(".ednSummary").innerText'),
    /第9章/,
  );
  await click(".readResume");
  assert.equal(
    await run('document.querySelector(".readBottom select").value'),
    "c8",
  );
  assert.equal(
    await run('document.querySelector(".continuousRead").dataset.theme'),
    "夜间",
  );
  await click(".readEdit");
  assert.equal(
    await run(
      'document.querySelector(".chapterChip[data-active=true]").dataset.id',
    ),
    "c8",
  );
  await click(".navBack");
  assert.equal(
    await run(
      'document.querySelector(".chapterChip[data-active=true]").dataset.id',
    ),
    "c0",
  );
  await click(".openReading");
  await click(".ednLine .ednSwitch button:last-child");
  assert(!(await run('!!document.querySelector(".readResume")')));
  await click(".readStart");
  assert.match(
    await run('document.querySelector(".readerFlow").innerText'),
    /粗稿尚未决定/,
  );
  assert.doesNotMatch(
    await run('document.querySelector(".readerFlow").innerText'),
    /铜扣/,
  );
  await click(".readClose");
  const saved = dialog.showSaveDialog,
    question = dialog.showMessageBox,
    folder = dialog.showOpenDialog;
  const dest = path.join(
    require("electron").app.getPath("appData"),
    "edition-test",
  );
  fs.mkdirSync(dest, { recursive: true });
  try {
    dialog.showSaveDialog = async () => ({ canceled: true });
    dialog.showOpenDialog = async () => ({ filePaths: [dest] });
    await click(".openPublish");
    await click('.editionDialog [data-scope="range"]');
    await choose("起始章节", "c8");
    await choose("结束章节", "c1");
    assert(await run('document.querySelector(".publishNow").disabled'));
    await choose("起始章节", "c0");
    await choose("结束章节", "c8");
    await click(".onlyFinals");
    await click(".publishNow");
    assert.equal(fs.readdirSync(dest).length, 0);
    for (const ext of ["txt", "md", "html", "docx", "epub"]) {
      const target = path.join(dest, "sample." + ext);
      dialog.showSaveDialog = async () => ({ filePath: target });
      await choose("导出格式", ext);
      if (ext === "epub") await screenshot(win, "docs/export-book.png");
      await click(".publishNow");
      await until(
        () => fs.existsSync(target) && fs.statSync(target).size > 0,
        "导出失败 " + ext,
      );
      assert(!(await run('!!document.querySelector(".ednWarn")')));
      if (["docx", "epub"].includes(ext))
        assert.equal(fs.readFileSync(target).readUInt32LE(), 0x04034b50);
      else {
        const data = fs.readFileSync(target, "utf8");
        assert.match(data, /第9章/);
        assert.doesNotMatch(
          data,
          /第二章　渡口|第二次出现|粗稿尚未决定|作者私密大纲/,
        );
      }
    }
    await choose("导出格式", "txt");
    await click('[data-option="notes"]');
    await click('[data-option="split"]');
    await click(".publishNow");
    await until(
      () => run('!!document.querySelector(".ednSaved")'),
      "没有分章导出",
    );
    const dir = path.join(
      dest,
      fs
        .readdirSync(dest)
        .find((n) => fs.statSync(path.join(dest, n)).isDirectory()),
    );
    const files = fs.readdirSync(dir).sort();
    assert.equal(files.length, 2);
    assert.match(
      fs.readFileSync(path.join(dir, files[0]), "utf8"),
      /第二次出现的句子要核对/,
    );
    // A project always includes both manuscripts and the complete directory.
    const projectFile = path.join(dest, "雾港.mtw");
    await choose("导出格式", "mtw");
    assert(
      await run(
        `!document.querySelector('.onlyFinals,.ednChecks,.ednBounds') && document.querySelector('.projectSummary').textContent.includes('18 章')`,
      ),
    );
    await choose("导出格式", "txt");
    assert(
      await run(
        `document.querySelector('.onlyFinals').checked && document.querySelector('[data-option="split"]').checked`,
      ),
    );
    await choose("导出格式", "mtw");
    assert(
      await run('!document.querySelector(".projectPreset input").checked'),
    );
    await click(".projectPreset input");
    const attached = path.join(dest, "附带.mtw");
    const items = (file) =>
      JSON.parse(require("node:zlib").gunzipSync(fs.readFileSync(file))).items;
    dialog.showSaveDialog = async () => ({ filePath: attached });
    await click(".publishNow");
    await until(() => fs.existsSync(attached), "未保存附带预设的 MTW");
    assert.match(
      Buffer.from(
        items(attached).find((i) => i.name === "prompts.json").body,
        "base64",
      ).toString(),
      /私人测试正文/,
    );
    await click(".projectPreset input");
    assert(await run('!document.querySelector(".ednSaved")'));
    dialog.showSaveDialog = async () => ({ canceled: true });
    await click(".publishNow");
    assert(!fs.existsSync(projectFile));
    await screenshot(win, "docs/project-export.png");
    dialog.showSaveDialog = async (_, o) => {
      assert.deepEqual(o.filters[0].extensions, ["mtw"]);
      assert.match(o.defaultPath, /\.mtw$/);
      return { filePath: projectFile };
    };
    await click(".publishNow");
    await until(
      () => run('!!document.querySelector(".ednSaved")'),
      "MTW 文件未保存",
    );
    assert(fs.statSync(projectFile).size > 0);
    assert(!items(projectFile).some((i) => i.name === "prompts.json"));
    await click('[aria-label="关闭范围设置"]');
    await click(".back");
    const before = await read();
    const count = () => run("window.desk.load().books.length");
    const initial = await count();
    const legacyFile = path.join(dest, "兼容旧版.lw");
    fs.copyFileSync(projectFile, legacyFile);
    dialog.showOpenDialog = async (_, o) => {
      assert.deepEqual(o.filters[0].extensions, ["mtw", "lw"]);
      return { filePaths: [legacyFile] };
    };
    dialog.showMessageBox = async () => ({ response: 0 });
    await click('[data-nav="imports"]');
    await click(".importProject");
    assert.equal(await count(), initial);
    dialog.showMessageBox = async () => ({ response: 1 });
    await run(`window.alert=s=>window.lastNotice=s;true`);
    await click(".importProject");
    await until(
      async () => (await count()) === initial + 1,
      "MTW 导入未添加作品",
    );
    const copy = await run(
      `window.desk.load().books.find(b=>b.title===${JSON.stringify(b.title + "（导入）")})`,
    );
    assert(copy && copy.id !== id);
    assert.equal(
      await run(`window.desk.prompts('${copy.id}').activeId`),
      "default",
    );
    assert.equal(
      await run(`window.desk.prompts('${id}').activeId`),
      `fixture-${id}`,
    );
    assert.deepEqual(copy.chapters, before.chapters);
    assert.deepEqual(copy.tools, before.tools);
    assert.deepEqual(await read(), before);
    assert(
      await run(
        `window.desk.versions('${copy.id}').length>0 && window.desk.versions('${copy.id}').every(v=>window.desk.version('${copy.id}',v.key)?.id==='${copy.id}')`,
      ),
    );
    await run(
      `[...document.querySelectorAll('.openBook')].find(e=>e.innerText.includes('（导入）')).click()`,
    );
    await pause();
    assert(
      await run(`document.querySelector('.book').value.endsWith('（导入）')`),
    );
    console.log("MTW PROJECT PASS");
  } finally {
    dialog.showMessageBox = question;
    dialog.showSaveDialog = saved;
    dialog.showOpenDialog = folder;
  }
  assert.equal(n, chats.length);
  await click(".back");
  console.log("EDITION PASS", dest);
};
