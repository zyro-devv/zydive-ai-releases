/**
 * zYDive AI - IPC envelope contract.
 * Every IPC handler MUST return IpcResult<T>. Never throw across IPC.
 * Every IPC event MUST carry IpcEvent<T>.
 * BridgeError is reused from src/shared/bridgeProtocol.ts.
 */
import type { BridgeError } from "../bridgeProtocol";

export type IpcLayer = "main" | "ipc" | "preload" | "renderer" | "bridge" | "mcp" | "engine" | "auth" | "updater";

export type IpcResult<TData = unknown> =
  | { ok: true; requestId: string; data: TData }
  | { ok: false; requestId: string; error: BridgeError };

export interface IpcEvent<TPayload = unknown> {
  requestId: string;
  payload: TPayload;
  timestamp: number;
}

export type IpcHandler<TReq, TRes> = (req: TReq) => Promise<IpcResult<TRes>> | IpcResult<TRes>;

export function okResult<TData>(requestId: string, data: TData): IpcResult<TData> {
  return { ok: true, requestId, data };
}

export function errResult(
  requestId: string,
  rootCause: string,
  recovery: string,
  message: string,
  layer: IpcLayer = "ipc"
): IpcResult<never> {
  return { ok: false, requestId, error: { layer, requestId, rootCause, recovery, message } };
}

export function newRequestId(): string {
  const g = globalThis as unknown as { crypto?: { randomUUID?: () => string } };
  if (g.crypto && typeof g.crypto.randomUUID === "function") return g.crypto.randomUUID();
  return "req-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}