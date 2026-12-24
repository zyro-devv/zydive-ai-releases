const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "3.0.0";
import React, { useEffect, useRef, useState } from "react";
import {
  FolderOpen,
  Minus,
  Square,
  X,
  Terminal as TerminalIcon,
  LogOut,
  Download,
  Settings,
  MessageCircle,
  Check,
  ChevronDown,
} from "lucide-react";
import { Volume2, VolumeX, Sparkles } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { LANGUAGES, LangCode } from "../../i18n/locales";
import { playSoundCue } from "../../audio/soundSynth";
import { NotificationBellButton } from "../NotificationsLayer";

export const TitleBar: React.FC = () => {
  const {
    lang,
    setLang,
    t,
    workspaceRoot,
    setWorkspace,
    terminalOpen,
    setTerminalOpen,
    planLabel,
    daysLeft,
    logoutLicense,
    updateBanner,
    setSettingsOpen,
    isAuthenticated,
  } = useStudioStore();

  const [langOpen, setLangOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => {
    try { return localStorage.getItem("zydive:muted") === "1"; } catch { return false; }
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try { return localStorage.getItem("zydive:reducedMotion") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("zydive:muted", muted ? "1" : "0"); } catch {}
  }, [muted]);
  useEffect(() => {
    try {
      localStorage.setItem("zydive:reducedMotion", reducedMotion ? "1" : "0");
      document.documentElement.classList.toggle("reduce-motion", reducedMotion);
    } catch {}
  }, [reducedMotion]);
  const langRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langOpen) return;
    const onDown = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLangOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [langOpen]);

  const handleOpenFolder = async () => {
    const res = await window.zydive.selectFolder();
    if (res) {
      setWorkspace(res.folder, res.tree, res.checkpoints);
    }
  };

  const folderLabel = workspaceRoot
    ? workspaceRoot.split(/[/\\]/).filter(Boolean).pop() || workspaceRoot
    : t("noProject");

  const activeLang = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  return (
    <header className="h-11 bg-studio-surface border-b border-studio-hairline flex items-center justify-between px-3 select-none titlebar-drag shrink-0">
      <div className="flex items-center gap-2.5 titlebar-no-drag">
        <div className="flex items-center gap-2">
          <img
            src="./zydive_logo.png"
            alt="zYDive AI"
            className="w-7 h-7 object-contain"
          />
          <span className="text-xs font-semibold tracking-wide text-white">zYDive AI</span>
        </div>

        {isAuthenticated && (
          <>
            <button
              type="button"
              onClick={handleOpenFolder}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-hairline text-xs text-zinc-200 transition"
              title={workspaceRoot || t("openFolder")}
            >
              <FolderOpen className="w-3.5 h-3.5 text-zinc-300" />
              <span className="max-w-[160px] truncate">{folderLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setTerminalOpen(!terminalOpen)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition ${
                terminalOpen
                  ? "bg-zinc-800 border-zinc-700 text-white"
                  : "bg-studio-bg border-studio-hairline text-zinc-400 hover:text-zinc-200 hover:bg-studio-elevated/70"
              }`}
            >
              <TerminalIcon className="w-3.5 h-3.5" />
              <span>{t("terminal")}</span>
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 titlebar-no-drag">
        {updateBanner && (
          <button
            type="button"
            onClick={() => {
              const api = (window as unknown as { zydive?: { installUpdateNow?: () => Promise<unknown> } }).zydive;
              if (api?.installUpdateNow) {
                void api.installUpdateNow();
              } else {
                window.zydive.openExternal(updateBanner.url);
              }
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-emerald-200 text-[11px] font-semibold transition"
          >
            <Download className="w-3 h-3 text-emerald-300" />
            <span>
              Nova verzija zYDive AI (v{updateBanner.version}) je spremna ? klikni da restartuje? i a?urira?
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => window.zydive.openExternal("https://discord.gg/EDw29bfazJ")}
          title="Discord"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-hairline text-[11px] text-zinc-200 transition"
        >
          <MessageCircle className="w-3.5 h-3.5 text-zinc-300" />
          <span className="hidden md:inline">Discord</span>
        </button>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title={t("settings")}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-hairline text-[11px] text-zinc-200 transition"
          >
            <Settings className="w-3.5 h-3.5 text-zinc-300" />
            <span className="hidden md:inline">{t("settings")}</span>
          </button>
        )}

        {isAuthenticated && (
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-studio-bg border border-studio-hairline text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-200" />
            <span className="text-zinc-200 font-medium">{planLabel}</span>
            <span className="text-zinc-500">• {daysLeft}</span>
          </div>
        )}

        <div ref={langRef} className="relative">
          <button
            type="button"
            onClick={() => setLangOpen((prev) => !prev)}
            aria-expanded={langOpen}
            className="flex items-center gap-1.5 bg-studio-surface hover:bg-studio-elevated border border-studio-hairline rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition cursor-pointer focus:outline-none"
          >
            <span>{activeLang.label}</span>
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          </button>

          {langOpen && (
            <div className="absolute right-0 mt-1.5 w-36 bg-studio-surface border border-studio-hairline rounded-xl shadow-panel py-1 z-50">
              {LANGUAGES.map((item) => {
                const selected = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setLang(item.code as LangCode);
                      setLangOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-[11px] flex items-center justify-between transition cursor-pointer ${
                      selected
                        ? "bg-zinc-800 text-white font-semibold"
                        : "text-zinc-300 hover:bg-zinc-800/70 hover:text-white"
                    }`}
                  >
                    <span>{item.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={logoutLicense}
            title={t("signOut")}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="flex items-center ml-1 border-l border-white/[0.07] pl-1.5">
          <button
            type="button"
            onClick={() => window.zydive.windowAction("min")}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => window.zydive.windowAction("max")}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => window.zydive.windowAction("close")}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};