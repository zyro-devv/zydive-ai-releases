const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "2.1.0";
import React, { useEffect, useState } from "react";
import { Bug, Check, Copy, Plug, RefreshCw } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

interface BridgeApi {
  getBridgeStatus?: () => Promise<{ running?: boolean; connected?: boolean; port?: number }>;
  setupRobloxStudio?: () => Promise<{ ok?: boolean; connected?: boolean; message?: string }>;
  getMcpStatus?: () => Promise<{ servers?: Array<{ connected: boolean }>; tools?: unknown[] }>;
}

export const StatusBar: React.FC = () => {
  const {
    appVersion,
    lang,
    usageInfo,
    hwid,
    settings,
    proxyConnected,
    setIssueModalOpen,
    setSettingsOpen,
  } = useStudioStore();
  const [copiedHwid, setCopiedHwid] = useState(false);
  const [mcpInfo, setMcpInfo] = useState<{ servers: number; tools: number }>({ servers: 0, tools: 5 });
  const [studioConnected, setStudioConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    let active = true;
    const pollHeartbeat = async () => {
      try {
        const api = (window as unknown as { zydive?: BridgeApi }).zydive;
        if (api?.getBridgeStatus) {
          const st = await api.getBridgeStatus();
          if (active && st) {
            setStudioConnected(Boolean(st.connected));
          }
        }
        if (api?.getMcpStatus) {
          const res = await api.getMcpStatus();
          if (active && res) {
            const connectedCount = Array.isArray(res.servers) ? res.servers.filter((s) => s.connected).length : 0;
            const toolsCount = Array.isArray(res.tools) ? res.tools.length : 5;
            setMcpInfo({ servers: connectedCount, tools: toolsCount });
          }
        }
      } catch {
        // ignore heartbeat poll error
      }
    };
    void pollHeartbeat();
    const timer = setInterval(() => void pollHeartbeat(), 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const handleReconnectStudio = async () => {
    const api = (window as unknown as { zydive?: BridgeApi }).zydive;
    if (!api?.setupRobloxStudio || reconnecting) return;
    setReconnecting(true);
    try {
      const res = await api.setupRobloxStudio();
      if (res) {
        setStudioConnected(Boolean(res.connected));
      }
    } finally {
      setReconnecting(false);
    }
  };

  const routeLabelMap: Record<string, string> = {
    auto: "zYDive Core Auto",
    code: "zYDive Engine v1",
    reason: "zYDive Apex R1",
    fast: "zYDive Pulse",
  };

  const shortHwid = hwid ? `${hwid.slice(0, 8)}...${hwid.slice(-4)}` : "N/A";

  const handleCopyShortHwid = () => {
    if (!hwid) return;
    void navigator.clipboard.writeText(hwid);
    setCopiedHwid(true);
    setTimeout(() => setCopiedHwid(false), 1500);
  };

  return (
    <footer className="h-7 bg-studio-surface border-t border-studio-border px-3 flex items-center justify-between text-[11px] text-zinc-400 select-none shrink-0 gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 font-medium">
          {`zYDive AI v${appVersion}`}
        </span>
        <span className="px-2 py-0.5 rounded-md bg-studio-bg border border-studio-border">
          Lang: {lang.toUpperCase()}
        </span>
        <span className="px-2 py-0.5 rounded-md bg-studio-bg border border-studio-border truncate">
          {routeLabelMap[settings.aiRouteMode] || "zYDive Core Auto"}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          title={proxyConnected ? "zydive-proxy connected" : "zydive-proxy disconnected"}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-studio-bg border border-studio-border text-zinc-200"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              proxyConnected ? "bg-emerald-400" : "bg-zinc-500"
            }`}
          />
          <span>{usageInfo}</span>
        </span>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Configure MCP Servers & Studio Tools"
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-studio-bg hover:bg-studio-elevated border border-studio-border text-zinc-300 hover:text-white font-mono transition"
        >
          <Plug className="w-3 h-3 text-cyan-400" />
          <span>MCP: {mcpInfo.tools} tools</span>
        </button>

        <div
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono ${
            studioConnected
              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/40 text-rose-300"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              studioConnected ? "bg-emerald-400" : "bg-rose-400"
            }`}
          />
          <span>{studioConnected ? "Studio Connected" : "Studio Disconnected"}</span>
          <button
            type="button"
            onClick={() => void handleReconnectStudio()}
            disabled={reconnecting}
            title="1-Click Roblox Studio Setup & Reconnect"
            className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white transition disabled:opacity-50"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${reconnecting ? "animate-spin" : ""}`} />
            <span>Reconnect</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopyShortHwid}
          title="Copy full HWID"
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-studio-bg hover:bg-studio-elevated border border-studio-border font-mono text-zinc-300 transition"
        >
          <span>HWID: {shortHwid}</span>
          {copiedHwid ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
        </button>

        <button
          type="button"
          onClick={() => setIssueModalOpen(true)}
          title="Report an issue"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-bg hover:bg-studio-elevated border border-studio-border text-zinc-300 hover:text-white transition"
        >
          <Bug className="w-3 h-3" />
          <span>Report Issue</span>
        </button>
      </div>
    </footer>
  );
};
