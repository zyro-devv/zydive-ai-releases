import { registerStudioIpc } from "./studioIpc";
import { registerLicenseIpc } from "./licenseIpc";
import { registerBridgeIpc } from "../bridge/bridgeIpc";

export function registerAllIpc(): void {
  registerStudioIpc();
  registerLicenseIpc();
  registerBridgeIpc();
}