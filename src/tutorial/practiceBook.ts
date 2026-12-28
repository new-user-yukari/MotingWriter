import { isDemoCourse } from "./tutorialDemo";
import type { Course } from "./tutorial";
import type { Book, Manuscript } from "../library/shelf";
import { emptyChange } from "../story/cast";
import { emptyEvent, emptyPlot } from "../story/plot";
import { memoryScopes } from "../story/memory";

// Build fresh IDs for each copy so references survive normal chapter editing.
export function practiceBook(course: Course = "basic"): Book {
  const uuid = () => crypto.randomUUID();
  function manuscript(text: string, memo?: string): Manuscript {
    return {
      text,
      body: {
        type: "doc",
        content: text.split("\n").map((line, i) => ({
          type: "paragraph",
          content: [
            {
              type: "text",
              text: line,
              ...(memo && i === 1
                ? {
                    marks: [
                      {
                        type: "note",
                        attrs: {
                          uid: uuid(),
                          kind: "待核对",
                          done: false,
                          memo,
                        },
                      },
                    ],
                  }
                : {}),
            },
          ],
        })),
      },
    };
  }
  const volumes = ["第一卷　退潮", "第二卷　回灯"].map((title) => ({
    id: uuid(),
    title,
  }));
  const story = [
    [
      "第一章　雨中来信",
      "林初把一封湿透的信摊在炉边。信上只有一行字，落款却是三年前淹死的姐姐。\n「今晚过河，别数钟声。看灯。」\n信封里滚出一粒铜扣，边缘有个三角形的缺口。她摸了摸自己的袖子。小时候，母亲给她们做过一对。",
      "让信和铜扣同时出现，暂时不解释缺口。",
      "林初收到姐姐的来信，信中附有铜扣。",
      "姐姐究竟还活着吗？",
    ],
    [
      "第二章　名簿",
      "渡口挂着一块木牌。第一声钟收票，第二声钟抽板，第三声钟解缆。\n第二声钟还没落尽，岸上的灯便向后退去。\n「沈砚，船怎么开了？」林初抓住船长的衣袖。\n船长指了指水面。系缆的麻绳还松松地搭在石桩上。",
      "用岸灯制造离岸错觉。林初此时还不知道船长真名。",
      "岸灯在第二声钟后移动，缆绳仍在。",
      "核对渡口的夜航规矩。",
    ],
    [
      "第三章　旧船票",
      "第三声钟响过，船长才解开绳子。林初翻过票根，背面盖着一枚长方形的红印。\n直到这时，她才第一次知道船长叫沈砚。\n「这印是你刻的？」她问。船长摇头，把灯芯拨低了一寸。「阿禾刻的。她刻反了一个字。」",
      "揭开船长身份，留下与姐姐有关的物证。",
      "林初从票根上得知船长的名字。",
      "回头找找第二章里过早出现的称呼。",
    ],
    [
      "第四章　空灯房",
      "守灯人不在。林初推开门，墙上的值夜表还停在姐姐失踪的那个月。\n窗缝里灌进一阵冷风，桌角那盏煤油灯偏了偏，贴着玻璃烧出一线黑烟。\n地板下传来一阵有节奏的铁链声。",
      "听见绞盘运转，但还看不见它。",
      "林初在灯房听见地板下的铁链声。",
    ],
    [
      "第五章　岸在行走",
      "沈砚掀开地板，带她沿着铁梯下到水边。对岸的灯一盏接一盏地亮了起来。\n那些灯全装在一条贴着河堤走的窄轨车上。第二声钟响，车就沿着铁轨往上游去，给夜船照出暗礁的位置。\n林初终于明白，那时动的是岸灯。",
      "用灯车回收第二章的伏笔。",
      "岸灯随窄轨车移动，渡船遵守了夜航规矩。",
    ],
    [
      "第六章　回信",
      "林初回到灯房，拧开墨水瓶。\n窗缝里灌进一阵冷风，桌角那盏煤油灯偏了偏，贴着玻璃烧出一线黑烟。\n那粒铜扣安静地躺在信纸上。她把笔尖悬在纸上半晌，写下「阿禾」，又划掉，改成了「姐姐」。",
      "留一封未写完的回信。试写铜扣的来历。",
      "林初准备给姐姐回信。",
      "这段描写和第四章重复了。试着改写。",
    ],
  ];
  const chapters = story.map(([title, text, outline, , memo], i) => ({
    id: uuid(),
    volume: volumes[Math.floor(i / 3)].id,
    title,
    ...manuscript(text, memo),
    rough: manuscript(outline),
  }));
  const [first, second, third, , fifth] = chapters;
  const people = [
    ["林初", "邮局的分信员，想查清姐姐失踪的原因。"],
    ["沈砚", "夜渡的船长，认识从前的守灯人。"],
    ["阿禾", "林初的姐姐，三年前失踪。"],
  ].map(([title, content]) => ({ id: uuid(), title, content }));
  const lines = ["夜渡疑云", "失踪的姐姐"].map((name, i) => ({
    name,
    id: uuid(),
    note: i ? "追查铜扣的来历" : "查清钟声与岸灯的关系",
    color: i ? ("靛蓝" as const) : ("松绿" as const),
    done: !i,
  }));
  const hook = {
    ...emptyEvent(second.id, "埋设"),
    title: "第二声钟后的岸灯",
    quote: story[1][1].split("\n")[1],
    lines: [lines[0].id],
    day: "1",
    clock: "20:00",
    place: "雾港渡口",
    actors: ["林初", "沈砚"],
    due: fifth.id,
    truth: "移动的是灯车。",
  };
  const book: Book = {
    id: "book",
    title: "雾港纪事",
    index: 0,
    volumes,
    chapters,
    tools: Object.fromEntries(
      chapters.map((c, i) => ["outline-" + c.id, story[i][2]]),
    ),
    collections: {
      people,
      world: [
        {
          id: uuid(),
          title: "夜航规矩",
          content: "第一声钟收票，第二声钟抽板，第三声钟解缆。",
        },
      ],
      ideas: [],
    },
    plot: {
      ...emptyPlot(),
      lines,
      events: [
        {
          ...emptyEvent(first.id, "埋设"),
          title: "缺了一角的铜扣",
          day: "1",
          clock: "18:10",
          place: "邮局",
          actors: ["林初"],
          lines: [lines[1].id],
        },
        hook,
        {
          ...emptyEvent(fifth.id, "回收"),
          title: "窄轨上的灯车",
          day: "1",
          clock: "21:00",
          place: "灯房",
          actors: ["林初", "沈砚"],
          parent: hook.id,
          lines: lines.map((l) => l.id),
        },
      ],
    },
    cast: {
      version: 1,
      pending: [],
      changes: [
        {
          ...emptyChange(people[0].id, first.id, "关系"),
          target: people[2].id,
          value: "姐妹",
          stamp: "",
        },
        {
          ...emptyChange(people[0].id, second.id, "认知"),
          key: "船长姓名",
          way: "不知情",
          value: "只知道他是船长",
          stamp: "",
        },
        {
          ...emptyChange(people[0].id, third.id, "认知"),
          key: "船长姓名",
          value: "沈砚",
          source: "票根背面的红印",
          stamp: "",
        },
      ],
    },
  };
  const scopes = memoryScopes(book).filter((s) => s.kind === "chapter");
  for (const row of book.cast!.changes)
    row.stamp = scopes.find((s) => s.key === "chapter:" + row.chapter)!.stamp;
  book.memories = Object.fromEntries(
    scopes.map((s, i) => [
      s.key,
      { confirmed: { stamp: s.stamp, fields: { 剧情摘要: story[i][3] } } },
    ]),
  );
  if (course === "cast") {
    book.index = 1;
    book.cast!.changes = book.cast!.changes.filter(
      (c) => c.chapter !== third.id,
    );
  } else if (course === "memory") {
    book.index = 1;
    delete book.memories["chapter:" + second.id];
  } else if (course === "plot" || course === "repair") book.index = 5;
  if (isDemoCourse(course)) book.index = 1;
  return book;
}
