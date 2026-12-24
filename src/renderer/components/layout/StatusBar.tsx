const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "3.0.0";
import React, { useEffect, useState } from "react";
import { Bug, Check, Copy, Plug, RefreshCw } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { pushNotification } from "../NotificationsLayer";

type StatusPillVariant = "default" | "accent" | "success" | "danger";

const STATUS_PILL_BASE =
  "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono text-[11px]";

const STATUS_PILL_VARIANTS: Record<StatusPillVariant, string> = {
  default: "bg-studio-bg border-studio-border text-zinc-300",
  accent: "bg-indigo-500/15 border-indigo-500/35 text-indigo-200",
  success: "bg-emerald-500/10 border-emerald-500/40 text-emerald-300",
  danger: "bg-rose-500/10 border-rose-500/40 text-rose-300",
};

const StatusPill: React.FC<{
  variant?: StatusPillVariant;
  title?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ variant = "default", title, className = "", children }) => (
  <span
    title={title}
    className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS[variant]} ${className}`}
  >
    {children}
  </span>
);

const StatusDot: React.FC<{ tone: "emerald" | "zinc" | "rose" }> = ({ tone }) => (
  <span
    className={`w-1.5 h-1.5 rounded-full ${
      tone === "emerald" ? "bg-emerald-400" : tone === "rose" ? "bg-rose-400" : "bg-zinc-500"
    }`}
  />
);

export const StatusBar: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      pushNotification({ title: "Connection restored", message: "Back online.", kind: "success" });
    };
    const onOffline = () => {
      setIsOnline(false);
      pushNotification({ title: "Offline mode", message: "No internet connection detected.", kind: "warn" });
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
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
  const [mcpInfo, setMcpInfo] = useState<{ servers: number; tools: number }>({ servers: 0, tools: 0 });
  const [studioConnected, setStudioConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    let active = true;
    const pollHeartbeat = async () => {
      try {
        const st = await window.zydive.bridge.status();
        if (active && st?.ok) {
          setStudioConnected(Boolean(st.data.connected));
        }
        const res = await window.zydive.mcp.getStatuses();
        if (active && res?.ok) {
          const statuses = Array.isArray(res.data.statuses) ? res.data.statuses : [];
          const connectedCount = statuses.filter((s: { connected?: boolean }) => s.connected).length;
          const toolsRes = await window.zydive.mcp.getAllTools();
          const toolsCount = toolsRes?.ok && Array.isArray(toolsRes.data.tools) ? toolsRes.data.tools.length : 0;
          setMcpInfo({ servers: connectedCount, tools: toolsCount });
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
    if (reconnecting) return;
    setReconnecting(true);
    try {
      const res = await window.zydive.mcp.setupRobloxStudio();
      if (res?.ok) {
        setStudioConnected(Boolean(res.data.connected));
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
        <StatusPill variant="accent" className="font-sans font-medium">
          {`zYDive AI v${appVersion}`}
        </StatusPill>
        <StatusPill>Lang: {lang.toUpperCase()}</StatusPill>
        <StatusPill className="truncate">
          {routeLabelMap[settings.aiRouteMode] || "zYDive Core Auto"}
        </StatusPill>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <StatusPill variant={isOnline ? "success" : "danger"} title={isOnline ? "Online" : "Offline"}>
          <StatusDot tone={isOnline ? "emerald" : "rose"} />
          <span>{isOnline ? "Online" : "Offline"}</span>
        </StatusPill>

        <StatusPill title={proxyConnected ? "zydive-proxy connected" : "zydive-proxy disconnected"} className="text-zinc-200">
          <StatusDot tone={proxyConnected ? "emerald" : "zinc"} />
          <span>{usageInfo}</span>
        </StatusPill>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Configure MCP Servers & Studio Tools"
          className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.default} hover:bg-studio-elevated hover:text-white transition`}
        >
          <Plug className="w-3 h-3 text-cyan-400" />
          <span>MCP: {mcpInfo.tools} tools</span>
        </button>

        <StatusPill variant={studioConnected ? "success" : "danger"} className="font-mono">
          <StatusDot tone={studioConnected ? "emerald" : "rose"} />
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
        </StatusPill>

        <button
          type="button"
          onClick={handleCopyShortHwid}
          title="Copy full HWID"
          className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.default} hover:bg-studio-elevated transition`}
        >
          <span>HWID: {shortHwid}</span>
          {copiedHwid ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
        </button>

        <button
          type="button"
          onClick={() => setIssueModalOpen(true)}
          title="Report an issue"
          className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.default} hover:bg-studio-elevated hover:text-white transition`}
        >
          <Bug className="w-3 h-3" />
          <span>Report Issue</span>
        </button>
      </div>
    </footer>
  );
};