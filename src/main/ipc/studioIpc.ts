import { app, BrowserWindow, ipcMain, shell } from "electron";
import fs from "fs";
import path from "path";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { getMachineHwid } from "../license/hwid";

const URL_RE = /^https?:\/\//i;
interface GetInitData { hwid: string; version: string; store: Record<string, unknown>; isDev: boolean; }
interface SaveStoreData { saved: boolean; keys: string[]; }
interface WindowActionData { action: string; ok: boolean; }
interface OpenExternalData { url: string; }
interface ReportIssueData { queued: boolean; }

function getStorePath(): string { return path.join(app.getPath("userData"), "zydive-store.json"); }
function readStoreFile(): Record<string, unknown> {
  try {
    const p = getStorePath();
    if (!fs.existsSync(p)) return {};
    const parsed = JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    return {};
  } catch { return {}; }
}
function writeStoreFile(patch: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...readStoreFile(), ...patch };
  const p = getStorePath();
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(merged, null, 2), "utf8");
  return merged;
}

export function registerStudioIpc(): void {
  ipcMain.handle(IPC.studio.getInit, (): IpcResult<GetInitData> => {
    const requestId = newRequestId();
    try { return okResult(requestId, { hwid: getMachineHwid(), version: app.getVersion(), store: readStoreFile(), isDev: !app.isPackaged }); }
    catch (err) { return errResult(requestId, "GET_INIT_FAILED", "Restart zYDive AI.", err instanceof Error ? err.message : String(err)); }
  });

  ipcMain.handle(IPC.studio.saveStore, (_e, patch: unknown): IpcResult<SaveStoreData> => {
    const requestId = newRequestId();
    try {
      if (!patch || typeof patch !== "object" || Array.isArray(patch)) return errResult(requestId, "INVALID_PAYLOAD", "saveStore expects a plain object patch.", "Invalid store patch");
      const merged = writeStoreFile(patch as Record<string, unknown>);
      return okResult(requestId, { saved: true, keys: Object.keys(merged) });
    } catch (err) { return errResult(requestId, "SAVE_STORE_FAILED", "Check disk permissions.", err instanceof Error ? err.message : String(err)); }
  });

  ipcMain.handle(IPC.studio.windowAction, (_e, action: unknown): IpcResult<WindowActionData> => {
    const requestId = newRequestId();
    try {
      if (typeof action !== "string") return errResult(requestId, "INVALID_PAYLOAD", "windowAction expects a string.", "Invalid window action");
      const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      if (!win) return errResult(requestId, "NO_WINDOW", "No BrowserWindow is open.", "No focused window");
      if (action === "min") { win.minimize(); return okResult(requestId, { action, ok: true }); }
      if (action === "max") { if (win.isMaximized()) win.unmaximize(); else win.maximize(); return okResult(requestId, { action, ok: true }); }
      if (action === "close") { win.close(); return okResult(requestId, { action, ok: true }); }
      return errResult(requestId, "INVALID_ACTION", "Allowed: min | max | close.", "Unknown action: " + action);
    } catch (err) { return errResult(requestId, "WINDOW_ACTION_FAILED", "Restart zYDive AI.", err instanceof Error ? err.message : String(err)); }
  });

  ipcMain.handle(IPC.studio.openExternal, async (_e, url: unknown): Promise<IpcResult<OpenExternalData>> => {
    const requestId = newRequestId();
    try {
      if (typeof url !== "string" || !URL_RE.test(url)) return errResult(requestId, "INVALID_URL", "Only http(s) URLs are allowed.", "Invalid or non-http(s) URL");
      await shell.openExternal(url);
      return okResult(requestId, { url });
    } catch (err) { return errResult(requestId, "OPEN_EXTERNAL_FAILED", "Check the system default browser.", err instanceof Error ? err.message : String(err)); }
  });

  ipcMain.handle(IPC.studio.reportIssue, async (_e, _payload: unknown): Promise<IpcResult<ReportIssueData>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Issue reporting endpoint will be wired in Phase 2.", "Report Issue is not yet implemented in this build.");
  });
}