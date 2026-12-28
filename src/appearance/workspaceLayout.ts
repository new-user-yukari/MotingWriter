import type { ToolId } from "../tools/plugins";
import type { ShelfPage, ShelfPrefs } from "../library/shelfModel";

// Only the ten shortcuts in the plugin grid belong here. Other windows have
// their own entry points, and hiding a shortcut must never disable its IPC.
export const toolboxOrder = [
  "lore",
  "outline",
  "ideas",
  "memory",
  "plot",
  "studio",
  "words",
  "rate",
  "lock",
  "alarm",
] as const satisfies readonly ToolId[];
export const shelfOrder = {
  works: ["home", "recent", "favorites", "archive", "stats"],
  management: [
    "manage",
    "resources",
    "models",
    "prompts",
    "personas",
    "imports",
    "backups",
  ],
  leisure: ["author", "fishing", "room", "town", "serial", "press"],
} as const satisfies Record<string, readonly ShelfPage[]>;
export type ShelfGroup = keyof typeof shelfOrder;
export const groupTitles: Record<ShelfGroup, string> = {
  works: "作品",
  management: "管理",
  leisure: "休闲娱乐",
};
export type ShelfLink = (typeof shelfOrder)[ShelfGroup][number];
export type Shortcut = (typeof toolboxOrder)[number];
export type LayoutItem = ShelfLink | Shortcut;
export type WorkspaceLayout = {
  groups: ShelfGroup[];
  shelf: Record<ShelfGroup, ShelfLink[]>;
  tools: Shortcut[];
  hidden: LayoutItem[];
  metrics: boolean;
  ideaList: boolean;
};
export type LayoutState = {
  current: WorkspaceLayout;
  saved: { name: string; layout: WorkspaceLayout }[];
  selected: string;
};
const groups = Object.keys(shelfOrder) as ShelfGroup[];
const available: LayoutItem[] = [
  ...toolboxOrder,
  ...Object.values(shelfOrder).flat(),
];
// Fill newly added entries at the end, preserving each user's existing order.
function order<T extends string>(value: unknown, choices: readonly T[]): T[] {
  const known = Array.isArray(value)
    ? value.filter((v): v is T => choices.includes(v))
    : [];
  return [...new Set([...known, ...choices])];
}
export function normalizeLayout(
  data?: Partial<WorkspaceLayout> | null,
): WorkspaceLayout {
  return {
    groups: order(data?.groups, groups),
    shelf: {
      works: order(data?.shelf?.works, shelfOrder.works),
      management: order(data?.shelf?.management, shelfOrder.management),
      leisure: order(data?.shelf?.leisure, shelfOrder.leisure),
    },
    tools: order(data?.tools, toolboxOrder),
    hidden: Array.isArray(data?.hidden)
      ? available.filter((k) => k !== "home" && data.hidden!.includes(k))
      : [],
    metrics: data?.metrics !== false,
    ideaList: data?.ideaList !== false,
  };
}
export function parseLayouts(raw: string | null): LayoutState {
  let input: Partial<LayoutState> = {};
  try {
    input = JSON.parse(raw || "{}") ?? {};
  } catch {
    /* Use defaults if local preferences are damaged. */
  }
  const saved: LayoutState["saved"] = [];
  const names = new Set<string>();
  if (Array.isArray(input.saved))
    for (const entry of input.saved) {
      const name = typeof entry?.name === "string" ? entry.name.trim() : "";
      if (
        !name ||
        name.length > 32 ||
        names.has(name) ||
        !entry.layout ||
        typeof entry.layout !== "object" ||
        Array.isArray(entry.layout)
      )
        continue;
      names.add(name);
      saved.push({ name, layout: normalizeLayout(entry.layout) });
    }
  const active = saved.find((item) => item.name === input.selected);
  return {
    current: active?.layout ?? normalizeLayout(input.current),
    saved,
    selected: active?.name ?? "",
  };
}
export function moveItem<T>(items: T[], from: number, to: number) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  )
    return items;
  const result = items.slice();
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}
export function setVisible(
  layout: WorkspaceLayout,
  keys: LayoutItem[],
  visible: boolean,
): WorkspaceLayout {
  const hidden = new Set(layout.hidden);
  for (const key of keys)
    if (visible || key === "home") hidden.delete(key);
    else hidden.add(key);
  return { ...layout, hidden: [...hidden] };
}
export function railGroups(layout: WorkspaceLayout, author: boolean) {
  return layout.groups
    .filter((group) => author || group !== "leisure")
    .map((group) => ({
      group,
      items: layout.shelf[group].filter((key) => !layout.hidden.includes(key)),
    }))
    .filter(({ items }) => items.length);
}
export function startPage(
  layout: WorkspaceLayout,
  preferred: ShelfPrefs["home"],
) {
  return layout.hidden.includes(preferred) ? "home" : preferred;
}
