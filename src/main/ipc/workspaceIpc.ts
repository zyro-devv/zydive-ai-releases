import { ipcMain, dialog, shell } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";

export function registerWorkspaceIpc(): void {
  ipcMain.handle(IPC.workspace.selectFolder, async (): Promise<IpcResult<{ folder: string; tree: unknown[]; checkpoints: unknown[] } | null>> => {
    const requestId = newRequestId();
    try {
      const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
      if (result.canceled || result.filePaths.length === 0) {
        return okResult(requestId, null);
      }
      return okResult(requestId, { folder: result.filePaths[0], tree: [], checkpoints: [] });
    } catch (err) {
      return errResult(requestId, "SELECT_FOLDER_FAILED", "Try again or check filesystem permissions.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.workspace.createFolder, async (_e, _projectName: unknown, _stack?: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - workspace service wiring", "createFolder not yet wired");
  });

  ipcMain.handle(IPC.workspace.openExplorer, async (_e, targetPath: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    try {
      if (typeof targetPath !== "string" || !targetPath) {
        return errResult(requestId, "INVALID_PAYLOAD", "openExplorer expects a valid path string.", "Missing targetPath");
      }
      await shell.openPath(targetPath);
      return okResult(requestId, { ok: true });
    } catch (err) {
      return errResult(requestId, "OPEN_EXPLORER_FAILED", "Check target path and permissions.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.workspace.exportZip, async (_e, _folder: unknown): Promise<IpcResult<{ ok: boolean; zipPath?: string }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - projectTools service wiring", "exportZip not yet wired");
  });

  ipcMain.handle(IPC.workspace.initRules, async (_e, _folder: unknown, _stack?: unknown): Promise<IpcResult<{ ok: boolean; rulesContent?: string }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - projectTools service wiring", "initRules not yet wired");
  });

  ipcMain.handle(IPC.workspace.scan, async (_e, _folder: unknown): Promise<IpcResult<unknown[]>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - fileSystem service wiring", "scan not yet wired");
  });

  ipcMain.handle(IPC.workspace.readFile, async (_e, _folder: unknown, _relPath: unknown): Promise<IpcResult<string>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - fileSystem service wiring", "readFile not yet wired");
  });

  ipcMain.handle(IPC.workspace.applyChanges, async (_e, _folder: unknown, _changes: unknown, _label?: unknown, _autoBackup?: unknown): Promise<IpcResult<{ tree: unknown[]; checkpoints: unknown[] }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - workspace/checkpoints service wiring", "applyChanges not yet wired");
  });

  ipcMain.handle(IPC.workspace.deleteFile, async (_e, _folder: unknown, _relPath: unknown): Promise<IpcResult<{ tree: unknown[]; checkpoints: unknown[] }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - fileSystem service wiring", "deleteFile not yet wired");
  });
}