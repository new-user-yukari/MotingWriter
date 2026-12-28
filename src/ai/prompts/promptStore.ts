import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { bookId } from "../../storage/archive";
import {
  defaultPreset,
  autoPresetLimit,
  snapshotLabelLimit,
  type PresetRevision,
  presetIssue,
  type PromptChange,
  type PromptPreset,
  type PromptState,
} from "./prompts";

type Library = {
  presets: PromptPreset[];
  selected: Record<string, string>;
  history?: PresetRevision[];
};
function validLabel(label: unknown): label is string {
  return (
    typeof label === "string" &&
    !!label.trim() &&
    label.length <= snapshotLabelLimit
  );
}
function validateHistory(rows: PresetRevision[], ids: Set<string>) {
  if (!Array.isArray(rows)) throw Error();
  const seen = new Set<string>();
  for (const r of rows) {
    if (
      !r ||
      typeof r.key !== "string" ||
      !r.key ||
      seen.has(r.key) ||
      !Number.isSafeInteger(r.at) ||
      r.at < 0 ||
      r.at > 8640000000000000 ||
      (r.label !== undefined && !validLabel(r.label)) ||
      !r.preset ||
      !ids.has(r.preset.id) ||
      r.preset.id === defaultPreset.id ||
      presetIssue(r.preset, [])
    )
      throw Error("预设历史损坏");
    seen.add(r.key);
  }
}

// Keep the shared presets and each book's selection in one atomic write.
// Validate existing data before any mutation so a corrupt file isn't overwritten.
export function promptState(
  book: string,
  raw: unknown,
  change: PromptChange | undefined,
  save: (data: string) => void,
): PromptState {
  const shared = book === "shelf";
  if (!shared && (typeof book !== "string" || !bookId.test(book)))
    throw Error();
  const library = (
    raw === undefined ? { presets: [], selected: {} } : raw
  ) as Library;
  if (
    !Array.isArray(library.presets) ||
    !library.selected ||
    typeof library.selected !== "object" ||
    Array.isArray(library.selected)
  )
    throw Error();
  const ids = new Set([defaultPreset.id]);
  const names = new Set([defaultPreset.name]);
  const presets = library.presets.map((preset) => {
    // Fill only tasks added after the initial release. Preserve custom and hidden tasks.
    const p = {
      ...preset,
      tasks: Object.assign(
        {
          对话: defaultPreset.tasks.对话,
          粗稿生成: defaultPreset.tasks.粗稿生成,
          细纲生成粗稿: defaultPreset.tasks.细纲生成粗稿,
        },
        preset.tasks,
      ),
    };
    if (
      typeof p.id !== "string" ||
      !p.id ||
      ids.has(p.id) ||
      names.has(p.name.trim()) ||
      presetIssue(p, [])
    )
      throw Error();
    ids.add(p.id);
    names.add(p.name.trim());
    return p;
  });
  const selected = { ...library.selected };
  for (const [key, id] of Object.entries(selected))
    if (!bookId.test(key) || typeof id !== "string") throw Error();

  // Keep history outside individual presets: copies, single-book projects and
  // portable JSON must never carry earlier (possibly private) versions.
  let history = library.history === undefined ? [] : library.history;
  validateHistory(history, ids);
  const persist = () =>
    save(
      JSON.stringify({
        ...library,
        presets,
        selected,
        history: history.length ? history : undefined,
      }),
    );
  if (change?.action === "history") {
    const id = change.id;
    if (id === defaultPreset.id || !ids.has(id)) throw Error();
    if (change.op === "snapshot") {
      if (
        !validLabel(change.label) ||
        change.preset.id !== id ||
        presetIssue(change.preset, [defaultPreset, ...presets])
      )
        throw Error();
      history = [
        {
          key: randomUUID(),
          at: Date.now(),
          label: change.label.trim(),
          preset: change.preset,
        },
        ...history,
      ];
      persist();
    } else if (change.op === "remove") {
      const next = history.filter(
        (r) => r.key !== change.key || r.preset.id !== id,
      );
      if (next.length === history.length) throw Error();
      history = next;
      persist();
    } else if (change.op !== "list") throw Error();
  } else if (change) {
    if (change.action === "save") {
      const p = change.preset;
      if (
        typeof p.id !== "string" ||
        !p.id ||
        p.id === defaultPreset.id ||
        presetIssue(p, [defaultPreset, ...presets])
      )
        throw Error();
      const index = presets.findIndex((item) => item.id === p.id);
      const previous = presets[index];
      // A restored version may predate a group, parameter or privacy flag.
      // Keep unknown legacy fields but replace all known optional settings.
      const next = {
        ...previous,
        groups: undefined,
        blocks: undefined,
        sampling: undefined,
        userName: undefined,
        systemOff: undefined,
        taskOff: undefined,
        privateBase: undefined,
        ...p,
        name: p.name.trim(),
        tasks: { ...previous?.tasks, ...p.tasks },
      };
      if (
        previous &&
        !isDeepStrictEqual(previous, JSON.parse(JSON.stringify(next)))
      ) {
        let kept = 0;
        history = [
          { key: randomUUID(), at: Date.now(), preset: previous },
          ...history,
        ].filter(
          (r) =>
            r.preset.id !== p.id ||
            r.label !== undefined ||
            ++kept <= autoPresetLimit,
        );
      }
      presets[index < 0 ? presets.length : index] = next;
      if (!shared) selected[book] = p.id;
    } else if (change.action === "select" && !shared && ids.has(change.id)) {
      selected[book] = change.id;
    } else if (
      change.action === "delete" &&
      change.id !== defaultPreset.id &&
      ids.has(change.id)
    ) {
      presets.splice(
        presets.findIndex((p) => p.id === change.id),
        1,
      );
      history = history.filter((r) => r.preset.id !== change.id);
      for (const key of Object.keys(selected))
        if (selected[key] === change.id) delete selected[key];
    } else throw Error();
    persist();
  }
  return {
    presets: [defaultPreset, ...presets],
    ...(change?.action === "history" && {
      history: history.filter((r) => r.preset.id === change.id),
    }),
    activeId:
      shared && change?.action === "save"
        ? change.preset.id
        : (presets.find((p) => p.id === selected[book])?.id ??
          defaultPreset.id),
  };
}
