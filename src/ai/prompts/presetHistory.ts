import { promptTasks, type BasePrompt, type PromptPreset } from "./prompts";
import { isStyleGroup } from "./presetStyle";
import { parameterText } from "../models/sampling";

export type RestoreTarget = { base: BasePrompt } | { block: string };
type Item = {
  name: string;
  meta: string;
  text?: string;
  target?: RestoreTarget;
  groupId?: string;
};
export type RevisionDiff = {
  key: string;
  title: string;
  left?: Item;
  right?: Item;
  target?: RestoreTarget;
};
const flag = (enabled: boolean, personal?: boolean) =>
  (enabled ? "启用" : "关闭") + (personal ? " · 私人" : "");
function fields(p: PromptPreset) {
  const result = new Map<string, Item>();
  for (const [key, name, text] of [
    ["name", "预设名称", p.name],
    ["author", "作者称呼", p.userName ?? ""],
    ["sampling", "绑定参数", parameterText(p.sampling)],
  ])
    result.set(key, { name, meta: "", text });
  const base: BasePrompt[] = ["通用", ...promptTasks];
  for (const key of base) {
    result.set(`base:${key}`, {
      name: key + "提示词",
      text: key === "通用" ? p.system : p.tasks[key],
      meta: flag(
        key === "通用" ? !p.systemOff : !p.taskOff?.includes(key),
        p.privateBase?.includes(key),
      ),
      target: { base: key },
    });
  }
  const groupNames = new Map<string, string>();
  p.groups?.forEach((g, i) => {
    groupNames.set(g.id, g.name);
    result.set(`group:${g.id}`, {
      name: `分组 · ${g.name}`,
      meta: `第 ${i + 1} 组 · ${g.mode}${isStyleGroup(g) ? " · 工坊文风" : ""} · ${g.expanded ? "展开" : "折叠"}`,
    });
  });
  p.blocks?.forEach((b, i) =>
    result.set(`block:${b.id}`, {
      name: b.name,
      text: b.text,
      groupId: b.groupId,
      meta: [
        `第 ${i + 1} 项`,
        b.groupId ? groupNames.get(b.groupId) : "未分组",
        flag(b.enabled, b.private),
        b.scope,
        b.position,
      ].join(" · "),
      target: { block: b.id },
    }),
  );
  return result;
}
export function revisionDiff(
  from: PromptPreset,
  to: PromptPreset,
): RevisionDiff[] {
  const a = fields(from),
    b = fields(to);
  const changes: RevisionDiff[] = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const left = a.get(key),
      right = b.get(key);
    if (
      left &&
      right &&
      left.name === right.name &&
      left.text === right.text &&
      left.meta === right.meta &&
      left.groupId === right.groupId
    )
      continue;
    changes.push({
      key,
      title: left?.name ?? right!.name,
      left,
      right,
      target: left?.target ?? right?.target,
    });
  }
  return changes;
}
function setMember<T>(items: T[] | undefined, key: T, on: boolean) {
  const rest = (items ?? []).filter((k) => k !== key);
  if (on) rest.push(key);
  return rest.length ? rest : undefined;
}
export function restoreRevision(
  current: PromptPreset,
  source: PromptPreset,
  target?: RestoreTarget,
): { preset: PromptPreset; note?: string } {
  if (current.id !== source.id) throw Error("版本属于另一份预设。");
  if (!target) return { preset: structuredClone(source) };
  if ("base" in target) {
    const key = target.base;
    const privateBase = setMember(
      current.privateBase,
      key,
      !!source.privateBase?.includes(key),
    );
    return {
      preset:
        key === "通用"
          ? {
              ...current,
              privateBase,
              system: source.system,
              systemOff: source.systemOff,
            }
          : {
              ...current,
              privateBase,
              tasks: { ...current.tasks, [key]: source.tasks[key] },
              taskOff: setMember(
                current.taskOff,
                key,
                !!source.taskOff?.includes(key),
              ),
            },
    };
  }
  const old = source.blocks ?? [];
  const index = old.findIndex((b) => b.id === target.block);
  const blocks = (current.blocks ?? []).filter((b) => b.id !== target.block);
  if (index < 0)
    return {
      preset: { ...current, blocks },
      note: "左侧版本没有此条目，回退将从编辑稿移除它。",
    };
  const item = { ...old[index] };
  let groups = current.groups;
  let note: string | undefined;
  if (item.groupId) {
    let group = groups?.find((g) => g.id === item.groupId);
    if (!group) {
      const prior = source.groups!.find((g) => g.id === item.groupId)!;
      if (groups?.some((g) => g.name.trim() === prior.name.trim())) {
        delete item.groupId;
        note = "原分组已删除且有同名新组，本条将放入未分组。";
      } else {
        groups = [...(groups ?? []), { ...prior }];
        note = `将一并重建「${prior.name}」分组。`;
      }
    } else {
      const peers = blocks.filter((b) => b.groupId === group.id);
      if (
        group.mode === "互斥" &&
        item.enabled &&
        peers.some((b) => b.enabled)
      ) {
        item.enabled = false;
        note = "互斥组已有启用项，恢复的条目将保持关闭。";
      } else if (
        group.mode === "联动" &&
        peers.length &&
        (peers[0].scope !== item.scope || peers[0].enabled !== item.enabled)
      ) {
        if (peers[0].enabled && !item.text.trim()) {
          delete item.groupId;
          note = "原联动组已启用，空白条目将放入未分组。";
        } else {
          item.enabled = peers[0].enabled;
          item.scope = peers[0].scope;
          note = "恢复的条目将沿用当前联动组的开关和任务范围。";
        }
      }
    }
  }
  blocks.splice(Math.min(index, blocks.length), 0, item);
  return { preset: { ...current, groups, blocks }, note };
}
