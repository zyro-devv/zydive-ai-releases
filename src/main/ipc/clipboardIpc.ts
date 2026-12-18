import { ipcMain, clipboard } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";

export function registerClipboardIpc(): void {
  ipcMain.handle(IPC.clipboard.read, async (): Promise<IpcResult<string>> => {
    const requestId = newRequestId();
    try {
      const text = clipboard.readText();
      return okResult(requestId, text);
    } catch (err) {
      return errResult(requestId, "CLIPBOARD_READ_FAILED", "Retry or check system clipboard permissions.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.clipboard.write, async (_e, text: unknown): Promise<IpcResult<boolean>> => {
    const requestId = newRequestId();
    try {
      if (typeof text !== "string") {
        return errResult(requestId, "INVALID_PAYLOAD", "clipboard.write expects a string.", "Invalid clipboard text");
      }
      clipboard.writeText(text);
      return okResult(requestId, true);
    } catch (err) {
      return errResult(requestId, "CLIPBOARD_WRITE_FAILED", "Retry or check system clipboard permissions.", err instanceof Error ? err.message : String(err));
    }
  });
}