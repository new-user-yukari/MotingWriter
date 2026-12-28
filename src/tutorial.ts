export const lessons = [
  {
    title: "读一封来信",
    target: ".paper",
    text: "这里是《雾港纪事》的练习副本。左边查章节，中间写正文，右边放工具。试着读完来信，猜猜铜扣的来历。练习不计入书架统计，也不会获得墨水。",
  },
  {
    title: "给故事加一章",
    target: 'aside nav button[title="新建章节"]',
    text: "每一卷都有自己的加号。试着点一下，给林初和姐姐留一章相遇的机会。新章会自动打开。",
    event: "chapter",
  },
  {
    title: "写下第一句",
    target: ".paper",
    text: "在章名下方的正文区写一句话。例如「林初把铜扣放在窗口，等灯车经过。」按 Ctrl+S 可以立即保存。",
    event: "body",
  },
  {
    title: "留下本章细纲",
    target: ".chapterOutline",
    text: "在左下方记下本章的转折，比如「第二枚铜扣出现」。每章有自己的细纲，切换章节时会一起切换。",
    event: "outline",
  },
  {
    title: "试试另一种写法",
    target: ".manuscriptSwitch",
    text: "点击「粗稿」。你可以把还没想好的句子放在这里。正文会原样保留，点「正文」随时切回。",
    event: "rough",
  },
  {
    title: "给原文留条批注",
    target: ".paper",
    text: "切回正文，选中几个字，右键选「添加批注」。在右栏写下问题，再点「保存批注」。也可以打开第一章，选一段没有高亮的文字。",
    event: "note",
  },
  {
    title: "认识林初",
    target: '[data-tool="lore"]',
    text: "在右边的工具箱打开「设定」。看看「夜航规矩」和人物卡，试着为林初补一位同行者。关闭工具窗口后继续。",
    event: "lore",
  },
  {
    title: "找回修改前的文字",
    target: '[data-tool="history"]',
    text: "打开「版本历史」，可以预览旧稿、对比改动或找回误删内容。新章刚写好时历史可能还很少。关闭历史窗口后继续。",
    event: "history",
  },
  {
    title: "把书带走",
    target: ".openPublish",
    text: "打开「导出」看看格式。投稿可选 TXT 或 DOCX，带着设定和历史继续写就选 MTW。这里只需看一看，关闭导出窗口即可。整库备份在正式书架的「备份管理」里。",
    event: "export",
  },
] as const;
export type LessonEvent =
  | import("./tutorialDemo").DemoAction
  | Extract<(typeof lessons)[number], { event: string }>["event"];

export type TutorialAction =
  "start" | "restart" | "reset" | "remove" | "status";
export type TutorialState = { exists: boolean; step: number };
export const courseIds = [
  "basic",
  "plot",
  "cast",
  "memory",
  "repair",
  "model",
  "create",
  "prompt",
] as const;
export type Course = (typeof courseIds)[number];
export function isCourse(value: unknown): value is Course {
  return typeof value === "string" && courseIds.some((c) => c === value);
}
export type TutorialMode = {
  welcome: boolean;
  practice: boolean;
  step: number;
  course: Course;
};
export type Goal =
  | "advance"
  | "resolve"
  | "knows"
  | "address"
  | "candidate"
  | "confirmed"
  | "round"
  | "rewrite"
  | "checked";
export type Lesson = {
  title: string;
  target: string;
  text: string;
  event?: LessonEvent;
  goal?: Goal;
  tool?: "cast" | "plot" | "memory" | "notes" | "chat";
  hint?: string;
};
export const courses: Record<
  Course,
  {
    name: string;
    title: string;
    steps: readonly Lesson[];
    minutes: number;
    summary: string;
    result: string;
  }
> = {
  model: {
    name: "AI 对话",
    title: "岸灯退了，船开了吗？",
    minutes: 3,
    summary: "演练接口设置、选择参考资料和讨论剧情。",
    result:
      "正式使用时，填入自己的服务地址、模型名和所需密钥。发送前先核对资料范围，实际请求可能计费。",
    steps: [
      {
        title: "先试一次模型设置",
        target: "aside .demoConfig",
        event: "connected",
        text: "教学演示全程离线。点左下角「模型设置」，获取模型、选中演示模型，再测试并保存。这里不需要真实密钥。",
      },
      {
        title: "只带上必要的资料",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "refs",
        text: "打开 AI 助手，在对话的参考资料中勾选「本章细纲」，保留「本章正文」。",
        hint: "点「资料」展开参考资料，勾选「本章细纲」并保留「本章正文」。已勾选时可取消后再选。",
      },
      {
        title: "问一个有依据的问题",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "reply",
        text: "在对话中输入「林初能确定船已经离岸了吗？」查看发送预览，再发送。",
        hint: "输入「林初能确定船已经离岸了吗？」点「发送预览」核对正文和细纲，关闭预览再发送。",
      },
      {
        title: "回到原文核对",
        target: ".paper",
        text: "示例回复提到了系缆的麻绳。回看第二章，找到这个细节。对话中的建议不会直接改动正文。",
      },
    ],
  },
  create: {
    name: "AI 创作",
    title: "为同一场夜渡写两版",
    minutes: 3,
    summary: "用本章细纲试写，比较两版草稿后再接受。",
    result: "只有你接受的版本会写进练习稿。需要找回原稿时，可以打开版本历史。",
    steps: [
      {
        title: "从细纲试写",
        target: ".chapterOutline",
        tool: "chat",
        event: "draftOne",
        text: "第二章的细纲已经准备好。打开 AI 助手，切换「创作」，保留「细纲生成」，点「开始创作」。",
        hint: "切到右上角「创作」，选「细纲生成」，点「开始创作」。教学演示使用预写短文，目标字数不改变内容。",
      },
      {
        title: "再看另一种写法",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "draftTwo",
        text: "在草稿预览中点「重新生成」。原稿不变，第一版也会保留。若退出过，回到「创作」重新打开预览。",
        hint: "在预览窗口点「重新生成」。如果预览已关闭，回到「创作」点「打开独立预览」。",
      },
      {
        title: "并排比较两版",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "compare",
        text: "在左侧「对比版本」下拉框选择另一版。注意两版中林初判断船有没有动的方式。",
        hint: "在预览左上角下拉框选另一版，对照两段文字。若预览已关闭，到「创作」点「预览与对比版本」。",
      },
      {
        title: "选择要写入的一版",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "acceptDemo",
        text: "右边是准备写入的版本，可以先手动改一句。确认后点接受，只会改动这门课的练习副本。",
        hint: "右侧可编辑或切换要采用的版本。点右下角的接受按钮，把草稿写进练习副本。",
      },
      {
        title: "检查第二章",
        target: ".paper",
        text: "关掉助手，看看刚刚采用的正文。可以按 Ctrl+Z 撤销，也可以通过版本历史回看修改前的文字。",
      },
    ],
  },
  prompt: {
    name: "提示词",
    title: "让回复分清事实和推测",
    minutes: 3,
    summary: "复制一个提示词预设，对比调整前后的回复。",
    result:
      "演示按约定短语切换预写回复。真实模型会根据完整提示词和上下文作答，效果可能不同。",
    steps: [
      {
        title: "先问一次",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "reply",
        text: "打开 AI 助手，在对话里问「渡船已经开了吗？」记住这版回复的结构。",
        hint: "使用内置默认预设，发送「渡船已经开了吗？」看看第一版回复怎样描述岸灯。",
      },
      {
        title: "复制并修改预设",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "preset",
        text: "打开对话的提示词管理，复制当前预设，在「通用提示词」末尾加上「事实和推测分段」，保存并使用。",
        hint: "点提示词预设旁的管理按钮，复制当前预设。在通用提示词末尾加上「事实和推测分段」，点「保存并使用」。",
      },
      {
        title: "再问同一个问题",
        target: ".tabs .demoAssistant",
        tool: "chat",
        event: "verifyPrompt",
        text: "用刚才的预设，再问「渡船已经开了吗？」比较两次回答。",
        hint: "回到对话，用新预设再发「渡船已经开了吗？」本课根据「事实和推测分段」这句指令切换示例。",
      },
      {
        title: "核对表达的变化",
        target: ".paper",
        text: "两次回答都围绕岸灯和麻绳展开，后一次分开列出观察和推测。练习预设只留在本课，不会加入正式账号的预设库。",
      },
    ],
  },
  basic: {
    name: "基础写作",
    title: "写一章《雾港纪事》",
    steps: lessons,
    minutes: 5,
    summary: "跟着一封来信，练习写作、批注和导出。",
    result: "写作、批注和导出的操作都可以在正式书稿里使用。",
  },
  plot: {
    name: "伏笔回收",
    title: "解开铜扣的秘密",
    minutes: 3,
    summary: "为同一条伏笔添加推进和回收事件。",
    result:
      "回到「剧情 → 伏笔」，展开铜扣的记录，就能看到它从埋设到回收的全过程。",
    steps: [
      {
        title: "第一章的铜扣",
        target: ".paper",
        text: "第一章里，林初收到姐姐寄来的铜扣。到了第六章，她终于能用缺口认出姐姐。接下来把这条线索的变化记入剧情。",
      },
      {
        title: "第三章再给一条线索",
        target: '[data-tool="plot"]',
        text: "打开「剧情」，找到「缺了一角的铜扣」，点「记录推进」。把所在章节改为第三章，写下新发现并保存。",
        goal: "advance",
        tool: "plot",
        hint: "在「伏笔」找到铜扣，点「记录推进」。所在章节选第三章，事件名称可填「票根上印着三角缺口」，保存事件。",
      },
      {
        title: "第六章回收伏笔",
        target: '[data-tool="plot"]',
        text: "为同一枚铜扣登记回收事件。选择第六章，写下林初认出姐姐的依据。",
        goal: "resolve",
        tool: "plot",
        hint: "在同一条铜扣伏笔下点「回收」，所在章节选第六章，写下「两枚铜扣的缺口恰好吻合」并保存。若已回收，可展开编辑章节。",
      },
      {
        title: "核对线索",
        target: ".paper",
        text: "看一眼铜扣的「已回收」标记。登记剧情不会改动正文，记得把解谜过程写进小说。",
      },
    ],
  },
  cast: {
    name: "人物认知",
    title: "林初何时知道船长的名字？",
    minutes: 3,
    summary: "沿着认知账本，找出对白里说早了的名字。",
    result:
      "以后遇到角色说漏秘密，可以对比知情章节与台词所在章节，再决定怎样改稿。",
    steps: [
      {
        title: "一个说早了的名字",
        target: ".paper",
        text: "林初在第二章直呼「沈砚」，但第三章她才从船票上知道船长的名字。先补全她的认知账本，再改第二章。",
      },
      {
        title: "补记第三章的发现",
        target: ".paper",
        text: "打开人物动态，在林初的「认知账本」里回看第二章的不知情记录。把「截至」切到第三章，点「记录变化」。知情主题填「船长姓名」，内容写明沈砚。",
        goal: "knows",
        tool: "cast",
        hint: "选林初 → 认知账本。把「截至」切到第三章，再点「记录变化」。知情主题填「船长姓名」，内容写「沈砚」，保存变化。",
      },
      {
        title: "修正第二章的称呼",
        target: ".paper",
        text: "关闭人物窗口，回到第二章正文，把「沈砚，船怎么开了？」中的「沈砚」换成「船长」。保持原来的问句。",
        goal: "address",
      },
      {
        title: "再看一眼时间顺序",
        target: ".paper",
        text: "第二章只称船长，第三章才知道姓名。以后回看不同章节时，记得核对账本依据的原文有无改动。",
      },
    ],
  },
  memory: {
    name: "故事记忆",
    title: "给第二章留一份记忆",
    minutes: 2,
    summary: "手写摘要，保存候选稿，核对后再确认。",
    result:
      "之后若改动了章节正文，回到记忆窗口即可检查过期状态，什么时候更新由你决定。",
    steps: [
      {
        title: "先分清看见和猜测",
        target: ".paper",
        text: "读第二章。林初能看见岸灯后退，却不能确定船已离岸。试着用一句话概括她亲眼看见的事。",
      },
      {
        title: "手写候选摘要",
        target: '[data-tool="memory"]',
        text: "打开「记忆」，选第二章，在「剧情摘要」写下刚才的观察。点「保存候选稿」。",
        goal: "candidate",
        tool: "memory",
        hint: "选第二章「名簿」，在「剧情摘要」写一句观察，例如「第二声钟响，岸灯后退，缆绳还在。」点「保存候选稿」。",
      },
      {
        title: "核对事实后确认",
        target: '[data-tool="memory"]',
        text: "确认摘要没有提前揭晓第五章的谜底。若有猜测，可放到「剧情推测」里。点「确认记忆」。",
        goal: "confirmed",
        tool: "memory",
        hint: "核对第二章的候选稿。把推测与事实分开，保留剧情摘要，点右下角「确认记忆」。",
      },
      {
        title: "记忆的有效期",
        target: ".paper",
        text: "第二章已有一份确认记忆。修改原文后它会提示过期，需要你重新核对。软件不会自动调用模型补写摘要。",
      },
    ],
  },
  repair: {
    name: "长篇修订",
    title: "删改一段重复的描写",
    minutes: 4,
    summary: "建立一轮修订，改写重复段落，再记录进度。",
    result:
      "本轮进度与章节定稿状态分开保存。下次改稿后可以回到工作台查看待复核章节。",
    steps: [
      {
        title: "灯房里的两阵冷风",
        target: ".paper",
        text: "第四章和第六章都写了同一阵冷风。读一下第六章的高亮段落，再开一轮专门检查重复描写的修订。",
      },
      {
        title: "建一轮修订",
        target: '[data-tool="notes"]',
        text: "打开「批注与修订」，进入「修订工作台」。新建一轮「核对重复描写」，范围保持全书。",
        goal: "round",
        tool: "notes",
        hint: "点右上角「修订工作台」→「新建轮次」，命名为「核对重复描写」，范围保留全书并保存。",
      },
      {
        title: "换个角度写灯房",
        target: ".paper",
        text: "关闭修订窗口。把第六章从「窗缝里」到「黑烟。」的整段替换成至少五个字的新描写，比如「灯芯噼啪一响，信纸上落了几点灰。」",
        goal: "rewrite",
      },
      {
        title: "记录本轮进度",
        target: '[data-tool="notes"]',
        text: "再次打开修订工作台，在这一轮的第六章左边打勾。若此前已经勾选，请先复核改动。",
        goal: "checked",
        tool: "notes",
        hint: "切到「修订工作台」，在当前轮次勾选第六章左侧的方框。若显示待复核，请先确认改动，再重新勾选。",
      },
      {
        title: "修订进度独立保存",
        target: ".paper",
        text: "勾选只记录这一轮的检查进度。再次改动正文后还可以复查，章节仍可继续编辑。",
      },
    ],
  },
};
export function practiced(event: LessonEvent) {
  window.dispatchEvent(new CustomEvent("practice-action", { detail: event }));
}
export const practiceStepKey = "moting.practice.step";
