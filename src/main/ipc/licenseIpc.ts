import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { verifyLicenseKey, submitLicenseOrder, checkRemoteHealth, type OrderPayload } from "../license/authService";

interface VerifyData {
  ok: boolean; hwid: string; plan?: string; days_left?: string;
  usage_count?: number; daily_limit?: number; latest_version?: string; download_url?: string; error?: string;
}
interface OrderData { ok: boolean; error?: string; }
interface HealthData { ok: boolean; latest_version?: string; download_url?: string; }

export function registerLicenseIpc(): void {
  ipcMain.handle(IPC.license.verify, async (_e, key: unknown): Promise<IpcResult<VerifyData>> => {
    const requestId = newRequestId();
    try {
      if (typeof key !== "string" || !key.trim()) {
        return errResult(requestId, "AUTH_INVALID", "Enter a license key.", "Empty license key", "auth");
      }
      const res = await verifyLicenseKey(key.trim().toUpperCase());
      if (!res.ok) {
        const msg = res.error || "License verification failed";
        const lower = msg.toLowerCase();
        let rootCause = "AUTH_INVALID";
        let recovery = "Verify the license key format and try again.";
        if (lower.includes("nema konekcije") || lower.includes("network") || lower.includes("timeout")) {
          rootCause = "OFFLINE"; recovery = "Check internet connection and retry.";
        } else if (lower.includes("429") || lower.includes("rate")) {
          rootCause = "RATE_LIMITED"; recovery = "Too many attempts. Wait 1 minute and retry.";
        } else if (lower.includes("50") || lower.includes("server")) {
          rootCause = "SERVER_5XX"; recovery = "License server error. Retry in a few minutes.";
        }
        return errResult(requestId, rootCause, recovery, msg, "auth");
      }
      return okResult(requestId, res as VerifyData);
    } catch (err) {
      return errResult(requestId, "IPC_ERROR", "Restart zYDive AI. If it persists, capture main-process stderr.", err instanceof Error ? err.message : String(err), "auth");
    }
  });

  ipcMain.handle(IPC.license.order, async (_e, payload: unknown): Promise<IpcResult<OrderData>> => {
    const requestId = newRequestId();
    try {
      if (!payload || typeof payload !== "object") {
        return errResult(requestId, "INVALID_PAYLOAD", "submitOrder expects { name, contact, plan, method, lang }.", "Invalid order payload", "auth");
      }
      const p = payload as Record<string, unknown>;
      for (const k of ["name", "contact", "plan", "method", "lang"]) {
        if (typeof p[k] !== "string" || !(p[k] as string).trim()) {
          return errResult(requestId, "INVALID_PAYLOAD", "Field '" + k + "' is required.", "Missing order field: " + k, "auth");
        }
      }
      const res = await submitLicenseOrder(payload as OrderPayload);
      if (!res.ok) {
        const msg = res.error || "Order failed";
        const lower = msg.toLowerCase();
        let rootCause = "SERVER_5XX";
        let recovery = "Retry order submission. If it persists, contact support.";
        if (lower.includes("mreži") || lower.includes("mrezi") || lower.includes("network") || lower.includes("fetch")) {
          rootCause = "OFFLINE"; recovery = "Check internet connection and retry.";
        }
        return errResult(requestId, rootCause, recovery, msg, "auth");
      }
      return okResult(requestId, res as OrderData);
    } catch (err) {
      return errResult(requestId, "IPC_ERROR", "Restart zYDive AI. If it persists, capture main-process stderr.", err instanceof Error ? err.message : String(err), "auth");
    }
  });

  ipcMain.handle(IPC.license.health, async (): Promise<IpcResult<HealthData>> => {
    const requestId = newRequestId();
    try {
      const res = await checkRemoteHealth();
      return okResult(requestId, res as HealthData);
    } catch (err) {
      return errResult(requestId, "HEALTH_CHECK_FAILED", "License server health check failed.", err instanceof Error ? err.message : String(err), "auth");
    }
  });
}