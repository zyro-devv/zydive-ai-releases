/**
 * zYDive AI — Cloudflare Worker
 * License verification, order submission, and OpenRouter proxy.
 */

const VISION_MODELS = [
  "google/gemini-2.5-flash",
  "openai/gpt-4o-mini",
];
const TEXT_MODEL = "anthropic/claude-3.5-sonnet";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

async function callVision(env, messages) {
  let lastErr = null;
  for (const model of VISION_MODELS) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, messages }),
      });
      const data = await res.json();
      if (res.ok && data?.choices?.length) {
        return { ...data, _model: model };
      }
      lastErr = data?.error?.message || `HTTP ${res.status}`;
    } catch (err) {
      lastErr = err?.message || String(err);
    }
  }
  return { error: { message: lastErr || "All vision models failed" } };
}

async function callText(env, messages) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: TEXT_MODEL, messages }),
  });
  const data = await res.json();
  if (!res.ok) return { error: { message: data?.error?.message || `HTTP ${res.status}` } };
  return data;
}

function hasImageContent(messages) {
  for (const m of messages) {
    if (!Array.isArray(m?.content)) continue;
    for (const p of m.content) {
      if (p?.type === "image_url") return true;
    }
  }
  return false;
}

async function handleChat(request, env) {
  const body = await request.json();
  const messages = body?.messages || [];
  const hasImages = hasImageContent(messages);
  const data = hasImages ? await callVision(env, messages) : await callText(env, messages);
  if (data?.error) return json({ ok: false, error: data.error.message }, 502);
  return json({ ok: true, data });
}

async function handleVerify(request, env) {
  const body = await request.json();
  const key = String(body?.key || "").trim().toUpperCase();
  const hwid = String(body?.hwid || "").trim();
  if (!key) return json({ ok: false, error: "Missing license key" }, 400);
  if (!hwid) return json({ ok: false, error: "Missing HWID" }, 400);

  const row = await env.DB.prepare(
    "SELECT * FROM licenses WHERE key = ?"
  ).bind(key).first();

  if (!row) return json({ ok: false, error: "Invalid license key" }, 401);
  if (row.hwid && row.hwid !== hwid) return json({ ok: false, error: "License already bound to another device" }, 403);
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return json({ ok: false, error: "License expired" }, 403);
  }

  if (!row.hwid) {
    await env.DB.prepare("UPDATE licenses SET hwid = ? WHERE key = ?").bind(hwid, key).run();
  }

  return json({
    ok: true,
    plan: row.plan,
    expiresAt: row.expires_at,
    dailyLimit: row.plan === "Basic 30 Days" ? 100 : 250,
  });
}

async function handleOrder(request, env) {
  const body = await request.json();
  const { name, contact, plan, method, lang } = body || {};
  if (!name || !contact || !plan || !method) {
    return json({ ok: false, error: "Missing required fields" }, 400);
  }
  await env.DB.prepare(
    "INSERT INTO orders (name, contact, plan, method, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(name, contact, plan, method, lang || "English", new Date().toISOString()).run();
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/chat" && request.method === "POST") {
        return await handleChat(request, env);
      }
      if (url.pathname === "/api/verify" && request.method === "POST") {
        return await handleVerify(request, env);
      }
      if (url.pathname === "/api/order" && request.method === "POST") {
        return await handleOrder(request, env);
      }
      if (url.pathname === "/" || url.pathname === "/health") {
        return json({ ok: true, service: "zydive-ai-worker" });
      }
      return json({ ok: false, error: "Not found" }, 404);
    } catch (err) {
      return json({ ok: false, error: err?.message || "Internal error" }, 500);
    }
  },
};
