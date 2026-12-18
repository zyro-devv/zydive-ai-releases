import type { LanguageProfile } from "./prompts";
import type { TaskRouteMode } from "./router";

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

const VISION_MODELS = ["google/gemini-2.5-flash", "openai/gpt-4o-mini"];
const TEXT_MODEL = "anthropic/claude-3.5-sonnet";

async function callVisionModel(apiKey: string, messages: ChatMessage[]) {
  let lastErr: unknown = null;
  for (const model of VISION_MODELS) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, messages }),
      });
      const data = (await res.json()) as any;
      if (res.ok && data?.choices?.length) return data;
      lastErr = new Error(data?.error?.message || `Vision API ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All vision models failed");
}

async function callTextModel(apiKey: string, messages: ChatMessage[]) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: TEXT_MODEL, messages }),
  });
  if (!res.ok) throw new Error(`Text API ${res.status}`);
  return res.json();
}

export async function runComposerAgent(params: {
  apiKey: string;
  messages: ChatMessage[];
  images?: AgentImageAttachment[];
  language?: LanguageProfile;
  route?: TaskRouteMode;
}): Promise<{ reply: string; changes: ParsedFileChange[] }> {
  const { apiKey, messages, images } = params;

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
  const data = hasImages
    ? await callVisionModel(apiKey, enriched)
    : await callTextModel(apiKey, enriched);

  const reply: string = data?.choices?.[0]?.message?.content ?? "";
  const changes: ParsedFileChange[] = [];
  return { reply, changes };
}
