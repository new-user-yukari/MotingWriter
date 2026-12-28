import type { EntryKind } from "../tools/plugins";

export const reasons = {
  auto: "自动备份",
  manual: "手动备份",
  replace: "替换前",
  ai: "AI 改稿前",
  work: "作品管理前",
  progress: "调整章节状态前",
  organize: "整理章节前",
  format: "段落整理前",
  plot: "剧情管理修改前",
  restore: "恢复前",
  delete: "删除前",
};
export const itemNames = {
  chapter: "章节",
  batch: "批量删章",
  volume: "卷",
  empty: "卷目录",
  world: "词条",
  people: "人物",
  ideas: "随笔",
};
export type Deleted = {
  ids?: string[];
  kind: EntryKind | "batch" | "chapter" | "volume" | "empty";
  id: string;
  title: string;
};
export type Reason = keyof typeof reasons;
export type Version = {
  label?: string;
  labelsDamaged?: boolean;
  key: string;
  at: number;
  reason: Reason;
  target?: Deleted;
};
export type Checkpoint = (reason: Reason, target?: Deleted) => boolean;
export type HistoryView = {
  list: Version[];
  comparison?: import("./versionDiff").ComparisonView;
  recycle: boolean;
  key?: string;
  chapters?: { id: string; label: string }[];
  chapterId?: string;
  caption?: string;
  text?: string;
  roughText?: string;
  rough?: boolean;
  message?: string;
  error?: string;
};
export type Query = {
  term: string;
  scope: "chapter" | "volume" | "book";
  exact: boolean;
};
export const pageSize = 60;
export type SearchView = {
  lookup?: import("../ai/chat/lookup").LookupView;
  rough: boolean;
  query: Query;
  token: string;
  locked?: number;
  total: number;
  chapters: number;
  page: number;
  rows: {
    label: string;
    before: string;
    hit: string;
    after: string;
    note: boolean;
    locked?: boolean;
  }[];
  message?: string;
  error?: string;
};
export type RevisionAction =
  | { type: "search"; query: Query }
  | { type: "page"; token: string; page: number }
  | { type: "locate"; token: string; index: number }
  | {
      type: "replace";
      token: string;
      indices: number[];
      only: boolean;
      value: string;
    }
  | {
      type: "history";
      recycle: boolean;
      keepComparison?: boolean;
      key?: string;
      chapterId?: string;
    }
  | { type: "checkpoint" }
  | { type: "keepVersion"; key: string; label: string | null }
  | {
      type: "compareVersion";
      key: string;
      chapterId: string;
      rough: boolean;
      against?: string;
    }
  | { type: "restoreParts"; token: string; ids: number[] }
  | {
      type: "restore";
      key: string;
      mode: "chapter" | "book" | "recycle" | "rough";
      chapterId?: string;
    };
