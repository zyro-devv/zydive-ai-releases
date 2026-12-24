import { ipcMain, BrowserWindow } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { runSilentUpdateCheck, installDownloadedUpdateAndQuit, type UpdateStatus } from "../updater";

export function registerUpdaterIpc(): void {
  ipcMain.handle(IPC.updater.check, async (): Promise<IpcResult<UpdateStatus>> => {
    const requestId = newRequestId();
    try {
      const win = BrowserWindow.getAllWindows()[0];
      const status = await runSilentUpdateCheck(win);
      return okResult(requestId, status);
    } catch (err) {
      return errResult(requestId, "UPDATE_CHECK_FAILED", "Check internet connection and retry. If offline, ignore this error.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.updater.install, async (): Promise<IpcResult<{ ok: boolean; error?: string }>> => {
    const requestId = newRequestId();
    try {
      const res = await installDownloadedUpdateAndQuit();
      if (!res.ok) {
        return errResult(requestId, "UPDATE_INSTALL_FAILED", res.error || "No update package ready.", res.error || "");
      }
      return okResult(requestId, res);
    } catch (err) {
      return errResult(requestId, "UPDATE_INSTALL_FAILED", "Failed to launch installer.", err instanceof Error ? err.message : String(err));
    }
  });
}