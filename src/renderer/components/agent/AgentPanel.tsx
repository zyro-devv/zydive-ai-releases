import React, { useEffect, useMemo, useRef, useState } from "react";
import { toText } from "../../lib/toText";
import {
  Send,
  Square,
  Sparkles,
  FileCode2,
  Check,
  ChevronDown,
  ImagePlus,
  X,
  Hammer,
  Compass,
} from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { pushNotification } from "../NotificationsLayer";
import { playSoundCue } from "../../audio/soundSynth";
import { SKILLS_CATALOG } from "../../../shared/catalog/skillsCatalog";
import { AgentImageAttachment, FileNode, ParsedFileChange } from "../../types/window";
import type { LanguageProfile } from "../../../main/ai/prompts";

interface AgentPanelProps {
  externalPrompt?: string;
  externalStack?: string;
  onConsumeExternalPrompt?: () => void;
}

const LANGUAGE_OPTIONS: Array<{ value: LanguageProfile; label: string }> = [
  { value: "auto", label: "Auto Detect" },
  { value: "lua", label: "Lua (FiveM / Roblox)" },
  { value: "csharp", label: "C# (Unity / .NET)" },
  { value: "cpp", label: "C++ / C" },
  { value: "javascript", label: "JavaScript / TypeScript" },
  { value: "web", label: "Web (HTML / CSS / JS)" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java (Minecraft / Backend)" },
];

const STARTER_PROMPTS = [
  "Create a clean FiveM vehicle garage script with spawn cooldown and database save",
  "Build a responsive dark-mode landing page in index.html with interactive tabs",
  "Write a Unity C# player movement controller with ground check and smooth sprint",
  "Create a Python Discord bot command handler with clear error responses",
];

function collectFilePaths(nodes: FileNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.type === "file") out.push(n.relativePath);
    else if (n.children) collectFilePaths(n.children, out);
  }
  return out;
}

function extractCodeBlocks(content: string): Array<{ lang: string; path?: string; code: string }> {
  const blocks: Array<{ lang: string; path?: string; code: string }> = [];
  const regex = /```([a-zA-Z0-9_+-]+)?(?::([^\n`]+))?\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    blocks.push({
      lang: (m[1] || "code").trim(),
      path: (m[2] || "").trim() || undefined,
      code: (m[3] || "").trimEnd(),
    });
  }
  return blocks;
}

async function compressImageDataUrl(dataUrl: string, maxWidth = 1280): Promise<string> {
  if (!dataUrl.startsWith("data:image/") || typeof document === "undefined") return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function formatAgentError(err: unknown): string {
  if (typeof err === "string") return err.trim() || "Failed to generate response.";
  if (err && typeof err === "object") {
    const o = err as Record<string, unknown>;
    if (typeof o.message === "string" && o.message.trim()) return o.message.trim();
    if (o.error && typeof o.error === "object" && typeof (o.error as Record<string, unknown>).message === "string") {
      return String((o.error as Record<string, unknown>).message).trim();
    }
    if (typeof o.error === "string" && o.error.trim()) return o.error.trim();
    if (typeof o.chunk === "string" && o.chunk.trim()) return o.chunk.trim();
  }
  return "Failed to generate response.";
}

export const AgentPanel: React.FC<AgentPanelProps> = ({
  externalPrompt,
  externalStack,
  onConsumeExternalPrompt,
}) => {
  const selectedPreviewElement = useStudioStore((s) => s.selectedPreviewElement);
  const setSelectedPreviewElement = useStudioStore((s) => s.setSelectedPreviewElement);
  const {
    sessions,
    activeSessionId,
    appendMessage,
    selectedStack,
    setSelectedStack,
    agentMode,
    setAgentMode,
    isGenerating,
    agentStep,
    streamingText,
    setAgentRunning,
    licenseKey,
    workspaceRoot,
    fileTree,
    refreshTreeAndCheckpoints,
    openFileTab,
    setPendingDiffs,
    usageInfo,
    setUsageCount,
    settings,
    t,
  } = useStudioStore();

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<AgentImageAttachment[]>([]);
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [rolledBackMsgIds, setRolledBackMsgIds] = useState<Record<string, boolean>>({});
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [selectedSkillId, setSelectedSkillId] = useState<string>("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0] || { messages: [] };

  const projectFiles = useMemo(() => collectFilePaths(fileTree), [fileTree]);
  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return projectFiles.filter((f) => f.toLowerCase().includes(q)).slice(0, 8);
  }, [mentionQuery, projectFiles]);

  useEffect(() => {
    if (externalPrompt) {
      setInput(externalPrompt);
      if (externalStack) setSelectedStack(externalStack);
      onConsumeExternalPrompt?.();
      textareaRef.current?.focus();
    }
  }, [externalPrompt, externalStack, onConsumeExternalPrompt, setSelectedStack]);

  useEffect(() => {
    const offStep = window.zydive.onAgentStep((step) => {
      if (useStudioStore.getState().isGenerating) {
        useStudioStore.getState().setAgentRunning(true, typeof step === 'string' ? step : toText(step));
      }
    });
    const offChunk = window.zydive.onAgentChunk((acc) => {
      if (useStudioStore.getState().isGenerating) {
        useStudioStore.getState().setStreamingText(acc);
      }
    });
    return () => {
      offStep();
      offChunk();
    };
  }, []);

  useEffect(() => {
    if (!langMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLangMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [langMenuOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession.messages.length, streamingText]);

  const handleInputChange = (val: string) => {
    setInput(val);
    const caret = textareaRef.current?.selectionStart ?? val.length;
    const beforeCaret = val.slice(0, caret);
    const atMatch = beforeCaret.match(/(?:^|\s)@([A-Za-z0-9_./\\-]*)$/);
    if (atMatch && workspaceRoot) {
      setMentionQuery(atMatch[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handlePickMention = (relPath: string) => {
    const caret = textareaRef.current?.selectionStart ?? input.length;
    const before = input.slice(0, caret);
    const after = input.slice(caret);
    const replacedBefore = before.replace(/@([A-Za-z0-9_./\\-]*)$/, `@${relPath} `);
    const next = replacedBefore + after;
    setInput(next);
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  const attachImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachments((prev) => [
          ...prev.slice(-3),
          {
            name: file.name || "screenshot.png",
            mimeType: file.type,
            dataUrl: typeof reader.result === 'string' ? reader.result : '',
          },
        ]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          attachImageFile(blob);
          break;
        }
      }
    }
  };

  const handleRollbackLatest = async (msgId: string) => {
    const checkpoints: Array<{ id?: string; label?: string }> = [];
    if (!workspaceRoot || checkpoints.length === 0) return;
    const latest = checkpoints[0];
    if (!latest?.id) return;
    const res = await window.zydive.restoreCheckpoint(workspaceRoot, latest.id);
    if (res?.ok) {
      refreshTreeAndCheckpoints(res.tree, res.checkpoints);
      setPendingDiffs([]);
      setRolledBackMsgIds((prev) => ({ ...prev, [msgId]: true }));
    }
  };

  const handleApplySingleBlock = async (
    msgId: string,
    idx: number,
    block: { lang: string; path?: string; code: string }
  ) => {
    if (!workspaceRoot) return;
    const extMap: Record<string, string> = {
      lua: "script.lua",
      luau: "script.luau",
      cs: "Script.cs",
      csharp: "Script.cs",
      cpp: "main.cpp",
      c: "main.c",
      py: "main.py",
      python: "main.py",
      js: "app.js",
      ts: "app.ts",
      tsx: "Component.tsx",
      java: "Main.java",
      html: "index.html",
      css: "styles.css",
      json: "config.json",
    };
    const relPath =
      block.path ||
      extMap[block.lang.toLowerCase()] ||
      `generated-${idx + 1}.txt`;

    let oldContent = "";
    try {
      oldContent = await window.zydive.readFile(workspaceRoot, relPath);
    } catch {
      oldContent = "";
    }

    const change: ParsedFileChange = {
      relativePath: relPath,
      content: block.code + "\n",
      action: oldContent ? "modify" : "create",
    };

    const res = await window.zydive.applyChanges(
      workspaceRoot,
      [change],
      `Apply ${relPath}`,
      settings.autoCheckpoint
    );
    refreshTreeAndCheckpoints(res.tree, res.checkpoints);
    openFileTab(relPath, change.content);
    setAppliedKeys((prev) => ({ ...prev, [`${msgId}-${idx}`]: true }));
    const verify = res.verify;
    const muted = (() => { try { return localStorage.getItem("zydive:muted") === "1"; } catch { return false; } })();
    if (verify && verify.ok === false) {
      const detail = verify.errors && verify.errors.length > 0 ? verify.errors[0] : (verify.summary || "Type/check issues detected.");
      pushNotification({ title: "Auto-verify issues", message: `${relPath}: ${detail}`, kind: "warn" });
      playSoundCue("error", { muted, volume: 0.35 });
    } else {
      pushNotification({ title: "Changes applied", message: verify?.summary ? `${relPath} · ${verify.summary}` : relPath, kind: "success" });
      playSoundCue("done", { muted, volume: 0.3 });
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && attachments.length === 0) || isGenerating) return;

    const finalPrompt = promptText || "Analyze the attached image and help fix or build it.";
    const currentAttachments = [...attachments];

    setInput("");
    setAttachments([]);
    setMentionQuery(null);

    appendMessage({
      id: `u-${Date.now()}`,
      role: "user",
      content: finalPrompt,
      images: await Promise.all(currentAttachments.map((a) => compressImageDataUrl(a.dataUrl, 1280))),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });

    setAgentRunning(true, "Connecting to zYDive AI...");
    void window.zydive.setTaskbarState({ busy: true, progress: 0.45 });

    const historyPayload = activeSession.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const res = await window.zydive.runAgent({
      licenseKey,
      prompt: finalPrompt,
      history: historyPayload,
      workspaceRoot: workspaceRoot || undefined,
      stack: (selectedStack as LanguageProfile) || "auto",
      explicitMode: settings.aiRouteMode,
      agentMode,
      attachments: currentAttachments,
      temperature: settings.temperature,
      autoContinue: settings.autoContinue,
      skillId: selectedSkillId || undefined,
    });

    setAgentRunning(false, "");
    const runOk = Boolean(res.ok && (res.data?.ok ?? true));
    if (runOk) {
      const parts = (usageInfo || "0 / 250").split("/");
      const cur = parseInt((parts[0] || "0").trim(), 10) || 0;
      const lim = parseInt((parts[1] || "250").trim(), 10) || 250;
      setUsageCount(cur + 1, lim);
    }

    if (!res.ok) {
      appendMessage({
        id: `e-${Date.now()}`,
        role: "assistant",
        content: `Error: ${formatAgentError(res.error)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
      return;
    }

    const stagedFiles: string[] = [];
    if (agentMode === "build" && res.changes && res.changes.length > 0 && workspaceRoot) {
      const diffs = [];
      for (const ch of res.changes) {
        let oldContent = "";
        try {
          oldContent = await window.zydive.readFile(workspaceRoot, ch.relativePath);
        } catch {
          oldContent = "";
        }
        diffs.push({
          relativePath: ch.relativePath,
          oldContent,
          newContent: ch.content,
          action: ch.action,
          hunkCount: (ch as { hunkCount?: number }).hunkCount || 1,
        });
        stagedFiles.push(ch.relativePath);
      }
      setPendingDiffs(diffs);
    }

    appendMessage({
      id: `a-${Date.now()}`,
      role: "assistant",
      content: res.content || "",
      model: res.modelUsed,
      generatedFiles: stagedFiles,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
  };

  const activeLanguageOption =
    LANGUAGE_OPTIONS.find((opt) => opt.value === selectedStack) || LANGUAGE_OPTIONS[0];

  return (
    <aside className="w-[410px] max-w-[45vw] h-full bg-studio-surface border-l border-studio-hairline flex flex-col shrink-0">
      <div className="h-10 px-3 border-b border-studio-hairline flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="./zydive_logo.png"
            alt="zYDive AI"
            className="w-5 h-5 object-contain shrink-0"
          />
          <span className="text-xs font-semibold text-white truncate">{t("composerTitle")}</span>
        </div>

        <div ref={langMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setLangMenuOpen((prev) => !prev)}
            aria-expanded={langMenuOpen}
            className="flex items-center gap-1.5 bg-studio-surface hover:bg-studio-elevated text-zinc-100 border border-studio-hairline rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer focus:outline-none"
          >
            <span className="truncate max-w-[150px]">{activeLanguageOption.label}</span>
            <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
          </button>

          {langMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 bg-studio-surface border border-studio-hairline rounded-xl shadow-panel py-1 z-50">
              {LANGUAGE_OPTIONS.map((item) => {
                const isSelected = item.value === selectedStack;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => {
                      setSelectedStack(item.value);
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-[11px] flex items-center justify-between transition cursor-pointer ${
                      isSelected
                        ? "bg-zinc-800 text-white font-semibold"
                        : "text-zinc-300 hover:bg-zinc-800/70 hover:text-white"
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <select
          aria-label="Skill profile"
          value={selectedSkillId}
          onChange={(e) => setSelectedSkillId(e.target.value)}
          className="bg-studio-surface hover:bg-studio-elevated text-zinc-200 border border-studio-hairline rounded-lg px-2 py-1 text-[11px] max-w-[125px] focus:outline-none cursor-pointer"
        >
          <option value="">Skill: Default</option>
          {SKILLS_CATALOG.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {activeSession.messages.length === 0 && !isGenerating ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-2 space-y-3">
            <Sparkles className="w-5 h-5 text-zinc-400" />
            <p className="text-xs text-zinc-400 max-w-xs">
              Start with a quick prompt or type <span className="font-mono text-zinc-200">@</span> to reference project files.
            </p>
            <div className="w-full space-y-1.5 text-left">
              {STARTER_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void handleSend(sample)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-white/[0.07] text-[11px] text-zinc-300 hover:text-white transition leading-snug"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        ) : (
          activeSession.messages.map((msg) => {
            const codeBlocks =
              msg.role === "assistant" ? extractCodeBlocks(msg.content) : [];
            return (
              <div
                key={msg.id}
                className={`rounded-2xl p-3 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "bg-studio-elevated border border-studio-hairline text-white w-full"
                    : "bg-studio-bg border border-studio-hairline text-zinc-200 w-full"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-1">
                  <span>{msg.role === "user" ? "You" : msg.model || t("composerTitle")}</span>
                  <span>{msg.timestamp}</span>
                </div>

                {msg.images && msg.images.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {msg.images.map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt="Attached"
                        className="w-16 h-16 object-cover rounded-lg border border-white/[0.07]"
                      />
                    ))}
                  </div>
                )}

                <div className="whitespace-pre-wrap break-words font-sans">{msg.content}</div>

                {codeBlocks.length > 0 && workspaceRoot && (
                  <div className="mt-2.5 pt-2 border-t border-studio-hairline flex flex-wrap gap-1.5">
                    {codeBlocks.map((blk, idx) => {
                      const key = `${msg.id}-${idx}`;
                      const done = Boolean(appliedKeys[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => void handleApplySingleBlock(msg.id, idx, blk)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-bg hover:bg-studio-elevated border border-studio-hairline text-[11px] text-zinc-200 transition"
                        >
                          {done ? (
                            <Check className="w-3 h-3 text-zinc-100" />
                          ) : (
                            <FileCode2 className="w-3 h-3 text-zinc-300" />
                          )}
                          <span>
                            {done
                              ? `Applied ${blk.path || blk.lang}`
                              : `Apply ${blk.path || blk.lang}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {msg.generatedFiles && msg.generatedFiles.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-studio-hairline flex flex-wrap gap-1">
                    {msg.generatedFiles.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => useStudioStore.getState().setEditorViewMode("diff")}
                        className="px-2 py-0.5 rounded bg-studio-bg border border-studio-hairline text-[10px] font-mono text-zinc-200 hover:bg-studio-elevated"
                      >
                        Diff: {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {isGenerating && (
          <div className="rounded-2xl p-3 bg-studio-bg border border-studio-hairline text-xs text-zinc-200 space-y-1.5">
            <div className="text-[11px] text-zinc-400">{toText(agentStep) || t("verifying")}</div>
            {streamingText && (
              <div className="whitespace-pre-wrap break-words font-mono text-[11px] text-zinc-300 max-h-60 overflow-y-auto">
                {streamingText}
              </div>
            )}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="relative p-3 border-t border-studio-hairline bg-studio-bg/60 shrink-0">
        {mentionSuggestions.length > 0 && (
          <div className="absolute bottom-full left-3 right-3 mb-1.5 bg-studio-surface border border-studio-hairline rounded-xl shadow-panel max-h-40 overflow-y-auto z-20 p-1">
            {mentionSuggestions.map((filePath) => (
              <button
                key={filePath}
                type="button"
                onClick={() => handlePickMention(filePath)}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-mono text-zinc-200 hover:bg-zinc-800 transition truncate"
              >
                @{filePath}
              </button>
            ))}
          </div>
        )}

        {selectedPreviewElement && (
            <div className="mb-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-studio-accentSoft border border-studio-accent/40 text-xs text-indigo-200">
              <span>Selected: &lt;{selectedPreviewElement.tag}&gt; "{selectedPreviewElement.text || selectedPreviewElement.selectorPath}"</span>
              <button
                type="button"
                onClick={() => setSelectedPreviewElement(null)}
                className="text-violet-300 hover:text-white font-bold"
                aria-label="Clear selected element"
              >
                x
              </button>
            </div>
          )}
          {attachments.length > 0 && (
          <div className="flex items-center gap-1.5 mb-2 overflow-x-auto pb-1">
            {attachments.map((att, idx) => (
              <div key={idx} className="relative shrink-0">
                <img
                  src={att.dataUrl}
                  alt={att.name}
                  className="w-12 h-12 object-cover rounded-lg border border-white/[0.07]"
                />
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center text-zinc-200"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-studio-surface border border-studio-hairline focus-within:border-studio-accent/60 transition p-2.5">
          <textarea
            ref={textareaRef}
            rows={3}
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={t("promptPlaceholder")}
            className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 resize-none focus:outline-none"
          />

          <div className="flex items-center justify-between pt-2 mt-1 border-t border-studio-hairline gap-2">
            <div className="flex items-center gap-1">
              <div className="inline-flex rounded-lg bg-studio-bg border border-studio-hairline p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setAgentMode("build")}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition ${
                    agentMode === "build"
                      ? "bg-zinc-100 text-zinc-950 font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Hammer className="w-3 h-3" />
                  <span>{t("send")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAgentMode("plan")}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition ${
                    agentMode === "plan"
                      ? "bg-zinc-100 text-zinc-950 font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  <span>{t("planBtn")}</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attachImageFile(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach Image"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition"
              >
                <ImagePlus className="w-3.5 h-3.5" />
              </button>
            </div>

            {isGenerating ? (
              <button
                type="button"
                onClick={() => void window.zydive.cancelAgent()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-medium transition"
              >
                <Square className="w-3 h-3" />
                <span>{t("stop")}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSend()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs transition"
              >
                <Send className="w-3 h-3" />
                <span>{agentMode === "plan" ? t("planBtn") : t("send")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};