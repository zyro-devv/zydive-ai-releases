import { app, safeStorage } from "electron";
import * as fs from "fs";
import * as path from "path";
import { getMachineHwid } from "./hwid";

export const WORKER_BASE_URL = "https://zydive-proxy.zyroxcor.workers.dev";

const VERIFY_TIMEOUT_MS = 5000;
const HEALTH_TIMEOUT_MS = 5000;
const ORDER_TIMEOUT_MS = 10000;
const OFFLINE_GRACE_MS = 24 * 60 * 60 * 1000; // 24h

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface LicenseMeta {
  ok: boolean;
  code?: string;
  plan?: string;
  days_left?: string;
  usage_count?: number;
  daily_limit?: number;
  latest_version?: string;
  download_url?: string;
  error?: string;
}

export interface OrderPayload {
  name: string;
  contact: string;
  plan: string;
  method: string;
  lang: string;
}

function getEncryptedLicensePath(): string {
  return path.join(app.getPath("userData"), "zydive-license.bin");
}

export function saveEncryptedLicense(licenseKey: string, meta?: Record<string, unknown>): void {
  try {
    const file = getEncryptedLicensePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const payload = JSON.stringify({
      key: String(licenseKey || "").trim().toUpperCase(),
      hwid: getMachineHwid(),
      savedAt: Date.now(),
      meta: meta || {},
    });
    if (safeStorage.isEncryptionAvailable()) {
      const cipher = safeStorage.encryptString(payload);
      fs.writeFileSync(file, cipher);
    } else {
      fs.writeFileSync(file, Buffer.from(payload, "utf8").toString("base64"), "utf8");
    }
  } catch {
    // ignore storage errors
  }
}

export interface CachedLicense {
  key: string;
  hwid: string;
  savedAt: number;
  meta: Record<string, unknown>;
}

export function loadEncryptedLicense(): CachedLicense | null {
  try {
    const file = getEncryptedLicensePath();
    if (!fs.existsSync(file)) return null;
    let decoded = "";
    if (safeStorage.isEncryptionAvailable()) {
      const buf = fs.readFileSync(file);
      decoded = safeStorage.decryptString(buf);
    } else {
      const raw = fs.readFileSync(file, "utf8");
      decoded = Buffer.from(raw, "base64").toString("utf8");
    }
    const parsed = JSON.parse(decoded) as {
      key?: string;
      hwid?: string;
      savedAt?: number;
      meta?: Record<string, unknown>;
    };
    if (!parsed?.key) return null;
    return {
      key: parsed.key,
      hwid: parsed.hwid || "",
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
      meta: parsed.meta || {},
    };
  } catch {
    return null;
  }
}

/**
 * Offline grace: ako je keš validan (<24h) i HWID se poklapa,
 * vraća cached metu bez mrežnog poziva.
 */
export function tryOfflineGrace(): LicenseMeta | null {
  const cached = loadEncryptedLicense();
  if (!cached) return null;
  const currentHwid = getMachineHwid();
  if (cached.hwid && cached.hwid !== currentHwid) return null;
  const age = Date.now() - cached.savedAt;
  if (age < 0 || age > OFFLINE_GRACE_MS) return null;
  return {
    ok: true,
    plan: (cached.meta.plan as string) || "offline",
    days_left: (cached.meta.days_left as string) || "?",
    error: undefined,
  };
}

export function clearEncryptedLicense(): void {
  try {
    const file = getEncryptedLicensePath();
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  } catch {
    // ignore unlink errors
  }
}

export async function verifyLicenseKey(licenseKey: string): Promise<LicenseMeta & { hwid: string }> {
  const hwid = getMachineHwid();
  const cleanKey = String(licenseKey || "").trim().toUpperCase();

  if (!cleanKey) {
    return { ok: false, hwid, error: "Unesi licencni ključ." };
  }

  try {
    const resp = await fetchWithTimeout(
      `${WORKER_BASE_URL}/api/verify`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cleanKey}`,
          "X-HWID": hwid,
        },
        body: JSON.stringify({ key: cleanKey, hwid }),
      },
      VERIFY_TIMEOUT_MS
    );

    const data = (await resp.json().catch(() => ({}))) as LicenseMeta;
    if (!resp.ok || !data.ok) {
      const errCode = data.code || "";
      const isHwidMismatch = errCode === "HWID_MISMATCH" || (data.error || "").toLowerCase().includes("another pc") || (data.error || "").toLowerCase().includes("another device");
      return {
        ok: false,
        code: errCode || undefined,
        hwid,
        error: data.error || `Greška pri provjeri licence (${resp.status}).`,
        hwidMismatch: isHwidMismatch || undefined,
      } as LicenseMeta & { hwid: string; hwidMismatch?: boolean };
    }

    saveEncryptedLicense(cleanKey, {
      plan: data.plan,
      days_left: data.days_left,
    });

    return { ...data, ok: true, hwid };
  } catch (err) {
    // Mrežna greška / timeout → probaj offline grace sa kešom
    const cached = loadEncryptedLicense();
    if (cached && cached.key === cleanKey) {
      const grace = tryOfflineGrace();
      if (grace) {
        return { ...grace, hwid };
      }
    }
    const detail = err instanceof Error ? err.message : "Network error";
    return { ok: false, hwid, error: `Nema konekcije sa serverom (${detail}).` };
  }
}

export async function submitLicenseOrder(order: OrderPayload): Promise<{ ok: boolean; code?: string; error?: string }> {
  const hwid = getMachineHwid();
  try {
    const resp = await fetchWithTimeout(
      `${WORKER_BASE_URL}/api/order`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-HWID": hwid,
        },
        body: JSON.stringify(order),
      },
      ORDER_TIMEOUT_MS
    );

    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string; code?: string };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        code: data.code || undefined,
        error: data.error || `Slanje porudžbine nije uspjelo (HTTP ${resp.status}).`,
      };
    }
    return { ok: true };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Fetch failed";
    return { ok: false, error: `Greška u mreži prilikom slanja porudžbine (${detail}).` };
  }
}

export async function checkRemoteHealth(): Promise<{
  ok: boolean;
  latest_version?: string;
  download_url?: string;
}> {
  try {
    // Prvo probaj ultra-lagan /ping (brži, bez env čitanja); fallback na /health za stari deploy
    let resp = await fetchWithTimeout(
      `${WORKER_BASE_URL}/health`,
      { method: "GET" },
      HEALTH_TIMEOUT_MS
    );
    if (resp.status === 404) {
      resp = await fetchWithTimeout(
        `${WORKER_BASE_URL}/health`,
        { method: "GET" },
        HEALTH_TIMEOUT_MS
      );
    }
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      latest_version?: string;
      download_url?: string;
    };
    return {
      ok: Boolean(data?.ok),
      latest_version: data?.latest_version,
      download_url: data?.download_url,
    };
  } catch {
    return { ok: false };
  }
}
