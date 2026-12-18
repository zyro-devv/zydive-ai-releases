import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";

export function registerUpdaterIpc(): void {
  ipcMain.handle(IPC.updater.check, async (): Promise<IpcResult<{ available: boolean; latestVersion?: string; downloadUrl?: string }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - updater service wiring", "updater.check not yet wired");
  });
}