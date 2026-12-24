import { ipcMain, BrowserWindow } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import path from "path";
import { terminalManager } from "../terminal/ptyManager";
import { evaluateTerminalPermission } from "../workspace/permissionGates";

export function registerTerminalIpc(): void {
  ipcMain.handle(IPC.terminal.start, async (_e, cwd: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    try {
      if (typeof cwd !== "string" || !cwd) {
        return errResult(requestId, "INVALID_PAYLOAD", "terminal.start expects a cwd path string.", "Missing cwd");
      }
      if (!path.isAbsolute(cwd)) {
        return errResult(requestId, "INVALID_PAYLOAD", "terminal.start requires an absolute cwd path (e.g. C:\\Users\\... or /home/...).", "cwd must be absolute: " + cwd);
      }
      const sendChunk = (chunk: string): void => {
        try {
          const win = BrowserWindow.getAllWindows()[0];
          if (win && !win.isDestroyed()) {
            win.webContents.send(IPC.terminal.data, chunk);
          }
        } catch {
          // Window may have closed mid-stream
        }
      };
      try {
        terminalManager.start(
          cwd,
          sendChunk,
          (_code: number | null) => {
            // Exit callback — terminal ended
          }
        );
      } catch (spawnErr) {
        return errResult(
          requestId,
          "TERMINAL_SPAWN_FAILED",
          "Check that the shell executable exists and cwd is a valid directory.",
          spawnErr instanceof Error ? spawnErr.message : String(spawnErr)
        );
      }
      return okResult(requestId, { ok: true });
    } catch (err) {
      return errResult(requestId, "TERMINAL_START_FAILED", "Check that the cwd path exists and the shell is available.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.terminal.write, async (_e, input: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    try {
      if (typeof input !== "string") {
        return errResult(requestId, "INVALID_PAYLOAD", "terminal.write expects a string input.", "Invalid terminal input");
      }
      terminalManager.write(input);
      return okResult(requestId, { ok: true });
    } catch (err) {
      return errResult(requestId, "TERMINAL_WRITE_FAILED", "Restart the terminal session and try again.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.terminal.run, async (_e, cmd: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    try {
      if (typeof cmd !== "string") {
        return errResult(requestId, "INVALID_PAYLOAD", "terminal.run expects a command string.", "Invalid terminal command");
      }
      const gate = evaluateTerminalPermission(cmd);
    if (gate.level === "blocked") {
      return errResult(requestId, "COMMAND_BLOCKED", gate.reason, gate.reason);
    }
    terminalManager.runCommand(cmd);
      return okResult(requestId, { ok: true });
    } catch (err) {
      return errResult(requestId, "TERMINAL_RUN_FAILED", "Restart the terminal session and try again.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.terminal.getOutput, async (): Promise<IpcResult<string>> => {
    const requestId = newRequestId();
    try {
      const out = terminalManager.getRecentOutput();
      return okResult(requestId, out);
    } catch (err) {
      return errResult(requestId, "TERMINAL_GET_OUTPUT_FAILED", "Restart the terminal session.", err instanceof Error ? err.message : String(err));
    }
  });
}