// Check packs are data. No expressions, script paths, or network resources.
export type CheckPack = {
  format: "LoreWeaverCheck";
  version: 1;
  id: string;
  name: string;
  terms: [string, string][];
  pairs: string[];
  maxParagraph: number;
};
export type InstalledCheck = { pack: CheckPack; enabled: boolean };
export const checksKey = "loreweaver.checks.v1";
export const packBytes = 96 * 1024;
export const blankCheck: CheckPack = {
  format: "LoreWeaverCheck",
  version: 1,
  id: "",
  name: "",
  terms: [],
  pairs: [],
  maxParagraph: 0,
};
export const builtInChecks: CheckPack[] = [
  {
    ...blankCheck,
    id: "lw.pairs",
    name: "中文标点配对",
    pairs: ["“”", "‘’", "「」", "『』", "（）", "《》", "【】"],
  },
  { ...blankCheck, id: "lw.paragraph", name: "长段落提醒", maxParagraph: 300 },
];
export function checkLabel(pack: CheckPack) {
  return [
    pack.terms.length && `${pack.terms.length} 条术语`,
    pack.pairs.length && pack.pairs.join(" "),
    pack.maxParagraph && `段落超过 ${pack.maxParagraph} 字`,
  ]
    .filter(Boolean)
    .join(" · ");
}
function plain(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= max &&
    value.trim() === value &&
    !/[\u0000-\u001f\u007f\u2028\u2029]/.test(value)
  );
}
export function readCheck(data: unknown): CheckPack {
  const p = data as CheckPack;
  if (
    p?.format !== "LoreWeaverCheck" ||
    p.version !== 1 ||
    Object.keys(p).some((k) => !Object.hasOwn(blankCheck, k))
  )
    throw Error("请选择墨汀 检查扩展 v1 的 JSON 文件。");
  if (
    !plain(p.name, 32) ||
    typeof p.id !== "string" ||
    !/^[-a-zA-Z0-9_.]{1,64}$/.test(p.id)
  )
    throw Error("请检查扩展编号和名称，名称限 32 个字符。");
  if (
    !Array.isArray(p.terms) ||
    p.terms.length > 200 ||
    !Array.isArray(p.pairs) ||
    p.pairs.length > 16
  )
    throw Error("每个扩展最多 200 条术语、16 对标点。");
  const seen = new Set<string>();
  const terms = p.terms.map((row, i): [string, string] => {
    if (
      !Array.isArray(row) ||
      row.length !== 2 ||
      !row.every((v) => plain(v, 48) && !v.includes("=")) ||
      row[0] === row[1] ||
      seen.has(row[0])
    )
      throw Error(
        `请检查第 ${i + 1} 条术语。每行写一种异名和规范名，异名不可重复。`,
      );
    seen.add(row[0]);
    return [row[0], row[1]];
  });
  if (terms.some(([, to]) => seen.has(to)))
    throw Error("同一名称不能同时作为异名和规范名。");
  const marks = new Set<string>();
  const pairs = p.pairs.map((pair) => {
    if (
      !plain(pair, 2) ||
      !/^\p{P}{2}$/u.test(pair) ||
      pair[0] === pair[1] ||
      marks.has(pair[0]) ||
      marks.has(pair[1])
    )
      throw Error(
        "每组填写两个不同的标点符号，用空格分组，每个符号只能出现一次。",
      );
    marks.add(pair[0]);
    marks.add(pair[1]);
    return pair;
  });
  const n = p.maxParagraph;
  if (!Number.isInteger(n) || (n !== 0 && (n < 10 || n > 10000)))
    throw Error("段落字数上限为 10 至 10000，填 0 可关闭。");
  if (!pairs.length && !terms.length && !n)
    throw Error("请至少填写一种检查规则。");
  return {
    ...blankCheck,
    id: p.id,
    name: p.name,
    terms,
    pairs,
    maxParagraph: n,
  };
}
export function checkLibrary(data: unknown): InstalledCheck[] {
  if (!Array.isArray(data) || data.length > 32)
    throw Error("当前账号最多安装 32 个检查扩展。");
  const ids = new Set<string>();
  const terms = new Map<string, string>();
  const marks = new Map<string, string>();
  const checked = data.map((item) => {
    const pack = readCheck(item?.pack);
    if (typeof item.enabled !== "boolean" || ids.has(pack.id))
      throw Error("扩展编号重复或启用状态有误。");
    ids.add(pack.id);
    if (item.enabled)
      for (const [from, to] of pack.terms) {
        if (terms.has(from) && terms.get(from) !== to)
          throw Error(`「${from}」存在不同的规范名，请先停用冲突的扩展。`);
        terms.set(from, to);
      }
    if (item.enabled)
      for (const pair of pack.pairs)
        for (const mark of pair) {
          if (marks.has(mark) && marks.get(mark) !== pair)
            throw Error(`标点「${mark}」的配对规则冲突，请停用其中一个扩展。`);
          marks.set(mark, pair);
        }
    return { pack, enabled: item.enabled };
  });
  for (const to of terms.values())
    if (terms.has(to))
      throw Error(`「${to}」同时是异名和规范名，请停用冲突的扩展。`);
  return checked;
}
export function loadChecks(raw: string | null) {
  return raw === null
    ? builtInChecks.map((pack) => ({ pack, enabled: true }))
    : checkLibrary(JSON.parse(raw));
}
