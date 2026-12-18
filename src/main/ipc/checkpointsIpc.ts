import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { listCheckpoints, restoreCheckpoint, type CheckpointMeta } from "../workspace/checkpoints";
import { scanDirectoryTree, type FileNode } from "../workspace/fileSystem";

export function registerCheckpointsIpc(): void {
  ipcMain.handle(IPC.checkpoints.list, async (_e, folder: unknown): Promise<IpcResult<CheckpointMeta[]>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || !folder) {
        return errResult(requestId, "INVALID_PAYLOAD", "checkpoints.list expects a folder path.", "Missing folder path");
      }
      const list = listCheckpoints(folder);
      return okResult(requestId, list);
    } catch (err) {
      return errResult(requestId, "CHECKPOINTS_LIST_FAILED", "Check that the workspace folder is readable.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.checkpoints.restore, async (_e, folder: unknown, checkpointId: unknown): Promise<IpcResult<{ ok: boolean; tree: FileNode[]; checkpoints: CheckpointMeta[] }>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || typeof checkpointId !== "string") {
        return errResult(requestId, "INVALID_PAYLOAD", "checkpoints.restore expects (folder, checkpointId) string arguments.", "Invalid checkpoints.restore arguments");
      }
      const restored = restoreCheckpoint(folder, checkpointId);
      if (!restored) {
        return errResult(requestId, "CHECKPOINT_NOT_FOUND", "Check that the checkpoint ID exists. Refresh the checkpoint list and try again.", "Checkpoint not found: " + checkpointId);
      }
      const tree = scanDirectoryTree(folder);
      const checkpoints = listCheckpoints(folder);
      return okResult(requestId, { ok: true, tree, checkpoints });
    } catch (err) {
      return errResult(requestId, "CHECKPOINTS_RESTORE_FAILED", "Check that the workspace folder is writable and the snapshot is readable.", err instanceof Error ? err.message : String(err));
    }
  });
}