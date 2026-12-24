import { registerStudioIpc } from "./studioIpc";
import { registerLicenseIpc } from "./licenseIpc";
import { registerBridgeIpc } from "../bridge/bridgeIpc";
import { registerWorkspaceIpc } from "./workspaceIpc";
import { registerCheckpointsIpc } from "./checkpointsIpc";
import { registerAgentIpc } from "./agentIpc";
import { registerTerminalIpc } from "./terminalIpc";
import { registerClipboardIpc } from "./clipboardIpc";
import { registerUpdaterIpc } from "./updaterIpc";
import { registerMcpIpc } from "./mcpIpc";

export function registerAllIpc(): void {
  registerStudioIpc();
  registerLicenseIpc();
  registerBridgeIpc();
  registerWorkspaceIpc();
  registerCheckpointsIpc();
  registerAgentIpc();
  registerTerminalIpc();
  registerClipboardIpc();
  registerUpdaterIpc();
  registerMcpIpc();
}