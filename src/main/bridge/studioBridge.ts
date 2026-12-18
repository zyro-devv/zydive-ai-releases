import crypto from "crypto";
import http from "http";
import { BRIDGE_DEFAULTS, type BridgeError, type BridgeResponse } from "../../shared/bridgeProtocol";

export interface BridgeCommand { id: string; requestId: string; target: "roblox" | "unity" | "fivem" | "blender"; action: string; payload: Record<string, unknown>; createdAt: number; }
export interface BridgeResultItem { id: string; commandId?: string; requestId?: string; ok: boolean; message: string; receivedAt: number; }

class StudioBridgeService {
private server: http.Server | null = null;
private queue: BridgeCommand[] = [];
private results: BridgeResultItem[] = [];
private port: number = BRIDGE_DEFAULTS.port;
private running = false;
private sessionToken = crypto.randomBytes(24).toString("hex");
private sessionStartedAt = 0;
private heartbeatLastAt = 0;
private lastPollAt = 0;

public getBridgeSecret(): string { return this.sessionToken; }
public getSessionToken(): string { return this.sessionToken; }
public rotateBridgeSecret(): string { this.sessionToken = crypto.randomBytes(24).toString("hex"); return this.sessionToken; }
public isRunning(): boolean { return this.running; }
public isStudioConnected(maxAgeMs: number = BRIDGE_DEFAULTS.heartbeatStaleMs): boolean { return this.running && this.lastPollAt > 0 && Date.now() - this.lastPollAt <= maxAgeMs; }

public getStatus() {
return {
  running: this.running, connected: this.isStudioConnected(), port: this.port,
  queued: this.queue.length, resultsCount: this.results.length,
  secret: this.sessionToken, sessionToken: this.sessionToken,
  sessionTokenAgeMs: this.sessionStartedAt > 0 ? Date.now() - this.sessionStartedAt : 0,
  startedAt: this.sessionStartedAt,
};
}

public enqueue(target: BridgeCommand["target"], action: string, payload: Record<string, unknown> = {}): BridgeCommand {
const requestId = crypto.randomUUID();
const cmd: BridgeCommand = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, requestId, target, action: String(action || "").trim() || "noop", payload: payload && typeof payload === "object" ? payload : {}, createdAt: Date.now() };
if (this.queue.length >= BRIDGE_DEFAULTS.maxQueueLength) {
  const oldest = this.queue.shift();
  if (oldest) {
    const err: BridgeError = { layer: "bridge", requestId: oldest.requestId, rootCause: "queue_overflow", recovery: "Re-run 1-Click Studio Connect.", message: `Queue exceeded ${BRIDGE_DEFAULTS.maxQueueLength}; oldest command evicted.` };
    this.results.push({ id: `${Date.now()}-evict`, commandId: oldest.id, requestId: oldest.requestId, ok: false, message: JSON.stringify(err), receivedAt: Date.now() });
    if (this.results.length > BRIDGE_DEFAULTS.maxResults) this.results = this.results.slice(-BRIDGE_DEFAULTS.maxResults);
  }
}
this.queue.push(cmd);
return cmd;
}

public getResults(): BridgeResultItem[] { return [...this.results]; }
public clearResults(): void { this.results = []; }

private isAuthorized(req: http.IncomingMessage): boolean {
const h = String(req.headers["x-bridge-secret"] || "").trim();
if (!h || h.length !== this.sessionToken.length) return false;
try { return crypto.timingSafeEqual(Buffer.from(h, "utf8"), Buffer.from(this.sessionToken, "utf8")); } catch { return false; }
}

private sendJson(res: http.ServerResponse, status: number, body: unknown): void {
res.setHeader("Content-Type", "application/json; charset=utf-8"); res.writeHead(status); res.end(JSON.stringify(body));
}
private fail(res: http.ServerResponse, status: number, error: BridgeError): void {
const body: BridgeResponse = { requestId: error.requestId, ok: false, error }; this.sendJson(res, status, body);
}

public start(port: number = BRIDGE_DEFAULTS.port): Promise<{ ok: boolean; error?: BridgeError }> {
this.port = port;
if (this.running && this.server) return Promise.resolve({ ok: true });
return new Promise((resolve) => {
  try {
    const srv = http.createServer((req, res) => {
      const method = (req.method || "GET").toUpperCase();
      const url = req.url || "/";
      const requestId = String(req.headers["x-request-id"] || crypto.randomUUID());
      if (method === "GET" && url === "/health") { this.sendJson(res, 200, { ok: true, service: "zYDive Studio Bridge", port: this.port, connected: this.isStudioConnected(), queued: this.queue.length }); return; }
      if (!this.isAuthorized(req)) { this.fail(res, 401, { layer: "bridge", requestId, rootCause: "unauthorized", recovery: "Re-run 1-Click Studio Connect.", message: "Unauthorized bridge request" }); return; }
      if (method === "GET" && url === "/poll") { this.lastPollAt = Date.now(); this.sendJson(res, 200, { requestId, ok: true, data: { commands: this.queue.splice(0, 10) } }); return; }
      if (method === "POST" && url === "/heartbeat") { this.heartbeatLastAt = Date.now(); this.lastPollAt = this.heartbeatLastAt; this.sendJson(res, 200, { requestId, ok: true, data: { receivedAt: this.heartbeatLastAt, connected: this.isStudioConnected(), queued: this.queue.length } }); return; }
      if (method === "POST" && url === "/result") {
        this.lastPollAt = Date.now();
        let body = "";
        req.on("data", (c) => { body += c.toString("utf8"); if (body.length > BRIDGE_DEFAULTS.maxBodyBytes) req.destroy(); });
        req.on("end", () => {
          try {
            const parsed = JSON.parse(body || "{}") as { commandId?: string; requestId?: string; ok?: boolean; message?: string };
            const item: BridgeResultItem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, commandId: typeof parsed.commandId === "string" ? parsed.commandId : undefined, requestId: typeof parsed.requestId === "string" ? parsed.requestId : requestId, ok: Boolean(parsed.ok), message: typeof parsed.message === "string" ? parsed.message.slice(0, 500) : "Reported", receivedAt: Date.now() };
            this.results.push(item);
            if (this.results.length > BRIDGE_DEFAULTS.maxResults) this.results = this.results.slice(-BRIDGE_DEFAULTS.maxResults);
            this.sendJson(res, 200, { requestId: item.requestId || requestId, ok: true, data: { receivedAt: item.receivedAt } });
          } catch {
            this.fail(res, 400, { layer: "bridge", requestId, rootCause: "invalid_json", recovery: "Re-install plugin via 1-Click Studio Connect.", message: "Invalid JSON body" });
          }
        });
        return;
      }
      this.fail(res, 404, { layer: "bridge", requestId, rootCause: "not_found", recovery: "Allowed: /health, /poll, /heartbeat, /result.", message: "Not found" });
    });
    srv.on("error", (err) => { this.running = false; resolve({ ok: false, error: { layer: "bridge", requestId: crypto.randomUUID(), rootCause: "listen_failed", recovery: `Port ${this.port} unavailable.`, message: err.message } }); });
    srv.listen(this.port, BRIDGE_DEFAULTS.bindHost, () => { this.server = srv; this.running = true; this.sessionToken = crypto.randomBytes(24).toString("hex"); this.sessionStartedAt = Date.now(); resolve({ ok: true }); });
  } catch { this.running = false; resolve({ ok: false, error: { layer: "bridge", requestId: crypto.randomUUID(), rootCause: "server_create_failed", recovery: "Restart zYDive AI.", message: "Failed to create HTTP server" } }); }
});
}

public stop(): void {
if (this.server) { try { this.server.close(); } catch {} this.server = null; }
this.running = false; this.sessionStartedAt = 0; this.heartbeatLastAt = 0; this.lastPollAt = 0;
}
}
export const studioBridge = new StudioBridgeService();