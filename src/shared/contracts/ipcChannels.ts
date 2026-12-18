/**
 * zYDive AI - IPC channel contract.
 * SINGLE SOURCE OF TRUTH for all IPC channel names.
 * Imported by main (ipcMain.handle), preload (ipcRenderer.invoke/on), renderer (via window.zydive).
 *
 * Rules:
 *  - Never write a channel string literal outside this file.
 *  - invoke channels: ipcMain.handle + ipcRenderer.invoke.
 *  - event channels: webContents.send + ipcRenderer.on (Phase 1 has none).
 */
export const IPC = {
  studio: {
    getInit: "studio:get-init",
    saveStore: "studio:save-store",
    windowAction: "studio:window-action",
    openExternal: "studio:open-external",
    reportIssue: "studio:report-issue",
  },
  license: {
    verify: "license:verify",
    order: "license:order",
    health: "license:health",
  },
  bridge: {
    status: "bridge:status",
    enqueue: "bridge:enqueue",
    results: "bridge:results",
    clearResults: "bridge:clear-results",
  },
} as const;

export type IpcInvokeChannel =
  | typeof IPC.studio.getInit
  | typeof IPC.studio.saveStore
  | typeof IPC.studio.windowAction
  | typeof IPC.studio.openExternal
  | typeof IPC.studio.reportIssue
  | typeof IPC.license.verify
  | typeof IPC.license.order
  | typeof IPC.license.health
  | typeof IPC.bridge.status
  | typeof IPC.bridge.enqueue
  | typeof IPC.bridge.results
  | typeof IPC.bridge.clearResults;

export type IpcEventChannel = never;
export type IpcChannel = IpcInvokeChannel | IpcEventChannel;