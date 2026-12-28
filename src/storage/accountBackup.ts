import { isDeepStrictEqual } from "node:util";
import { parseShelf } from "../library/shelfModel";
import { readPrefs } from "../editor/editorPrefs";
import { readAppearance } from "../edition/edition";
import { parseLayouts } from "../appearance/workspaceLayout";
import { parseTheme, themeFile } from "../appearance/appearance";
import { checkLibrary } from "../proof/checkPacks";
import { loadProfiles, type Profiles, type Profile } from "../ai/models/profiles";
import { endpoint } from "../ai/models/modelClient";
import { validLog, emptyUsage, type UsageLog } from "../ai/models/usage";
import {
  decodePackage,
  packItems,
  readItems,
  installSelection,
  type Item,
} from "./libraryBackup";
import {
  type BackupGroup,
  type PersonalData,
  type BackupRequest,
  selection,
  selectPersonal,
} from "./backupTypes";
import type { Author } from "../author/author";

type PortableModels = {
  routes: Profiles["routes"];
  profiles: Omit<Profile, "secret">[];
};
type Manifest = {
  created: number;
  appVersion: string;
  groups: BackupGroup[];
  personal: PersonalData;
  models?: PortableModels;
  usage?: UsageLog;
};
export type Contents = { meta: Manifest; entries: Item[]; version: number };
export type LocalAccount = {
  progress?: Author;
  models?: Profiles;
  usage?: UsageLog;
};
function ensure(condition: unknown): asserts condition {
  if (!condition) throw Error("备份清单或个人设置无效，未更改本机数据。");
}
function same<T>(input: unknown, valid: T) {
  ensure(isDeepStrictEqual(input, valid));
  return valid;
}
export function personalData(
  data: PersonalData,
  groups: BackupGroup[],
): PersonalData {
  ensure(data && typeof data === "object" && !Array.isArray(data));
  const result: PersonalData = {};
  if (groups.includes("shelf"))
    result.shelf = parseShelf(JSON.stringify(data.shelf));
  if (groups.includes("layout"))
    result.layout = parseLayouts(JSON.stringify(data.layout));
  if (groups.includes("checks")) result.checks = checkLibrary(data.checks);
  if (groups.includes("editor")) {
    ensure(data.editor);
    const { font, size, line, theme, notes } = readAppearance(
      JSON.stringify(data.editor.reader),
    );
    result.editor = {
      writing: readPrefs(JSON.stringify(data.editor.writing)),
      reader: { font, size, line, theme, notes },
    };
  }
  if (groups.includes("appearance")) {
    const a = data.appearance;
    ensure(a && Array.isArray(a.saved));
    const names = new Set<string>();
    result.appearance = {
      current: parseTheme(a.current),
      saved: a.saved.map((item) => {
        const { name, theme } = themeFile({
          format: "LoreWeaverTheme",
          version: 1,
          name: item.name,
          theme: item.theme,
        });
        ensure(!names.has(name));
        names.add(name);
        return { name, theme };
      }),
    };
  }
  return same(data, result);
}
// Build a fresh object from public fields. No secrets, including encrypted ones,
// cross the backup boundary, even if a profile gains fields in a future release.
export function publicModels(source: Profiles): PortableModels {
  const { primary, chat, creation, summary, backup } = source.routes;
  return {
    routes: { primary, chat, creation, summary, backup },
    profiles: source.profiles.map(
      ({ id, name, url, model, streamUsage, sampling }) => ({
        id,
        name,
        url,
        model,
        streamUsage: streamUsage !== false,
        sampling,
      }),
    ),
  };
}
export function importModels(data: PortableModels, current?: Profiles) {
  ensure(data && Array.isArray(data.profiles));
  const profiles = data.profiles.map((p) => {
    const prev = current?.profiles.find(
      (old) => old.id === p.id && old.url === p.url,
    );
    return { ...p, secret: prev?.secret ?? "" };
  });
  const one = profiles[0];
  // A fresh account or an old single-interface installation may be incomplete.
  const legacy =
    profiles.length === 1 && one.id === "main" && (!one.url || !one.model);
  if (legacy && one.url) ensure(endpoint(one.url) === one.url);
  const disk = legacy
    ? {
        url: one.url,
        model: one.model,
        streamUsage: one.streamUsage,
        secret: one.secret,
      }
    : { version: 1, profiles, routes: data.routes };
  const library = loadProfiles(disk);
  same(data, publicModels(library));
  return { disk, library };
}
function cleanLog(value: UsageLog | undefined) {
  ensure(validLog(value) && !value.unsaved);
  const log = emptyUsage();
  for (const key of Object.keys(log) as (keyof UsageLog)[])
    if (key !== "recent" && key !== "unsaved") log[key] = value[key];
  log.recent = value.recent.map(
    ({ at, task, ok, model, input, output, total, cached }) => {
      ensure(typeof ok === "boolean");
      return {
        at,
        task,
        ok,
        model,
        ...(input !== undefined && { input }),
        ...(output !== undefined && { output }),
        ...(total !== undefined && { total }),
        ...(cached !== undefined && { cached }),
      };
    },
  );
  return same(value, log);
}
function manifest(data: Manifest) {
  ensure(
    data &&
      Number.isSafeInteger(data.created) &&
      data.created > 0 &&
      data.created <= 8640000000000000 &&
      typeof data.appVersion === "string" &&
      /^\d+\.\d+\.\d+$/.test(data.appVersion),
  );
  const groups = selection(data.groups);
  const result: Manifest = {
    created: data.created,
    appVersion: data.appVersion,
    groups,
    personal: personalData(data.personal, groups),
  };
  if (groups.includes("models")) {
    ensure(data.models);
    importModels(data.models);
    result.models = data.models;
  }
  if (groups.includes("usage")) result.usage = cleanLog(data.usage);
  return same(data, result);
}
export function packAccount(
  root: string,
  request: BackupRequest,
  local: LocalAccount,
  appVersion: string,
) {
  const groups = selection(request.groups);
  const entries = groups.includes("books") ? readItems(root) : [];
  if (groups.includes("progress")) {
    ensure(local.progress);
    entries.push({
      name: "author.json",
      bytes: Buffer.from(JSON.stringify(local.progress)),
    });
  }
  const meta: Manifest = {
    created: Date.now(),
    appVersion,
    groups,
    personal: request.personal,
  };
  if (groups.includes("models")) {
    ensure(local.models);
    meta.models = publicModels(local.models);
  }
  if (groups.includes("usage")) meta.usage = local.usage;
  const bytes = Buffer.from(JSON.stringify(manifest(meta)));
  return packItems(entries, "LoreWeaver", bytes);
}
export function openAccount(data: Buffer): Contents {
  const { version, metadata, entries } = decodePackage(
    data,
    "LoreWeaver",
    true,
  );
  const books = entries.some((e) => e.name !== "author.json"),
    progress = entries.some((e) => e.name === "author.json");
  const meta: Manifest = metadata
    ? manifest(
        JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(metadata)),
      )
    : {
        created: 0,
        appVersion: "",
        groups: [
          ...(books ? ["books" as const] : []),
          ...(progress ? ["progress" as const] : []),
        ],
        personal: {},
      };
  ensure(
    meta.groups.includes("progress") === progress &&
      (!books || meta.groups.includes("books")),
  );
  return { version, entries, meta };
}
export function describeBackup({ version, entries, meta }: Contents) {
  const books = entries.filter((e) => /^book[^/]*\.json$/.test(e.name)).length;
  const details: Partial<Record<BackupGroup, string>> = {
    books: `${books} 部作品，含对话、草稿、历史、预设和人格`,
    progress: "签到、成就、钓鱼、书房、交易、经营与连载",
  };
  const { personal: p } = meta;
  if (p.shelf)
    details.shelf = `收藏 ${p.shelf.favorites.length} 部，含休闲娱乐开关`;
  if (p.editor) details.editor = "编辑习惯、快捷键与连续阅读偏好";
  if (p.layout)
    details.layout = `当前布局和 ${p.layout.saved.length} 套命名方案`;
  if (p.appearance)
    details.appearance = `当前外观和 ${p.appearance.saved.length} 套命名方案，含背景图`;
  if (p.checks) details.checks = `${p.checks.length} 个扩展，含自定义术语`;
  if (meta.models)
    details.models = `${meta.models.profiles.length} 个接口，不含密钥`;
  if (meta.usage)
    details.usage = `${meta.usage.calls} 次调用，${meta.usage.total.toLocaleString()} Token`;
  return {
    version,
    created: meta.created,
    appVersion: meta.appVersion,
    groups: meta.groups,
    books,
    details,
  };
}
export function applyAccount(
  root: string,
  archive: Contents,
  chosen: BackupGroup[],
  current: Profiles,
) {
  const groups = selection(chosen, archive.meta.groups);
  const { meta, entries } = archive;
  const models = groups.includes("models")
    ? importModels(meta.models!, current)
    : undefined;
  const usage = groups.includes("usage") ? meta.usage : undefined;
  const author = groups.includes("progress")
    ? entries.find((e) => e.name === "author.json")
    : undefined;
  const before = installSelection(
    root,
    groups.includes("books")
      ? entries.filter((e) => e.name !== "author.json")
      : undefined,
    {
      ...(author && { "author.json": author.bytes }),
      ...(models && { "model.json": Buffer.from(JSON.stringify(models.disk)) }),
      ...(usage && { "usage.json": Buffer.from(JSON.stringify(usage)) }),
    },
  );
  return { before, models: models?.library, usage };
}
