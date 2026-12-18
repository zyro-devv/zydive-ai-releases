import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";

export function registerCheckpointsIpc(): void {
  ipcMain.handle(IPC.checkpoints.list, async (_e, _folder: unknown): Promise<IpcResult<unknown[]>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - checkpoints service wiring", "checkpoints.list not yet wired");
  });

  ipcMain.handle(IPC.checkpoints.restore, async (_e, _folder: unknown, _checkpointId: unknown): Promise<IpcResult<{ ok: boolean; tree: unknown[]; checkpoints: unknown[] }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - checkpoints service wiring", "checkpoints.restore not yet wired");
  });
}