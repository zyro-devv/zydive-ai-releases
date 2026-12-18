import { ipcMain, BrowserWindow } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { runSilentUpdateCheck, type UpdateStatus } from "../updater";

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
}