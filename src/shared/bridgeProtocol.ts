export type BridgeTarget = "roblox" | "unity" | "fivem" | "blender";
export type BridgeLayer = "main" | "preload" | "renderer" | "mcp" | "bridge" | "engine" | "auth" | "updater" | "ipc";
export interface BridgeError { layer: BridgeLayer; requestId: string; rootCause: string; recovery: string; message?: string; }
export type BridgeResponse<TData = unknown> = { requestId: string; ok: true; data: TData } | { requestId: string; ok: false; error: BridgeError };
export const BRIDGE_DEFAULTS = { port: 48123, bindHost: "127.0.0.1", requestTimeoutMs: 8000, heartbeatIntervalMs: 5000, heartbeatStaleMs: 6500, maxQueueLength: 100, maxResults: 100, maxBodyBytes: 256 * 1024 } as const;