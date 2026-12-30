import type { PromptBlock, Extensions } from "./prompts";

export const groupModes = ["普通", "互斥", "联动"] as const;
export type GroupMode = (typeof groupModes)[number];
export type PromptGroup = {
  id: string;
  name: string;
  mode: GroupMode;
  expanded?: boolean;
  style?: boolean;
};
export type Arrangement = { groups: PromptGroup[]; blocks: PromptBlock[] };

export function groupIssue(p: Extensions) {
  if (p.groups !== undefined && !Array.isArray(p.groups))
    return "无效的条目分组。";
  const groups = new Map<string, PromptGroup>(),
    names = new Set<string>();
  for (const g of p.groups ?? []) {
    if (
      !g ||
      typeof g.id !== "string" ||
      !g.id.trim() ||
      groups.has(g.id) ||
      !groupModes.includes(g.mode)
    )
      return "分组编号重复或类型无效。";
    if (
      g.style !== undefined &&
      (typeof g.style !== "boolean" || (g.style && g.mode !== "互斥"))
    )
      return "只有互斥组可以作为工坊文风。";
    if (g.expanded !== undefined && typeof g.expanded !== "boolean")
      return "分组展开状态无效。";
    if (
      typeof g.name !== "string" ||
      !g.name.trim() ||
      g.name.length > 48 ||
      names.has(g.name.trim())
    )
      return "分组名称须填写且不能重复，最多 48 个字符。";
    names.add(g.name.trim());
    groups.set(g.id, g);
  }
  const first = new Map<string, PromptBlock>();
  for (const b of p.blocks ?? []) {
    if (!b || typeof b !== "object") return "无效的提示词条目。";
    if (b.groupId === undefined) continue;
    const g = groups.get(b.groupId);
    if (!g) return "条目所属分组不存在。";
    if (g.mode === "普通" || (g.mode === "互斥" && !b.enabled)) continue;
    const previous = first.get(g.id);
    if (!previous) first.set(g.id, b);
    else if (g.mode === "互斥") return `「${g.name}」最多启用一个条目。`;
    else if (previous.enabled !== b.enabled || previous.scope !== b.scope)
      return `「${g.name}」联动条目必须同时开关并使用相同的任务范围。`;
  }
  return "";
}

// Membership never changes the underlying sequence. This keeps interleaved
// blocks and paired delimiters in their original positions across edits.
export function toggleBlock(
  a: Arrangement,
  id: string,
  on: boolean,
): Arrangement {
  const block = a.blocks.find((b) => b.id === id);
  if (!block) return a;
  const group = a.groups.find((g) => g.id === block.groupId);
  return {
    ...a,
    blocks: a.blocks.map((b) => {
      if (b.id === id) return { ...b, enabled: on };
      if (!group || b.groupId !== group.id) return b;
      if (group.mode === "联动") return { ...b, enabled: on };
      if (group.mode === "互斥" && on) return { ...b, enabled: false };
      return b;
    }),
  };
}
export function toggleGroup(
  a: Arrangement,
  id: string,
  on: boolean,
): Arrangement {
  const group = a.groups.find((g) => g.id === id);
  if (!group || (group.mode === "互斥" && on)) return a;
  return {
    ...a,
    blocks: a.blocks.map((b) => (b.groupId === id ? { ...b, enabled: on } : b)),
  };
}
export function setScope(
  a: Arrangement,
  id: string,
  scope: PromptBlock["scope"],
): Arrangement {
  const block = a.blocks.find((b) => b.id === id);
  const linked = a.groups.some(
    (g) => g.id === block?.groupId && g.mode === "联动",
  );
  return {
    ...a,
    blocks: a.blocks.map((b) =>
      b.id === id || (linked && b.groupId === block?.groupId)
        ? { ...b, scope }
        : b,
    ),
  };
}
export function assignGroup(
  a: Arrangement,
  id: string,
  groupId: string,
): Arrangement {
  const target = a.groups.find((g) => g.id === groupId);
  const sibling = a.blocks.find((b) => b.groupId === groupId && b.id !== id);
  return {
    ...a,
    blocks: a.blocks.map((b) => {
      if (b.id !== id || b.groupId === groupId) return b;
      const { groupId: old, ...rest } = b;
      if (!target) return rest;
      if (target.mode === "联动" && sibling)
        return {
          ...b,
          groupId,
          scope: sibling.scope,
          enabled: sibling.enabled,
        };
      if (target.mode === "互斥") return { ...b, groupId, enabled: false };
      return { ...b, groupId };
    }),
  };
}
export function changeGroup(a: Arrangement, g: PromptGroup): Arrangement {
  const old = a.groups.find((item) => item.id === g.id);
  if (!old) return { ...a, groups: [...a.groups, g] };
  const members = a.blocks.filter((b) => b.groupId === g.id);
  const next = {
    ...a,
    groups: a.groups.map((item) => (item === old ? g : item)),
  };
  if (old.mode === g.mode || !members.length) return next;
  if (g.mode === "互斥" && members.filter((b) => b.enabled).length > 1)
    return toggleGroup(next, g.id, false);
  if (g.mode === "联动") {
    const linked = setScope(next, members[0].id, members[0].scope);
    return toggleGroup(
      linked,
      g.id,
      members.every((b) => b.enabled),
    );
  }
  return next;
}
export function dissolveGroup(a: Arrangement, id: string): Arrangement {
  return {
    groups: a.groups.filter((g) => g.id !== id),
    blocks: a.blocks.map((b) => {
      if (b.groupId !== id) return b;
      const { groupId, ...rest } = b;
      return rest;
    }),
  };
}
// Text-only import into a single slot. Never interpret embedded scripts,
// roles, preset parameters, or enable flags from an external file.
export function textChoices(filename: string, text: string) {
  const source = text.replace(/^\uFEFF/, "");
  if (!filename.toLowerCase().endsWith(".json"))
    return [{ name: filename, text: source }];
  const data = JSON.parse(source);
  const rows = data?.prompts ?? data?.preset?.blocks;
  if (!Array.isArray(rows)) throw Error("未找到可选的提示词条目。");
  const choices: { name: string; text: string }[] = [];
  for (const item of rows) {
    const body = item?.content ?? item?.text;
    if (typeof body === "string" && body.trim())
      choices.push({
        name:
          typeof item.name === "string" && item.name.trim()
            ? item.name
            : `条目 ${choices.length + 1}`,
        text: body,
      });
  }
  if (!choices.length) throw Error("文件中没有可导入的提示词正文。");
  return choices;
}
