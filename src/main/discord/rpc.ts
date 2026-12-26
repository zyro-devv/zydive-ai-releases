import net from "net";
import crypto from "crypto";

export const DISCORD_INVITE_URL = "https://discord.gg/EDw29bfazJ";
export const ZYDIVE_DISCORD_APP_ID = "1578789997547356180";

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;

function encodePacket(opcode: number, payload: unknown): Buffer {
  const data = Buffer.from(JSON.stringify(payload), "utf8");
  const header = Buffer.alloc(8);
  header.writeInt32LE(opcode, 0);
  header.writeInt32LE(data.length, 4);
  return Buffer.concat([header, data]);
}

export class DiscordPresenceManager {
  private socket: net.Socket | null = null;
  private startTimestamp: number = Math.floor(Date.now() / 1000);
  private enabled = true;
  private connected = false;
  private connecting = false;
  private lastDetails = "Coding in zYDive AI";
  private lastState = "Autonomous AI & Game Scripting";

  public async init(enabled = true): Promise<void> {
    this.enabled = enabled;
    if (!this.enabled) {
      this.destroy();
      return;
    }
    if (this.connected && this.socket) {
      await this.updateActivity(this.lastDetails, this.lastState);
      return;
    }
    if (this.connecting) return;

    this.connecting = true;
    for (let i = 0; i < 10; i++) {
      const ok = await this.tryConnectPipe(i);
      if (ok) {
        this.connecting = false;
        return;
      }
    }
    this.connecting = false;
        console.warn("[Discord RPC] No IPC pipe (discord-ipc-0..9) responded. Ensure Discord Desktop is open.");
  }

  private tryConnectPipe(index: number): Promise<boolean> {
    return new Promise((resolve) => {
      const pipePath = `\\\\?\\pipe\\discord-ipc-${index}`;
      const sock = net.createConnection(pipePath);
      let settled = false;

      const finish = (result: boolean) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      const timeout = setTimeout(() => {
        sock.destroy();
        finish(false);
      }, 800);

      sock.once("connect", () => {
        sock.write(
          encodePacket(OP_HANDSHAKE, {
            v: 1,
            client_id: ZYDIVE_DISCORD_APP_ID,
          })
        );
      });

      sock.on("data", (buf) => {
        if (buf.length < 8) return;
        const op = buf.readInt32LE(0);
        if (op === OP_FRAME && !this.connected) {
          clearTimeout(timeout);
          this.socket = sock;
          this.connected = true;
          console.log(`[DiscordRPC] Connected via discord-ipc-${index}`);
          void this.updateActivity(this.lastDetails, this.lastState);
          finish(true);
        } else if (op === OP_CLOSE) {
          this.connected = false;
          sock.destroy();
        }
      });

      sock.on("error", () => {
        clearTimeout(timeout);
        sock.destroy();
        finish(false);
      });

      sock.on("close", () => {
        if (this.socket === sock) {
          this.socket = null;
          this.connected = false;
        }
        clearTimeout(timeout);
        finish(false);
      });
    });
  }

  public async updateActivity(detailsText = "Coding in zYDive AI", stateText?: string): Promise<void> {
    this.lastDetails = detailsText;
    if (stateText) this.lastState = stateText;

    if (!this.enabled || !this.socket || !this.connected) return;
    const sock = this.socket;
    try {
      const payload = {
        cmd: "SET_ACTIVITY",
        args: {
          pid: process.pid,
          activity: {
            details: this.lastDetails,
            state: this.lastState,
            timestamps: {
              start: this.startTimestamp,
            },
            assets: {
              large_image: "zydive_logo",
              large_text: "zYDive AI",
            },
            buttons: [
              {
                label: "Join Discord",
                url: DISCORD_INVITE_URL,
              },
            ],
          },
        },
        nonce: crypto.randomUUID(),
      };
      sock.write(encodePacket(OP_FRAME, payload));
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      const msg = err instanceof Error ? err.message : String(err);
      if (code === "EPIPE" || code === "ECONNRESET" || code === "ERR_STREAM_WRITE_AFTER_END") {
        if (this.socket === sock) {
          this.socket = null;
          this.connected = false;
        }
        console.warn(`[DiscordRPC] write failed (${code}) — reset`);
      } else {
        console.warn(`[DiscordRPC] write failed: ${msg}`);
      }
    }
  }

  public destroy(): void {
    this.connecting = false;
    this.connected = false;
    if (this.socket) {
      try {
        this.socket.write(encodePacket(OP_CLOSE, {}));
        this.socket.destroy();
      } catch {
        // Ignorisi
      }
      this.socket = null;
    }
  }
}
