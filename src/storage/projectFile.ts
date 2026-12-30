import { outputPath } from "../desktop/appFiles";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
import { bookId } from "./archive";
import {
  checkDir,
  installItems,
  limit,
  ownedBy,
  packItems,
  readItems,
  unpackItems,
  validateItem,
  writePackage,
  type Item,
} from "./libraryBackup";
import { creationSystem } from "../ai/creation/ai";
import { count } from "../editor/counts";
import type { Drafts } from "../ai/creation/drafts";
import { promptState } from "../ai/prompts/promptStore";
import { personaState, storedPersonaId } from "../ai/prompts/personaStore";
import { defaultPreset, type PromptPreset } from "../ai/prompts/prompts";
import {
  builtInPersonas,
  personaLimits,
  type Persona,
} from "../ai/prompts/personas";
import type { Book } from "../library/shelf";

const format = "LoreWeaverProject";
const shared = ["prompts.json", "personas.json"] as const;
const json = (value: unknown) => Buffer.from(JSON.stringify(value));
const parse = (bytes: Buffer) =>
  JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
const builtinPersona = (id: string) => builtInPersonas.some((p) => p.id === id);
// Shared files are never copied verbatim. Keep just this book's selection.
function selectedItem(item: Item, id: string): Item {
  const raw = parse(item.bytes);
  if (item.name === "prompts.json") {
    const { activeId, presets } = promptState(id, raw, undefined, () => {});
    return {
      name: item.name,
      bytes: json({
        selected: { [id]: activeId },
        presets: presets.filter(
          (p) => p.id === activeId && p.id !== defaultPreset.id,
        ),
      }),
    };
  }
  const { activeId, personas } = personaState(id, raw, undefined, () => {});
  return {
    name: item.name,
    bytes: json({
      selected: { [id]: activeId },
      personas: personas.filter(
        (p) => p.id === activeId && !builtinPersona(p.id),
      ),
    }),
  };
}
function projectBook(entries: Item[]) {
  const primary = entries.filter(
    (e) => bookId.test(e.name.slice(0, -5)) && e.name.endsWith(".json"),
  );
  if (primary.length !== 1)
    throw Error("墨汀作品文件必须包含且只包含一部作品。");
  const book: Book = parse(primary[0].bytes);
  if (typeof book.id !== "string" || primary[0].name !== book.id + ".json")
    throw Error("作品编号不匹配。");
  for (const entry of entries) {
    if (ownedBy(entry.name, book.id)) continue;
    if (!shared.some((n) => n === entry.name))
      throw Error("墨汀作品文件含其他作品或无关的共享资料。");
    const expected = parse(selectedItem(entry, book.id).bytes);
    const raw = parse(entry.bytes);
    // Normalize only this book's known legacy choice. Extra selections and
    // unrelated custom personas must still fail the strict project check.
    if (entry.name === "personas.json" && Object.hasOwn(raw.selected, book.id))
      raw.selected[book.id] = storedPersonaId(raw.selected[book.id]);
    if (!isDeepStrictEqual(raw, expected))
      throw Error("墨汀作品文件含其他作品或无关的共享资料。");
  }
  return book;
}
// Every saved draft embeds the system message compiled at generation time,
// possibly from an older preset. Replace all versions only in the outgoing copy.
function withoutDraftPresets(entry: Item): Item {
  validateItem(entry, format);
  const raw = parse(entry.bytes);
  const data: Drafts = raw.data;
  for (const version of data.versions) {
    const { plan, task } = version;
    if (task.smartLimit) version.referenceSystemLength ??= plan.system.length;
    const required = task.goal - (plan.append ? count(plan.data.本章正文) : 0);
    plan.system = creationSystem(task, required);
    plan.presetName = defaultPreset.name;
    delete plan.sampling;
    delete plan.allocation;
    delete plan.hints;
  }
  return { name: entry.name, bytes: json(raw) };
}
export function packProject(root: string, id: string, includePreset = true) {
  if (typeof id !== "string" || !bookId.test(id)) throw Error("作品编号无效。");
  const entries = readItems(root, id, includePreset).map((e) => {
    if (!includePreset && e.name.startsWith("drafts/"))
      return withoutDraftPresets(e);
    if (!ownedBy(e.name, id)) return selectedItem(e, id);
    if (e.name === id + ".json") {
      // An old shelf item may never have been opened in Writer. Only complete
      // missing legacy identifiers in the exported copy, never in the live file.
      const original: Book = parse(e.bytes);
      if (
        !original.volumes?.length &&
        original.chapters?.every((c) => !c.volume)
      ) {
        original.volumes = [{ id: "legacy-volume", title: "第1卷" }];
        original.chapters.forEach((c, i) => {
          c.volume = "legacy-volume";
          c.id ??= `legacy-chapter-${i + 1}`;
        });
      }
      original.id ??= id;
      return { name: e.name, bytes: json(original) };
    }
    return e;
  });
  projectBook(entries);
  return packItems(entries, format);
}
export function exportProject(
  root: string,
  id: string,
  destination: string,
  includePreset = false,
) {
  const target = outputPath(destination, "project");
  writePackage(root, target, packProject(root, id, includePreset));
  return target;
}
export function openProject(data: Buffer) {
  const entries = unpackItems(data, format);
  const book = projectBook(entries);
  return { entries, book };
}
function importedName(
  name: string,
  n: number,
  length = Number.MAX_SAFE_INTEGER,
) {
  const suffix = n === 1 ? "（导入）" : `（导入 ${n}）`;
  return (
    name.slice(0, length - suffix.length).replace(/[\ud800-\udbff]$/, "") +
    suffix
  );
}
// Reuse an identical selection, including an earlier import renamed on conflict.
function resolveChoice<T extends Persona | PromptPreset>(
  incoming: T,
  local: T[],
  max?: number,
) {
  let name = incoming.name;
  for (let i = 1; ; i++) {
    const existing = local.find((p) => p.name.trim() === name.trim());
    if (!existing) return { copy: { ...incoming, id: randomUUID(), name } };
    if (
      isDeepStrictEqual(existing, {
        ...incoming,
        id: existing.id,
        name: existing.name,
      })
    )
      return { id: existing.id };
    name = importedName(incoming.name, i, max);
  }
}
function mergeSelection(
  entry: Item,
  old: string,
  id: string,
  local: unknown,
  presetIds: Map<string, string>,
) {
  const raw = parse(entry.bytes);
  let bytes: Buffer | undefined;
  const save = (s: string) => {
    bytes = Buffer.from(s);
  };
  if (entry.name === "prompts.json") {
    const selected = promptState(old, raw, undefined, () => {});
    if (selected.activeId === defaultPreset.id) return;
    const current = promptState(id, local, undefined, () => {});
    const choice = resolveChoice(
      selected.presets.find((p) => p.id === selected.activeId)!,
      current.presets,
    );
    presetIds.set(selected.activeId, choice.copy?.id ?? choice.id!);
    promptState(
      id,
      local,
      choice.copy
        ? { action: "save", preset: choice.copy }
        : { action: "select", id: choice.id! },
      save,
    );
  } else {
    const selected = personaState(old, raw, undefined, () => {});
    if (selected.activeId === builtInPersonas[0].id) return;
    const current = personaState(id, local, undefined, () => {});
    const choice = resolveChoice(
      selected.personas.find((p) => p.id === selected.activeId)!,
      current.personas,
      personaLimits.name,
    );
    personaState(
      id,
      local,
      choice.copy
        ? { action: "save", persona: choice.copy }
        : { action: "select", id: choice.id! },
      save,
    );
  }
  return bytes;
}
export function importProject(
  root: string,
  project: ReturnType<typeof openProject>,
) {
  const { entries, book } = project;
  const old = book.id,
    id = "book-" + randomUUID();
  const incoming: Item[] = [],
    replace: string[] = [];
  checkDir(root);
  for (const dir of ["versions", "drafts", "chats"])
    checkDir(path.join(root, dir));
  if (fs.existsSync(path.join(root, "versions", id)))
    throw Error("新作品编号冲突，请重试。");
  const titles = new Set<string>();
  for (const name of fs.readdirSync(root)) {
    if (!name.endsWith(".json") || !bookId.test(name.slice(0, -5))) continue;
    try {
      const file = path.join(root, name);
      if (fs.lstatSync(file).isFile())
        titles.add(parse(fs.readFileSync(file)).title);
    } catch {
      /* An unrelated damaged book must not prevent importing. */
    }
  }
  let title = book.title;
  for (let i = 1; titles.has(title); i++) title = importedName(book.title, i);
  // Resolve the shared preset first, even if it was packed after the chapters.
  // The imported copy keeps the block IDs but can receive a new preset ID.
  const presetIds = new Map<string, string>();
  for (const entry of [...entries].sort(
    (a, b) =>
      Number(b.name === "prompts.json") - Number(a.name === "prompts.json"),
  )) {
    const { name, bytes } = entry;
    if (!ownedBy(name, old)) {
      if (!shared.some((n) => n === name)) throw Error("无法识别的作品资料。");
      const file = path.join(root, name),
        stat = fs.lstatSync(file, { throwIfNoEntry: false });
      if (stat && !stat.isFile()) throw Error("共享资料路径无效。");
      const next = mergeSelection(
        entry,
        old,
        id,
        stat ? parse(fs.readFileSync(file)) : undefined,
        presetIds,
      );
      if (next) {
        if (stat) replace.push(name);
        incoming.push({ name, bytes: next });
      }
      continue;
    }
    const target = name.replace(old, id);
    if (fs.lstatSync(path.join(root, target), { throwIfNoEntry: false }))
      throw Error("新作品编号冲突，请重试。");
    if (name === `versions/${old}/kept.json`) {
      incoming.push({ name: target, bytes });
    } else if (name.startsWith("chats/") || name.startsWith("drafts/")) {
      incoming.push({
        name: target,
        bytes: json({ ...parse(bytes), bookId: id }),
      });
    } else {
      const history = name.startsWith("versions/");
      const source: Book = history
        ? parse(gunzipSync(bytes, { maxOutputLength: limit }))
        : book;
      const ref = source.studio?.direction?.presetStyle;
      const mapped = ref && presetIds.get(ref.presetId);
      const studio = source.studio;
      // Keep the original fingerprint domain for reviewed work and its undo snapshots.
      const next = json({
        ...source,
        ...(studio &&
          ref &&
          mapped && {
            studio: {
              ...studio,
              direction: {
                ...studio.direction,
                presetStyle: { ...ref, presetId: mapped },
              },
            },
          }),
        id,
        workOrigin: source.workOrigin ?? old,
        title: history ? source.title : title,
      });
      incoming.push({
        name: target,
        bytes: history ? gzipSync(next, { level: 1 }) : next,
      });
    }
  }
  // Install the main manuscript last. Everything above is read-only.
  incoming.sort(
    (a, b) => Number(a.name === id + ".json") - Number(b.name === id + ".json"),
  );
  installItems(root, incoming, replace, true);
  return { id, title };
}
