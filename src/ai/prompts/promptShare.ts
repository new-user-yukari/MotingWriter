import { promptTasks, type BasePrompt, type PromptPreset } from "./prompts";

export type ShareOptions = {
  onlyEnabled: boolean;
  includePrivate: boolean;
  includeAuthor: boolean;
  template: boolean;
  skipped: ReadonlySet<string>;
};
export function initialShare(): ShareOptions {
  return {
    onlyEnabled: false,
    includePrivate: false,
    includeAuthor: false,
    template: false,
    skipped: new Set(),
  };
}

type Choice = {
  key: string;
  name: string;
  enabled: boolean;
  personal: boolean;
  emptyGroup?: boolean;
};
type Section = { key: string; name: string; mode?: string; rows: Choice[] };

// Use separate key spaces: an imported block id may also be a group id or a task.
export function shareSections(p: PromptPreset): Section[] {
  const base: BasePrompt[] = ["通用", ...promptTasks];
  const sections: Section[] = [
    {
      key: "base",
      name: "基础提示词",
      rows: base.map((key) => ({
        key: `base:${key}`,
        name: key + "提示词",
        enabled: key === "通用" ? !p.systemOff : !p.taskOff?.includes(key),
        personal: !!p.privateBase?.includes(key),
      })),
    },
  ];
  const bins = new Map<string, Choice[]>();
  const loose: Choice[] = [];
  for (const g of p.groups ?? []) bins.set(g.id, []);
  for (const b of p.blocks ?? []) {
    const rows = b.groupId ? bins.get(b.groupId)! : loose;
    rows.push({
      key: `block:${b.id}`,
      name: b.name,
      enabled: b.enabled,
      personal: !!b.private,
    });
  }
  for (const g of p.groups ?? []) {
    const key = `group:${g.id}`;
    const rows = bins.get(g.id)!;
    if (!rows.length)
      rows.push({
        key,
        name: g.name,
        enabled: true,
        personal: false,
        emptyGroup: true,
      });
    sections.push({ key, name: g.name, mode: g.mode, rows });
  }
  if (loose.length)
    sections.push({ key: "loose", name: "未分组", rows: loose });
  return sections;
}

export function eligible(row: Choice, options: ShareOptions) {
  return (
    (!row.personal || options.includePrivate) &&
    (row.enabled || !options.onlyEnabled)
  );
}

// Project from the original sequence, never from the grouped display order.
export function sharePreset(p: PromptPreset, options: ShareOptions) {
  const sections = shareSections(p);
  const selected = new Set<string>();
  let personal = 0,
    disabled = 0,
    partialLink = false;
  for (const section of sections) {
    let picked = 0;
    for (const row of section.rows) {
      if (!eligible(row, options) || options.skipped.has(row.key)) continue;
      selected.add(row.key);
      picked++;
      if (row.personal) personal++;
      if (!row.enabled) disabled++;
    }
    if (section.mode === "联动" && picked && picked < section.rows.length)
      partialLink = true;
  }
  const blocks = p.blocks
    ?.filter((b) => selected.has(`block:${b.id}`))
    .map((b) => (options.template ? { ...b, enabled: false, text: "" } : b));
  const members = new Set(blocks?.map((b) => b.groupId));
  const groups = p.groups?.filter(
    (g) => members.has(g.id) || selected.has(`group:${g.id}`),
  );
  const keep = (key: BasePrompt) =>
    !options.template && selected.has(`base:${key}`);
  const tasks = Object.fromEntries(
    promptTasks.map((k) => [k, keep(k) ? p.tasks[k] : ""]),
  ) as PromptPreset["tasks"];
  const taskOff = promptTasks.filter((k) => !keep(k) || p.taskOff?.includes(k));
  const copy: PromptPreset = {
    id: p.id,
    name: p.name,
    system: keep("通用") ? p.system : "",
    tasks,
    groups,
    blocks,
    systemOff: !keep("通用") || p.systemOff,
    taskOff: taskOff.length ? taskOff : undefined,
    privateBase: p.privateBase?.filter((k) => selected.has(`base:${k}`)),
    sampling: p.sampling,
    userName:
      options.includeAuthor && !options.template ? p.userName : undefined,
  };
  const count =
    sections[0].rows.filter((row) => selected.has(row.key)).length +
    (blocks?.length ?? 0);
  return { sections, selected, copy, count, personal, disabled, partialLink };
}
