export interface FileNode {
  name: string;
  relativePath: string;
  type: "file" | "folder";
  children?: FileNode[];
}
export interface CheckpointMeta { id: string; label: string; createdAt: string; fileCount: number; }
export interface ParsedFileChange { relativePath: string; content: string; action: "create" | "modify" | "delete"; }
export interface ChatHistoryItem { role: "user" | "assistant"; content: string; }
export interface AgentImageAttachment { name: string; mimeType: string; dataUrl: string; }

export interface McpServerStatus {
  name: string;
  command: string;
  connected: boolean;
  toolsCount: number;
  error?: string;
}

export interface McpToolInfo {
  qualifiedName: string;
  serverName: string;
  toolName: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

export interface StudioOneClickResult {
  ok: boolean;
  pluginPath: string;
  connected: boolean;
  port: number;
  message: string;
}

export interface IpcError {
  layer: string; requestId: string; rootCause: string; recovery: string; message?: string;
}

export type IpcResult<TData = unknown> =
  | { ok: true; requestId: string; data: TData }
  | { ok: false; requestId: string; error: IpcError };

export interface ZydiveBridge {
  getInit: () => Promise<IpcResult<{ hwid: string; version: string; store: Record<string, unknown>; isDev: boolean }>>;
  saveStore: (patch: Record<string, unknown>) => Promise<IpcResult<{ saved: boolean; keys: string[] }>>;
  windowAction: (action: "min" | "max" | "close") => Promise<IpcResult<{ action: string; ok: boolean }>>;
  openExternal: (url: string) => Promise<IpcResult<{ url: string }>>;
  verifyLicense: (key: string) => Promise<IpcResult<{
    ok: boolean; hwid: string; plan?: string; days_left?: string;
    usage_count?: number; daily_limit?: number; latest_version?: string; download_url?: string; error?: string;
  }>>;
  submitOrder: (payload: { name: string; contact: string; plan: string; method: string; lang: string; }) => Promise<IpcResult<{ ok: boolean; error?: string }>>;
  submitIssueReport: (payload: { title: string; description: string; hwid?: string; version?: string; workspace?: string; }) => Promise<IpcResult<{ queued: boolean }>>;
  checkHealth: () => Promise<IpcResult<{ ok: boolean; latest_version?: string; download_url?: string }>>;
  checkUpdate: () => Promise<{ available: boolean; currentVersion: string; latestVersion?: string; downloadUrl?: string }>;
  installUpdateNow: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateAvailable: (cb: (info: { version: string; url: string }) => void) => () => void;
  selectFolder: () => Promise<{ folder: string; tree: FileNode[]; checkpoints: CheckpointMeta[]; } | null>;
  createProjectFolder: (projectName: string, stack?: string, parentDir?: string) => Promise<{ ok: boolean; error?: string; folder?: string; tree?: FileNode[]; checkpoints?: CheckpointMeta[]; }>;
  openInExplorer: (targetPath: string) => Promise<{ ok: boolean }>;
  exportProjectZip: (folder: string) => Promise<{ ok: boolean; zipPath?: string; error?: string }>;
  initRulesFile: (folder: string, stack?: string) => Promise<{ ok: boolean; rulesContent?: string; tree?: FileNode[]; error?: string }>;
  scanTree: (folder: string) => Promise<FileNode[]>;
  readFile: (folder: string, relPath: string) => Promise<string>;
  applyChanges: (folder: string, changes: ParsedFileChange[], label?: string, autoBackup?: boolean) => Promise<{ tree: FileNode[]; checkpoints: CheckpointMeta[]; verify?: { ok?: boolean; summary?: string; errors?: string[] } }>;
  deleteFile: (folder: string, relPath: string) => Promise<{ tree: FileNode[]; checkpoints: CheckpointMeta[] }>;
  listCheckpoints: (folder: string) => Promise<CheckpointMeta[]>;
  restoreCheckpoint: (folder: string, checkpointId: string) => Promise<{ ok: boolean; tree: FileNode[]; checkpoints: CheckpointMeta[] }>;
  runAgent: (params: { licenseKey: string; prompt: string; history: ChatHistoryItem[]; workspaceRoot?: string; stack?: string; explicitMode?: "auto" | "code" | "reason" | "fast"; agentMode?: "build" | "plan"; attachments?: AgentImageAttachment[]; temperature?: number; autoContinue?: boolean; isAutoHeal?: boolean; skillId?: string; }) => Promise<{ ok: boolean; content?: string; modelUsed?: string; changes?: ParsedFileChange[]; error?: string; }>;
  cancelAgent: () => Promise<{ ok: boolean }>;
  setTaskbarState: (payload: { busy?: boolean; progress?: number; flash?: boolean; error?: boolean }) => Promise<{ ok: boolean }>;
  onAgentStep: (cb: (step: string) => void) => () => void;
  onAgentChunk: (cb: (accumulated: string) => void) => () => void;
  startTerminal: (cwd: string) => Promise<{ ok: boolean }>;
  writeTerminal: (input: string) => Promise<void>;
  runTerminalCommand: (cmd: string) => Promise<void>;
  getTerminalOutput: () => Promise<string>;
  readClipboardText?: () => Promise<string>;
  writeClipboardText?: (text: string) => Promise<boolean>;
  onTerminalData: (cb: (chunk: string) => void) => () => void;
  bridge: {
    status: () => Promise<IpcResult<{ running: boolean; connected: boolean; port: number; queued: number; resultsCount: number }>>;
    enqueue: (params: { target?: "roblox" | "unity" | "fivem"; action: string; payload?: Record<string, unknown> }) => Promise<IpcResult<{ id: string; requestId: string; target: string; action: string; createdAt: number }>>;
    results: () => Promise<IpcResult<{ results: unknown[] }>>;
    clearResults: () => Promise<IpcResult<{ cleared: boolean }>>;
  };
  mcp: {
    getStatuses: () => Promise<IpcResult<{ statuses: McpServerStatus[] }>>;
    getAllTools: () => Promise<IpcResult<{ tools: McpToolInfo[] }>>;
    callTool: (params: { qualifiedName: string; args?: Record<string, unknown> }) => Promise<IpcResult<{ result: string }>>;
    reloadAll: () => Promise<IpcResult<{ statuses: McpServerStatus[] }>>;
    setupRobloxStudio: () => Promise<IpcResult<StudioOneClickResult>>;
  };
}

declare global {
  interface Window { zydive: ZydiveBridge; }
}