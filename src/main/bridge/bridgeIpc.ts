import { IPC } from "../../shared/contracts/ipcChannels";
import { ipcMain } from "electron";
import { studioBridge } from "./studioBridge";
import type { BridgeError, BridgeResponse } from "../../shared/bridgeProtocol";

function newRequestId(): string {
  const g = globalThis as unknown as { crypto?: { randomUUID?: () => string } };
  if (g.crypto && typeof g.crypto.randomUUID === "function") {
    return g.crypto.randomUUID();
  }
  return "req-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}

function ok<TData>(requestId: string, data: TData): BridgeResponse<TData> {
  return { requestId, ok: true, data };
}

function fail(requestId: string, rootCause: string, recovery: string, message: string): BridgeResponse<never> {
  const error: BridgeError = { layer: "bridge", requestId, rootCause, recovery, message };
  return { requestId, ok: false, error };
}

export function registerBridgeIpc(): void {
  ipcMain.handle(IPC.bridge.status, () => {
    const requestId = newRequestId();
    try {
      const st = studioBridge.getStatus();
      return ok(requestId, {
        running: st.running,
        connected: st.connected,
        port: st.port,
        queued: st.queued,
        resultsCount: st.resultsCount,
      });
    } catch (err) {
      return fail(
        requestId,
        "status_failed",
        "studioBridge.getStatus() threw. Restart zYDive AI; if it persists, capture main-process stderr.",
        err instanceof Error ? err.message : String(err)
      );
    }
  });

  ipcMain.handle(IPC.bridge.enqueue, (_e, params: { target?: "roblox" | "unity" | "fivem"; action: string; payload?: Record<string, unknown> }) => {
    const requestId = newRequestId();
    try {
      const target = (params && params.target) || "roblox";
      const action = String((params && params.action) || "").trim();
      if (!action) {
        return fail(requestId, "empty_action", "Provide a non-empty action string from the renderer.", "Missing action");
      }
      const payload = (params && params.payload && typeof params.payload === "object") ? params.payload : {};
      const cmd = studioBridge.enqueue(target, action, payload);
      return ok(requestId, { id: cmd.id, requestId: cmd.requestId, target: cmd.target, action: cmd.action, createdAt: cmd.createdAt });
    } catch (err) {
      return fail(
        requestId,
        "enqueue_failed",
        "studioBridge.enqueue() threw. Check that studioBridge.start() has been called.",
        err instanceof Error ? err.message : String(err)
      );
    }
  });

  ipcMain.handle(IPC.bridge.results, () => {
    const requestId = newRequestId();
    try {
      const results = studioBridge.getResults();
      return ok(requestId, { results });
    } catch (err) {
      return fail(
        requestId,
        "results_failed",
        "studioBridge.getResults() threw. Restart zYDive AI.",
        err instanceof Error ? err.message : String(err)
      );
    }
  });

  ipcMain.handle(IPC.bridge.clearResults, () => {
    const requestId = newRequestId();
    try {
      studioBridge.clearResults();
      return ok(requestId, { cleared: true });
    } catch (err) {
      return fail(
        requestId,
        "clear_results_failed",
        "studioBridge.clearResults() threw. Restart zYDive AI.",
        err instanceof Error ? err.message : String(err)
      );
    }
  });
}