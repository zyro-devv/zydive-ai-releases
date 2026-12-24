import { ipcMain, dialog, shell } from "electron";
import fs from "fs";
import path from "path";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { scanDirectoryTree, readWorkspaceFile, writeWorkspaceFile, deleteWorkspaceFile, resolveSafePath, FileNode } from "../workspace/fileSystem";
import { createCheckpoint, listCheckpoints, type CheckpointMeta } from "../workspace/checkpoints";
import { runWorkspaceAutoVerify, type AutoVerifyResult } from "../workspace/autoVerify";
import { createStarterProjectFolder, createProjectZipArchive, ensureProjectRulesFile } from "../workspace/projectTools";

export function registerWorkspaceIpc(): void {
  ipcMain.handle(IPC.workspace.selectFolder, async (): Promise<IpcResult<{ folder: string; tree: FileNode[]; checkpoints: CheckpointMeta[] } | null>> => {
    const requestId = newRequestId();
    try {
      const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
      if (result.canceled || result.filePaths.length === 0) {
        return okResult(requestId, null);
      }
      const folder = result.filePaths[0];
      const tree = scanDirectoryTree(folder);
      const checkpoints = listCheckpoints(folder);
      return okResult(requestId, { folder, tree, checkpoints });
    } catch (err) {
      return errResult(requestId, "SELECT_FOLDER_FAILED", "Try again or check filesystem permissions.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.workspace.createFolder, async (_e, projectName: unknown, stack?: unknown, parentDir?: unknown): Promise<IpcResult<{ ok: boolean; folder?: string; tree?: FileNode[]; checkpoints?: CheckpointMeta[] }>> => {
    const requestId = newRequestId();
    try {
      const name = typeof projectName === "string" ? projectName.trim() : "";
      if (!name) {
        return errResult(requestId, "INVALID_PAYLOAD", "createFolder expects a non-empty project name.", "Missing project name");
      }
      const stackStr = typeof stack === "string" ? stack : "auto";
      let baseFolder: string;
      if (typeof parentDir === "string" && parentDir.trim()) {
        baseFolder = parentDir;
      } else {
        const result = await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
        if (result.canceled || result.filePaths.length === 0) {
          return errResult(requestId, "USER_CANCELLED", "Folder selection was cancelled. Try again with a valid directory.", "No parent folder selected");
        }
        baseFolder = result.filePaths[0];
      }
      const fullPath = createStarterProjectFolder(baseFolder, name, stackStr);
      const tree = scanDirectoryTree(fullPath);
      const checkpoints = listCheckpoints(fullPath);
      return okResult(requestId, { ok: true, folder: fullPath, tree, checkpoints });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.startsWith("UNSAFE_PATH:")) {
        return errResult(requestId, "UNSAFE_PATH", "The selected folder is not allowed (system directory or invalid path). Choose a folder inside your workspace.", errMsg);
      }
      return errResult(requestId, "CREATE_FOLDER_FAILED", "Check that the parent directory is writable and try again.", errMsg);
    }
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

  ipcMain.handle(IPC.workspace.exportZip, async (_e, folder: unknown): Promise<IpcResult<{ ok: boolean; zipPath?: string }>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || !folder) {
        return errResult(requestId, "INVALID_PAYLOAD", "exportZip expects a folder path.", "Missing folder path");
      }
      const zipOutPath = path.join(folder, "zydive-export.zip");
      createProjectZipArchive(folder, zipOutPath);
      return okResult(requestId, { ok: true, zipPath: zipOutPath });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.startsWith("UNSAFE_PATH:")) {
        return errResult(requestId, "UNSAFE_PATH", "The folder or zip output path is not allowed (system directory or invalid path). Choose a path inside your workspace.", errMsg);
      }
      return errResult(requestId, "EXPORT_ZIP_FAILED", "Check that the workspace folder is readable and the output path is writable.", errMsg);
    }
  });

  ipcMain.handle(IPC.workspace.initRules, async (_e, folder: unknown, stack?: unknown): Promise<IpcResult<{ ok: boolean; rulesContent?: string; tree?: FileNode[]; checkpoints?: CheckpointMeta[] }>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || !folder) {
        return errResult(requestId, "INVALID_PAYLOAD", "initRules expects a folder path.", "Missing folder path");
      }
      const stackStr = typeof stack === "string" ? stack : "auto";
      const rulesContent = ensureProjectRulesFile(folder, stackStr);
      const tree = scanDirectoryTree(folder);
      const checkpoints = listCheckpoints(folder);
      return okResult(requestId, { ok: true, rulesContent, tree, checkpoints });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.startsWith("UNSAFE_PATH:")) {
        return errResult(requestId, "UNSAFE_PATH", "The folder is not allowed (system directory or invalid path). Choose a folder inside your workspace.", errMsg);
      }
      return errResult(requestId, "INIT_RULES_FAILED", "Check that the workspace folder is writable.", errMsg);
    }
  });

  ipcMain.handle(IPC.workspace.scan, async (_e, folder: unknown): Promise<IpcResult<FileNode[]>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || !folder) {
        return errResult(requestId, "INVALID_PAYLOAD", "scan expects a folder path.", "Missing folder path");
      }
      const tree = scanDirectoryTree(folder);
      return okResult(requestId, tree);
    } catch (err) {
      return errResult(requestId, "SCAN_FAILED", "Check that the folder exists and is readable.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.workspace.readFile, async (_e, folder: unknown, relPath: unknown): Promise<IpcResult<string>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || typeof relPath !== "string") {
        return errResult(requestId, "INVALID_PAYLOAD", "readFile expects (folder, relPath) string arguments.", "Invalid readFile arguments");
      }
      const content = readWorkspaceFile(folder, relPath);
      return okResult(requestId, content);
    } catch (err) {
      return errResult(requestId, "READ_FILE_FAILED", "Check that the file exists and is readable.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.workspace.applyChanges, async (_e, folder: unknown, changes: unknown, label?: unknown, autoBackup?: unknown): Promise<IpcResult<{ tree: FileNode[]; checkpoints: CheckpointMeta[]; verify?: AutoVerifyResult }>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || !folder) {
        return errResult(requestId, "INVALID_PAYLOAD", "applyChanges expects a folder path.", "Missing folder path");
      }
      if (!Array.isArray(changes)) {
        return errResult(requestId, "INVALID_PAYLOAD", "applyChanges expects an array of file changes.", "Invalid changes payload");
      }
      const shouldBackup = autoBackup !== false;
      if (shouldBackup) {
        const cpLabel = typeof label === "string" && label.trim() ? label.trim() : "Auto-backup before applyChanges";
        createCheckpoint(folder, cpLabel);
      }
      for (const ch of changes) {
        if (!ch || typeof ch !== "object") continue;
        const c = ch as { relativePath?: string; content?: string; action?: string };
        if (typeof c.relativePath !== "string" || typeof c.content !== "string") continue;
        writeWorkspaceFile(folder, c.relativePath, c.content);
      }
      const tree = scanDirectoryTree(folder);
      const checkpoints = listCheckpoints(folder);
      const verify = await runWorkspaceAutoVerify(folder);
      return okResult(requestId, { tree, checkpoints, verify });
    } catch (err) {
      return errResult(requestId, "APPLY_CHANGES_FAILED", "Check disk permissions and workspace path. Reload the workspace and try again.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.workspace.deleteFile, async (_e, folder: unknown, relPath: unknown): Promise<IpcResult<{ tree: FileNode[]; checkpoints: CheckpointMeta[] }>> => {
    const requestId = newRequestId();
    try {
      if (typeof folder !== "string" || typeof relPath !== "string") {
        return errResult(requestId, "INVALID_PAYLOAD", "deleteFile expects (folder, relPath) string arguments.", "Invalid deleteFile arguments");
      }
      deleteWorkspaceFile(folder, relPath);
      const tree = scanDirectoryTree(folder);
      const checkpoints = listCheckpoints(folder);
      return okResult(requestId, { tree, checkpoints });
    } catch (err) {
      return errResult(requestId, "DELETE_FILE_FAILED", "Check that the file exists and is writable.", err instanceof Error ? err.message : String(err));
    }
  });
}