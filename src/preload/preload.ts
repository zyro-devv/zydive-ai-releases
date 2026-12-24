// Inline copy of IPC channels so preload stays self-contained in Electron sandbox mode.
const IPC = {
  studio: {
    getInit: "studio:get-init",
    saveStore: "studio:save-store",
    windowAction: "studio:window-action",
    openExternal: "studio:open-external",
    reportIssue: "studio:report-issue",
    setTaskbarState: "studio:set-taskbar-state",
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
  workspace: {
    selectFolder: "workspace:select-folder",
    createFolder: "workspace:create-folder",
    openExplorer: "workspace:open-explorer",
    exportZip: "workspace:export-zip",
    initRules: "workspace:init-rules",
    scan: "workspace:scan",
    readFile: "workspace:read-file",
    applyChanges: "workspace:apply-changes",
    deleteFile: "workspace:delete-file",
  },
  checkpoints: {
    list: "checkpoints:list",
    restore: "checkpoints:restore",
  },
  agent: {
    run: "agent:run",
    cancel: "agent:cancel",
    step: "agent:step",
    chunk: "agent:chunk",
  },
  terminal: {
    start: "terminal:start",
    write: "terminal:write",
    run: "terminal:run",
    getOutput: "terminal:get-output",
    data: "terminal:data",
  },
  clipboard: {
    read: "clipboard:read",
    write: "clipboard:write",
  },
  updater: {
    check: "updater:check",
    install: "updater:install",
    available: "update:available",
  },
  mcp: {
    getStatuses: "mcp:get-statuses",
    getAllTools: "mcp:get-all-tools",
    callTool: "mcp:call-tool",
    reloadAll: "mcp:reload-all",
    setupRobloxStudio: "mcp:setup-roblox-studio",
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
  checkUpdate: () => ipcRenderer.invoke(IPC.updater.check),
  installUpdateNow: () => ipcRenderer.invoke(IPC.updater.install),

  selectFolder: () => ipcRenderer.invoke(IPC.workspace.selectFolder),
  createProjectFolder: (projectName: string, stack?: string) =>
    ipcRenderer.invoke(IPC.workspace.createFolder, projectName, stack),
  openInExplorer: (targetPath: string) => ipcRenderer.invoke(IPC.workspace.openExplorer, targetPath),
  exportProjectZip: (folder: string) => ipcRenderer.invoke(IPC.workspace.exportZip, folder),
  initRulesFile: (folder: string, stack?: string) => ipcRenderer.invoke(IPC.workspace.initRules, folder, stack),
  scanTree: (folder: string) => ipcRenderer.invoke(IPC.workspace.scan, folder),
  readFile: (folder: string, relPath: string) => ipcRenderer.invoke(IPC.workspace.readFile, folder, relPath),
  applyChanges: (
    folder: string,
    changes: ParsedFileChange[],
    label?: string,
    autoBackup?: boolean
  ) => ipcRenderer.invoke(IPC.workspace.applyChanges, folder, changes, label, autoBackup),
  deleteFile: (folder: string, relPath: string) => ipcRenderer.invoke(IPC.workspace.deleteFile, folder, relPath),

  listCheckpoints: (folder: string) => ipcRenderer.invoke(IPC.checkpoints.list, folder),
  restoreCheckpoint: (folder: string, checkpointId: string) =>
    ipcRenderer.invoke(IPC.checkpoints.restore, folder, checkpointId),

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
    skillId?: string;
  }) => ipcRenderer.invoke(IPC.agent.run, params),
  cancelAgent: () => ipcRenderer.invoke(IPC.agent.cancel),
  setTaskbarState: (payload: { busy?: boolean; progress?: number; flash?: boolean; error?: boolean }) =>
    ipcRenderer.invoke(IPC.studio.setTaskbarState, payload),
  onAgentStep: (cb: (step: string) => void) => {
    const listener = (_e: unknown, step: string) => cb(step);
    ipcRenderer.on(IPC.agent.step, listener);
    return () => ipcRenderer.removeListener(IPC.agent.step, listener);
  },
  onAgentChunk: (cb: (accumulated: string) => void) => {
    const listener = (_e: unknown, chunk: string) => cb(chunk);
    ipcRenderer.on(IPC.agent.chunk, listener);
    return () => ipcRenderer.removeListener(IPC.agent.chunk, listener);
  },

  startTerminal: (cwd: string) => ipcRenderer.invoke(IPC.terminal.start, cwd),
  writeTerminal: (input: string) => ipcRenderer.invoke(IPC.terminal.write, input),
  runTerminalCommand: (cmd: string) => ipcRenderer.invoke(IPC.terminal.run, cmd),
  getTerminalOutput: () => ipcRenderer.invoke(IPC.terminal.getOutput),
  readClipboardText: () => ipcRenderer.invoke(IPC.clipboard.read),
  writeClipboardText: (text: string) => ipcRenderer.invoke(IPC.clipboard.write, text),
  onTerminalData: (cb: (chunk: string) => void) => {
    const listener = (_e: unknown, chunk: string) => cb(chunk);
    ipcRenderer.on(IPC.terminal.data, listener);
    return () => ipcRenderer.removeListener(IPC.terminal.data, listener);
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
  mcp: {
    getStatuses: () => ipcRenderer.invoke(IPC.mcp.getStatuses),
    getAllTools: () => ipcRenderer.invoke(IPC.mcp.getAllTools),
    callTool: (params: { qualifiedName: string; args?: Record<string, unknown> }) =>
      ipcRenderer.invoke(IPC.mcp.callTool, params),
    reloadAll: () => ipcRenderer.invoke(IPC.mcp.reloadAll),
    setupRobloxStudio: () => ipcRenderer.invoke(IPC.mcp.setupRobloxStudio),
  },
  onUpdateAvailable: (cb: (info: { version: string; url: string }) => void) => {
    const listener = (_e: unknown, info: { version: string; url: string }) => cb(info);
    ipcRenderer.on(IPC.updater.available, listener);
    return () => ipcRenderer.removeListener(IPC.updater.available, listener);
  },
});
