import { ipcMain } from "electron";
import { IPC } from "../../shared/contracts/ipcChannels";
import { okResult, errResult, newRequestId, type IpcResult } from "../../shared/contracts/ipcEnvelopes";
import { mcpManager } from "../mcp/mcpManager";

export function registerMcpIpc(): void {
  ipcMain.handle(IPC.mcp.getStatuses, async (): Promise<IpcResult<{ statuses: unknown[] }>> => {
    const requestId = newRequestId();
    try {
      const statuses = mcpManager.getStatuses();
      return okResult(requestId, { statuses });
    } catch (err) {
      return errResult(requestId, "MCP_STATUSES_FAILED", "Restart zYDive AI or reload MCP servers in Settings.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.mcp.getAllTools, async (): Promise<IpcResult<{ tools: unknown[] }>> => {
    const requestId = newRequestId();
    try {
      const tools = mcpManager.getAllTools();
      return okResult(requestId, { tools });
    } catch (err) {
      return errResult(requestId, "MCP_TOOLS_FAILED", "Restart zYDive AI or reload MCP servers in Settings.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.mcp.callTool, async (_e, params: unknown): Promise<IpcResult<{ result: string }>> => {
    const requestId = newRequestId();
    try {
      if (!params || typeof params !== "object") {
        return errResult(requestId, "INVALID_PAYLOAD", "mcp.callTool expects { qualifiedName, args }.", "Invalid callTool payload");
      }
      const p = params as { qualifiedName?: unknown; args?: unknown };
      const qualifiedName = typeof p.qualifiedName === "string" ? p.qualifiedName.trim() : "";
      if (!qualifiedName) {
        return errResult(requestId, "INVALID_PAYLOAD", "mcp.callTool requires a qualifiedName string.", "Missing qualifiedName");
      }
      const args = p.args && typeof p.args === "object" && !Array.isArray(p.args) ? (p.args as Record<string, unknown>) : {};
      const result = await mcpManager.callTool(qualifiedName, args);
      return okResult(requestId, { result });
    } catch (err) {
      return errResult(requestId, "MCP_CALL_TOOL_FAILED", "Check that the MCP server is connected and retry.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.mcp.reloadAll, async (): Promise<IpcResult<{ statuses: unknown[] }>> => {
    const requestId = newRequestId();
    try {
      const statuses = await mcpManager.reloadAll();
      return okResult(requestId, { statuses });
    } catch (err) {
      return errResult(requestId, "MCP_RELOAD_FAILED", "Check mcp.json configuration in Settings and retry.", err instanceof Error ? err.message : String(err));
    }
  });

  ipcMain.handle(IPC.mcp.setupRobloxStudio, async (): Promise<IpcResult<{ ok: boolean; pluginPath: string; connected: boolean; port: number; message: string; error?: unknown }>> => {
    const requestId = newRequestId();
    try {
      const res = await mcpManager.setupRobloxStudioOneClick();
      return okResult(requestId, res);
    } catch (err) {
      return errResult(requestId, "MCP_SETUP_STUDIO_FAILED", "Check that Roblox Studio is installed and try again.", err instanceof Error ? err.message : String(err));
    }
  });
}