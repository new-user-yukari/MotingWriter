export const bindings = {
  settings: ["编辑设置", "Ctrl+,"],
  tidy: ["整理排版", "Ctrl+Shift+P"],
  typewriter: ["切换打字机模式", "Ctrl+Shift+T"],
  up: ["上移段落", "Alt+ArrowUp"],
  down: ["下移段落", "Alt+ArrowDown"],
  duplicate: ["复制到下方", "Alt+Shift+ArrowDown"],
  remove: ["删除段落", "Ctrl+Shift+K"],
  save: ["保存书稿", "Ctrl+S"],
  find: ["查找", "Ctrl+F"],
  replace: ["查找替换", "Ctrl+H"],
  lookup: ["本书资料检索", "Ctrl+Shift+F"],
  jump: ["快速跳章", "Ctrl+G"],
  split: ["双栏对照", "Ctrl+Shift+D"],
  edit: ["协同改稿", "Ctrl+Shift+E"],
  next: ["下一个标签", "Ctrl+Tab"],
  previous: ["上一个标签", "Ctrl+Shift+Tab"],
  back: ["后退", "Alt+ArrowLeft"],
  forward: ["前进", "Alt+ArrowRight"],
  last: ["最近编辑位置", "Ctrl+Alt+ArrowLeft"],
} as const;
export type EditorAction = keyof typeof bindings;
export const actions = Object.keys(bindings) as EditorAction[];
export const defaultsForKeys = Object.fromEntries(
  actions.map((id) => [id, bindings[id][1]]),
) as Record<EditorAction, string>;
export const flags = {
  pairs: true,
  wrap: true,
  plain: false,
  highlight: false,
  typewriter: false,
  matches: true,
};
export type EditorFlags = typeof flags;
export type EditorPrefs = EditorFlags & { keys: typeof defaultsForKeys };
export const defaultPrefs: EditorPrefs = { ...flags, keys: defaultsForKeys };
export const prefsKey = "loreweaver.editor.v1";
export function keyLabel(key: string) {
  return (
    key
      .replace("ArrowUp", "↑")
      .replace("ArrowDown", "↓")
      .replace("ArrowLeft", "←")
      .replace("ArrowRight", "→") || "未设置"
  );
}
export function keyOf(
  e: Pick<
    KeyboardEvent,
    | "key"
    | "ctrlKey"
    | "altKey"
    | "shiftKey"
    | "metaKey"
    | "isComposing"
    | "keyCode"
  >,
) {
  if (
    e.isComposing ||
    e.keyCode === 229 ||
    e.metaKey ||
    [
      "Shift",
      "Alt",
      "Control",
      "Meta",
      "Process",
      "Dead",
      "Unidentified",
    ].includes(e.key)
  )
    return "";
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", key]
    .filter(Boolean)
    .join("+");
}
const reserved = new Set([
  "Ctrl+A",
  "Ctrl+C",
  "Ctrl+X",
  "Ctrl+V",
  "Ctrl+Z",
  "Ctrl+Y",
  "Ctrl+Shift+Z",
  "Ctrl+Shift+V",
  "Ctrl+B",
  "Ctrl+I",
  "Ctrl+U",
  "Ctrl+W",
  "Ctrl+R",
  "Ctrl+Shift+R",
  "Ctrl+Shift+I",
  "Alt+F4",
  "Alt+Tab",
  "Alt+Shift+Tab",
]);
export function bindingIssue(keys: typeof defaultsForKeys) {
  const seen = new Map<string, EditorAction>();
  for (const id of actions) {
    const key = keys[id];
    if (!key) continue;
    if (/^Ctrl\+Alt\+[A-Z0-9]$/.test(key))
      return "Ctrl+Alt+字母或数字已留给本书快捷改稿指令。";
    if (reserved.has(key))
      return `${keyLabel(key)} 已由系统或基础编辑操作使用。`;
    if (
      !/^(?:(?:Ctrl\+(?:Alt\+)?|Alt\+)(?:Shift\+)?(?:[A-Z0-9,]|Tab|Arrow(?:Up|Down|Left|Right)|F[2-9])|F[2-9])$/.test(
        key,
      )
    )
      return "请使用 Ctrl 或 Alt 搭配字母、数字、逗号、Tab 或方向键，也可按 F2 到 F9。";
    const other = seen.get(key);
    if (other)
      return `「${bindings[other][0]}」和「${bindings[id][0]}」都用了 ${keyLabel(key)}。`;
    seen.set(key, id);
  }
  return "";
}
export function readPrefs(raw: string | null): EditorPrefs {
  try {
    const data = JSON.parse(raw ?? "null");
    if (!data || typeof data !== "object") return defaultPrefs;
    const next = { ...flags, keys: { ...defaultsForKeys } };
    for (const k of Object.keys(flags) as (keyof EditorFlags)[])
      if (typeof data[k] === "boolean") next[k] = data[k];
    for (const id of actions)
      if (typeof data.keys?.[id] === "string") next.keys[id] = data.keys[id];
    if (bindingIssue(next.keys)) next.keys = { ...defaultsForKeys };
    return next;
  } catch {
    return defaultPrefs;
  }
}
export function loadEditorPrefs() {
  try {
    return readPrefs(localStorage.getItem(prefsKey));
  } catch {
    return defaultPrefs;
  }
}
