import type { HistoryView, SearchView, RevisionAction } from "../revision/revisions";
import type { PromptChange, PromptState, PromptTask } from "../ai/prompts/prompts";
import type { Persona, PersonaChange, PersonaState } from "../ai/prompts/personas";
import type { DraftAction, DraftView } from "../ai/creation/ai";
// Fixed IDs are shared by the writer, the window manager and the tool UI.
export const plugins = {
  lock: ["锁定", "写作锁定"],
  words: ["检查", "文字检查"],
  cast: ["人物动态", "动态人物档案"],
  lore: ["设定", "世界观与人物"],
  ideas: ["随笔", "灵感随笔"],
  outline: ["大纲", "大纲"],
  rate: ["稿费", "稿费预测"],
  alarm: ["计时", "专注计时"],
  notes: ["批注", "批注与修订"],
  history: ["版本", "版本历史"],
  find: ["查找", "查找与替换"],
  prompts: ["预设", "提示词预设"],
  personas: ["人格", "说话人格"],
  chat: ["AI 助手", "AI 助手"],
  draft: ["预览", "AI 创作预览"],
  memory: ["记忆", "故事记忆"],
  studio: ["工坊", "写作工坊"],
  plot: ["剧情", "剧情管理"],
} as const;
export type ToolId = keyof typeof plugins;
export const settingGroups = {
  lock: { lock: "固定字数", random: "随机字数" },
  alarm: { alarm: "定时提醒", pom: "番茄钟" },
} as const;
export type SettingMode = "lock" | "random" | "alarm" | "pom";
export type EntryKind = "world" | "people" | "ideas";
export type EntryText = { title: string; content: string };
// Ideas keep the last explicitly saved text separate from work in progress.
export type LoreRules = {
  category?: string;
  aliases?: string;
  keywords?: string;
  priority?: number;
  mode?: "keyword" | "always" | "manual";
  enabled?: boolean;
  selected?: boolean;
  appearance?: string;
  habits?: string;
  voice?: string;
  inner?: string;
  identity?: string;
  goal?: string;
  relations?: string;
};
export type Entry = EntryText & {
  id: string;
  draft?: EntryText;
  mergeToken?: string;
  mergedIds?: string[];
  bookmark?: { category: string; origin?: import("../story/studio").Origin };
  rules?: LoreRules;
};
export type Collections = Record<EntryKind, Entry[]>;
export type EntryFocus = { kind: EntryKind; id: string; token: number };
export type EntryAction =
  | {
      type: "mergeEntries";
      kind: "world" | "people";
      id: string;
      other: string;
      stamp: string;
      otherStamp: string;
    }
  | { type: "rules"; kind: "world" | "people"; id: string; rules: LoreRules }
  | { type: "newEntry"; kind: EntryKind }
  | {
      type: "writeEntry";
      kind: EntryKind;
      id: string;
      text: EntryText;
      mergeToken?: string;
    }
  | { type: "deleteEntry"; kind: EntryKind; id: string }
  | { type: "saveIdea"; kind: "ideas"; id: string };
export type ToolField = {
  key: string;
  label: string;
  value: string;
  placeholder?: string;
  max?: number;
  unit?: string;
};
export type ResultItem = {
  from: number;
  to: number;
  text: string;
  uid?: string;
  memo?: string;
};
export type ToolView = {
  practiceCourse?: import("../tutorial/tutorial").Course;
  sharedLibrary?: boolean;
  review?: import("../revision/reviewDesk").ReviewView;
  annotations?: import("../editor/notesData").NoteItem[];
  rough?: boolean;
  id: ToolId;
  book: string;
  status: string;
  chapter?: string;
  chapterId?: string;
  fields: ToolField[];
  collections?: Partial<Collections>;
  focus?: EntryFocus;
  matches?: ResultItem[];
  proof?: import("../proof/proof").ProofView;
  references?: Record<string, string>;
  total?: number;
  running?: string;
  mode?: SettingMode;
  otherRunning?: boolean;
  outlineFocus?: number;
  prompts?: PromptState & {
    task: PromptTask;
    context?: import("../ai/prompts/prompts").PromptContext;
    error?: string;
  };
  personas?: PersonaState & {
    model: string;
    error?: string;
    refined?: string;
    refining?: boolean;
    blocked?: boolean;
  };
  modelPicker?: ReturnType<typeof import("../ai/models/modelPicker").modelPicker>;
  creation?: import("../ai/creation/Creation").CreationView;
  chat?: import("../ai/chat/chatModel").ChatView;
  draft?: DraftView;
  cast?: import("../story/cast").CastView;
  plot?: import("../story/plot").PlotView;
  studio?: import("../story/studio").StudioView;
  memory?: import("../story/memory").MemoryView;
  history?: HistoryView;
  search?: SearchView;
};
export type ToolAction =
  | { type: "demoCompared" }
  | import("../story/cast").CastAction
  | import("../proof/proof").ProofAction
  | import("../ai/chat/lookup").LookupAction
  | import("../story/plot").PlotAction
  | import("../story/studio").StudioOpen
  | import("../story/studio").StudioEvent
  | { type: "prompts"; change: PromptChange }
  | { type: "personas"; change: PersonaChange }
  | { type: "refinePersona"; persona: Persona }
  | { type: "stopRefine" }
  | { type: "selectModel"; task: import("../ai/models/modelPicker").ModelTask; profile: string }
  | { type: "configureModel"; task: import("../ai/models/modelPicker").ModelTask }
  | { type: "assistantMode"; creating: boolean }
  | import("../ai/creation/Creation").CreationEvent
  | import("../ai/chat/chatModel").ChatEvent
  | import("../story/memory").MemoryEvent
  | DraftAction
  | RevisionAction
  | EntryAction
  | { type: "edit"; key: string; value: string }
  | { type: "jump"; chapterId: string; item: ResultItem }
  | import("../editor/notesData").NoteAction
  | import("../revision/reviewDesk").ReviewAction
  | { type: "settingMode"; mode: SettingMode }
  | { type: "save" | "start" | "stop"; mode?: SettingMode };
export type ToolEvent = ToolAction | { type: "ready" | "closed" };
