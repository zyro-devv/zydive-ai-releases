const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "3.0.0";
import React, { useState } from "react";
import { X, Sparkles, Bug, CheckCircle2, Command, FolderOpen, Archive, Terminal, Plus } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

export const WhatsNewModal: React.FC = () => {
  const { whatsNewOpen, setWhatsNewOpen, appVersion } = useStudioStore();
  if (!whatsNewOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-lg bg-studio-surface border border-studio-border rounded-2xl shadow-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-zinc-200" />
            <h2 className="text-sm font-semibold text-white">What&apos;s New in zYDive AI v{appVersion}</h2>
          </div>
          <button
            type="button"
            onClick={() => setWhatsNewOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-studio-elevated transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2.5 text-xs text-zinc-300 leading-relaxed">
          <p className="text-zinc-400 text-[11px]">
            Complete workspace upgrades, faster workflows, and production readiness:
          </p>
          <ul className="space-y-1.5 text-zinc-200">
            <li>• <span className="font-medium">@ File Mentions</span> in Composer to attach exact project files to your prompt.</li>
            <li>• <span className="font-medium">.zydiverules</span> support for persistent project-specific AI instructions.</li>
            <li>• <span className="font-medium">Plan / Build Mode</span> switch plus one-click <span className="font-medium">Apply</span> on code blocks.</li>
            <li>• <span className="font-medium">Image Paste (Ctrl+V)</span> in Composer for screenshots and error captures.</li>
            <li>• <span className="font-medium">Command Palette (Ctrl+K)</span>, <span className="font-medium">ZIP Export</span>, auto-saved sessions, and issue reporting.</li>
          </ul>
        </div>

        <div className="px-5 py-3 border-t border-studio-border flex justify-end">
          <button
            type="button"
            onClick={() => setWhatsNewOpen(false)}
            className="px-4 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs font-semibold transition"
          >
            Continue to zYDive AI
          </button>
        </div>
      </div>
    </div>
  );
};

export const IssueReportModal: React.FC = () => {
  const { issueModalOpen, setIssueModalOpen, hwid, appVersion, workspaceRoot } = useStudioStore();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [failure, setFailure] = useState("");

  if (!issueModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSending(true);
    setStatusMsg("");
    setFailure("");
    try {
      const res = await window.zydive.submitIssueReport({
        title: title.trim(),
        description: description.trim(),
        hwid,
        version: appVersion,
        workspace: workspaceRoot || "No Project",
      });
      if (res.ok) {
        setStatusMsg("Report sent to zYDive support.");
        setTitle("");
        setDescription("");
        setTimeout(() => {
          setStatusMsg("");
          setIssueModalOpen(false);
        }, 1200);
      } else {
        const err = res.error as unknown as string | { message?: string; details?: unknown; detail?: unknown } | undefined;
        setFailure(typeof err === "string" ? err : [err?.details ?? err?.detail, err?.message].filter((v) => typeof v === "string").join(". ") || "Unknown error");
      }
    } catch (err) {
      setFailure(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-md bg-studio-surface border border-studio-border rounded-2xl shadow-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-zinc-200" />
            <h2 className="text-sm font-semibold text-white">Report Issue</h2>
          </div>
          <button
            type="button"
            onClick={() => setIssueModalOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-studio-elevated transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          <div>
            <label className="block text-zinc-400 mb-1">Issue Summary</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short description of the issue..."
              className="w-full rounded-xl bg-studio-bg border border-studio-border px-3 py-2 text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
            />
          </div>

          <div>
            <label className="block text-zinc-400 mb-1">Details & Steps</label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What happened and what did you expect?"
              className="w-full rounded-xl bg-studio-bg border border-studio-border px-3 py-2 text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 resize-none"
            />
          </div>

          {failure && (
            <div role="alert" className="zd-card p-3 space-y-1">
              <div className="font-medium text-[color:var(--zd-error,#e0868d)]">Report was not sent</div>
              <p className="text-zinc-400">Your text is still here. Check your connection and send it again.</p>
              <code className="block break-words text-[11px] text-zinc-500">{failure}</code>
            </div>
          )}

          {statusMsg && (
            <div className="flex items-center gap-1.5 text-zinc-200 text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIssueModalOpen(false)}
              className="px-3.5 py-2 rounded-xl bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-zinc-300 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold font-semibold disabled:opacity-50 transition"
            >
              {sending ? "Sending..." : "Send Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CommandPaletteProps {
  onNewProjectWithStack: (stack?: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ onNewProjectWithStack }) => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    workspaceRoot,
    setWorkspace,
    setTerminalOpen,
    terminalOpen,
    setSettingsOpen,
    setIssueModalOpen,
    setWhatsNewOpen,
    createNewSession,
  } = useStudioStore();

  const [query, setQuery] = useState("");

  if (!commandPaletteOpen) return null;

  const actions = [
    {
      id: "new-session",
      label: "New Chat Session",
      hint: "Composer",
      icon: <Plus className="w-3.5 h-3.5" />,
      run: () => createNewSession(),
    },
    {
      id: "open-folder",
      label: "Open Project Folder",
      hint: "Workspace",
      icon: <FolderOpen className="w-3.5 h-3.5" />,
      run: async () => {
        const res = await window.zydive.selectFolder();
        if (res) setWorkspace(res.folder, res.tree, res.checkpoints);
      },
    },
    {
      id: "create-project",
      label: "Create New Project Folder",
      hint: "Workspace",
      icon: <Plus className="w-3.5 h-3.5" />,
      run: () => onNewProjectWithStack("auto"),
    },
    {
      id: "export-zip",
      label: "Export Project (.ZIP)",
      hint: workspaceRoot ? "Ready" : "No Project",
      icon: <Archive className="w-3.5 h-3.5" />,
      run: async () => {
        if (workspaceRoot) {
          await window.zydive.exportProjectZip(workspaceRoot);
        }
      },
    },
    {
      id: "toggle-terminal",
      label: terminalOpen ? "Hide Terminal (Ctrl+J)" : "Show Terminal (Ctrl+J)",
      hint: "Terminal",
      icon: <Terminal className="w-3.5 h-3.5" />,
      run: () => setTerminalOpen(!terminalOpen),
    },
    {
      id: "settings",
      label: "Open Settings",
      hint: "Preferences",
      icon: <Command className="w-3.5 h-3.5" />,
      run: () => setSettingsOpen(true),
    },
    {
      id: "whats-new",
      label: "What's New in v2.0.0",
      hint: "Release Notes",
      icon: <Sparkles className="w-3.5 h-3.5" />,
      run: () => setWhatsNewOpen(true),
    },
    {
      id: "report-issue",
      label: "Report Issue",
      hint: "Support",
      icon: <Bug className="w-3.5 h-3.5" />,
      run: () => setIssueModalOpen(true),
    },
  ].filter((a) => a.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-20 p-4 animate-fade-in"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg bg-studio-surface border border-studio-border rounded-2xl shadow-panel overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-studio-border flex items-center gap-2.5">
          <Command className="w-4 h-4 text-zinc-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command (Ctrl+K)..."
            className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
          {actions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => {
                setCommandPaletteOpen(false);
                void act.run();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-zinc-200 hover:bg-studio-elevated transition"
            >
              <span className="flex items-center gap-2.5">
                {act.icon}
                <span>{act.label}</span>
              </span>
              <span className="text-[11px] text-zinc-500">{act.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
