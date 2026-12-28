import type { Theme } from "../appearance/appearance";
import type { LayoutState } from "../appearance/workspaceLayout";
import type { ShelfPrefs } from "../library/shelfModel";
import type { EditorPrefs } from "../editor/editorPrefs";
import type { ReadingPrefs } from "../edition/edition";
import type { InstalledCheck } from "../proof/checkPacks";

export const backupLabels = {
  books: "书稿库",
  progress: "养成进度",
  shelf: "书架偏好与收藏",
  editor: "编辑习惯与快捷键",
  appearance: "外观方案与背景",
  layout: "自定义布局",
  checks: "文字检查扩展",
  models: "模型配置",
  usage: "Token 用量记录",
};
export type BackupGroup = keyof typeof backupLabels;
export const backupGroups = Object.keys(backupLabels) as BackupGroup[];
export type PersonalData = {
  shelf?: ShelfPrefs;
  editor?: { writing: EditorPrefs; reader: ReadingPrefs };
  appearance?: { current: Theme; saved: { name: string; theme: Theme }[] };
  layout?: LayoutState;
  checks?: InstalledCheck[];
};
export type BackupPreview = {
  ticket: string;
  file: string;
  created: number;
  version: number;
  appVersion: string;
  books: number;
  groups: BackupGroup[];
  details: Partial<Record<BackupGroup, string>>;
};
export type BackupRequest = { groups: BackupGroup[]; personal: PersonalData };
export type RestorePlan = { personal: PersonalData; before: string };
export function selection(input: unknown, available = backupGroups) {
  if (
    !Array.isArray(input) ||
    !input.length ||
    new Set(input).size !== input.length ||
    input.some((k) => !available.includes(k))
  )
    throw Error("请选择备份中存在的项目。");
  return backupGroups.filter((k) => input.includes(k));
}
export function selectPersonal(
  data: PersonalData,
  groups: BackupGroup[],
): PersonalData {
  const keys: (keyof PersonalData)[] = [
    "shelf",
    "editor",
    "appearance",
    "layout",
    "checks",
  ];
  return Object.fromEntries(
    keys.filter((k) => groups.includes(k)).map((k) => [k, data[k]]),
  );
}
