import { spawn, ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { app } from "electron";
import type { BridgeError } from "../../shared/bridgeProtocol";
import { studioBridge, type BridgeResultItem } from "../bridge/studioBridge";

export interface McpServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
  enabled?: boolean;
}

export interface McpConfigFile {
  mcpServers: Record<string, McpServerConfig>;
}

export interface McpToolInfo {
  qualifiedName: string;
  serverName: string;
  toolName: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerStatus {
  name: string;
  command: string;
  connected: boolean;
  toolsCount: number;
  error?: string;
}

export interface StudioOneClickResult {
  ok: boolean;
  pluginPath: string;
  connected: boolean;
  port: number;
  message: string;
  error?: BridgeError;
}

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

const BUILTIN_STUDIO_TOOLS: McpToolInfo[] = [
  {
    qualifiedName: "mcp__roblox_studio__get_scene_tree",
    serverName: "roblox_studio",
    toolName: "get_scene_tree",
    description: "Returns a compact hierarchy of Roblox Studio workspace/service instances without heavy metadata.",
    inputSchema: {
      type: "object",
      properties: {
        rootPath: { type: "string", description: "Optional service or path, e.g. Workspace or ReplicatedStorage" },
        maxDepth: { type: "number", description: "Max tree depth (default 3)" },
      },
    },
  },
  {
    qualifiedName: "mcp__roblox_studio__read_script",
    serverName: "roblox_studio",
    toolName: "read_script",
    description: "Reads the Luau source code of a Script, LocalScript, or ModuleScript in Roblox Studio.",
    inputSchema: {
      type: "object",
      properties: {
        scriptPath: { type: "string", description: "Dot-separated path, e.g. ServerScriptService.MainServer" },
      },
      required: ["scriptPath"],
    },
  },
  {
    qualifiedName: "mcp__roblox_studio__create_or_update_script",
    serverName: "roblox_studio",
    toolName: "create_or_update_script",
    description: "Creates or updates a Script, LocalScript, or ModuleScript in Roblox Studio with complete Luau code.",
    inputSchema: {
      type: "object",
      properties: {
        parentPath: { type: "string", description: "Parent path, e.g. ServerScriptService" },
        name: { type: "string", description: "Script instance name" },
        scriptType: { type: "string", enum: ["Script", "LocalScript", "ModuleScript"] },
        source: { type: "string", description: "Complete Luau source code" },
      },
      required: ["parentPath", "name", "source"],
    },
  },
  {
    qualifiedName: "mcp__roblox_studio__insert_or_modify_instance",
    serverName: "roblox_studio",
    toolName: "insert_or_modify_instance",
    description: "Creates a new Roblox Instance or updates properties on an existing instance.",
    inputSchema: {
      type: "object",
      properties: {
        parentPath: { type: "string", description: "Parent path, e.g. Workspace" },
        className: { type: "string", description: "Roblox className, e.g. Part, Folder, RemoteEvent" },
        name: { type: "string", description: "Instance name" },
        properties: { type: "object", description: "Key-value properties to apply" },
      },
      required: ["parentPath", "name"],
    },
  },
  {
    qualifiedName: "mcp__roblox_studio__get_console_errors",
    serverName: "roblox_studio",
    toolName: "get_console_errors",
    description: "Returns recent Roblox Studio output/error logs captured by the bridge plugin.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Max error entries to return (default 20)" },
      },
    },
  },
];

function resolveBundledResource(...parts: string[]): string {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..", "..", "..");
  return path.join(base, "resources", ...parts);
}

function scultaBinaryPath(): string | null {
  const p = resolveBundledResource("mcp", "sculta.exe");
  return fs.existsSync(p) ? p : null;
}
class McpStdioConnection {
  public readonly name: string;
  public readonly config: McpServerConfig;
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buffer = "";
  private nextId = 1;
  private pending = new Map<number, PendingRpc>();
  public tools: McpToolInfo[] = [];
  public connected = false;
  public lastError?: string;

  constructor(name: string, config: McpServerConfig) {
    this.name = name;
    this.config = config;
  }

  public async connect(): Promise<void> {
    this.disconnect();
    this.lastError = undefined;
    const cmd = String(this.config.command || "").trim();
    if (!cmd) {
      this.lastError = "Missing command";
      return;
    }

    const args = Array.isArray(this.config.args) ? this.config.args.map(String) : [];
    const env = { ...process.env, ...(this.config.env || {}) };

    await new Promise<void>((resolve) => {
      try {
        const isWinCmd = process.platform === "win32" && !cmd.toLowerCase().endsWith(".exe");
        const child = isWinCmd
          // SECURITY(phase3-3b): cmd.exe /c interpolates cmd and args into a shell string.
        // This is a shell-injection surface if mcp.json is ever writable by an attacker.
        // Not refactored in Phase 3 (would break .cmd/.bat entries). Tracked for Phase 5.
        ? spawn("cmd.exe", ["/c", cmd, ...args], { env, stdio: "pipe" })
          : spawn(cmd, args, { env, stdio: "pipe" });

        this.proc = child;

        child.stdout.on("data", (chunk: Buffer) => {
          this.handleStdout(chunk.toString("utf8"));
        });

        child.stderr.on("data", (chunk: Buffer) => {
          const msg = chunk.toString("utf8").trim();
          if (msg && !this.connected) {
            this.lastError = msg.slice(0, 300);
          }
        });

        child.on("error", (err) => {
          this.connected = false;
          this.lastError = err.message;
          resolve();
        });

        child.on("exit", (code) => {
          this.connected = false;
          for (const [, p] of this.pending) {
            clearTimeout(p.timer);
            p.reject(new Error(`MCP server ${this.name} exited (${code})`));
          }
          this.pending.clear();
        });

        setTimeout(() => resolve(), 150);
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err);
        resolve();
      }
    });

    if (!this.proc || this.proc.killed) return;

    try {
      await this.request("initialize", {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "zYDive-AI", version: "1.0.0" },
      });
      this.notify("notifications/initialized", {});
      const listRes = (await this.request("tools/list", {})) as {
        tools?: Array<{ name?: string; description?: string; inputSchema?: Record<string, unknown> }>;
      };
      const rawTools = Array.isArray(listRes?.tools) ? listRes.tools : [];
      this.tools = rawTools
        .filter((t) => typeof t?.name === "string" && t.name.trim().length > 0)
        .map((t) => {
          const toolName = String(t.name).trim();
          const safeServer = this.name.replace(/[^a-zA-Z0-9_-]/g, "_");
          const safeTool = toolName.replace(/[^a-zA-Z0-9_-]/g, "_");
          return {
            qualifiedName: `mcp__${safeServer}__${safeTool}`,
            serverName: this.name,
            toolName,
            description: String(t.description || "").trim(),
            inputSchema: t.inputSchema,
          };
        });
      this.connected = true;
      this.lastError = undefined;
    } catch (err) {
      this.connected = false;
      this.lastError = err instanceof Error ? err.message : String(err);
    }
  }

  private handleStdout(chunk: string): void {
    this.buffer += chunk;
    let idx: number;
    while ((idx = this.buffer.indexOf("\n")) !== -1) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line) as {
          id?: number;
          result?: unknown;
          error?: { message?: string };
        };
        if (typeof msg.id === "number" && this.pending.has(msg.id)) {
          const entry = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          if (msg.error) {
            entry.reject(new Error(msg.error.message || "MCP RPC error"));
          } else {
            entry.resolve(msg.result);
          }
        }
      } catch {
        // Ignore non-JSON lines
      }
    }
  }

  private notify(method: string, params: Record<string, unknown>): void {
    if (!this.proc || this.proc.killed) return;
    const payload = JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n";
    this.proc.stdin.write(payload);
  }

  public request(method: string, params: Record<string, unknown>, timeoutMs = 15000, signal?: AbortSignal): Promise<unknown> {
    if (!this.proc || this.proc.killed) {
      return Promise.reject(new Error(`MCP server '${this.name}' is not running.`));
    }
    if (signal?.aborted) {
      return Promise.reject(new Error("MCP request aborted"));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer: NodeJS.Timeout | undefined;
      const onAbort = signal
        ? () => {
            if (settled) return;
            settled = true;
            this.pending.delete(id);
            if (timer) clearTimeout(timer);
            reject(new Error("MCP request aborted"));
          }
        : undefined;
      const cleanup = (): void => {
        if (signal && onAbort) {
          try { signal.removeEventListener("abort", onAbort); } catch {}
        }
      };
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.pending.delete(id);
        cleanup();
        reject(new Error(`MCP request '${method}' timed out on '${this.name}'.`));
      }, timeoutMs);
      if (signal && onAbort) {
        signal.addEventListener("abort", onAbort, { once: true });
      }
      this.pending.set(id, { resolve, reject, timer });
      const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";
      try {
        this.proc!.stdin.write(payload);
      } catch (err) {
        if (!settled) {
          settled = true;
          this.pending.delete(id);
          if (timer) clearTimeout(timer);
          cleanup();
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });
  }

  public disconnect(): void {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error("MCP disconnected"));
    }
    this.pending.clear();
    if (this.proc && !this.proc.killed) {
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
    }
    this.proc = null;
    this.connected = false;
    this.tools = [];
  }
}

function buildRobloxBridgePluginLua(port: number, secret: string): string {
  return `-- zYDive AI 1-Click Roblox Studio Bridge Plugin
local HttpService = game:GetService("HttpService")
local LogService = game:GetService("LogService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local BASE_URL = "http://127.0.0.1:" .. tostring(${port})
local BRIDGE_SECRET = "${secret}"
local POLL_INTERVAL = 2.0
local recentErrors = {}

LogService.MessageOut:Connect(function(message, messageType)
if messageType == Enum.MessageType.MessageError or messageType == Enum.MessageType.MessageWarning then
table.insert(recentErrors, {
type = tostring(messageType.Name),
message = string.sub(tostring(message), 1, 400),
ts = os.clock(),
})
if #recentErrors > 50 then
table.remove(recentErrors, 1)
end
end
end)

local function resolvePath(dotPath)
if not dotPath or dotPath == "" then
return game:GetService("Workspace")
end
local current = game
for part in string.gmatch(tostring(dotPath), "[^%.]+") do
if current == game then
local ok, svc = pcall(function() return game:GetService(part) end)
if ok and svc then
current = svc
else
current = current:FindFirstChild(part)
end
else
current = current and current:FindFirstChild(part)
end
if not current then
return nil
end
end
return current
end

local function buildCompactTree(inst, depth, maxDepth)
if not inst or depth > maxDepth then return nil end
local children = {}
if depth < maxDepth then
for _, child in ipairs(inst:GetChildren()) do
local node = buildCompactTree(child, depth + 1, maxDepth)
if node then
table.insert(children, node)
end
end
end
return {
name = inst.Name,
class = inst.ClassName,
children = #children > 0 and children or nil,
}
end

local function sendResult(commandId, ok, message)
pcall(function()
HttpService:RequestAsync({
Url = BASE_URL .. "/result",
Method = "POST",
Headers = {
["Content-Type"] = "application/json",
["X-Bridge-Secret"] = BRIDGE_SECRET,
},
Body = HttpService:JSONEncode({
commandId = commandId,
ok = ok,
message = tostring(message or ""),
}),
})
end)
end

local function executeCommand(cmd)
local action = tostring(cmd.action or "")
local payload = type(cmd.payload) == "table" and cmd.payload or {}

if action == "get_scene_tree" then
local root = resolvePath(payload.rootPath or "Workspace")
local maxDepth = math.clamp(tonumber(payload.maxDepth) or 3, 1, 6)
if not root then
return false, "Target root not found: " .. tostring(payload.rootPath)
end
return true, HttpService:JSONEncode(buildCompactTree(root, 0, maxDepth))
end

if action == "read_script" then
local inst = resolvePath(payload.scriptPath)
if not inst or not inst:IsA("LuaSourceContainer") then
return false, "Script not found: " .. tostring(payload.scriptPath)
end
return true, inst.Source
end

if action == "create_or_update_script" then
local parent = resolvePath(payload.parentPath or "ServerScriptService")
if not parent then
return false, "Parent not found: " .. tostring(payload.parentPath)
end
local name = tostring(payload.name or "zYDiveScript")
local sType = tostring(payload.scriptType or "Script")
local source = tostring(payload.source or "")
ChangeHistoryService:SetWaypoint("zYDive CreateOrUpdateScript")
local existing = parent:FindFirstChild(name)
if existing and existing:IsA("LuaSourceContainer") then
existing.Source = source
else
local cls = (sType == "LocalScript" or sType == "ModuleScript") and sType or "Script"
local created = Instance.new(cls)
created.Name = name
created.Source = source
created.Parent = parent
end
ChangeHistoryService:SetWaypoint("zYDive Done")
return true, "Saved " .. sType .. " '" .. name .. "' in " .. parent:GetFullName()
end

if action == "insert_or_modify_instance" then
local parent = resolvePath(payload.parentPath or "Workspace")
if not parent then
return false, "Parent not found: " .. tostring(payload.parentPath)
end
local name = tostring(payload.name or "zYDiveInstance")
local className = tostring(payload.className or "Folder")
ChangeHistoryService:SetWaypoint("zYDive InsertOrModifyInstance")
local target = parent:FindFirstChild(name)
if not target then
local okNew, created = pcall(function() return Instance.new(className) end)
if not okNew or not created then
return false, "Invalid ClassName: " .. className
end
created.Name = name
created.Parent = parent
target = created
end
if type(payload.properties) == "table" then
for prop, val in pairs(payload.properties) do
pcall(function() target[prop] = val end)
end
end
ChangeHistoryService:SetWaypoint("zYDive Done")
return true, "Updated " .. target.ClassName .. " '" .. target.Name .. "'"
end

if action == "get_console_errors" then
local limit = math.clamp(tonumber(payload.limit) or 20, 1, 50)
local out = {}
local startIdx = math.max(1, #recentErrors - limit + 1)
for i = startIdx, #recentErrors do
table.insert(out, recentErrors[i])
end
return true, HttpService:JSONEncode(out)
end

return false, "Unsupported bridge action: " .. action
end

task.spawn(function()
while true do
local okReq, resp = pcall(function()
return HttpService:RequestAsync({
Url = BASE_URL .. "/poll",
Method = "GET",
Headers = {
["X-Bridge-Secret"] = BRIDGE_SECRET,
},
})
end)
if okReq and resp and resp.Success and resp.Body then
local okDec, decoded = pcall(function()
return HttpService:JSONDecode(resp.Body)
end)
if okDec and type(decoded) == "table" and type(decoded.commands) == "table" then
for _, cmd in ipairs(decoded.commands) do
local okExec, msg = executeCommand(cmd)
sendResult(cmd.id, okExec, msg)
end
end
end
task.wait(POLL_INTERVAL)
end
end)
`;
}

class McpManagerService {
  private connections = new Map<string, McpStdioConnection>();

  public getConfigPath(): string {
    return path.join(app.getPath("userData"), "mcp.json");
  }

  public getRobloxPluginsDir(): string {
    const localAppData = process.env.LOCALAPPDATA || path.join(app.getPath("home"), "AppData", "Local");
    return path.join(localAppData, "Roblox", "Plugins");
  }

  public getRobloxPluginFilePath(): string {
    return path.join(this.getRobloxPluginsDir(), "zYDiveBridgePlugin.lua");
  }

  public async setupRobloxStudioOneClick(): Promise<StudioOneClickResult> {
    const status = studioBridge.getStatus();
    if (!status.running) {
      const started = await studioBridge.start(status.port || 48123);
      if (!started.ok && started.error) {
        return {
          ok: false,
          pluginPath: this.getRobloxPluginFilePath(),
          connected: false,
          port: status.port || 48123,
          message: "Bridge failed to start; plugin not written.",
          error: started.error,
        };
      }
    }
    const refreshed = studioBridge.getStatus();
    const pluginsDir = this.getRobloxPluginsDir();
    const pluginPath = this.getRobloxPluginFilePath();

    fs.mkdirSync(pluginsDir, { recursive: true });
    const luaSource = buildRobloxBridgePluginLua(refreshed.port, refreshed.secret);
    fs.writeFileSync(pluginPath, luaSource, "utf8");

    if (!refreshed.connected) {
      return {
        ok: false,
        pluginPath,
        connected: false,
        port: refreshed.port,
        message:
          "Plugin written, but Roblox Studio has not polled the bridge yet. Open or focus Roblox Studio, then verify getStatus().connected === true.",
        error: {
          layer: "mcp",
          requestId: crypto.randomUUID(),
          rootCause: "studio_not_connected",
          recovery:
            "Open Roblox Studio with a place loaded and wait up to 10 seconds for the plugin to poll 127.0.0.1:48123/poll. Re-run 1-Click Studio Connect if it still does not connect.",
          message: "Roblox Studio has not polled yet.",
        },
      };
    }

    return {
      ok: true,
      pluginPath,
      connected: refreshed.connected,
      port: refreshed.port,
      message: "Roblox Studio plugin installed and connected.",
    };
  }

  public ensureDefaultConfig(): McpConfigFile {
    const cfgPath = this.getConfigPath();
    if (!fs.existsSync(cfgPath)) {
      const initial: McpConfigFile = { mcpServers: {} };
      const sculta = scultaBinaryPath();
      if (sculta) {
        initial.mcpServers["sculta"] = {
          command: sculta,
          args: [],
          enabled: true,
        };
      }
      fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
      fs.writeFileSync(cfgPath, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }
    try {
      const raw = fs.readFileSync(cfgPath, "utf8");
      const parsed = JSON.parse(raw) as McpConfigFile;
      if (parsed && typeof parsed.mcpServers === "object" && parsed.mcpServers !== null) {
        return parsed;
      }
    } catch {
      // fall through
    }
    return { mcpServers: {} };
  }

  public readConfigRaw(): string {
    this.ensureDefaultConfig();
    return fs.readFileSync(this.getConfigPath(), "utf8");
  }

  public async saveConfigRaw(rawJson: string): Promise<{ ok: boolean; error?: string; statuses?: McpServerStatus[] }> {
    try {
      const parsed = JSON.parse(rawJson) as McpConfigFile;
      if (!parsed || typeof parsed !== "object" || typeof parsed.mcpServers !== "object" || !parsed.mcpServers) {
        return { ok: false, error: 'Config must contain a top-level "mcpServers" object.' };
      }
      const cfgPath = this.getConfigPath();
      fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
      fs.writeFileSync(cfgPath, JSON.stringify(parsed, null, 2), "utf8");
      await this.reloadAll();
      return { ok: true, statuses: this.getStatuses() };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Invalid JSON" };
    }
  }

  public async reloadAll(): Promise<McpServerStatus[]> {
    this.stopAll();
    const cfg = this.ensureDefaultConfig();
    const entries = Object.entries(cfg.mcpServers || {});
    for (const [name, serverCfg] of entries) {
      if (!serverCfg || serverCfg.enabled === false) continue;
      const conn = new McpStdioConnection(name, serverCfg);
      this.connections.set(name, conn);
      await conn.connect();
    }
    return this.getStatuses();
  }

  public getStatuses(): McpServerStatus[] {
    const out: McpServerStatus[] = [];
    for (const conn of this.connections.values()) {
      out.push({
        name: conn.name,
        command: conn.config.command,
        connected: conn.connected,
        toolsCount: conn.tools.length,
        error: conn.lastError,
      });
    }
    return out;
  }

  public getAllTools(): McpToolInfo[] {
    const list: McpToolInfo[] = [...BUILTIN_STUDIO_TOOLS];
    for (const conn of this.connections.values()) {
      if (conn.connected) {
        list.push(...conn.tools);
      }
    }
    return list;
  }

  private async waitForBridgeResult(commandId: string, timeoutMs = 6000): Promise<BridgeResultItem | null> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const found = studioBridge.getResults().find((r) => r.commandId === commandId);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 150));
    }
    return null;
  }

  public async callTool(qualifiedName: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
    const builtin = BUILTIN_STUDIO_TOOLS.find((t) => t.qualifiedName === qualifiedName);
    if (builtin) {
      if (!studioBridge.isRunning()) {
        await studioBridge.start(48123);
      }
      if (!studioBridge.isStudioConnected()) {
        return "Roblox Studio is not connected to local bridge (127.0.0.1:48123). Run 1-Click Studio Connect and keep Roblox Studio open.";
      }
      const cmd = studioBridge.enqueue("roblox", builtin.toolName, args || {});
      const result = await this.waitForBridgeResult(cmd.id, 6000);
      if (!result) {
        return `Timed out waiting for Roblox Studio response to ${builtin.toolName}.`;
      }
      return result.ok ? result.message : `Studio error: ${result.message}`;
    }

    const tool = this.getAllTools().find((t) => t.qualifiedName === qualifiedName);
    if (!tool) {
      return `Error: MCP tool '${qualifiedName}' is not available or its server is disconnected.`;
    }
    const conn = this.connections.get(tool.serverName);
    if (!conn || !conn.connected) {
      return `Error: MCP server '${tool.serverName}' is disconnected.`;
    }
    try {
      const res = (await conn.request("tools/call", {
        name: tool.toolName,
        arguments: args || {},
      }, 15000, signal)) as {
        content?: Array<{ type?: string; text?: string }>;
        isError?: boolean;
      };
      if (Array.isArray(res?.content)) {
        const text = res.content
          .map((c) => (typeof c.text === "string" ? c.text : JSON.stringify(c)))
          .join("\n");
        return res.isError ? `MCP Error: ${text}` : text || "OK";
      }
      return JSON.stringify(res ?? { ok: true });
    } catch (err) {
      return `Error calling MCP tool '${qualifiedName}': ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  public stopAll(): void {
    for (const conn of this.connections.values()) {
      conn.disconnect();
    }
    this.connections.clear();
  }
}

export const mcpManager = new McpManagerService();
