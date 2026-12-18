import React, { useEffect, useRef, useState } from "react";
import { Terminal as TerminalIcon, Wand2, Trash2, Copy, ClipboardPaste } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

interface TerminalPanelProps {
  cwd?: string;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({ cwd }) => {
  const { workspaceRoot, setTerminalOpen } = useStudioStore();
  const [output, setOutput] = useState("");
  const [cmd, setCmd] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [copied, setCopied] = useState(false);

  const outputRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeCwd = cwd || workspaceRoot || "";

  useEffect(() => {
    void window.zydive.startTerminal(activeCwd);
    void window.zydive.getTerminalOutput().then((prev) => {
      if (prev) setOutput(prev);
    });

    const offData = window.zydive.onTerminalData((chunk) => {
      setOutput((prev) => (prev + chunk).slice(-40000));
    });

    return () => {
      offData();
    };
  }, [activeCwd]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [output]);

  const setCursorAfter = (input: HTMLInputElement | null, pos: number) => {
    if (!input) return;
    requestAnimationFrame(() => {
      try {
        input.setSelectionRange(pos, pos);
      } catch {
        // ignore selection errors on non-focused input
      }
    });
  };

  const insertAtCursor = (input: HTMLInputElement, textToInsert: string) => {
    const current = input.value;
    const start = input.selectionStart ?? current.length;
    const end = input.selectionEnd ?? current.length;
    const next = current.slice(0, start) + textToInsert + current.slice(end);
    input.value = next;
    setCmd(next);
    setHistoryIdx(-1);
    setCursorAfter(input, start + textToInsert.length);
  };

  const handlePasteFromClipboard = async () => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
        const clipText = await navigator.clipboard.readText();
        if (clipText) {
          insertAtCursor(input, clipText);
        }
      }
    } catch {
      // ignore clipboard read permission errors
    }
  };

  const handleRunCmd = (e: React.FormEvent) => {
    e.preventDefault();
    const currentVal = (inputRef.current?.value ?? cmd).trim();
    if (!currentVal) return;
    setHistory((prev) => (prev[prev.length - 1] === currentVal ? prev : [...prev.slice(-49), currentVal]));
    setHistoryIdx(-1);
    void window.zydive.runTerminalCommand(currentVal);
    if (inputRef.current) inputRef.current.value = "";
    setCmd("");
  };

  const handleInputKeyDownCapture = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const current = input.value;

    if (e.key === "Backspace") {
      e.stopPropagation();
      const start = input.selectionStart ?? current.length;
      const end = input.selectionEnd ?? current.length;
      if (start !== end) {
        e.preventDefault();
        const next = current.slice(0, start) + current.slice(end);
        input.value = next;
        setCmd(next);
        setCursorAfter(input, start);
        return;
      }
      if (start > 0) {
        e.preventDefault();
        const next = current.slice(0, start - 1) + current.slice(start);
        input.value = next;
        setCmd(next);
        setCursorAfter(input, start - 1);
        return;
      }
      e.preventDefault();
      return;
    }

    if (e.key === "Delete") {
      e.stopPropagation();
      const start = input.selectionStart ?? current.length;
      const end = input.selectionEnd ?? current.length;
      if (start !== end) {
        e.preventDefault();
        const next = current.slice(0, start) + current.slice(end);
        input.value = next;
        setCmd(next);
        setCursorAfter(input, start);
        return;
      }
      if (start < current.length) {
        e.preventDefault();
        const next = current.slice(0, start) + current.slice(start + 1);
        input.value = next;
        setCmd(next);
        setCursorAfter(input, start);
        return;
      }
      e.preventDefault();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "v") {
      e.preventDefault();
      e.stopPropagation();
      void handlePasteFromClipboard();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "c") {
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? 0;
      const selectedInput = start !== end ? current.slice(start, end) : "";
      const selectedPage = window.getSelection()?.toString() || "";
      const toCopy = selectedInput || selectedPage;
      if (toCopy) {
        e.preventDefault();
        e.stopPropagation();
        void navigator.clipboard.writeText(toCopy);
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (!history.length) return;
      const nextIdx = historyIdx < 0 ? history.length - 1 : Math.max(0, historyIdx - 1);
      const nextCmd = history[nextIdx] || "";
      setHistoryIdx(nextIdx);
      input.value = nextCmd;
      setCmd(nextCmd);
      setCursorAfter(input, nextCmd.length);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      if (!history.length || historyIdx < 0) return;
      const nextIdx = historyIdx + 1;
      if (nextIdx >= history.length) {
        setHistoryIdx(-1);
        input.value = "";
        setCmd("");
      } else {
        const nextCmd = history[nextIdx] || "";
        setHistoryIdx(nextIdx);
        input.value = nextCmd;
        setCmd(nextCmd);
        setCursorAfter(input, nextCmd.length);
      }
    }
  };

  const handleInputPasteCapture = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData("text");
    if (typeof pasted === "string" && pasted.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      insertAtCursor(e.currentTarget, pasted);
    }
  };

  const handleCopySelectionOrOutput = () => {
    const input = inputRef.current;
    let inputSel = "";
    if (input) {
      const s = input.selectionStart ?? 0;
      const ePos = input.selectionEnd ?? 0;
      if (s !== ePos) inputSel = input.value.slice(s, ePos);
    }
    const sel = inputSel || window.getSelection()?.toString() || "";
    const textToCopy = sel.length > 0 ? sel : output;
    if (!textToCopy) return;
    void navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const handleOutputContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection()?.toString();
    if (sel && sel.length > 0) {
      e.preventDefault();
      void navigator.clipboard.writeText(sel);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    }
  };

  const handleFixWithAi = () => {
    const tail = output.slice(-1800).trim();
    if (!tail) return;
    const prompt = `Fix the following terminal/build error:\n\n${tail}`;
    window.dispatchEvent(new CustomEvent("zydive:inject-prompt", { detail: { prompt } }));
  };

  return (
    <div className="h-full bg-studio-surface border-t border-studio-border flex flex-col">
      <div className="h-8 px-3 border-b border-studio-border flex items-center justify-between bg-studio-bg/70 shrink-0">
        <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-300">
          <TerminalIcon className="w-3.5 h-3.5 text-zinc-400" />
          <span>TERMINAL</span>
          {activeCwd && (
            <span className="text-zinc-500 font-mono truncate max-w-[320px]">{activeCwd}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopySelectionOrOutput}
            title="Copy selection or output"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-[11px] text-zinc-200 transition"
          >
            <Copy className="w-3 h-3" />
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePasteFromClipboard()}
            title="Paste from clipboard"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-[11px] text-zinc-200 transition"
          >
            <ClipboardPaste className="w-3 h-3" />
            <span>Paste</span>
          </button>
          <button
            type="button"
            onClick={handleFixWithAi}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-[11px] text-zinc-200 transition"
          >
            <Wand2 className="w-3 h-3" />
            <span>Fix Error with AI</span>
          </button>
          <button
            type="button"
            onClick={() => setOutput("")}
            title="Clear output"
            className="p-1 rounded hover:bg-studio-elevated text-zinc-400 hover:text-zinc-200 transition"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setTerminalOpen(false)}
            className="px-1.5 py-0.5 rounded text-[11px] text-zinc-400 hover:text-white hover:bg-studio-elevated transition"
          >
            Hide
          </button>
        </div>
      </div>

      <div
        ref={outputRef}
        onContextMenu={handleOutputContextMenu}
        className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] text-zinc-300 whitespace-pre-wrap break-words leading-relaxed min-h-0 select-text"
      >
        {output || "Ready."}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleRunCmd}
        onClick={() => inputRef.current?.focus()}
        className="px-3 py-1.5 border-t border-studio-border/70 bg-studio-bg/50 flex items-center gap-2 shrink-0 cursor-text"
      >
        <span className="font-mono text-[11px] text-zinc-500">&gt;</span>
        <input
          ref={inputRef}
          type="text"
          value={cmd}
          onChange={(e) => {
            setCmd(e.target.value);
            if (historyIdx !== -1) setHistoryIdx(-1);
          }}
          onKeyDownCapture={handleInputKeyDownCapture}
          onPasteCapture={handleInputPasteCapture}
          placeholder="Run command..."
          className="flex-1 bg-transparent font-mono text-xs text-white placeholder:text-zinc-600 focus:outline-none select-text"
        />
      </form>
    </div>
  );
};
