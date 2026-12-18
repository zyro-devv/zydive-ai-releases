export interface FileNode {
  name: string;
  relativePath: string;
  fullPath: string;
  isDirectory: boolean;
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
}

export interface ZydiveBridge {
  getInit: () => Promise<{
    hwid: string;
    version: string;
    store: Record<string, unknown>;
  }>;
  saveStore: (patch: Record<string, unknown>) => Promise<Record<string, unknown>>;
  windowAction: (action: "min" | "max" | "close") => Promise<void>;
  openExternal: (url: string) => Promise<void>;

  verifyLicense: (key: string) => Promise<{
    ok: boolean;
    hwid: string;
    plan?: string;
    days_left?: string;
    usage_count?: number;
    daily_limit?: number;
    latest_version?: string;
    download_url?: string;
    error?: string;
  }>;
  submitOrder: (payload: {
    name: string;
    contact: string;
    plan: string;
    method: string;
    lang: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  checkHealth: () => Promise<{
    ok: boolean;
    latest_version?: string;
    download_url?: string;
  }>;
  checkUpdate: () => Promise<{
    available: boolean;
    currentVersion: string;
    latestVersion?: string;
    downloadUrl?: string;
  }>;
  onUpdateAvailable: (cb: (status: { latestVersion?: string; downloadUrl?: string }) => void) => () => void;

  selectFolder: () => Promise<{
    folder: string;
    tree: FileNode[];
    checkpoints: CheckpointMeta[];
  } | null>;
  scanWorkspace: (folder: string) => Promise<FileNode[]>;
  readFile: (folder: string, relPath: string) => Promise<string>;
  applyChanges: (
    folder: string,
    changes: ParsedFileChange[],
    label?: string
  ) => Promise<{ tree: FileNode[]; checkpoints: CheckpointMeta[] }>;
  deleteFile: (
    folder: string,
    relPath: string
  ) => Promise<{ tree: FileNode[]; checkpoints: CheckpointMeta[] }>;

  listCheckpoints: (folder: string) => Promise<CheckpointMeta[]>;
  restoreCheckpoint: (
    folder: string,
    id: string
  ) => Promise<{ ok: boolean; tree: FileNode[]; checkpoints: CheckpointMeta[] }>;

  runAgent: (params: {
    licenseKey: string;
    prompt: string;
    history: { role: "user" | "assistant"; content: string }[];
    workspaceRoot?: string;
    stack?: string;
    explicitMode?: "fast" | "code" | "reason";
    isAutoHeal?: boolean;
  }) => Promise<{
    ok: boolean;
    fullText?: string;
    files?: ParsedFileChange[];
    usedModel?: string;
    error?: string;
  }>;
  cancelAgent: () => Promise<{ ok: boolean }>;
  onAgentStep: (cb: (step: string) => void) => () => void;
  onAgentChunk: (cb: (chunk: string) => void) => () => void;

  startTerminal: (cwd: string) => Promise<{ ok: boolean }>;
  writeTerminal: (input: string) => Promise<void>;
  runTerminalCommand: (cmd: string) => Promise<void>;
  getTerminalOutput: () => Promise<string>;
  readClipboardText?: () => Promise<string>;
  writeClipboardText?: (text: string) => Promise<boolean>;
  onTerminalData: (cb: (data: string) => void) => () => void;
}

declare global {
  interface Window {
    zydive: ZydiveBridge;
  }
}

declare const __APP_VERSION__: string;
