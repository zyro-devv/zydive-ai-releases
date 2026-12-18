import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";

export function registerTerminalIpc(): void {
  ipcMain.handle(IPC.terminal.start, async (_e, _cwd: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - ptyManager service wiring", "terminal.start not yet wired");
  });

  ipcMain.handle(IPC.terminal.write, async (_e, _input: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - ptyManager service wiring", "terminal.write not yet wired");
  });

  ipcMain.handle(IPC.terminal.run, async (_e, _cmd: unknown): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - ptyManager service wiring", "terminal.run not yet wired");
  });

  ipcMain.handle(IPC.terminal.getOutput, async (): Promise<IpcResult<string>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - ptyManager service wiring", "terminal.getOutput not yet wired");
  });
}