const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
module.exports = async ({
  until,
  fanCalls,
  fanURL,
  win,
  nav,
  run,
  click,
  pause,
  shot,
  choose,
  reload,
  toolInput,
}) => {
  const real = Date.now,
    base = Date.UTC(2027, 7, 5, 4),
    hour = 3600000;
  const key = "book-" + randomUUID(),
    fixture = {
      id: key,
      title: "雾港纪事 · 灯塔来信",
      index: 0,
      volumes: [{ id: "v", title: "归航" }],
      chapters: ["迟来的邮船", "深水航标", "海雾散去之前", "最后一盏灯"].map(
        (title, i) => {
          const text =
            `远处传来第${i + 1}声汽笛，江面上的灯火随之亮了起来。\n“你看清信上的日期了吗？”\n`.repeat(
              65 + i,
            );
          return {
            id: "part" + i,
            volume: "v",
            title,
            text,
            body: {
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text }] },
              ],
            },
            rough: { text: "这句粗稿不得进入连载", body: { type: "doc" } },
          };
        },
      ),
    };
  const jump = async (at) => {
    Date.now = () => at;
    await reload();
    await run(`Date.now=()=>${at};true`);
    await nav("serial");
  };
  const data = () => run("window.desk.author().data.town");
  const series = async () =>
    (await data()).serials?.find((s) => s.book === key);
  const tab = (name) => click(`[data-serial="${name}"]`);
  const fit = async () =>
    assert(
      await run(
        'document.querySelector(".shelfMain").scrollWidth<=document.querySelector(".shelfMain").clientWidth && document.body.scrollWidth<=innerWidth',
      ),
      "连载布局横向溢出",
    );
  const save = () =>
    run(
      `window.desk.save('${key}',${JSON.stringify(JSON.stringify(fixture))})`,
    );
  const original = () =>
    run(`window.desk.load().books.find(b=>b.id==='${key}')`);
  try {
    win.setSize(1360, 984);
    await run(
      `window.desk.configure(${JSON.stringify(fanURL)},'local-fans-test','')`,
    );
    assert(await save());
    await jump(base);
    const untouched = await original();
    await choose("连载作品", key);
    await toolInput(win, '[aria-label="连载笔名"]', "林晚舟");
    await choose("连载题材", "0");
    await shot("serial-debut");
    await run("window.confirm=()=>false;true");
    await click(".serialPost");
    assert(!(await series()));
    await run("window.confirm=()=>true;true");
    await click(".serialPost");
    assert.equal((await series()).pen, "林晚舟");
    await jump(base + 25 * hour);
    await tab("更新章节");
    await choose("待发布章节", "part1");
    await click('[data-access="1"]');
    await shot("serial-update");
    await click(".serialPost");
    await jump(base + 50 * hour);
    await tab("更新章节");
    await click('[data-access="1"]');
    await click(".serialPost");
    await jump(base + 75 * hour);
    let completed = await series();
    assert.equal(completed.episodes.length, 3);
    assert(completed.episodes.every((e) => e.through === 5));
    assert.doesNotMatch(JSON.stringify(completed), /粗稿不得|江面上的灯火/);
    assert.deepEqual(await original(), untouched);
    assert.equal(fanCalls.length, 0);
    await shot("serial-readers");
    const showFans = async () => {
      await run(
        `document.querySelector('.serialReactions').scrollIntoView({block:'center'});true`,
      );
      await pause();
    };
    await click(".serialList button:last-child");
    await click(".fanPrepare");
    assert.equal(fanCalls.length, 0);
    await click(".fanActions button:first-child");
    assert.equal(fanCalls.length, 0);
    await click(".fanPrepare");
    await click(".fanGenerate");
    await until(
      () => run('!!document.querySelector(".fanPosts")'),
      "首章评论未生成",
    );
    assert.equal(fanCalls.length, 1);
    assert.deepEqual(fanCalls[0].earlier, []);
    assert.doesNotMatch(
      JSON.stringify(fanCalls[0]),
      /粗稿不得|第2声|第3声|第4声/,
    );
    await click(".replyFan");
    await toolInput(win, '[aria-label="作者回复"]', "作者回复隐藏线索");
    await click(".fanReply button");
    assert.equal(fanCalls.length, 1);
    await until(
      () => run('!!document.querySelector(".writerComment")'),
      "首章作者回复未保存",
    );
    await click(".serialList button:first-of-type");
    await click(".fanPrepare");
    assert(
      await run(
        'document.querySelector(".fanPreview").innerText.includes("Token")',
      ),
    );
    await showFans();
    await shot("serial-fan-preview");
    await click(".fanGenerate");
    await until(
      () => run('!!document.querySelector(".fanChild")'),
      "读者回复未出现",
    );
    assert.equal(fanCalls.length, 2);
    assert.equal(fanCalls[1].earlier.length, 2);
    assert.match(JSON.stringify(fanCalls[1]), /我在意信上的日期/);
    assert.doesNotMatch(
      JSON.stringify(fanCalls[1]),
      /粗稿不得|第4声|作者回复隐藏线索/,
    );
    assert.equal(
      await run("window.desk.usage().recent[0].task"),
      "连载读者评论",
    );
    assert.equal(await run("window.desk.usage().recent[0].total"), 2230);
    await click(".replyFan");
    await toolInput(
      win,
      '[aria-label="作者回复"]',
      "再读一遍第一章的船期，也许会有新发现。",
    );
    await click(".fanReply button");
    await until(
      () => run('!!document.querySelector(".writerComment")'),
      "本章作者回复未保存",
    );
    await showFans();
    await shot("serial-fans");
    await click(".fanGuide summary");
    await run(
      'document.querySelector(".fanGuide").scrollIntoView({block:"center"});true',
    );
    await pause();
    await shot("serial-fan-memory");
    await jump(base + 75 * hour);
    completed = await series();
    assert.equal(completed.episodes[2].discussion.posts.length, 4);
    assert.equal(completed.episodes[2].discussion.replies.length, 1);
    assert.equal(fanCalls.length, 2);
    assert(await run('!document.querySelector(".fanPrepare")'));
    assert.deepEqual(await original(), untouched);
    await tab("原创出版");
    await shot("serial-submit");
    await click(".serialSubmit");
    assert(
      await run(
        'document.querySelector(".pressStudio").innerText.includes("本社原创")',
      ),
    );
    await shot("serial-studio");
    await click(".pressPublish");
    assert.equal((await data()).press.books.at(-1).original.count, 3);
    assert.deepEqual(await original(), untouched);
    fixture.chapters[2].text = "另一个版本的正文";
    fixture.chapters[2].body.content[0].content[0].text =
      fixture.chapters[2].text;
    assert(await save());
    await jump(base + 80 * hour);
    assert(
      await run(
        'document.querySelector(".serialDetail").innerText.includes("已修改")',
      ),
    );
    assert.deepEqual(await series(), completed);
    win.setSize(960, 640);
    await pause();
    await fit();
    await shot("serial-narrow");
    await showFans();
    await fit();
    await shot("serial-fans-narrow");
    await tab("更新章节");
    await fit();
    await click(".serialPost");
    assert.equal((await series()).episodes.length, 4);
    await tab("原创出版");
    await fit();
    await click(".serialToPress");
    assert(
      await run(
        'document.querySelector(".pressSales").innerText.includes("雾港纪事")',
      ),
    );
    await click(".ipGo");
    assert(
      await run(
        'document.querySelector(".ipDesk").innerText.includes("林晚舟")',
      ),
    );
    await fit();
    await jump(base + 108 * hour);
    const all = await series();
    await jump(base);
    assert.deepEqual(await series(), all);
    assert.equal((await data()).press.books.at(-1).original.count, 3);
    assert.equal(fanCalls.length, 2);
    console.log("SERIAL FANS PASS");
  } finally {
    Date.now = real;
    win.setSize(1320, 840);
    await reload();
  }
  console.log("SERIAL PASS");
};
