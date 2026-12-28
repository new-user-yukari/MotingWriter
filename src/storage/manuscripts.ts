import { draw, dayMs } from "../market/worldV2";
import { TownError } from "../market/contracts";

// These public inputs are part of the v1 receipts. No user books or author data.
const themes = [
  [
    "悬疑",
    "雾港",
    "证词",
    "一桩旧案重审前夕，档案员收到三份笔迹相同的证词，落款却相隔了整整四十年。",
    "密室",
    "来信",
    "最后一位旅客退房后，旅店每天都会收到一封从楼上寄来的信。",
  ],
  [
    "奇幻",
    "浮岛",
    "灯塔",
    "替浮岛点灯的少年发现，灯光每亮一夜，海图上就会消失一座岛。",
    "群星",
    "渡口",
    "少女摆渡亡灵已有百年。冬至这晚，她第一次碰见了比自己年长的乘客。",
  ],
  [
    "科幻",
    "行星",
    "回声",
    "深空探测器发回的最后一组信号，来自地球上尚未建成的发射站。",
    "轨道",
    "记忆",
    "在记忆可以寄存的年代，太空站的保管员发现一段无人认领的童年。",
  ],
  [
    "生活",
    "临海",
    "食堂",
    "歇业在即的小店只剩下最后一本赊账簿。店主决定沿着上面的地址逐家送一顿晚饭。",
    "南城",
    "花店",
    "一对多年未见的姐妹继承了母亲的花店，账本里还压着一张跨越十年的订单。",
  ],
  [
    "历史",
    "长安",
    "残卷",
    "年轻的修书匠从残页的夹层里拆出一份军报，史书上的大捷有了另一种解释。",
    "边关",
    "驿路",
    "战事平息后，老驿卒带着一封迟到了二十年的家书，沿旧道寻找故人。",
  ],
  [
    "武侠",
    "落雪",
    "孤刀",
    "江湖上最负盛名的铸刀师封炉那天，一名不懂武功的客人来求他熔掉最后一把刀。",
    "江南",
    "镖局",
    "江湖传言这趟镖无人能保。新任镖头拆开木箱，里面只有一张自己的画像。",
  ],
] as const;
const otherStories = [
  [
    [
      "潮声",
      "暗号",
      "旧码头要拆了，打更人却坚持说，每晚有人在用废弃的雾笛向他求救。",
    ],
    [
      "北岸",
      "倒影",
      "一卷洗迟了十年的胶片，拍下了昨天才建成的桥。摄影师决定找回当年的同行者。",
    ],
    [
      "静巷",
      "租客",
      "一位租客失踪了。房东翻出六份租约，才知道整栋公寓一直只住着一个人。",
    ],
    [
      "钟楼",
      "访客",
      "塔钟停摆的四分钟里，有人替整条街的店主都结清了债。唯一的目击者从未出过门。",
    ],
  ],
  [
    [
      "云间",
      "旧梦",
      "城里的人把噩梦装进陶罐埋在地下。一个春天过去，罐子全都开了花。",
    ],
    [
      "山海",
      "书信",
      "年轻的信使接到一份委托，要将写着旧国国名的信送去一座会行走的山。",
    ],
    [
      "长夜",
      "龙骨",
      "月亮坠海后，木匠决定用城墙下的龙骨造一艘能驶上天空的船。",
    ],
    [
      "霜林",
      "契约",
      "为了留住雪中的村庄，猎人每年都要拿一段回忆向林中精灵续租冬天。",
    ],
  ],
  [
    [
      "天穹",
      "雨季",
      "火星上第一次下雨的时候，站长收到了一份来自海底的天气报告。",
    ],
    [
      "荒星",
      "花园",
      "勘探队在一颗荒星上发现了地球已灭绝的花。每一朵都刻着同一艘飞船的编号。",
    ],
    [
      "深空",
      "乘客",
      "航程已过半，世代飞船突然多出了一位乘客。他说他来自终点。",
    ],
    [
      "日落",
      "信标",
      "太阳熄灭前的最后一班列车上，乘务员决定为一座早已撤空的小站停车。",
    ],
  ],
  [
    [
      "河畔",
      "戏台",
      "退休的木工和逃课的少年约好，在老街拆迁前，给外婆的皮影戏搭最后一次台。",
    ],
    [
      "街角",
      "照相馆",
      "不愿再拍婚礼的摄影师回到小镇，专门替没赶上毕业照的人补拍合影。",
    ],
    [
      "榕树街",
      "修理铺",
      "父亲去世后，女儿想清掉修理铺的旧货。来取收音机的街坊却都坐下听完了一整场球赛。",
    ],
    [
      "小镇",
      "夜班车",
      "末班车停运前的一周，司机每天晚开五分钟，等一位总在车上写信的老人。",
    ],
  ],
  [
    ["汴河", "船票", "漕运中断的那一年，一名船娘受托将半船书版送到江南去。"],
    [
      "西岭",
      "盐引",
      "一场大雪封住商道，押运官盐的队伍中，只有最年轻的账房知道货已经换过一次。",
    ],
    [
      "洛阳",
      "石碑",
      "都城将迁，奉命为旧城刻碑的石匠在碑背悄悄刻下了百户平民的名字。",
    ],
    [
      "关山",
      "家谱",
      "失散的两支族人隔着新划的边境修谱。往来抄本中，同一位祖先有了两个截然不同的结局。",
    ],
  ],
  [
    [
      "寒江",
      "剑谱",
      "一册武林争抢的剑谱落在船夫手里。他一眼便看出，那是一张十年前的水路图。",
    ],
    [
      "松崖",
      "师门",
      "掌门退隐后，七名弟子同时收到他的挑战书。比武的地方是他们初次相遇的破庙。",
    ],
    [
      "风谷",
      "侠客",
      "少年赶到决斗场时，两位名动江湖的高手正在替山下的村民抢收麦子。",
    ],
    [
      "剑阁",
      "茶客",
      "十年无人拔出的名剑被当作茶棚的门闩。一个雨夜，有位过路人轻轻推开了门。",
    ],
  ],
] as const;
const prefixes = [
  "昨日",
  "午夜",
  "春日",
  "无声",
  "旧时",
  "白夜",
  "长夏",
  "遥远的",
  "消失的",
  "第七号",
  "遗落的",
  "最后的",
];
const surnames = [..."林谢温周顾方陆沈许叶李柳"],
  names = ["知遥", "青禾", "迟", "南枝", "照川", "问舟", "一白", "怀安"];
const traits = ["慢热", "细致", "大胆", "随性"];
function writer(index: number) {
  const roll = (key: string, n: number) =>
    draw(`press/author/${key}`, index) % n;
  return {
    name:
      surnames[index % surnames.length] +
      names[Math.floor(index / surnames.length)],
    craft: 44 + roll("craft", 54),
    idea: 42 + roll("idea", 56),
    fame: 8 + Math.floor(index / 24) * 20 + roll("fame", 24),
    steady: 38 + roll("steady", 59),
    specialty: roll("genre", themes.length),
    trait: traits[roll("trait", traits.length)],
  };
}
function contributor(period: number, tier: number) {
  const roll = (key: string, n: number) =>
    draw(`press/v1/${tier}/${key}`, period) % n;
  const author = writer(tier * 24 + roll("author", 24));
  return { author, roll };
}
// Pick the three genres without replacement. Looking up just one manuscript
// still gives the same result as opening the full inbox for that day.
function assignedGenre(period: number, tier: number) {
  const taken = new Set<number>();
  for (let i = 0; i <= tier; i++) {
    const { author, roll } = contributor(period, i);
    let genre = roll("match", 3)
      ? author.specialty
      : roll("other", themes.length);
    while (taken.has(genre)) genre = (genre + 1) % themes.length;
    if (i === tier) return genre;
    taken.add(genre);
  }
  throw new TownError("稿件类型无效。");
}
export const postingDay = (at: number) => Math.floor(at / dayMs);
export const rightsId = (round: number) => `rights-${round}`;
export const dailyIds = (day: number) => [0, 1, 2].map((i) => `ms-${day}-${i}`);
export function manuscript(id: string) {
  const match =
    typeof id === "string" &&
    /^(?:rights-(-?\d+)|ms-(-?\d+)-([012]))$/.exec(id);
  if (!match) throw new TownError("找不到这份稿件。");
  const rights = match[1] !== undefined,
    period = Number(match[1] ?? match[2]),
    tier = rights ? 3 : Number(match[3]);
  if (
    !Number.isSafeInteger(period) ||
    Math.abs(period) > 400000000 ||
    (rights ? rightsId(period) : dailyIds(period)[tier]) !== id
  )
    throw new TownError("稿件编号无效。");
  const { author, roll } = contributor(period, tier);
  const genre = rights ? author.specialty : assignedGenre(period, tier);
  const [category, place, noun, intro, alt, altNoun, altIntro] = themes[genre];
  const stories = [
    [place, noun, intro],
    [alt, altNoun, altIntro],
    ...otherStories[genre],
  ] as const;
  const [setting, subject, summary] = stories[roll("story", stories.length)];
  const title = [
    setting + "的" + subject,
    prefixes[roll("prefix", prefixes.length)] + subject,
    setting + "纪事",
    "重返" + setting,
    setting + "以北",
    "再见，" + setting,
  ][roll("title", 6)];
  const length = 6 + tier * 3 + roll("length", tier ? 12 : 5);
  const rating =
    Math.round((author.craft + author.idea) / 2) +
    (genre === author.specialty ? 4 : -5);
  const note =
    rating >= 85
      ? "故事和文字都很扎实，有长销潜力。"
      : author.idea >= author.craft
        ? "开篇抓人，中段还需要编辑打磨。"
        : "文字细腻，封面需要突出故事的看点。";
  const risk =
    author.steady < 60
      ? "完成度有波动，建议控制首印。"
      : author.fame < 40
        ? "作者还在积累读者，适合小批量试水。"
        : "有一批固定读者，可以考虑扩大首印。";
  const fee =
    [6, 21, 48, 0][tier] + (rights ? 0 : roll("fee", [3, 12, 20][tier]));
  return {
    id,
    rights,
    tier,
    title,
    genre,
    category,
    length,
    author,
    specialty: themes[author.specialty][0],
    intro: summary as string,
    note: note + risk,
    rating,
    fee,
  };
}
export type Manuscript = ReturnType<typeof manuscript>;
export function rightsLot(round: number) {
  const m = manuscript(rightsId(round));
  return {
    id: m.id,
    name: `《${m.title}》`,
    series: "独家出版权",
    kind: m.genre % 4,
    price: 45 + Math.floor(m.rating / 5),
    manuscript: m,
  };
}
export function termsFor(m: Manuscript) {
  if (m.id.startsWith("own-"))
    return [{ label: "本社原创", advance: 0, royalty: 0 }];
  return m.rights
    ? [{ label: "独家出版权", advance: 0, royalty: 0 }]
    : [
        { label: "低预付", advance: Math.ceil(m.fee * 0.5), royalty: 25 },
        { label: "标准", advance: m.fee, royalty: 14 },
        { label: "低版税", advance: m.fee * 2, royalty: 5 },
      ];
}
