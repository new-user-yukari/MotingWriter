const { BrowserWindow, dialog } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async function (login, base, payloads) {
  const wait = (n = 130) => new Promise((r) => setTimeout(r, n));
  async function until(f, label) {
    for (let n = 0; n < 90; n++) {
      if (await f()) return;
      await wait(65);
    }
    throw Error("教程检查失败 " + label);
  }
  const run = (w, code) => w.webContents.executeJavaScript(code);
  async function click(w, selector) {
    await run(w, `document.querySelector('${selector}').click();true`).catch(
      (e) => {
        throw Error(selector + " " + e);
      },
    );
    await wait();
  }
  async function fill(w, q, value, element = "HTMLInputElement") {
    await run(
      w,
      `{const t=document.querySelector('${q}');Object.getOwnPropertyDescriptor(${element}.prototype,'value').set.call(t,${JSON.stringify(value)});t.dispatchEvent(new Event('input',{bubbles:true}));true}`,
    );
    await wait();
  }
  async function capture(w, name) {
    w.show();
    w.focus();
    await wait(260);
    const shot = await w.webContents.capturePage();
    assert(!shot.isEmpty());
    fs.writeFileSync("docs/" + name + ".png", shot.toPNG());
  }
  const visible = async (title) => {
    let w;
    await until(() => {
      w = BrowserWindow.getAllWindows().find(
        (b) => b.isVisible() && b.getTitle().includes(title),
      );
      return w;
    }, title);
    await wait();
    return w;
  };
  await until(() => login.isVisible(), "首次登录");
  // The shared test fixture has a legacy library. Use the second, fresh account for the welcome screen.
  const { shelf } = await require("./smokeAccounts.cjs")(login, base, false);
  assert(!(await run(shelf, "!!document.querySelector('.mtWelcome')")));
  await click(shelf, ".accountToggle");
  await run(
    shelf,
    `setTimeout(()=>document.querySelector('[data-account="switch"]').click(),15);true`,
  );
  await until(() => shelf.isDestroyed(), "旧书库退出");
  const sign = await visible("本地账号");
  await click(sign, ".authToggle");
  await fill(sign, "[name=username]", "舟舟");
  await fill(sign, "[name=password]", "writing-demo");
  await fill(sign, "[name=confirm]", "writing-demo");
  await run(
    sign,
    `setTimeout(()=>document.querySelector('.acctPrimary').click(),15);true`,
  );
  const w = await visible("我的书架");
  assert(await run(w, "!!document.querySelector('.mtWelcome[open]')"));
  const account = JSON.parse(
    fs.readFileSync(path.join(base, "accounts.json"), "utf8"),
  ).accounts[1];
  const folder = path.join(base, "users", account.id),
    readBook = () =>
      JSON.parse(
        fs.readFileSync(
          path.join(folder, "practice-v1", "manuscript", "book.json"),
          "utf8",
        ),
      );
  const practice = path.join(folder, "practice-v1");
  assert(!fs.existsSync(practice));
  await capture(w, "tutorial-welcome");
  const before = await run(w, "JSON.stringify(window.desk.load().books)");
  const balance = await run(w, "JSON.stringify(window.desk.author().data)");
  await click(w, ".mtWelcomeChoice");
  const p = await visible("教程练习");
  const step = async (win, n) => {
    await until(
      () =>
        run(win, `document.querySelector('.mtCoach')?.dataset.step==='${n}'`),
      "step " + n,
    );
    await wait();
  };
  await step(p, 0);
  assert.equal(readBook().chapters.length, 6);
  await capture(p, "tutorial-practice");
  await click(p, ".mtCoachBottom button:last-child");
  await step(p, 1);
  await click(p, 'aside nav button[title="新建章节"]');
  await step(p, 2);
  await run(
    p,
    `document.querySelector('.ProseMirror').focus(); document.execCommand('insertText',false,'林初看见了灯车。')`,
  );
  await step(p, 3);
  await fill(
    p,
    ".chapterOutline textarea",
    "林初的回信",
    "HTMLTextAreaElement",
  );
  await step(p, 4);
  await click(p, ".manuscriptSwitch button:last-child");
  await step(p, 5);
  await click(p, ".manuscriptSwitch button:first-child");
  p.setSize(960, 620);
  await wait(230);
  await run(
    p,
    `document.querySelector('.ProseMirror').focus();document.execCommand('selectAll')`,
  );
  await wait();
  await run(
    p,
    `document.querySelector('.ProseMirror').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`,
  );
  await wait();
  await click(p, ".context button");
  assert(
    await run(
      p,
      `['section [aria-label=正文批注]','.outlined'].every(q=>{let el=document.querySelector(q),r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})`,
    ),
    "引导卡挡住批注操作",
  );
  await fill(
    p,
    "section [aria-label=正文批注]",
    "练习批注",
    "HTMLTextAreaElement",
  );
  await click(p, ".outlined");
  await step(p, 6);
  await run(p, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'F1'}))`);
  await wait();
  await click(p, ".mtResume");
  await step(p, 6);
  p.close();
  await until(() => p.isDestroyed(), "保存练习");
  assert.equal(readBook().chapters.length, 7);
  assert(JSON.stringify(readBook()).includes("练习批注"));
  await run(w, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'F1'}))`);
  const g = await visible("教程中心");
  await until(
    () => run(g, `document.querySelector('.start')?.textContent==='继续练习'`),
    "续学按钮",
  );
  await capture(g, "tutorial-center");
  await fill(g, "input", "伏笔");
  assert(
    await run(
      g,
      `document.querySelector('[data-course="plot"]').getAttribute('aria-pressed')==='true'`,
    ),
  );
  await click(g, ".articleLink");
  assert(
    await run(
      g,
      `document.querySelector('article h2').textContent.includes('伏笔')&&document.querySelector('article img').naturalWidth>0`,
    ),
  );
  assert(
    await run(
      g,
      `document.querySelector('.articlePractice').textContent.includes('伏笔回收')`,
    ),
  );
  await click(g, ".readAction");
  await click(g, "nav button:first-child");
  await click(g, ".start");
  const a = await visible("教程练习");
  await step(a, 6);
  for (const [id, n] of [
    ["lore", 7],
    ["history", 8],
  ]) {
    await click(a, `[data-tool="${id}"]`);
    await until(() => a.getChildWindows().some((c) => c.isVisible()), id);
    a.getChildWindows()
      .find((c) => c.isVisible())
      .close();
    await step(a, n);
  }
  await click(a, ".openPublish");
  await click(a, '[aria-label="关闭范围设置"]');
  await step(a, 9);
  a.close();
  await until(() => a.isDestroyed() && g.isVisible(), "返回教程中心");
  await wait();
  assert.deepEqual(await run(g, `window.tutorial('status')`), {
    exists: true,
    step: 9,
  });
  async function startLesson(id, n = 0) {
    await click(g, `[data-course="${id}"]`);
    await click(g, ".start");
    const writer = await visible("教程练习");
    await step(writer, n);
    if (!n) {
      await click(writer, ".mtCoachBottom button:last-child");
      await step(writer, 1);
    }
    return writer;
  }
  async function openPracticeTool(writer) {
    await click(writer, ".mtOpenCourse");
    await until(
      () => writer.getChildWindows().some((b) => b.isVisible()),
      "练习工具",
    );
    const tool = writer.getChildWindows().find((b) => b.isVisible());
    await until(
      () => run(tool, "!!document.querySelector('.practiceHint')"),
      "工具窗口提示",
    );
    return tool;
  }
  async function finishLesson(writer, id, n) {
    await step(writer, n);
    await click(writer, ".mtCoachBottom button:last-child");
    await step(writer, n + 1);
    writer.close();
    await until(() => writer.isDestroyed() && g.isVisible(), "回到中心 " + id);
    await wait();
    assert.deepEqual(await run(g, `window.tutorial('status','${id}')`), {
      exists: true,
      step: n + 1,
    });
  }
  async function chooseChapter(tool, label, chapter) {
    await run(
      tool,
      `{const el=document.querySelector('[aria-label="${label}"]');el.value=[...el.options].find(o=>o.textContent.includes('${chapter}')).value;el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await wait();
  }
  async function replace(writer, needle, substitute) {
    await run(
      writer,
      `{const ed=document.querySelector('.ProseMirror');ed.focus();const walker=document.createTreeWalker(ed,NodeFilter.SHOW_TEXT);let text;while(text=walker.nextNode())if(text.textContent.includes('${needle}'))break;const first=text.textContent.indexOf('${needle}');getSelection().setBaseAndExtent(text,first,text,first+'${needle}'.length);true}`,
    );
    await wait();
    await run(
      writer,
      `document.execCommand('insertText',false,'${substitute}')`,
    );
    await wait();
  }
  {
    const book = await startLesson("plot");
    const tool = await openPracticeTool(book);
    await click(tool, ".advanceHook");
    await chooseChapter(tool, "所在章节", "第三章");
    await fill(tool, '[aria-label="事件名称"]', "票根露出缺口");
    await click(tool, ".savePlotEvent");
    await step(book, 2);
    await until(
      () =>
        run(
          tool,
          `document.querySelector('.practiceHint').dataset.goal==='resolve'`,
        ),
      "剧情提示跟随",
    );
    await capture(tool, "tutorial-plot");
    await click(tool, ".resolveHook");
    await chooseChapter(tool, "所在章节", "第六章");
    await fill(tool, '[aria-label="事件名称"]', "两枚铜扣相合");
    await click(tool, ".savePlotEvent");
    await step(book, 3);
    tool.close();
    await wait();
    await finishLesson(book, "plot", 3);
    console.log("PLOT COURSE PASS");
  }
  {
    const book = await startLesson("cast");
    const tool = await openPracticeTool(book);
    await click(tool, '[data-cast="认知账本"]');
    await chooseChapter(tool, "回看章节", "第三章");
    await click(tool, ".newChange");
    await fill(tool, '[aria-label="变化项目"]', "船长姓名");
    await fill(
      tool,
      '[aria-label="人物变化内容"]',
      "沈砚",
      "HTMLTextAreaElement",
    );
    await click(tool, ".saveCast");
    await step(book, 2);
    tool.close();
    await wait();
    await replace(book, "沈砚", "船长");
    await finishLesson(book, "cast", 3);
    console.log("CAST COURSE PASS");
  }
  {
    let book = await startLesson("memory");
    let tool = await openPracticeTool(book);
    await fill(
      tool,
      '[aria-label="剧情摘要"]',
      "第二声钟后岸灯移动，缆绳未解。",
      "HTMLTextAreaElement",
    );
    await step(book, 1);
    await click(tool, ".memorySave");
    await step(book, 2);
    tool.close();
    await wait();
    book.close();
    await until(() => book.isDestroyed() && g.isVisible(), "中断候选记忆");
    await wait();
    book = await startLesson("memory", 2);
    tool = await openPracticeTool(book);
    await until(
      () =>
        run(
          tool,
          `document.querySelector('[aria-label="剧情摘要"]').value.includes('岸灯')`,
        ),
      "找回候选稿",
    );
    await capture(tool, "tutorial-memory");
    await click(tool, ".confirmMemory");
    await step(book, 3);
    tool.close();
    await wait();
    await finishLesson(book, "memory", 3);
    console.log("MEMORY COURSE PASS");
  }
  {
    const book = await startLesson("repair");
    let tool = await openPracticeTool(book);
    await click(tool, ".openReviewDesk");
    await click(tool, ".addReviewRound");
    await fill(tool, '[aria-label="轮次名称"]', "核对重复描写");
    await click(tool, ".saveRound");
    await step(book, 2);
    tool.close();
    await wait();
    await replace(
      book,
      "窗缝里灌进一阵冷风，桌角那盏煤油灯偏了偏，贴着玻璃烧出一线黑烟。",
      "灯芯噼啪一响，几粒炭灰落在信上。",
    );
    await step(book, 3);
    tool = await openPracticeTool(book);
    await click(tool, ".openReviewDesk");
    await click(tool, '[aria-label^="本轮完成「第六章"]');
    await step(book, 4);
    tool.close();
    await wait();
    await finishLesson(book, "repair", 4);
    console.log("REPAIR COURSE PASS");
  }
  async function enterDemo(id, n = 0) {
    await click(g, `[data-course="${id}"]`);
    await click(g, ".start");
    const writer = await visible("教程练习");
    await step(writer, n);
    assert.equal(await run(writer, "window.desk.usage().calls"), 0);
    return writer;
  }
  async function selectDemo(tool, selector) {
    await run(
      tool,
      `{const el=document.querySelector('${selector}');el.selectedIndex=1;el.dispatchEvent(new Event('change',{bubbles:true}));true}`,
    );
    await wait();
  }
  async function askDemo(tool, question = "林初能确定船已经离岸了吗？") {
    await fill(tool, ".talkInput", question, "HTMLTextAreaElement");
    await click(tool, ".talkSend");
    await until(
      () =>
        run(
          tool,
          `document.body.innerText.includes('【教学演示 · 预写回复】')`,
        ),
      "预写回复",
    );
  }
  async function endDemo(book, id, n) {
    assert.equal(await run(book, "window.desk.usage().calls"), 0);
    assert(
      !fs.existsSync(
        path.join(folder, "practice-v1-" + id, "manuscript", "model.json"),
      ),
    );
    await finishLesson(book, id, n);
  }
  {
    const book = await enterDemo("model");
    await click(book, ".demoConfig");
    assert(
      await run(
        book,
        `document.querySelector('input[name=key]').disabled&&document.querySelector('input[name=url]').readOnly&&document.querySelector('.modelSave button.primary').disabled`,
      ),
    );
    await click(book, ".fetchModels");
    await selectDemo(book, '[aria-label="可用模型"]');
    await click(book, ".testModel");
    await capture(book, "tutorial-connect");
    await click(book, ".modelSave button.primary");
    await step(book, 1);
    const tool = await openPracticeTool(book);
    await click(tool, '.talkChecks [data-fixed="本章细纲"] input');
    await step(book, 2);
    await fill(
      tool,
      ".talkInput",
      "林初能确定船已经离岸了吗？",
      "HTMLTextAreaElement",
    );
    await wait(330);
    await click(tool, '.talkUsage [title="查看完整发送内容"]');
    assert(
      await run(
        tool,
        `document.querySelector('.talkModal').innerText.includes('本章细纲')`,
      ),
    );
    await click(tool, '.talkModal [title="关闭"]');
    await askDemo(tool);
    await step(book, 3);
    assert(
      await run(
        tool,
        `document.querySelector('.replyUsage').innerText.includes('不消耗 Token')`,
      ),
    );
    await capture(tool, "tutorial-discussion");
    tool.close();
    await wait();
    await endDemo(book, "model", 3);
    console.log("DEMO CHAT PASS");
  }
  {
    let book = await enterDemo("create");
    let tool = await openPracticeTool(book);
    await click(tool, ".modes button:last-child");
    await click(tool, ".generate");
    await step(book, 1);
    let draft = await visible("AI 创作预览");
    const first = await run(
      draft,
      `document.querySelector('.draftSingle textarea').value`,
    );
    assert.equal(
      await run(
        book,
        `document.querySelector('.ProseMirror').textContent.includes('第二声钟还没落尽')`,
      ),
      true,
    );
    draft.close();
    tool.close();
    await wait();
    book.close();
    await until(() => book.isDestroyed() && g.isVisible(), "创作续学");
    await wait();
    book = await enterDemo("create", 1);
    tool = await openPracticeTool(book);
    await click(tool, ".modes button:last-child");
    await click(tool, ".previewDraft");
    draft = await visible("AI 创作预览");
    assert.equal(
      await run(draft, `document.querySelector('.draftSingle textarea').value`),
      first,
    );
    await click(draft, ".regenerate");
    await step(book, 2);
    await selectDemo(draft, '[aria-label="对比版本"]');
    await step(book, 3);
    await capture(draft, "tutorial-compare");
    const second = await run(
      draft,
      `document.querySelector('.draftSingle textarea').value`,
    );
    assert.notEqual(first, second);
    assert.equal(
      await run(draft, `document.querySelector('.sourceText').textContent`),
      first,
    );
    await click(draft, ".applyDraft");
    await step(book, 4);
    assert.equal(
      await run(book, `document.querySelector('.ProseMirror').textContent`),
      second.replaceAll("\n", ""),
    );
    tool.close();
    await wait();
    await endDemo(book, "create", 4);
    console.log("DEMO DRAFT PASS");
  }
  {
    const book = await enterDemo("prompt"),
      tool = await openPracticeTool(book);
    await askDemo(tool, "渡船已经开了吗？");
    await step(book, 1);
    await click(tool, '[title="管理提示词预设"]');
    const preset = await visible("提示词预设");
    await click(preset, ".copyPreset");
    const system = await run(
      preset,
      "document.querySelector('#systemPrompt').value",
    );
    await fill(
      preset,
      "#systemPrompt",
      system + "\n事实和推测分段。",
      "HTMLTextAreaElement",
    );
    await step(book, 1);
    await capture(preset, "tutorial-prompt");
    await click(preset, ".savePreset");
    await step(book, 2);
    preset.close();
    await wait();
    await askDemo(tool, "渡船已经开了吗？");
    await step(book, 3);
    assert(await run(tool, "document.body.innerText.includes('灯可能在移动')"));
    await capture(tool, "tutorial-replies");
    tool.close();
    await wait();
    await endDemo(book, "prompt", 3);
    console.log("DEMO PROMPT PASS");
  }
  await capture(g, "tutorial-courses");
  assert.equal(readBook().chapters.length, 7);
  assert.equal(
    await run(w, "JSON.stringify(window.desk.load().books)"),
    before,
  );
  assert.equal(
    await run(w, "JSON.stringify(window.desk.author().data)"),
    balance,
  );
  assert.equal(payloads.length, 0);
  const oldDialog = dialog.showMessageBox;
  try {
    dialog.showMessageBox = async () => ({ response: 0 });
    await run(g, `window.tutorial('remove')`);
    assert.equal(readBook().chapters.length, 7);
    dialog.showMessageBox = async () => ({ response: 1 });
    await run(g, `window.tutorial('reset','cast')`);
    assert.deepEqual(await run(g, `window.tutorial('status','cast')`), {
      exists: true,
      step: 0,
    });
    assert.deepEqual(await run(g, `window.tutorial('status','memory')`), {
      exists: true,
      step: 4,
    });
    assert.equal(readBook().chapters.length, 7);
    await run(g, `window.tutorial('reset')`);
    assert.equal(readBook().chapters.length, 6);
    await run(g, `window.tutorial('remove')`);
    assert(!fs.existsSync(practice));
  } finally {
    dialog.showMessageBox = oldDialog;
  }
  g.close();
  await wait();
  await click(w, ".tutorialEntry");
  const reopened = await visible("教程中心");
  assert(
    await run(
      reopened,
      "document.querySelector('footer').textContent.includes('1 /')",
    ),
  );
  const waitArticle = (win, id) =>
    until(
      () =>
        run(win, `!!document.querySelector('article[data-article="${id}"]')`),
      "文章 " + id,
    );
  await click(reopened, "nav button:nth-last-child(2)");
  assert.equal(
    await run(reopened, "document.querySelectorAll('.articleLink').length"),
    9,
  );
  await capture(reopened, "tutorial-leisure");
  for (const id of [
    "author",
    "room",
    "market",
    "contracts",
    "fishing",
    "serial",
    "wallet",
    "press",
    "cards",
  ]) {
    await click(reopened, `.articleLink[data-article="${id}"]`);
    await waitArticle(reopened, id);
    assert(
      await run(
        reopened,
        "document.querySelector('article img').naturalWidth>0",
      ),
    );
    await click(reopened, ".return");
  }
  await fill(reopened, "input", "ＢＴＣ 钱包");
  assert.equal(
    await run(
      reopened,
      `document.querySelector('.articleLink')?.dataset.article`,
    ),
    "wallet",
  );
  await run(
    reopened,
    `document.querySelector('input').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter'}))`,
  );
  await waitArticle(reopened, "wallet");
  await click(reopened, ".return");
  assert.equal(
    await run(reopened, `document.querySelector('input').value`),
    "ＢＴＣ 钱包",
  );
  await fill(reopened, "input", "没有这篇文章xyz");
  await click(reopened, ".noArticles button");
  await capture(reopened, "tutorial-search");
  assert.equal(
    await run(w, "JSON.stringify(window.desk.author().data)"),
    balance,
  );
  reopened.close();
  await wait();
  await click(w, '[data-nav="author"]');
  await click(w, '[data-help="author"]');
  assert(await run(w, "!!document.querySelector('.mtHelpBox:popover-open')"));
  await capture(w, "tutorial-help");
  await click(w, ".mtHelpBox:popover-open button");
  const topic = await visible("教程中心");
  await waitArticle(topic, "author");
  await click(w, '[data-nav="town"]');
  await click(w, '[data-town="5"]');
  await run(w, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'F1'}))`);
  await waitArticle(topic, "contracts");
  await click(w, '[data-town="6"]');
  await click(w, '[data-help="wallet"]');
  await click(w, ".mtHelpBox:popover-open button");
  await waitArticle(topic, "wallet");
  await click(w, '[data-nav="models"]');
  await click(w, ".usageButton");
  await click(w, '[data-help="tokens"]');
  await click(w, ".mtHelpBox:popover-open button");
  await waitArticle(topic, "tokens");
  await click(w, '[title="关闭用量"]');
  assert.equal(
    BrowserWindow.getAllWindows().filter((child) =>
      child.getTitle().includes("教程中心"),
    ).length,
    1,
  );
  assert.equal(payloads.length, 0);
  await click(w, '[data-nav="home"]');
  await click(w, ".primary.add");
  await fill(w, "input[name=title]", "临时教程检查");
  await click(w, "form .actions .primary");
  await click(w, ".openBook");
  await click(w, '[data-tool="plot"]');
  const plot = await visible("剧情管理");
  plot.setSize(760, 540);
  await wait(180);
  await click(plot, '[data-help="plot"]');
  assert(
    await run(
      plot,
      `(()=>{const rect=document.querySelector('.mtHelpBox:popover-open').getBoundingClientRect();return rect.x>=0&&rect.y>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight})()`,
    ),
  );
  await click(plot, ".mtHelpBox:popover-open button");
  await waitArticle(topic, "plot");
  plot.close();
  await wait();
  await run(w, `window.desk.openTool('chat')`);
  const chat = await visible("AI 助手");
  await run(
    chat,
    `window.dispatchEvent(new KeyboardEvent('keydown',{key:'F1'}))`,
  );
  await waitArticle(topic, "model");
  await click(chat, ".modes button:last-child");
  await click(chat, '[data-help="create"]');
  await click(chat, ".mtHelpBox:popover-open button");
  await waitArticle(topic, "create");
  await click(chat, ".modes button:first-child");
  await click(chat, ".samplingToggle");
  await click(chat, '[data-help="sampling"]');
  assert(
    await run(chat, `!!document.querySelector('.mtHelpBox:popover-open')`),
  );
  await click(chat, ".mtHelpBox:popover-open button");
  await waitArticle(topic, "sampling");
  assert.equal(
    await run(w, `document.querySelector('.book').value`),
    "临时教程检查",
  );
  assert.equal(payloads.length, 0);
  console.log("GUIDE HELP AND SEARCH PASS");
  console.log("TUTORIAL PASS");
};
