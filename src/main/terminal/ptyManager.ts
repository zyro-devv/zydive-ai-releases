import { spawn, ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";

export class TerminalManager {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private recentOutput = "";
  private onDataCallback?: (chunk: string) => void;
  private onExitCallback?: (code: number | null) => void;

  // SECURITY(phase3-3b): cwd is intentionally not restricted to workspaceRoot - the
  // integrated terminal is a global developer tool (like VS Code's). The terminalIpc
  // handler validates path.isAbsolute(cwd); workspace confinement is the renderer's
  // responsibility (it passes workspaceRoot or a user-chosen folder from the dialog).
  public start(
    cwd: string,
    onData: (chunk: string) => void,
    onExit?: (code: number | null) => void
  ): void {
    this.stop();
    this.onDataCallback = onData;
    this.onExitCallback = onExit;
    this.recentOutput = "";

    let shell: string;
    let args: string[];
    if (process.platform === "win32") {
      const sysRoot = process.env.SystemRoot || process.env.windir || "C:\\Windows";
      const psPath = sysRoot + "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
      const cmdFallback = process.env.ComSpec || "C:\\Windows\\System32\\cmd.exe";
      if (fs.existsSync(psPath)) {
        shell = psPath;
        args = ["-NoLogo", "-NoExit", "-ExecutionPolicy", "Bypass"];
      } else {
        shell = cmdFallback;
        args = [];
      }
    } else {
      shell = process.env.SHELL || "/bin/bash";
      args = [];
    }

    try {
      this.proc = spawn(shell, args, {
        cwd: cwd || process.cwd(),
        env: { ...process.env, TERM: "xterm-256color" },
        stdio: "pipe",
      });
    } catch (err) {
      this.proc = null;
      this.onExitCallback?.(-1);
      throw err;
    }

    this.proc.on("error", (err: Error) => {
      const msg = "[terminal error] " + (err?.message || String(err)) + "\n";
      this.appendOutput(msg);
      this.onDataCallback?.(msg);
      this.onExitCallback?.(-1);
      this.proc = null;
    });

    this.proc.stdout.on("data", (buf: Buffer) => {
      const text = buf.toString("utf8");
      this.appendOutput(text);
      this.onDataCallback?.(text);
    });

    this.proc.stderr.on("data", (buf: Buffer) => {
      const text = buf.toString("utf8");
      this.appendOutput(text);
      this.onDataCallback?.(text);
    });

    this.proc.on("exit", (code) => {
      this.onExitCallback?.(code);
      this.proc = null;
    });
  }

  private appendOutput(chunk: string): void {
    this.recentOutput = (this.recentOutput + chunk).slice(-16000);
  }

  public write(input: string): void {
    if (!this.proc || this.proc.killed) return;
    this.proc.stdin.write(input);
  }

  public runCommand(command: string): void {
    if (!this.proc || this.proc.killed) return;
    const clean = command.trim();
    if (!clean) return;
    this.proc.stdin.write(`${clean}\r\n`);
  }

  public interrupt(): void {
    if (!this.proc || this.proc.killed) return;
    this.proc.stdin.write("\x03");
  }

  public getRecentOutput(): string {
    return this.recentOutput;
  }

  public stop(): void {
    if (this.proc && !this.proc.killed) {
      try {
        this.proc.kill();
      } catch {
        // Ignore if already closed
      }
    }
    this.proc = null;
  }
}

export const terminalManager = new TerminalManager();
