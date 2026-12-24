import type { LanguageProfile } from "./prompts";
import { selectModelForRoute, type TaskRouteMode } from "./router";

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
  apiKey: string;
  messages: ChatMessage[];
  images?: AgentImageAttachment[];
  language?: LanguageProfile;
  route?: TaskRouteMode;
  onStep?: (step: string) => void;
  onChunk?: (chunk: string) => void;
  signal?: AbortSignal;
}

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const VISION_MODELS = ["google/gemini-2.5-flash", "openai/gpt-4o-mini"];

async function callVisionModel(apiKey: string, messages: ChatMessage[], signal?: AbortSignal) {
  let lastErr: unknown = null;
  for (const model of VISION_MODELS) {
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://zydive.ai",
          "X-Title": "zYDive AI",
        },
        body: JSON.stringify({ model, messages }),
        signal,
      });
      const data = (await res.json()) as any;
      if (res.ok && data?.choices?.length) return data;
      lastErr = new Error(data?.error?.message || "Vision API " + res.status);
    } catch (err) {
      if (signal?.aborted) throw new Error("Request aborted");
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All vision models failed");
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
  apiKey: string,
  messages: ChatMessage[],
  model: string,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://zydive.ai",
      "X-Title": "zYDive AI",
    },
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });

  if (!res.ok) {
    let errMsg = "OpenRouter API " + res.status;
    try {
      const txt = await res.text();
      if (txt) errMsg += ": " + txt.slice(0, 200);
    } catch {}
    throw new Error(errMsg);
  }

  if (res.body) {
    return parseSSEStream(res.body as ReadableStream<Uint8Array>, onChunk, signal);
  }

  // Non-streaming fallback
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data?.choices?.[0]?.message?.content ?? "";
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
  const { apiKey, messages, images, route, onStep, onChunk, signal } = params;

  const emitStep = (s: string): void => { try { onStep?.(s); } catch {} };
  const emitChunk = (c: string): void => { try { onChunk?.(c); } catch {} };

  emitStep("Preparing request...");

  if (!apiKey || !apiKey.trim()) {
    emitStep("Error: Missing API key");
    throw new Error("Missing OpenRouter API key");
  }

  const enriched: ChatMessage[] = [...messages];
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
  const model = selectModelForRoute(routeMode);

  try {
    let reply: string;
    if (hasImages) {
      emitStep("Routing to vision model (image attached)...");
      const data = await callVisionModel(apiKey, enriched, signal);
      reply = data?.choices?.[0]?.message?.content ?? "";
      emitStep("Streaming response...");
      if (reply) emitChunk(reply);
      emitStep("Response complete.");
    } else {
      emitStep("Routing to " + model + " (mode: " + routeMode + ")...");
      emitStep("Streaming response...");
      reply = await callTextModelStream(apiKey, enriched, model, emitChunk, signal);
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