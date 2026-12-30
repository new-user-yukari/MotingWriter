import type { BackupRequest, BackupPreview, RestorePlan } from "../storage/backupTypes";
import type { Reason, Deleted, Version } from "../revision/revisions";
import type { Book } from "../library/shelf";
import type { ChatMessages } from "../ai/chat/chatBackend";
import type { ToolId, ToolView, ToolEvent } from "../tools/plugins";
import { contextBridge, ipcRenderer as ipc } from "electron";
import type { PromptChange, PromptState } from "../ai/prompts/prompts";
import type { PersonaChange, PersonaState } from "../ai/prompts/personas";
import type { AccountInfo, AccountAction } from "../library/accounts";
import type {
  SafetyAction,
  SafetyView,
  Interrupted,
  BackupEvent,
} from "../storage/safety";
import type { Inspection } from "../storage/libraryHealth";
const bridge = {
  tutorialMode: (): import("../tutorial/tutorial").TutorialMode =>
    ipc.sendSync("tutorial-mode"),
  tutorialCenter: (topic?: import("../tutorial/helpTopics").HelpTopic) =>
    ipc.send("tutorial-center", topic),
  startTutorial: (): Promise<import("../tutorial/tutorial").TutorialState> =>
    ipc.invoke("tutorial", "start"),
  tutorialStep: (step: number): boolean => ipc.sendSync("tutorial-step", step),
  exportLook: (
    file: ReturnType<typeof import("../appearance/appearance").themeFile>,
  ): Promise<boolean> => ipc.invoke("export-look", file),
  recoveryCode: (password: string): Promise<string> =>
    ipc.invoke("recovery-code", password),
  settings: (
    action: SafetyAction,
  ): Promise<
    SafetyView & {
      root: string;
      version: string;
      cancelled?: boolean;
      result?: BackupEvent;
    }
  > => ipc.invoke("book-settings", action),
  inspect: (deep: boolean): Promise<Inspection> =>
    ipc.invoke("inspect-library", deep),
  lastSession: (): { interrupted?: Interrupted; warning?: string } =>
    ipc.sendSync("writing-session", "info") || {},
  writingSession: (action: "begin" | "end" | "dismiss", id: string): boolean =>
    ipc.sendSync("writing-session", action, id),
  author: (
    action?: import("../author/author").AuthorAction,
  ): import("../author/author").AuthorView => ipc.sendSync("author-info", action),
  fanComments: (
    request: import("../publishing/fanClub").FanRequest,
  ): Promise<import("../publishing/fanClub").FanResponse> =>
    ipc.invoke("serial-fans", request),
  creditWriting: (batch: import("../author/author").WritingCredit[]): boolean =>
    ipc.sendSync("author-writing", batch),
  account: (): AccountInfo => ipc.sendSync("account-info"),
  manageAccount: (request: AccountAction): Promise<AccountInfo> =>
    ipc.invoke("account-action", request),
  personas: (book: string, change?: PersonaChange): PersonaState | null =>
    ipc.sendSync("personas", book, change),
  prompts: (book: string, change?: PromptChange): PromptState | null =>
    ipc.sendSync("prompts", book, change),
  keepVersion: (id: string, key: string, label: string | null): boolean =>
    ipc.sendSync("keep-version", id, key, label),
  versions: (id: string): Version[] | null => ipc.sendSync("versions", id),
  version: (id: string, key: string): Book | null =>
    ipc.sendSync("version", id, key),
  checkpoint: (
    id: string,
    data: string,
    reason: Reason,
    target?: Deleted,
  ): boolean => ipc.sendSync("checkpoint", id, data, reason, target),
  openTool: (id: ToolId) => ipc.send("open-tool", id),
  closeEditors: () => ipc.send("close-editors"),
  closeDraft: () => ipc.send("close-draft"),
  startTools: (token: string) => ipc.send("start-tools", token),
  closeTools: (token: string) => ipc.send("close-tools", token),
  updateTool: (view: ToolView) => ipc.send("tool-view", view),
  onTool: (receive: (id: ToolId, event: ToolEvent) => void) => {
    const handle = (
      _: Electron.IpcRendererEvent,
      id: ToolId,
      event: ToolEvent,
    ) => receive(id, event);
    ipc.on("tool-event", handle);
    return () => {
      ipc.off("tool-event", handle);
    };
  },
  notify: (text: string) => ipc.send("notify", text),
  openModelSettings: (task: import("../ai/models/modelPicker").ModelTask, source?: ToolId): Promise<import("../ai/models/profiles").ModelView | undefined> => ipc.invoke("open-model-settings",task,source),
  saveModels: (
    profiles: import("../ai/models/profiles").ProfileInput[],
    routes: import("../ai/models/profiles").Routes,
  ): Promise<import("../ai/models/profiles").ModelView> =>
    ipc.invoke("models-save", profiles, routes),
  config: (): import("../ai/models/profiles").ModelView => ipc.sendSync("configInfo"),
  load: () => ipc.sendSync("load"),
  transfer: (mode: "project"): Promise<string> =>
    ipc.invoke("library-transfer", mode),
  backupExport: (request: BackupRequest): Promise<string> =>
    ipc.invoke("backup-export", request),
  backupPreview: (): Promise<BackupPreview | null> =>
    ipc.invoke("backup-preview"),
  backupPrepare: (
    ticket: string,
    request: BackupRequest,
  ): Promise<RestorePlan | null> =>
    ipc.invoke("backup-prepare", ticket, request),
  backupReload: (ticket: string) => ipc.send("backup-reload", ticket),
  backupCommit: (ticket: string): Promise<boolean> =>
    ipc.invoke("backup-commit", ticket),
  backupCancel: (ticket: string): Promise<void> =>
    ipc.invoke("backup-cancel", ticket),
  backupFolder: (): Promise<string> => ipc.invoke("backup-folder"),
  saveDelta: (id: string, text: string): boolean =>
    ipc.sendSync("save-delta", id, text),
  save: (id: string, text: string) => ipc.sendSync("save", id, text),
  exportProject: (id: string, includePreset: boolean): Promise<string> =>
    ipc.invoke("export-project", id, includePreset),
  exportEdition: (edition: import("../edition/edition").Publication): Promise<string> =>
    ipc.invoke("export", edition),
  configure: (
    url: string,
    model: string,
    key: string,
    streamUsage = true,
    clearKey = false,
  ): Promise<import("../ai/models/profiles").ModelView> =>
    ipc.invoke("config", url, model, key, streamUsage, clearKey),
  probe: (
    mode: "list" | "test",
    input: import("../ai/models/modelClient").ModelInput,
  ): Promise<import("../ai/models/modelClient").ProbeResult> =>
    ipc.invoke("probe", mode, input),
  usage: (): import("../ai/models/usage").UsageLog => ipc.sendSync("usage-info"),
  onUsage: (cb: (log: import("../ai/models/usage").UsageLog) => void) => {
    const handle = (
      _: Electron.IpcRendererEvent,
      log: import("../ai/models/usage").UsageLog,
    ) => cb(log);
    ipc.on("usage-update", handle);
    return () => {
      ipc.off("usage-update", handle);
    };
  },
  ask: (
    messages: import("../ai/creation/ai").Messages,
    sampling?: import("../ai/models/sampling").Sampling,
  ): Promise<string> => ipc.invoke("ask", messages, sampling),
  draftLoad: (
    bookId: string,
    chapter: string,
  ): import("../ai/creation/drafts").Drafts | undefined | null => {
    try {
      const result = ipc.sendSync("draftLoad", bookId, chapter);
      return result?.missing === true ? undefined : (result?.data ?? null);
    } catch {
      return null;
    }
  },
  draftSave: (
    bookId: string,
    chapter: string,
    data: import("../ai/creation/drafts").Drafts,
  ): boolean => {
    try {
      return ipc.sendSync("draftSave", bookId, chapter, data) === true;
    } catch {
      return false;
    }
  },
  chatLoad: (bookId: string): unknown => {
    try {
      const result = ipc.sendSync("chatLoad", bookId);
      return result?.missing === true ? undefined : (result?.data ?? null);
    } catch {
      return null;
    }
  },
  chatSave: (bookId: string, data: unknown): boolean => {
    try {
      return ipc.sendSync("chatSave", bookId, data) === true;
    } catch {
      return false;
    }
  },
  chatReply: (
    id: string,
    messages: ChatMessages,
    sampling?: import("../ai/models/sampling").Sampling,
  ): Promise<import("../ai/models/usage").ReplyResult> =>
    ipc.invoke("chatAsk", id, messages, "对话", sampling),
  exportCommand: (
    command: import("../ai/creation/quickEdits").QuickEdit,
  ): Promise<boolean> => ipc.invoke("quick-export", command),
  chatAsk: async (
    id: string,
    messages: ChatMessages,
    task = "对话",
    profile?: string,
  ): Promise<string> => {
    const result = await ipc.invoke(
      "chatAsk",
      id,
      messages,
      task,
      undefined,
      profile,
    );
    if (result.error) throw Error(result.error);
    return result.text;
  },
  onChatChunk: (cb: (id: string, delta: string) => void): (() => void) => {
    const handle = (_: Electron.IpcRendererEvent, id: string, delta: string) =>
      cb(id, delta);
    ipc.on("chatChunk", handle);
    return () => {
      ipc.off("chatChunk", handle);
    };
  },
  chatStop: (id: string): void => ipc.send("chatStop", id),
  folder: () => ipc.invoke("folder"),
};
contextBridge.exposeInMainWorld("desk", bridge);
declare global {
  interface Window {
    desk: typeof bridge;
  }
}
