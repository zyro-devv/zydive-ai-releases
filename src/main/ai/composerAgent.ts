import type { LanguageProfile } from "./prompts";
import type { TaskRouteMode } from "./router";
import { SKILLS_CATALOG } from "../../shared/catalog/skillsCatalog";
import { getMachineHwid } from "../license/hwid";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  >;
}

export interface AgentImageAttachment {
  name: string;
  dataUrl: string;
}

export interface ParsedFileChange {
  path: string;
  content: string;
  action: "create" | "update" | "delete";
}

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface RunComposerAgentParams {
  licenseKey: string;
  messages: ChatMessage[];
  images?: AgentImageAttachment[];
  language?: LanguageProfile;
  route?: TaskRouteMode;
  skillId?: string;
  onStep?: (step: string) => void;
  onChunk?: (chunk: string) => void;
  signal?: AbortSignal;
}

const WORKER_CHAT_URL = "https://zydive-proxy.zyroxcor.workers.dev/api/chat";

async function callVisionModel(licenseKey: string, hwid: string, messages: ChatMessage[], signal?: AbortSignal) {
  let lastErr: unknown = null;
  try {
    const res = await fetch(WORKER_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + licenseKey,
        "X-HWID": hwid,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages, stream: false }),
      signal,
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (res.ok && data?.ok && data?.data?.choices?.length) return data.data;
    const errMsg = data?.error?.message || data?.error || ("Vision API " + res.status);
    lastErr = new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
  } catch (err) {
    if (signal?.aborted) throw new Error("Request aborted");
    lastErr = err;
  }
  throw lastErr instanceof Error ? lastErr : new Error("Vision request failed");
}

async function parseSSEStream(
  body: ReadableStream<Uint8Array>,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullText = "";

  try {
    while (true) {
      if (signal?.aborted) {
        try { await reader.cancel(); } catch {}
        throw new Error("Request aborted");
      }
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return fullText;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            fullText += delta;
            onChunk(delta);
          }
        } catch {
          // Malformed SSE line - skip
        }
      }
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return fullText;
}

async function callTextModelStream(
  licenseKey: string,
  hwid: string,
  messages: ChatMessage[],
  routeMode: TaskRouteMode,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch(WORKER_CHAT_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + licenseKey,
      "X-HWID": hwid,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages, stream: true, task_mode: routeMode }),
    signal,
  });

  const contentType = (res.headers.get("content-type") || "").toLowerCase();

  if (!res.ok) {
    let errMsg = "Worker API " + res.status;
    let errCode = "";
    try {
      const errData = (await res.json().catch(() => ({}))) as any;
      errCode = String(errData?.code || "");
      const m = errData?.error?.message || errData?.error;
      if (typeof m === "string" && m) errMsg = errCode ? (errCode + ": " + m) : m;
      else if (errCode) errMsg = errCode + " (HTTP " + res.status + ")";
    } catch {}
    throw new Error(errMsg);
  }

  // Worker returns text/event-stream for streaming, application/json for errors or non-streaming
  if (contentType.includes("text/event-stream") && res.body) {
    return parseSSEStream(res.body as ReadableStream<Uint8Array>, onChunk, signal);
  }

  // Non-streaming JSON response (error fallback or non-stream)
  const data = (await res.json().catch(() => ({}))) as any;
  if (data?.ok === false) {
    const errMsg = data?.error?.message || data?.error || "Worker API error";
    throw new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
  }
  const text = data?.content || data?.choices?.[0]?.message?.content || "";
  if (text) onChunk(text);
  return text;
}

// === ParsedFileChange[] parser ===
// Reads LLM output and extracts <<<FILE: ...>>> and <<<PATCH: ...>>> blocks.
// Matches the marker format documented in src/main/ai/prompts.ts.
export function parseFileChangesFromReply(reply: string): ParsedFileChange[] {
  const changes: ParsedFileChange[] = [];
  if (!reply || typeof reply !== "string") return changes;

  // FILE blocks: <<<FILE: path>>> ... <<<END_FILE>>>
  const fileRe = /<<<FILE:\s*([^\n>]+?)\s*>>>([\s\S]*?)<<<END_FILE>>>/g;
  let m: RegExpExecArray | null;
  while ((m = fileRe.exec(reply)) !== null) {
    const path = m[1].trim().replace(/^["']|["']$/g, "");
    const content = m[2].replace(/^\r?\n/, "").replace(/\r?\n$/, "");
    if (path) {
      changes.push({ path, content, action: "create" });
    }
  }

  // PATCH blocks: <<<PATCH: path>>> ... <<<END_PATCH>>>
  const patchRe = /<<<PATCH:\s*([^\n>]+?)\s*>>>([\s\S]*?)<<<END_PATCH>>>/g;
  while ((m = patchRe.exec(reply)) !== null) {
    const path = m[1].trim().replace(/^["']|["']$/g, "");
    const content = m[2].replace(/^\r?\n/, "").replace(/\r?\n$/, "");
    if (path) {
      changes.push({ path, content, action: "update" });
    }
  }

  // DELETE blocks: <<<DELETE: path>>> or <<<DELETE_FILE: path>>>
  const delRe = /<<<(?:DELETE|DELETE_FILE):\s*([^\n>]+?)\s*>>>/g;
  while ((m = delRe.exec(reply)) !== null) {
    const path = m[1].trim().replace(/^["']|["']$/g, "");
    if (path) {
      changes.push({ path, content: "", action: "delete" });
    }
  }

  return changes;
}

export async function runComposerAgent(params: RunComposerAgentParams): Promise<{ reply: string; changes: ParsedFileChange[] }> {
  const { licenseKey, messages, images, route, skillId, onStep, onChunk, signal } = params;

  const emitStep = (s: string): void => { try { onStep?.(s); } catch {} };
  const emitChunk = (c: string): void => { try { onChunk?.(c); } catch {} };

  emitStep("Preparing request...");

  if (!licenseKey || !licenseKey.trim()) {
    emitStep("Error: Missing license key");
    throw new Error("Missing license key");
  }

  const hwid = getMachineHwid();

  const selectedSkill = skillId ? SKILLS_CATALOG.find((s) => s.id === skillId) : undefined;
  const enriched: ChatMessage[] = selectedSkill
    ? [{ role: "system", content: selectedSkill.systemAppend }, ...messages]
    : [...messages];
  if (images && images.length > 0) {
    const last = enriched[enriched.length - 1];
    const parts: ContentPart[] = [];
    if (typeof last?.content === "string") {
      parts.push({ type: "text", text: last.content });
    } else if (Array.isArray(last?.content)) {
      parts.push(...last.content);
    }
    for (const img of images) {
      parts.push({ type: "image_url", image_url: { url: img.dataUrl } });
    }
    enriched[enriched.length - 1] = { role: "user", content: parts };
  }

  const hasImages = images && images.length > 0;
  const routeMode: TaskRouteMode = route || "code";

  try {
    let reply: string;
    if (hasImages) {
      emitStep("Routing to vision model (image attached)...");
      const data = await callVisionModel(licenseKey, hwid, enriched, signal);
      reply = data?.choices?.[0]?.message?.content ?? "";
      emitStep("Streaming response...");
      if (reply) emitChunk(reply);
      emitStep("Response complete.");
    } else {
      emitStep("Routing to " + routeMode + " model...");
      emitStep("Streaming response...");
      reply = await callTextModelStream(licenseKey, hwid, enriched, routeMode, emitChunk, signal);
      emitStep("Response complete.");
    }

    const changes = parseFileChangesFromReply(reply);
    if (changes.length > 0) {
      emitStep("Parsed " + changes.length + " file change(s) from reply.");
    }
    return { reply, changes };
  } catch (err) {
    if (signal?.aborted) {
      emitStep("Request cancelled.");
      return { reply: "", changes: [] };
    }
    const msg = err instanceof Error ? err.message : String(err);
    emitStep("Error: " + msg);
    throw err;
  }
}