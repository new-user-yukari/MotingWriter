export const sources = [
  "前后文",
  "关联批注",
  "本章细纲",
  "匹配设定",
  "人物动态",
  "近期记忆",
  "写作工坊",
] as const;
export type EditSource = (typeof sources)[number];
export type QuickEdit = {
  id: string;
  name: string;
  prompt: string;
  key: string;
  model: string;
  refs: EditSource[];
};
export const builtins: QuickEdit[] = [
  ["自定义改稿", ""],
  ["润色文字", "理顺不自然的措辞，保留原有语气、视角与信息密度。"],
  [
    "优化对白",
    "让人物说话符合各自的身份和目的，保留潜台词，删去不必要的解释。",
  ],
  [
    "去除多余解释",
    "删除动作、语气或上下文已经传达的解释，保留必要心理活动和线索。",
  ],
  ["精简文字", "精简赘述和重复信息，保留有意的重复、伏笔和人物口癖。"],
  ["扩写细节", "补足关键动作与所见所闻，不推进后续情节。"],
  ["调整视角", "统一叙述视角，避免让人物知道视角之外的事。"],
  [
    "补充心理",
    "在关键选择处补充符合人物处境的心理变化，不解释读者已知的信息。",
  ],
  ["减少套路表达", "替换模板化反应和空泛比喻，以贴合现场的具体动作传达情绪。"],
  ["校对错字", "只处理错别字、漏字、误用标点和明确病句。保留自造词与专名。"],
].map(([name, prompt], i) => ({
  id: "builtin-" + i,
  name,
  prompt,
  key: "",
  model: "",
  refs: ["前后文"],
}));
export function freshCommand(): QuickEdit {
  return {
    id: crypto.randomUUID(),
    name: "",
    prompt: "",
    key: "",
    model: "",
    refs: ["前后文"],
  };
}
export function checkCommands(list: QuickEdit[]) {
  if (!Array.isArray(list) || list.length > 100)
    return "每本书最多保存 100 条快捷指令。";
  const ids = new Set<string>(),
    keys = new Set<string>(),
    names = new Set(builtins.map((b) => b.name));
  for (const cmd of list) {
    if (
      !cmd ||
      ![cmd.id, cmd.name, cmd.key, cmd.model, cmd.prompt].every(
        (s) => typeof s === "string",
      ) ||
      !cmd.id ||
      cmd.id.startsWith("builtin-") ||
      ids.has(cmd.id) ||
      cmd.id.length > 100 ||
      cmd.model.length > 200 ||
      !Array.isArray(cmd.refs) ||
      !cmd.refs.every((r) => sources.includes(r)) ||
      new Set(cmd.refs).size !== cmd.refs.length
    )
      return "快捷指令格式有误。";
    if (
      !cmd.name.trim() ||
      cmd.name.length > 50 ||
      !cmd.prompt.trim() ||
      cmd.prompt.length > 16000
    )
      return "名称需为 1–50 字，指令需为 1–16,000 字。";
    if (names.has(cmd.name.trim())) return "名称已使用，请修改名称。";
    if (cmd.key && (!/^[A-Z0-9]$/.test(cmd.key) || keys.has(cmd.key)))
      return "快捷键已占用或不支持。";
    ids.add(cmd.id);
    names.add(cmd.name.trim());
    if (cmd.key) keys.add(cmd.key);
  }
  return "";
}
export function commandFile(command: QuickEdit) {
  const { name, prompt, refs, key } = command;
  const issue = checkCommands([command]);
  if (issue) throw Error(issue);
  return JSON.stringify(
    {
      format: "LoreWeaver.quickEdit",
      version: 1,
      command: { name, prompt, refs, key },
    },
    null,
    2,
  );
}
export function importCommand(text: string, existing: QuickEdit[]): QuickEdit {
  if (text.length > 100000) throw Error("指令文件过大。");
  let file;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {}
  if (
    file?.format !== "LoreWeaver.quickEdit" ||
    file.version !== 1 ||
    !file.command
  )
    throw Error("请选择墨汀 快捷改稿指令 JSON。");
  const { name, prompt, refs, key } = file.command;
  const command = { ...freshCommand(), name, prompt, refs, key };
  const issue = checkCommands([command]);
  if (issue) throw Error(issue);
  if (existing.some((c) => c.key === key)) command.key = "";
  let i = 2;
  while (existing.some((c) => c.name.trim() === command.name.trim()))
    command.name = name.trim().slice(0, 44) + " " + i++;
  return command;
}
