import type { Direction } from "../../story/studio";
import type { PromptGroup } from "./promptGroups";
import type { PromptBlock, PromptPreset, PromptTask } from "./prompts";

// Only infer legacy groups from dedicated headings, never from prompt bodies.
export function isStyleGroup(
  group: Pick<PromptGroup, "name" | "mode" | "style">,
) {
  return (
    group.mode === "互斥" &&
    (group.style ??
      /^(?:写作)?文风(?:选择|要求)?(?:$|[\s·|｜：:（(—-])/.test(
        group.name.trim(),
      ))
  );
}
export type StyleRef = { presetId: string; blockId: string };
export type StyleChoice = StyleRef | string;
export function bookStyle(d?: Direction): StyleChoice | undefined {
  return d?.presetStyle ?? d?.choices?.文风;
}
export function appliesTo(scope: PromptBlock["scope"], task: PromptTask) {
  return (
    scope === "全部" || scope === task || (scope === "创作" && task !== "对话")
  );
}
export function styleCatalog(preset: PromptPreset) {
  const groups = new Map(
    preset.groups?.filter(isStyleGroup).map((g) => [g.id, g.name]),
  );
  const items = (preset.blocks ?? []).flatMap(
    ({ id, name, text, scope, position, enabled, groupId }) => {
      const group = groupId && groups.get(groupId);
      return group && scope !== "对话" && text.trim()
        ? [{ id, name, text, scope, position, enabled, group }]
        : [];
    },
  );
  return { id: preset.id, name: preset.name, items };
}
export type StyleCatalog = ReturnType<typeof styleCatalog>;
export function selectedStyle(catalog: StyleCatalog, choice?: StyleChoice) {
  if (!choice || typeof choice !== "object" || choice.presetId !== catalog.id)
    return;
  return catalog.items.find((item) => item.id === choice.blockId);
}
// Resolve only the current request. Keep original position, scope and shared switches.
export function resolveStyle(preset: PromptPreset, choice?: StyleChoice) {
  const catalog = styleCatalog(preset);
  const selected = selectedStyle(catalog, choice);
  const builtIn = typeof choice === "string" ? choice : undefined;
  const ids = new Set(catalog.items.map((item) => item.id));
  const unavailable = !!choice && !builtIn && !selected;
  function writingEnabled(block: Pick<PromptBlock, "id" | "enabled">) {
    if (!ids.has(block.id) || (!selected && !builtIn)) return block.enabled;
    return block.id === selected?.id;
  }
  function enabled(
    block: Pick<PromptBlock, "id" | "scope" | "enabled">,
    task: PromptTask,
  ) {
    return (
      appliesTo(block.scope, task) &&
      (task === "对话" ? block.enabled : writingEnabled(block))
    );
  }
  const active = (task: PromptTask) =>
    catalog.items.filter((item) => enabled(item, task));
  return {
    catalog,
    selected,
    builtIn,
    unavailable,
    enabled,
    active,
    writingEnabled,
  };
}
