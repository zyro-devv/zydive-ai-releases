import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";

export function registerAgentIpc(): void {
  ipcMain.handle(IPC.agent.run, async (_e, _params: unknown): Promise<IpcResult<{ ok: boolean; content?: string; modelUsed?: string }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - composerAgent/router service wiring", "agent.run not yet wired");
  });

  ipcMain.handle(IPC.agent.cancel, async (): Promise<IpcResult<{ ok: boolean }>> => {
    const requestId = newRequestId();
    return errResult(requestId, "NOT_IMPLEMENTED", "Phase 2 Korak 2 - agent cancel wiring", "agent.cancel not yet wired");
  });
}