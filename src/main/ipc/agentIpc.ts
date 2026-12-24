import { app, BrowserWindow, ipcMain } from "electron";
import fs from "fs";
import path from "path";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { runComposerAgent, type ChatMessage, type AgentImageAttachment, type ParsedFileChange as MainParsedFileChange } from "../ai/composerAgent";
import { selectTaskRoute, selectModelForRoute, type TaskRouteMode } from "../ai/router";
import { buildSystemPrompt, HARDENED_GAMEDEV_RULES, type LanguageProfile } from "../ai/prompts";
import { buildProjectContext } from "../workspace/indexer";

// === Renderer ParsedFileChange shape (matches src/renderer/types/window.ts) ===
interface RendererParsedFileChange {
  relativePath: string;
  content: string;
  action: "create" | "modify" | "delete";
}

interface AgentRunParams {
  licenseKey: string;
  prompt: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  workspaceRoot?: string;
  stack?: string;
  explicitMode?: "auto" | "code" | "reason" | "fast";
  agentMode?: "build" | "plan";
  attachments?: Array<{ name: string; mimeType: string; dataUrl: string }>;
  temperature?: number;
  autoContinue?: boolean;
  isAutoHeal?: boolean;
}

interface AgentRunData {
  ok: boolean;
  content?: string;
  modelUsed?: string;
  changes?: RendererParsedFileChange[];
  cancelled?: boolean;
}

// === API key resolution ===
// Order: (1) process.env.OPENROUTER_API_KEY, (2) userData/zydive-api-key.txt
function resolveApiKey(): { key?: string; source?: string; error?: string } {
  const envKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (envKey) return { key: envKey, source: "env" };

  try {
    const filePath = path.join(app.getPath("userData"), "zydive-api-key.txt");
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf8").trim();
      if (content) return { key: content, source: "userData/zydive-api-key.txt" };
    }
  } catch {
    // Fall through to error
  }

  return {
    error: "No OpenRouter API key found. Set process.env.OPENROUTER_API_KEY or place your key at " + path.join(app.getPath("userData"), "zydive-api-key.txt"),
  };
}

// === Active run tracking ===
let activeRun: { controller: AbortController; runId: string } | null = null;

// === Event sending helpers ===
function sendAgentStep(step: string, runId: string): void {
  try {
    const win = BrowserWindow.getAllWindows()[0];
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.agent.step, { step, runId });
    }
  } catch {
    // Window may have closed mid-stream
  }
}

function sendAgentChunk(chunk: string, runId: string): void {
  try {
    const win = BrowserWindow.getAllWindows()[0];
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.agent.chunk, { chunk, runId });
    }
  } catch {
    // Window may have closed mid-stream
  }
}

// === ParsedFileChange conversion (main -> renderer shape) ===
function convertChanges(changes: MainParsedFileChange[]): RendererParsedFileChange[] {
  return changes.map((c) => ({
    relativePath: c.path,
    content: c.content,
    action: c.action === "update" ? "modify" : c.action,
  }));
}

// === Build messages for LLM ===
function buildMessages(params: AgentRunParams): ChatMessage[] {
  const language: LanguageProfile = (params.stack as LanguageProfile) || "auto";
  const projectContext = params.workspaceRoot
    ? buildProjectContext(params.workspaceRoot, [], params.prompt)
    : "";
  const systemPrompt = buildSystemPrompt(language, projectContext, false) + "\n\n" + HARDENED_GAMEDEV_RULES;

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
  ];

  const history = Array.isArray(params.history) ? params.history : [];
  for (const h of history) {
    if (h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string") {
      messages.push({ role: h.role, content: h.content });
    }
  }

  let userPrompt = String(params.prompt || "").trim();
  if (params.agentMode === "plan") {
    userPrompt = "[PLAN MODE] " + userPrompt;
  }
  messages.push({ role: "user", content: userPrompt });
  return messages;
}

// === Convert attachments ===
function convertAttachments(attachments?: AgentRunParams["attachments"]): AgentImageAttachment[] | undefined {
  if (!Array.isArray(attachments) || attachments.length === 0) return undefined;
  return attachments
    .filter((a) => a && typeof a.dataUrl === "string" && a.dataUrl.length > 0)
    .map((a) => ({ name: String(a.name || "image"), dataUrl: a.dataUrl }));
}

export function registerAgentIpc(): void {
  ipcMain.handle(IPC.agent.run, async (_e, params: unknown): Promise<IpcResult<AgentRunData>> => {
    const requestId = newRequestId();

    if (!params || typeof params !== "object") {
      return errResult(requestId, "INVALID_PAYLOAD", "agent:run expects a params object.", "Invalid agent:run payload");
    }

    const p = params as AgentRunParams;

    // API key resolution
    const apiKeyResult = resolveApiKey();
    if (!apiKeyResult.key) {
      return errResult(
        requestId,
        "NO_API_KEY",
        "Set OPENROUTER_API_KEY env var, or place your key at %APPDATA%/zydive-ai/zydive-api-key.txt",
        apiKeyResult.error || "Missing OpenRouter API key",
        "engine"
      );
    }

    // Abort any previous active run
    if (activeRun) {
      try { activeRun.controller.abort(); } catch {}
      activeRun = null;
    }

    const controller = new AbortController();
    const runId = requestId;
    activeRun = { controller, runId };

    try {
      const messages = buildMessages(p);
      const attachments = convertAttachments(p.attachments);

      const route: TaskRouteMode = (p.explicitMode && p.explicitMode !== "auto"
        ? (p.explicitMode as TaskRouteMode)
        : selectTaskRoute(String(p.prompt || ""), undefined));
      const model = selectModelForRoute(route);

      const result = await runComposerAgent({
        apiKey: apiKeyResult.key,
        messages,
        images: attachments,
        language: (p.stack as LanguageProfile) || "auto",
        route,
        onStep: (step: string) => sendAgentStep(step, runId),
        onChunk: (chunk: string) => sendAgentChunk(chunk, runId),
        signal: controller.signal,
      });

      const convertedChanges = convertChanges(result.changes || []);

      return okResult(requestId, {
        ok: true,
        content: result.reply || "",
        modelUsed: model,
        changes: convertedChanges,
        cancelled: controller.signal.aborted,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        return okResult(requestId, {
          ok: true,
          content: "",
          modelUsed: undefined,
          changes: [],
          cancelled: true,
        });
      }
      const msg = err instanceof Error ? err.message : String(err);
      let rootCause = "AGENT_RUN_FAILED";
      let recovery = "Check internet connection, OpenRouter API key, and retry.";
      const lower = msg.toLowerCase();
      if (lower.includes("401") || lower.includes("unauthorized")) {
        rootCause = "AUTH_INVALID";
        recovery = "OpenRouter API key is invalid. Check OPENROUTER_API_KEY or zydive-api-key.txt.";
      } else if (lower.includes("429") || lower.includes("rate")) {
        rootCause = "RATE_LIMITED";
        recovery = "Too many requests. Wait 1 minute and retry.";
      } else if (lower.includes("fetch") || lower.includes("network") || lower.includes("enotfound")) {
        rootCause = "OFFLINE";
        recovery = "Check internet connection and retry.";
      } else if (lower.includes("missing openrouter api key")) {
        rootCause = "NO_API_KEY";
        recovery = "Set OPENROUTER_API_KEY env var, or place your key at %APPDATA%/zydive-ai/zydive-api-key.txt";
      }
      return errResult(requestId, rootCause, recovery, msg, "engine");
    } finally {
      if (activeRun && activeRun.runId === runId) {
        activeRun = null;
      }
    }
  });

  ipcMain.handle(IPC.agent.cancel, async (): Promise<IpcResult<{ ok: boolean; cancelled: boolean }>> => {
    const requestId = newRequestId();
    if (!activeRun) {
      return okResult(requestId, { ok: true, cancelled: false });
    }
    try {
      activeRun.controller.abort();
      activeRun = null;
      return okResult(requestId, { ok: true, cancelled: true });
    } catch (err) {
      return errResult(
        requestId,
        "CANCEL_FAILED",
        "Restart zYDive AI if cancellation keeps failing.",
        err instanceof Error ? err.message : String(err),
        "engine"
      );
    }
  });
}