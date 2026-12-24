import React, { useEffect, useState } from "react";
import {
  X,
  Cpu,
  Shield,
  FolderCheck,
  MessageCircle,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  FileCode2,
  Plug,
  Save,
  Plus,
} from "lucide-react";
import { useStudioStore, StudioSettings } from "../../store/useStudioStore";

interface McpServerStatusItem {
  name: string;
  command: string;
  connected: boolean;
  toolsCount: number;
  error?: string;
}

interface McpBridgeApi {
  getMcpStatus?: () => Promise<{ ok: boolean; servers: McpServerStatusItem[]; tools: Array<{ qualifiedName: string; description: string }>; configPath: string }>;
  reloadMcp?: () => Promise<{ ok: boolean; servers: McpServerStatusItem[]; tools: Array<{ qualifiedName: string; description: string }> }>;
  getMcpConfig?: () => Promise<{ ok: boolean; configPath: string; content: string }>;
  saveMcpConfig?: (content: string) => Promise<{ ok: boolean; error?: string; statuses?: McpServerStatusItem[] }>;
}

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settings,
    updateSettings,
    workspaceRoot,
    selectedStack,
    refreshTreeAndCheckpoints,
    hwid,
    appVersion,
    planLabel,
    daysLeft,
    usageInfo,
    logoutLicense,
    setUpdateBanner,
  } = useStudioStore();

  const [tab, setTab] = useState<"ai" | "mcp" | "workspace" | "discord" | "account">("ai");
  const [copied, setCopied] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateNote, setUpdateNote] = useState("");
  const [rulesNotice, setRulesNotice] = useState("");

  const [mcpConfigPath, setMcpConfigPath] = useState("");
  const [mcpConfigText, setMcpConfigText] = useState('{\n  "mcpServers": {}\n}');
  const [mcpServers, setMcpServers] = useState<McpServerStatusItem[]>([]);
  const [mcpToolsCount, setMcpToolsCount] = useState(0);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [mcpNotice, setMcpNotice] = useState("");

  const getMcpApi = (): McpBridgeApi =>
    (window as unknown as { zydive?: McpBridgeApi }).zydive || {};

  const loadMcpData = async () => {
    const api = getMcpApi();
    try {
      if (api.getMcpConfig) {
        const cfg = await api.getMcpConfig();
        if (cfg?.ok) {
          setMcpConfigPath(cfg.configPath || "");
          setMcpConfigText(cfg.content || '{\n  "mcpServers": {}\n}');
        }
      }
      if (api.getMcpStatus) {
        const st = await api.getMcpStatus();
        if (st?.ok) {
          setMcpServers(st.servers || []);
          setMcpToolsCount(Array.isArray(st.tools) ? st.tools.length : 0);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (settingsOpen && tab === "mcp") {
      void loadMcpData();
    }
  }, [settingsOpen, tab]);

  if (!settingsOpen) return null;

  const handleSaveMcp = async () => {
    const api = getMcpApi();
    if (!api.saveMcpConfig) return;
    setMcpBusy(true);
    setMcpNotice("");
    try {
      const res = await api.saveMcpConfig(mcpConfigText);
      if (res.ok) {
        setMcpNotice("MCP configuration saved & servers reloaded.");
        await loadMcpData();
      } else {
        setMcpNotice(`Error: ${res.error || "Invalid MCP JSON"}`);
      }
    } catch (err) {
      setMcpNotice(`Error: ${err instanceof Error ? err.message : "Failed to save MCP config"}`);
    } finally {
      setMcpBusy(false);
    }
  };

  const handleReloadMcp = async () => {
    const api = getMcpApi();
    if (!api.reloadMcp) return;
    setMcpBusy(true);
    setMcpNotice("");
    try {
      const res = await api.reloadMcp();
      if (res.ok) {
        setMcpServers(res.servers || []);
        setMcpToolsCount(Array.isArray(res.tools) ? res.tools.length : 0);
        setMcpNotice("MCP servers reloaded.");
      }
    } finally {
      setMcpBusy(false);
    }
  };

  const injectMcpPreset = (presetKey: "filesystem" | "git" | "memory") => {
    try {
      const parsed = JSON.parse(mcpConfigText || '{"mcpServers":{}}') as {
        mcpServers?: Record<string, unknown>;
      };
      if (!parsed.mcpServers || typeof parsed.mcpServers !== "object") {
        parsed.mcpServers = {};
      }
      if (presetKey === "filesystem") {
        const targetDir = workspaceRoot || "C:\\Users";
        parsed.mcpServers.filesystem = {
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-filesystem", targetDir],
        };
      } else if (presetKey === "git") {
        const targetDir = workspaceRoot || ".";
        parsed.mcpServers.git = {
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-git", "--repository", targetDir],
        };
      } else if (presetKey === "memory") {
        parsed.mcpServers.memory = {
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-memory"],
        };
      }
      setMcpConfigText(JSON.stringify(parsed, null, 2));
      setMcpNotice(`Added '${presetKey}' preset. Click Save & Connect MCP to activate.`);
    } catch {
      setMcpNotice("Fix JSON syntax in editor before adding a preset.");
    }
  };

  const handleCopyHwid = () => {
    void navigator.clipboard.writeText(hwid);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateNote("");
    try {
      const res = await window.zydive.checkUpdate();
      if (res.available && res.latestVersion) {
        setUpdateBanner({
          version: res.latestVersion,
          url: res.downloadUrl || "https://discord.gg/EDw29bfazJ",
        });
        setUpdateNote(`Update v${res.latestVersion} available.`);
      } else {
        setUpdateNote("You are on the latest version.");
      }
    } catch {
      setUpdateNote("Could not reach update server.");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleCreateRules = async () => {
    if (!workspaceRoot) {
      setRulesNotice("Open a project folder first.");
      return;
    }
    const res = await window.zydive.initRulesFile(workspaceRoot, selectedStack);
    if (res.ok) {
      if (res.tree) {
        const cps = await window.zydive.listCheckpoints(workspaceRoot);
        refreshTreeAndCheckpoints(res.tree, cps);
      }
      setRulesNotice(".zydiverules created in project root.");
    } else {
      setRulesNotice(res.error || "Could not create .zydiverules.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-2xl bg-studio-surface border border-studio-border rounded-2xl shadow-panel overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="./zydive_logo.png"
              alt="zYDive AI"
              className="w-6 h-6 object-contain mix-blend-lighten"
            />
            <h2 className="text-sm font-semibold text-white">zYDive AI • Settings</h2>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-studio-elevated transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="w-44 border-r border-studio-border bg-studio-bg/60 p-2.5 space-y-1 shrink-0">
            <button
              type="button"
              onClick={() => setTab("ai")}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                tab === "ai"
                  ? "bg-indigo-500/15 text-indigo-200 border border-indigo-500/40 shadow-glow"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>AI Engine</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("mcp")}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                tab === "mcp"
                  ? "bg-studio-elevated text-white border border-zinc-600/70"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Plug className="w-3.5 h-3.5 text-emerald-400" />
              <span>MCP &amp; Bridge</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("workspace")}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                tab === "workspace"
                  ? "bg-studio-elevated text-white border border-zinc-600/70"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <FolderCheck className="w-3.5 h-3.5" />
              <span>Workspace &amp; Tray</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("discord")}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                tab === "discord"
                  ? "bg-studio-elevated text-white border border-zinc-600/70"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Discord Activity</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("account")}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                tab === "account"
                  ? "bg-studio-elevated text-white border border-zinc-600/70"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>License &amp; Updates</span>
            </button>
          </div>

          <div className="flex-1 p-5 overflow-y-auto space-y-5 text-xs">
            {tab === "ai" && (
              <>
                <div>
                  <label className="block text-zinc-200 font-medium mb-1">Engine Profile</label>
                  <p className="text-zinc-500 text-[11px] mb-2">
                    Select how zYDive AI routes tasks between rapid responses, full code synthesis, and deep multi-step reasoning.
                  </p>
                  <select
                    value={settings.aiRouteMode}
                    onChange={(e) =>
                      updateSettings({
                        aiRouteMode: e.target.value as StudioSettings["aiRouteMode"],
                      })
                    }
                    className="w-full rounded-xl bg-studio-bg border border-studio-border px-3 py-2 text-xs text-white focus:outline-none focus:border-studio-accent/60"
                  >
                    <option value="auto" className="bg-zinc-900 text-zinc-100">
                      zYDive Core Auto (Recommended)
                    </option>
                    <option value="code" className="bg-zinc-900 text-zinc-100">
                      zYDive Engine v1 (Full Code &amp; Scripts)
                    </option>
                    <option value="reason" className="bg-zinc-900 text-zinc-100">
                      zYDive Apex R1 (Deep Reasoning)
                    </option>
                    <option value="fast" className="bg-zinc-900 text-zinc-100">
                      zYDive Pulse (Low-Latency)
                    </option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-zinc-200 font-medium">
                      Code Precision (Temperature): {settings.temperature.toFixed(2)}
                    </label>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.8"
                    step="0.05"
                    value={settings.temperature}
                    onChange={(e) => updateSettings({ temperature: parseFloat(e.target.value) })}
                    className="w-full accent-indigo-400"
                  />
                  <div className="flex justify-between text-[10px] text-zinc-500 mt-1">
                    <span>0.00 (Strict Deterministic Code)</span>
                    <span>0.80 (Creative)</span>
                  </div>
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl bg-studio-bg border border-studio-border cursor-pointer">
                  <div>
                    <div className="text-zinc-200 font-medium">Auto-Continue Long Scripts</div>
                    <div className="text-[11px] text-zinc-500">
                      Automatically resumes generation if a large multi-file script hits token limits.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoContinue}
                    onChange={(e) => updateSettings({ autoContinue: e.target.checked })}
                    className="w-4 h-4 accent-indigo-500"
                  />
                </label>
              </>
            )}

            {tab === "mcp" && (
              <>
                <div className="p-3.5 rounded-xl bg-studio-bg border border-studio-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-zinc-200 font-medium">
                        Model Context Protocol (MCP) &amp; Live Studio Bridge
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Connect external MCP servers (Unity, Roblox, Blender, Unreal, Filesystem, Git) just like Claude.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={mcpBusy}
                      onClick={handleReloadMcp}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-zinc-200 transition shrink-0"
                    >
                      <RefreshCw className={`w-3 h-3 ${mcpBusy ? "animate-spin" : ""}`} />
                      <span>Reload</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-studio-border text-emerald-400 font-mono">
                      Studio Bridge: 127.0.0.1:48123
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-studio-border text-zinc-300 font-mono">
                      Active MCP Tools: {mcpToolsCount}
                    </span>
                  </div>

                  {mcpServers.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {mcpServers.map((srv) => (
                        <div
                          key={srv.name}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-900/90 border border-studio-border text-[11px]"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                srv.connected ? "bg-emerald-400" : "bg-red-400"
                              }`}
                            />
                            <span className="text-zinc-100 font-medium">{srv.name}</span>
                            <span className="text-zinc-500 font-mono">({srv.command})</span>
                          </div>
                          <span className="text-zinc-300 font-mono">
                            {srv.connected ? `${srv.toolsCount} tools` : srv.error || "disconnected"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-200 font-medium">Quick Add MCP Presets</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => injectMcpPreset("filesystem")}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-zinc-200 transition"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Filesystem</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => injectMcpPreset("git")}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-zinc-200 transition"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Git</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => injectMcpPreset("memory")}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-border text-[11px] text-zinc-200 transition"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Memory</span>
                      </button>
                    </div>
                  </div>

                  {mcpConfigPath && (
                    <div className="text-[10px] text-zinc-500 font-mono truncate">
                      Config: {mcpConfigPath}
                    </div>
                  )}

                  <textarea
                    value={mcpConfigText}
                    onChange={(e) => setMcpConfigText(e.target.value)}
                    rows={9}
                    spellCheck={false}
                    className="w-full rounded-xl bg-zinc-950 border border-studio-border p-3 font-mono text-[11px] text-zinc-100 focus:outline-none focus:border-zinc-500"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-300">{mcpNotice}</span>
                    <button
                      type="button"
                      disabled={mcpBusy}
                      onClick={handleSaveMcp}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold shadow-glow transition shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save &amp; Connect MCP</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {tab === "workspace" && (
              <>
                <div className="p-3.5 rounded-xl bg-studio-bg border border-studio-border space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-zinc-200 font-medium">Project Rules (.zydiverules)</div>
                      <div className="text-[11px] text-zinc-500">
                        Automatically included in system context on every AI prompt when present in project root.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateRules}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-medium transition shrink-0"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>Create .zydiverules</span>
                    </button>
                  </div>
                  {rulesNotice && <div className="text-[11px] text-zinc-300">{rulesNotice}</div>}
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl bg-studio-bg border border-studio-border cursor-pointer">
                  <div>
                    <div className="text-zinc-200 font-medium">Automatic Checkpoints</div>
                    <div className="text-[11px] text-zinc-500">
                      Create a restore snapshot before applying any AI code modifications.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoCheckpoint}
                    onChange={(e) => updateSettings({ autoCheckpoint: e.target.checked })}
                    className="w-4 h-4 accent-indigo-500"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-studio-bg border border-studio-border cursor-pointer">
                  <div>
                    <div className="text-zinc-200 font-medium">Minimize to System Tray on Close</div>
                    <div className="text-[11px] text-zinc-500">
                      Keep zYDive AI running quietly in the Windows tray when clicking X.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.minimizeToTray}
                    onChange={(e) => updateSettings({ minimizeToTray: e.target.checked })}
                    className="w-4 h-4 accent-indigo-500"
                  />
                </label>
              </>
            )}

            {tab === "discord" && (
              <>
                <label className="flex items-center justify-between p-3 rounded-xl bg-studio-bg border border-studio-border cursor-pointer">
                  <div>
                    <div className="text-zinc-200 font-medium">Discord Rich Presence Activity</div>
                    <div className="text-[11px] text-zinc-500">
                      Automatically displays &quot;Coding in zYDive AI&quot; with a Join Discord button while the app is open.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.discordRpcEnabled}
                    onChange={(e) => updateSettings({ discordRpcEnabled: e.target.checked })}
                    className="w-4 h-4 accent-indigo-500"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => window.zydive.openExternal("https://discord.gg/EDw29bfazJ")}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-medium transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Open Official zYDive Discord</span>
                </button>
              </>
            )}

            {tab === "account" && (
              <>
                <div className="p-3.5 rounded-xl bg-studio-bg border border-studio-border space-y-2">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Active Plan:</span>
                    <span className="text-white font-semibold">{planLabel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Time Remaining:</span>
                    <span className="text-zinc-200 font-medium">{daysLeft}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Daily Requests:</span>
                    <span className="text-zinc-200 font-mono">{usageInfo}</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-studio-border/70">
                    <span className="text-zinc-400">Machine HWID:</span>
                    <button
                      type="button"
                      onClick={handleCopyHwid}
                      className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-200 hover:text-white"
                    >
                      <span>{hwid}</span>
                      {copied ? <Check className="w-3.5 h-3.5 text-zinc-100" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-studio-bg border border-studio-border">
                  <div>
                    <div className="text-zinc-200 font-medium">zYDive AI v{appVersion}</div>
                    {updateNote && <div className="text-[11px] text-zinc-300 mt-0.5">{updateNote}</div>}
                  </div>
                  <button
                    type="button"
                    disabled={checkingUpdate}
                    onClick={handleCheckUpdate}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-studio-elevated hover:bg-studio-surface border border-studio-hairline text-zinc-200 transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
                    <span>Check Updates</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    logoutLicense();
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-studio-bg hover:bg-studio-elevated border border-studio-hairline text-zinc-200 font-medium transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Deactivate / Switch License Key</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
