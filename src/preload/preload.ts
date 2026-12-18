// Inline copy of Phase 1 IPC channels so preload stays self-contained in Electron sandbox mode.
const IPC = {
  studio: {
    getInit: "studio:get-init",
    saveStore: "studio:save-store",
    windowAction: "studio:window-action",
    openExternal: "studio:open-external",
    reportIssue: "studio:report-issue",
  },
  license: {
    verify: "license:verify",
    order: "license:order",
    health: "license:health",
  },
  bridge: {
    status: "bridge:status",
    enqueue: "bridge:enqueue",
    results: "bridge:results",
    clearResults: "bridge:clear-results",
  },
} as const;
import { contextBridge, ipcRenderer } from "electron";

export interface FileNode {
  name: string;
  relativePath: string;
  type: "file" | "folder";
  children?: FileNode[];
}

export interface CheckpointMeta {
  id: string;
  label: string;
  createdAt: string;
  fileCount: number;
}

export interface ParsedFileChange {
  relativePath: string;
  content: string;
  action: "create" | "modify";
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface AgentImageAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

contextBridge.exposeInMainWorld("zydive", {
  getInit: () => ipcRenderer.invoke(IPC.studio.getInit),
  saveStore: (patch: Record<string, unknown>) => ipcRenderer.invoke(IPC.studio.saveStore, patch),
  windowAction: (action: "min" | "max" | "close") => ipcRenderer.invoke(IPC.studio.windowAction, action),
  openExternal: (url: string) => ipcRenderer.invoke(IPC.studio.openExternal, url),

  verifyLicense: (key: string) => ipcRenderer.invoke(IPC.license.verify, key),
  submitOrder: (payload: {
    name: string;
    contact: string;
    plan: string;
    method: string;
    lang: string;
  }) => ipcRenderer.invoke(IPC.license.order, payload),
  submitIssueReport: (payload: {
    title: string;
    description: string;
    hwid?: string;
    version?: string;
    workspace?: string;
  }) => ipcRenderer.invoke(IPC.studio.reportIssue, payload),
  checkHealth: () => ipcRenderer.invoke(IPC.license.health),
  checkUpdate: () => ipcRenderer.invoke("updater:check"),

  selectFolder: () => ipcRenderer.invoke("workspace:select-folder"),
  createProjectFolder: (projectName: string, stack?: string) =>
    ipcRenderer.invoke("workspace:create-folder", projectName, stack),
  openInExplorer: (targetPath: string) => ipcRenderer.invoke("workspace:open-explorer", targetPath),
  exportProjectZip: (folder: string) => ipcRenderer.invoke("workspace:export-zip", folder),
  initRulesFile: (folder: string, stack?: string) => ipcRenderer.invoke("workspace:init-rules", folder, stack),
  scanTree: (folder: string) => ipcRenderer.invoke("workspace:scan", folder),
  readFile: (folder: string, relPath: string) => ipcRenderer.invoke("workspace:read-file", folder, relPath),
  applyChanges: (
    folder: string,
    changes: ParsedFileChange[],
    label?: string,
    autoBackup?: boolean
  ) => ipcRenderer.invoke("workspace:apply-changes", folder, changes, label, autoBackup),
  deleteFile: (folder: string, relPath: string) => ipcRenderer.invoke("workspace:delete-file", folder, relPath),

  listCheckpoints: (folder: string) => ipcRenderer.invoke("checkpoints:list", folder),
  restoreCheckpoint: (folder: string, checkpointId: string) =>
    ipcRenderer.invoke("checkpoints:restore", folder, checkpointId),

  runAgent: (params: {
    licenseKey: string;
    prompt: string;
    history: ChatHistoryItem[];
    workspaceRoot?: string;
    stack?: string;
    explicitMode?: "auto" | "code" | "reason" | "fast";
    agentMode?: "build" | "plan";
    attachments?: AgentImageAttachment[];
    temperature?: number;
    autoContinue?: boolean;
    isAutoHeal?: boolean;
  }) => ipcRenderer.invoke("agent:run", params),
  cancelAgent: () => ipcRenderer.invoke("agent:cancel"),
  onAgentStep: (cb: (step: string) => void) => {
    const listener = (_e: unknown, step: string) => cb(step);
    ipcRenderer.on("agent:step", listener);
    return () => ipcRenderer.removeListener("agent:step", listener);
  },
  onAgentChunk: (cb: (accumulated: string) => void) => {
    const listener = (_e: unknown, chunk: string) => cb(chunk);
    ipcRenderer.on("agent:chunk", listener);
    return () => ipcRenderer.removeListener("agent:chunk", listener);
  },

  startTerminal: (cwd: string) => ipcRenderer.invoke("terminal:start", cwd),
  writeTerminal: (input: string) => ipcRenderer.invoke("terminal:write", input),
  runTerminalCommand: (cmd: string) => ipcRenderer.invoke("terminal:run", cmd),
  getTerminalOutput: () => ipcRenderer.invoke("terminal:get-output"),
  readClipboardText: () => ipcRenderer.invoke("clipboard:read"),
  writeClipboardText: (text: string) => ipcRenderer.invoke("clipboard:write", text),
  onTerminalData: (cb: (chunk: string) => void) => {
    const listener = (_e: unknown, chunk: string) => cb(chunk);
    ipcRenderer.on("terminal:data", listener);
    return () => ipcRenderer.removeListener("terminal:data", listener);
  },

  bridge: {
    status: () => ipcRenderer.invoke(IPC.bridge.status),
    enqueue: (params: {
      target?: "roblox" | "unity" | "fivem";
      action: string;
      payload?: Record<string, unknown>;
    }) => ipcRenderer.invoke(IPC.bridge.enqueue, params),
    results: () => ipcRenderer.invoke(IPC.bridge.results),
    clearResults: () => ipcRenderer.invoke(IPC.bridge.clearResults),
  },
  onUpdateAvailable: (cb: (info: { version: string; url: string }) => void) => {
    const listener = (_e: unknown, info: { version: string; url: string }) => cb(info);
    ipcRenderer.on("update:available", listener);
    return () => ipcRenderer.removeListener("update:available", listener);
  },
});