import React, { useEffect, useState } from "react";
import { TitleBar } from "./components/layout/TitleBar";
import { StatusBar } from "./components/layout/StatusBar";
import { SplashScreen } from "./components/layout/SplashScreen";
import { AuthGate } from "./components/auth/AuthGate";
import { Sidebar } from "./components/layout/Sidebar";
import { CodeWorkspace } from "./components/editor/CodeWorkspace";
import { AgentPanel } from "./components/agent/AgentPanel";
import { IntegratedTerminal } from "./components/terminal/IntegratedTerminal";
import { WhatsNewModal, IssueReportModal, CommandPalette } from "./components/modals/StudioModals";
import { SettingsModal } from "./components/settings/SettingsModal";
import { IntroOverlay, hasSeenIntro } from "./components/IntroOverlay";
import { ToastViewport } from "./components/NotificationsLayer";
import { playSoundCue } from "./audio/soundSynth";
import { useStudioStore } from "./store/useStudioStore";

let lastCrashSentAt = 0;

function sendCrashTelemetry(title: string, detail: string): void {
  const now = Date.now();
  if (now - lastCrashSentAt < 15000) return;
  lastCrashSentAt = now;
  try {
    const st = useStudioStore.getState();
    const api = (
      window as unknown as {
        zydive?: {
          reportIssue?: (p: {
            title?: string;
            description?: string;
            hwid?: string;
            version?: string;
            workspace?: string;
          }) => Promise<unknown>;
        };
      }
    ).zydive;
    if (api?.reportIssue) {
      void api.reportIssue({
        title: `[Crash] ${String(title || "Unhandled Error").slice(0, 110)}`,
        description: String(detail || "").slice(0, 1200),
        hwid: st.hwid || undefined,
        version: st.appVersion || "1.0.0",
        workspace: st.workspaceRoot || undefined,
      });
    }
  } catch {
    // Never throw inside crash handler
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    sendCrashTelemetry(
      error?.message || "React Boundary Crash",
      `${error?.stack || ""}\n${info?.componentStack || ""}`
    );
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen bg-studio-bg text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-studio-surface border border-studio-danger/40 p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Do?lo je do neo?ekivane gre?ke</h2>
            <p className="text-xs text-zinc-300 font-mono bg-studio-bg p-3 rounded-xl border border-studio-border break-words">
              {this.state.message}
            </p>
            <p className="text-xs text-zinc-400">
              Izve?taj o gre?ci je poslat timu. Mo?e? bezbedno da osve?i? prikaz.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold text-xs transition"
            >
              Nastavi rad
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const StudioShell: React.FC = () => {
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [externalPrompt, setExternalPrompt] = useState<string | undefined>(undefined);
  const [externalStack, setExternalStack] = useState<string | undefined>(undefined);
  const [introVisible, setIntroVisible] = useState<boolean>(() => !hasSeenIntro());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);

  const isAuthenticated = useStudioStore((s) => s.isAuthenticated);
  const bootstrapping = useStudioStore((s) => (s as unknown as { bootstrapping?: boolean }).bootstrapping ?? false);
  const bootstrapAuth = useStudioStore((s) => (s as unknown as { bootstrapAuth?: () => Promise<void> | void }).bootstrapAuth);
  const setInitData = useStudioStore((s) => s.setInitData);
  const settingsOpen = useStudioStore((s) => s.settingsOpen);
  const terminalOpen = useStudioStore((s) => s.terminalOpen);
  const workspaceRoot = useStudioStore((s) => s.workspaceRoot);
  const setWorkspace = useStudioStore((s) => s.setWorkspace);
  const setUpdateBanner = useStudioStore((s) => s.setUpdateBanner);

  useEffect(() => {
    try {
      const muted = localStorage.getItem("zydive:muted") === "1";
      playSoundCue("startup", { muted, volume: 0.35 });
    } catch {}
  }, []);
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      sendCrashTelemetry(ev.message || "Window Error", ev.error?.stack || ev.filename || "");
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason instanceof Error ? `${ev.reason.message}\n${ev.reason.stack || ""}` : String(ev.reason || "");
      sendCrashTelemetry("Unhandled Promise Rejection", reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    if (typeof window.zydive?.getInit === "function" && typeof setInitData === "function") {
      void window.zydive
        .getInit()
        .then((init) => {
          if (init && init.ok) {
            setInitData(init.data);
            if (!init.data.store?.lastWorkspace) {
              setShowOnboarding(false);
            }
          } else if (init && !init.ok) {
            console.error('[getInit] failed:', init.error);
          }
        })
        .catch(() => {});
    }

    if (typeof bootstrapAuth === "function") {
      void bootstrapAuth();
    }

    if (!window.zydive?.onUpdateAvailable) return;
    const off = window.zydive.onUpdateAvailable((info) => {
      if (typeof setUpdateBanner === "function") {
        setUpdateBanner(info);
      }
    });
    return () => {
      if (typeof off === "function") off();
    };
  }, [bootstrapAuth, setInitData, setUpdateBanner]);

  const handleQuickTemplate = (prompt: string, stack: string) => {
    setExternalPrompt(prompt);
    setExternalStack(stack);
  };

  const handleConsumeExternalPrompt = () => {
    setExternalPrompt(undefined);
    setExternalStack(undefined);
  };

  const handleNewProjectWithStack = (stack?: string) => {
    setExternalStack(stack);
  };

  const handlePickOnboardingFolder = async () => {
    const res = await window.zydive.selectFolder();
    if (res) {
      setWorkspace(res.folder, res.tree, res.checkpoints);
      setShowOnboarding(false);
    }
  };

  if (bootstrapping) {
    return (
      <>
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
        <div className="h-screen w-screen bg-studio-bg text-zinc-400 flex flex-col">
          <TitleBar />
          <div className="flex-1 flex items-center justify-center text-xs">
            Loading zYDive AI...
          </div>
          <StatusBar />
        <IntroOverlay visible={introVisible} onDismiss={() => setIntroVisible(false)} />
        </div>
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
        <div className="h-screen w-screen bg-studio-bg flex flex-col overflow-hidden">
          <TitleBar />
          <div className="flex-1 min-h-0 overflow-auto">
            <AuthGate />
          </div>
          {settingsOpen && <SettingsModal />}
          <WhatsNewModal />
          <IssueReportModal />
          <CommandPalette onNewProjectWithStack={handleNewProjectWithStack} />
          <StatusBar />
        </div>
      </>
    );
  }

  return (
    <>
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      <div className="h-screen w-screen bg-studio-bg text-zinc-100 flex flex-col overflow-hidden">
        <TitleBar />
        {showOnboarding && !workspaceRoot && (
          <div className="bg-studio-accent/10 border-b border-studio-hairline px-4 py-2 flex items-center justify-between text-xs text-indigo-100 shrink-0">
            <span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePickOnboardingFolder()}
                className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold transition"
              >
              </button>
              <button
                type="button"
                onClick={() => setShowOnboarding(false)}
                className="px-2 py-1 rounded-lg text-indigo-200 hover:bg-white/10 transition"
              >
              </button>
            </div>
          </div>
        )}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <Sidebar />
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 overflow-hidden">
              <CodeWorkspace onQuickTemplate={handleQuickTemplate} />
            </div>
            {terminalOpen && <IntegratedTerminal />}
          </div>
          <AgentPanel
            externalPrompt={externalPrompt}
            externalStack={externalStack}
            onConsumeExternalPrompt={handleConsumeExternalPrompt}
          />
        </div>
        {settingsOpen && <SettingsModal />}
        <WhatsNewModal />
        <IssueReportModal />
        <CommandPalette onNewProjectWithStack={handleNewProjectWithStack} />
        <StatusBar />
      <ToastViewport />
      </div>
    </>
  );
};

export const App: React.FC = () => (
  <StudioErrorBoundary>
    <StudioShell />
  </StudioErrorBoundary>
);

export default App;
