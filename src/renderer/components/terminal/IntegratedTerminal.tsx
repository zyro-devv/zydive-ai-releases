import React, { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { Wrench, RotateCcw, Copy, ClipboardPaste } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

interface IntegratedTerminalProps {
  onFixTerminalError?: (terminalLog: string) => void;
}

export const IntegratedTerminal: React.FC<IntegratedTerminalProps> = ({ onFixTerminalError }) => {
  const { workspaceRoot, isGenerating, t } = useStudioStore();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const lineBufferRef = useRef<string>("");
  const [copied, setCopied] = useState(false);

  const readClip = async (): Promise<string> => {
    try {
      if (typeof window.zydive?.readClipboardText === "function") {
        const txt = await window.zydive.readClipboardText();
        if (typeof txt === "string" && txt.length > 0) return txt;
      }
    } catch {
      // fallback
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
        return await navigator.clipboard.readText();
      }
    } catch {
      // ignore
    }
    return "";
  };

  const writeClip = async (text: string): Promise<void> => {
    if (!text) return;
    try {
      if (typeof window.zydive?.writeClipboardText === "function") {
        await window.zydive.writeClipboardText(text);
        return;
      }
    } catch {
      // fallback
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // ignore
    }
  };

  const eraseLastCharVisual = (term: Terminal, count = 1) => {
    for (let i = 0; i < count; i += 1) {
      term.write("\b \b");
    }
  };

  const handleBackspace = (term: Terminal) => {
    const current = lineBufferRef.current;
    if (current.length > 0) {
      lineBufferRef.current = current.slice(0, -1);
      eraseLastCharVisual(term, 1);
    }
  };

  const handleClearLine = (term: Terminal) => {
    const len = lineBufferRef.current.length;
    if (len > 0) {
      lineBufferRef.current = "";
      eraseLastCharVisual(term, len);
    }
  };

  const submitCurrentLine = (term: Terminal) => {
    const cmdToRun = lineBufferRef.current;
    lineBufferRef.current = "";
    term.write("\r\n");
    if (cmdToRun.trim().length > 0 && typeof window.zydive.runTerminalCommand === "function") {
      void window.zydive.runTerminalCommand(cmdToRun);
    } else {
      void window.zydive.writeTerminal("\r\n");
    }
  };

  const pasteClipboardText = async () => {
    const term = termRef.current;
    if (!term) return;
    term.focus();
    const text = await readClip();
    if (!text) return;
    const cleaned = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = cleaned.split("\n");
    if (lines.length === 1) {
      lineBufferRef.current += cleaned;
      term.write(cleaned);
    } else {
      for (let i = 0; i < lines.length; i += 1) {
        const part = lines[i];
        if (part) {
          lineBufferRef.current += part;
          term.write(part);
        }
        if (i < lines.length - 1) {
          submitCurrentLine(term);
        }
      }
    }
  };

  const copySelectionText = () => {
    const term = termRef.current;
    const sel = term?.getSelection() || window.getSelection()?.toString() || "";
    if (!sel) return;
    void writeClip(sel).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  };

  useEffect(() => {
    if (!containerRef.current) return;
    lineBufferRef.current = "";

    const term = new Terminal({
      theme: {
        background: "#09090b",
        foreground: "#e4e4e7",
        cursor: "#818cf8",
        selectionBackground: "rgba(99, 102, 241, 0.3)",
      },
      fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
      fontSize: 12,
      cursorBlink: true,
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    term.attachCustomKeyEventHandler((ev: KeyboardEvent) => {
      if (ev.type !== "keydown") return true;

      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === "v") {
        ev.preventDefault();
        ev.stopPropagation();
        void pasteClipboardText();
        return false;
      }

      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === "c") {
        if (term.hasSelection()) {
          ev.preventDefault();
          ev.stopPropagation();
          copySelectionText();
          return false;
        }
        lineBufferRef.current = "";
        term.write("^C\r\n");
        void window.zydive.writeTerminal("\x03");
        return false;
      }

      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === "u") {
        ev.preventDefault();
        ev.stopPropagation();
        handleClearLine(term);
        return false;
      }

      if (ev.key === "Backspace" && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        ev.preventDefault();
        ev.stopPropagation();
        handleBackspace(term);
        return false;
      }

      if (ev.key === "Enter" && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        ev.preventDefault();
        ev.stopPropagation();
        submitCurrentLine(term);
        return false;
      }

      return true;
    });

    termRef.current = term;
    fitRef.current = fitAddon;

    term.onData((data) => {
      if (data === "\x7f" || data === "\b") {
        handleBackspace(term);
        return;
      }
      if (data === "\r" || data === "\n" || data === "\r\n") {
        submitCurrentLine(term);
        return;
      }
      if (data === "\x03") {
        lineBufferRef.current = "";
        term.write("^C\r\n");
        void window.zydive.writeTerminal("\x03");
        return;
      }
      if (data >= " " && !data.startsWith("\x1b")) {
        lineBufferRef.current += data;
        term.write(data);
        return;
      }
      if (data) {
        void window.zydive.writeTerminal(data);
      }
    });

    const unsubData = window.zydive.onTerminalData((chunk) => {
      term.write(chunk);
    });

    void window.zydive.startTerminal(workspaceRoot || "");

    const resizeObserver = new ResizeObserver(() => {
      try {
        fitAddon.fit();
      } catch {
        // ignore
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      unsubData();
      term.dispose();
    };
  }, [workspaceRoot]);

  const handleRestart = () => {
    lineBufferRef.current = "";
    termRef.current?.clear();
    void window.zydive.startTerminal(workspaceRoot || "");
    fitRef.current?.fit();
  };

  const handleFixError = async () => {
    const log = await window.zydive.getTerminalOutput();
    if (onFixTerminalError) {
      onFixTerminalError(log);
    } else {
      window.dispatchEvent(
        new CustomEvent("zydive:inject-prompt", {
          detail: { prompt: `Fix the following terminal/build error:\n\n${log.slice(-1800)}` },
        })
      );
    }
  };

  return (
    <div className="h-52 bg-studio-bg border-t border-studio-border flex flex-col shrink-0">
      <div className="h-8 bg-studio-surface/90 border-b border-studio-border/80 px-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {t("terminal")}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copySelectionText}
            title="Copy selection"
            className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-[11px] text-zinc-200 transition"
          >
            <Copy className="w-3 h-3" />
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => void pasteClipboardText()}
            title="Paste from clipboard"
            className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-[11px] text-zinc-200 transition"
          >
            <ClipboardPaste className="w-3 h-3" />
            <span>Paste</span>
          </button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleFixError}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-40 border border-white/[0.08] text-[11px] text-indigo-300 font-medium transition"
          >
            <Wrench className="w-3 h-3" />
            <span>{t("fixErrorAi")}</span>
          </button>
          <button
            type="button"
            onClick={handleRestart}
            title="Restart shell"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-studio-elevated transition"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>
      <div
        ref={containerRef}
        onClick={() => termRef.current?.focus()}
        className="flex-1 min-h-0 px-2 py-1 overflow-hidden"
      />
    </div>
  );
};
