const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "2.1.0";
import { create } from "zustand";
import { LangCode, TRANSLATIONS } from "../i18n/locales";
import { CheckpointMeta, FileNode } from "../types/window";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  generatedFiles?: string[];
  images?: string[];
  timestamp: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: UiMessage[];
}

export interface OpenEditorTab {
  relativePath: string;
  content: string;
  dirty: boolean;
}

export interface SelectedPreviewElement {
  tag: string;
  classes: string;
  text: string;
  selectorPath: string;
  sourceLoc?: string;
}

export interface PendingDiffItem {
  relativePath: string;
  oldContent: string;
  newContent: string;
}

export interface StudioSettings {
  aiRouteMode: "auto" | "code" | "reason" | "fast";
  temperature: number;
  autoContinue: boolean;
  autoCheckpoint: boolean;
  minimizeToTray: boolean;
  discordRpcEnabled: boolean;
}

interface StudioState {
  lang: LangCode;
  hwid: string;
  appVersion: string;
  isDev: boolean;
  isAuthenticated: boolean;
  licenseKey: string;
  planLabel: string;
  daysLeft: string;
  usageInfo: string;
  proxyConnected: boolean;
  updateBanner: { version: string; url: string } | null;

  settingsOpen: boolean;
  whatsNewOpen: boolean;
  issueModalOpen: boolean;
  commandPaletteOpen: boolean;
  settings: StudioSettings;

  workspaceRoot: string;
  fileTree: FileNode[];
  checkpoints: CheckpointMeta[];

  openTabs: OpenEditorTab[];
  activeTabPath: string | null;
  selectedPreviewElement: SelectedPreviewElement | null;
  setSelectedPreviewElement: (el: SelectedPreviewElement | null) => void;
  editorViewMode: "code" | "diff" | "preview";
  pendingDiffs: PendingDiffItem[];

  sessions: ChatSession[];
  activeSessionId: string;
  selectedStack: string;
  agentMode: "build" | "plan";
  isGenerating: boolean;
  agentStep: string;
  streamingText: string;

  terminalOpen: boolean;

  t: (key: string) => string;setLang: (lang: LangCode) => void;
  setInitData: (data: { hwid: string; version: string; store?: Record<string, unknown>; isDev?: boolean }) => void;
  setLicenseSuccess: (
    key: string,
    meta: { plan?: string; days_left?: string; usage_count?: number; daily_limit?: number }
  ) => void;
  setUsageCount: (used: number, limit: number) => void;
  setProxyConnected: (connected: boolean) => void;
  logoutLicense: () => void;
  setUpdateBanner: (banner: { version: string; url: string } | null) => void;

  setSettingsOpen: (open: boolean) => void;
  setWhatsNewOpen: (open: boolean) => void;
  setIssueModalOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  updateSettings: (patch: Partial<StudioSettings>) => void;

  setWorkspace: (folder: string, tree: FileNode[], checkpoints: CheckpointMeta[]) => void;
  refreshTreeAndCheckpoints: (tree: FileNode[], checkpoints: CheckpointMeta[]) => void;

  openFileTab: (relativePath: string, content: string) => void;
  updateTabContent: (relativePath: string, content: string) => void;
  markTabSaved: (relativePath: string) => void;
  closeTab: (relativePath: string) => void;
  setEditorViewMode: (mode: "code" | "diff" | "preview") => void;

  setPendingDiffs: (diffs: PendingDiffItem[]) => void;
  clearPendingDiffs: () => void;

  setSelectedStack: (stack: string) => void;
  setAgentMode: (mode: "build" | "plan") => void;
  setAgentRunning: (running: boolean, step?: string) => void;
  setStreamingText: (text: string) => void;
  appendMessage: (msg: UiMessage) => void;
  createNewSession: () => void;
  switchSession: (id: string) => void;
  setTerminalOpen: (open: boolean) => void;
}

const defaultSessionId = "session-1";

const DEFAULT_SETTINGS: StudioSettings = {
  aiRouteMode: "auto",
  temperature: 0.15,
  autoContinue: true,
  autoCheckpoint: true,
  minimizeToTray: true,
  discordRpcEnabled: true,
};

function persistSessionState(state: {
  sessions: ChatSession[];
  activeSessionId: string;
  openTabs: OpenEditorTab[];
  activeTabPath: string | null;
}) {
  const compactSessions = state.sessions.slice(0, 15).map((s) => ({
    ...s,
    messages: s.messages.slice(-40).map((m) => ({
      ...m,
      images: undefined,
    })),
  }));
  const compactTabs = state.openTabs.slice(0, 10).map((t) => ({
    ...t,
    content: t.content.slice(0, 120000),
  }));
  void window.zydive?.saveStore({
    savedSessions: compactSessions,
    savedActiveSessionId: state.activeSessionId,
    savedOpenTabs: compactTabs,
    savedActiveTabPath: state.activeTabPath,
  });
}

export const useStudioStore = create<StudioState>((set, get) => ({
  selectedPreviewElement: null,
  setSelectedPreviewElement: (el) => set({ selectedPreviewElement: el }),
  lang: "en",
  hwid: "",
  appVersion: "${APP_VERSION}",
  isDev: false,
  isAuthenticated: false,
  licenseKey: "",
  planLabel: "PRO",
  daysLeft: "30d",
  usageInfo: "0 / 500",
  proxyConnected: true,
  updateBanner: null,

  settingsOpen: false,
  whatsNewOpen: false,
  issueModalOpen: false,
  commandPaletteOpen: false,
  settings: DEFAULT_SETTINGS,

  workspaceRoot: "",
  fileTree: [],
  checkpoints: [],

  openTabs: [],
  activeTabPath: null,
  editorViewMode: "code",
  pendingDiffs: [],

  sessions: [{ id: defaultSessionId, title: "New Build Session", messages: [] }],
  activeSessionId: defaultSessionId,
  selectedStack: "auto",
  agentMode: "build",
  isGenerating: false,
  agentStep: "",
  streamingText: "",

  terminalOpen: true,

  t: (key) => {
    const lang = get().lang;
    return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
  },

  setLang: (lang) => {
    set({ lang });
    void window.zydive?.saveStore({ lang });
  },

  setInitData: ({ hwid, version, store, isDev }) => {
    const s = store || {};
    const currentVer = version || "${APP_VERSION}";
    const seenVersion = typeof s.seenWhatsNewVersion === "string" ? s.seenWhatsNewVersion : "";
    const restoredSessions =
      Array.isArray(s.savedSessions) && s.savedSessions.length > 0
        ? (s.savedSessions as ChatSession[])
        : [{ id: defaultSessionId, title: "New Build Session", messages: [] }];
    const restoredActiveSession =
      typeof s.savedActiveSessionId === "string" &&
      restoredSessions.some((item) => item.id === s.savedActiveSessionId)
        ? s.savedActiveSessionId
        : restoredSessions[0].id;
    const restoredTabs = Array.isArray(s.savedOpenTabs)
      ? (s.savedOpenTabs as OpenEditorTab[])
      : [];
    const restoredActiveTab =
      typeof s.savedActiveTabPath === "string"
        ? s.savedActiveTabPath
        : restoredTabs[0]?.relativePath || null;

    set({
      hwid,
      appVersion: currentVer,
      isDev: typeof isDev === "boolean" ? isDev : false,
      whatsNewOpen: seenVersion !== currentVer,
      sessions: restoredSessions,
      activeSessionId: restoredActiveSession,
      openTabs: restoredTabs,
      activeTabPath: restoredActiveTab,
      settings: {
        aiRouteMode: (s.aiRouteMode as StudioSettings["aiRouteMode"]) || "auto",
        temperature: typeof s.temperature === "number" ? s.temperature : 0.15,
        autoContinue: s.autoContinue !== false,
        autoCheckpoint: s.autoCheckpoint !== false,
        minimizeToTray: s.minimizeToTray !== false,
        discordRpcEnabled: s.discordRpcEnabled !== false,
      },
    });
  },

  setLicenseSuccess: (key, meta) => {
    set({
      isAuthenticated: true,
      licenseKey: key,
      planLabel: meta.plan || "PRO",
      daysLeft: meta.days_left || "Active",
      usageInfo: `${meta.usage_count ?? 0} / ${meta.daily_limit ?? 500}`,
      proxyConnected: true,
    });
    void window.zydive?.saveStore({ licenseKey: key });
  },

  setUsageCount: (used, limit) => {
    set({ usageInfo: `${used} / ${limit}` });
  },

  setProxyConnected: (connected) => {
    set({ proxyConnected: connected });
  },

  logoutLicense: () => {
    set({ isAuthenticated: false, licenseKey: "" });
    void window.zydive?.saveStore({ licenseKey: "" });
  },

  setUpdateBanner: (banner) => set({ updateBanner: banner }),

  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setWhatsNewOpen: (open) => {
    if (!open) {
      void window.zydive?.saveStore({ seenWhatsNewVersion: get().appVersion || "${APP_VERSION}" });
    }
    set({ whatsNewOpen: open });
  },
  setIssueModalOpen: (open) => set({ issueModalOpen: open }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    void window.zydive?.saveStore(patch as Record<string, unknown>);
  },

  setWorkspace: (folder, tree, checkpoints) =>
    set({ workspaceRoot: folder, fileTree: tree, checkpoints }),

  refreshTreeAndCheckpoints: (tree, checkpoints) => set({ fileTree: tree, checkpoints }),

  openFileTab: (relativePath, content) => {
    const existing = get().openTabs.find((t) => t.relativePath === relativePath);
    const nextTabs = existing
      ? get().openTabs.map((t) =>
          t.relativePath === relativePath ? { ...t, content, dirty: false } : t
        )
      : [...get().openTabs, { relativePath, content, dirty: false }];
    set({ openTabs: nextTabs, activeTabPath: relativePath });
    persistSessionState({
      sessions: get().sessions,
      activeSessionId: get().activeSessionId,
      openTabs: nextTabs,
      activeTabPath: relativePath,
    });
  },

  updateTabContent: (relativePath, content) =>
    set({
      openTabs: get().openTabs.map((t) =>
        t.relativePath === relativePath ? { ...t, content, dirty: true } : t
      ),
    }),

  markTabSaved: (relativePath) => {
    const nextTabs = get().openTabs.map((t) =>
      t.relativePath === relativePath ? { ...t, dirty: false } : t
    );
    set({ openTabs: nextTabs });
    persistSessionState({
      sessions: get().sessions,
      activeSessionId: get().activeSessionId,
      openTabs: nextTabs,
      activeTabPath: get().activeTabPath,
    });
  },

  closeTab: (relativePath) => {
    const nextTabs = get().openTabs.filter((t) => t.relativePath !== relativePath);
    const nextActive =
      get().activeTabPath === relativePath
        ? nextTabs[nextTabs.length - 1]?.relativePath || null
        : get().activeTabPath;
    set({ openTabs: nextTabs, activeTabPath: nextActive });
    persistSessionState({
      sessions: get().sessions,
      activeSessionId: get().activeSessionId,
      openTabs: nextTabs,
      activeTabPath: nextActive,
    });
  },

  setEditorViewMode: (mode) => set({ editorViewMode: mode }),

  setPendingDiffs: (diffs) =>
    set({
      pendingDiffs: diffs,
      editorViewMode: diffs.length > 0 ? "diff" : get().editorViewMode,
    }),

  clearPendingDiffs: () => set({ pendingDiffs: [], editorViewMode: "code" }),

  setSelectedStack: (stack) => set({ selectedStack: stack }),
  setAgentMode: (mode) => set({ agentMode: mode }),

  setAgentRunning: (running, step = "") =>
    set({ isGenerating: running, agentStep: step, ...(running ? { streamingText: "" } : {}) }),

  setStreamingText: (text) => set({ streamingText: text }),

  appendMessage: (msg) => {
    const nextSessions = get().sessions.map((s) => {
      if (s.id !== get().activeSessionId) return s;
      const nextTitle =
        s.messages.length === 0 && msg.role === "user"
          ? msg.content.slice(0, 34) + (msg.content.length > 34 ? "..." : "")
          : s.title;
      return { ...s, title: nextTitle, messages: [...s.messages, msg] };
    });
    set({ sessions: nextSessions });
    persistSessionState({
      sessions: nextSessions,
      activeSessionId: get().activeSessionId,
      openTabs: get().openTabs,
      activeTabPath: get().activeTabPath,
    });
  },

  createNewSession: () => {
    const id = `session-${Date.now()}`;
    const nextSessions = [{ id, title: "New Build Session", messages: [] }, ...get().sessions];
    set({
      sessions: nextSessions,
      activeSessionId: id,
    });
    persistSessionState({
      sessions: nextSessions,
      activeSessionId: id,
      openTabs: get().openTabs,
      activeTabPath: get().activeTabPath,
    });
  },

  switchSession: (id) => {
    set({ activeSessionId: id });
    persistSessionState({
      sessions: get().sessions,
      activeSessionId: id,
      openTabs: get().openTabs,
      activeTabPath: get().activeTabPath,
    });
  },

  setTerminalOpen: (open) => set({ terminalOpen: open }),
}));
