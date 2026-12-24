export const IPC = {
  studio: {
    getInit: "studio:get-init",
    saveStore: "studio:save-store",
    windowAction: "studio:window-action",
    openExternal: "studio:open-external",
    reportIssue: "studio:report-issue",
    setTaskbarState: "studio:set-taskbar-state",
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
  workspace: {
    selectFolder: "workspace:select-folder",
    createFolder: "workspace:create-folder",
    openExplorer: "workspace:open-explorer",
    exportZip: "workspace:export-zip",
    initRules: "workspace:init-rules",
    scan: "workspace:scan",
    readFile: "workspace:read-file",
    applyChanges: "workspace:apply-changes",
    deleteFile: "workspace:delete-file",
  },
  checkpoints: {
    list: "checkpoints:list",
    restore: "checkpoints:restore",
  },
  agent: {
    run: "agent:run",
    cancel: "agent:cancel",
    step: "agent:step",
    chunk: "agent:chunk",
  },
  terminal: {
    start: "terminal:start",
    write: "terminal:write",
    run: "terminal:run",
    getOutput: "terminal:get-output",
    data: "terminal:data",
  },
  clipboard: {
    read: "clipboard:read",
    write: "clipboard:write",
  },
  updater: {
    check: "updater:check",
    install: "updater:install",
    available: "update:available",
  },
  mcp: {
    getStatuses: "mcp:get-statuses",
    getAllTools: "mcp:get-all-tools",
    callTool: "mcp:call-tool",
    reloadAll: "mcp:reload-all",
    setupRobloxStudio: "mcp:setup-roblox-studio",
  },
} as const;

export type IpcInvokeChannel =
  | typeof IPC.studio.getInit
  | typeof IPC.studio.saveStore
  | typeof IPC.studio.windowAction
  | typeof IPC.studio.openExternal
  | typeof IPC.studio.reportIssue
  | typeof IPC.studio.setTaskbarState
  | typeof IPC.license.verify
  | typeof IPC.license.order
  | typeof IPC.license.health
  | typeof IPC.bridge.status
  | typeof IPC.bridge.enqueue
  | typeof IPC.bridge.results
  | typeof IPC.bridge.clearResults
  | typeof IPC.workspace.selectFolder
  | typeof IPC.workspace.createFolder
  | typeof IPC.workspace.openExplorer
  | typeof IPC.workspace.exportZip
  | typeof IPC.workspace.initRules
  | typeof IPC.workspace.scan
  | typeof IPC.workspace.readFile
  | typeof IPC.workspace.applyChanges
  | typeof IPC.workspace.deleteFile
  | typeof IPC.checkpoints.list
  | typeof IPC.checkpoints.restore
  | typeof IPC.agent.run
  | typeof IPC.agent.cancel
  | typeof IPC.terminal.start
  | typeof IPC.terminal.write
  | typeof IPC.terminal.run
  | typeof IPC.terminal.getOutput
  | typeof IPC.clipboard.read
  | typeof IPC.clipboard.write
  | typeof IPC.updater.check
  | typeof IPC.mcp.getStatuses
  | typeof IPC.mcp.getAllTools
  | typeof IPC.mcp.callTool
  | typeof IPC.mcp.reloadAll
  | typeof IPC.mcp.setupRobloxStudio;

export type IpcEventChannel =
  | typeof IPC.agent.step
  | typeof IPC.agent.chunk
  | typeof IPC.terminal.data
  | typeof IPC.updater.available;

export type IpcChannel = IpcInvokeChannel | IpcEventChannel;
