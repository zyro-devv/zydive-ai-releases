import fs from "fs";
import path from "path";
import { execFile } from "child_process";

export interface AutoVerifyResult {
  ran: boolean;
  ok: boolean;
  mode: "tsc" | "npm-test" | "none";
  exitCode: number | null;
  summary: string;
}

function runCmd(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout: timeoutMs, windowsHide: true, maxBuffer: 512 * 1024 }, (err, stdout, stderr) => {
      const combined = String(stdout || "") + (stderr ? "\n" + String(stderr) : "");
      const trimmed = combined.trim().slice(-2000);
      if (!err) {
        resolve({ code: 0, output: trimmed });
        return;
      }
      const code = typeof (err as NodeJS.ErrnoException).code === "number"
        ? ((err as unknown as { code: number }).code)
        : 1;
      resolve({ code, output: trimmed || err.message });
    });
  });
}

export async function runWorkspaceAutoVerify(folder: string, timeoutMs = 25000): Promise<AutoVerifyResult> {
  const resolved = path.resolve(folder);
  if (!fs.existsSync(resolved)) {
    return { ran: false, ok: true, mode: "none", exitCode: null, summary: "Workspace folder missing." };
  }

  const tsconfigPath = path.join(resolved, "tsconfig.json");
  if (fs.existsSync(tsconfigPath)) {
    const tscBin = process.platform === "win32" ? "npx.cmd" : "npx";
    const res = await runCmd(tscBin, ["--noEmit"], resolved, timeoutMs);
    return {
      ran: true,
      ok: res.code === 0,
      mode: "tsc",
      exitCode: res.code,
      summary: res.output || (res.code === 0 ? "tsc --noEmit passed" : "tsc --noEmit failed"),
    };
  }

  const pkgPath = path.join(resolved, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { scripts?: Record<string, string> };
      const scriptName = pkg.scripts?.typecheck ? "typecheck" : pkg.scripts?.test ? "test" : null;
      if (scriptName) {
        const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
        const res = await runCmd(npmBin, ["run", scriptName], resolved, timeoutMs);
        return {
          ran: true,
          ok: res.code === 0,
          mode: "npm-test",
          exitCode: res.code,
          summary: res.output || `npm run ${scriptName} finished`,
        };
      }
    } catch {
      // ignore malformed package.json
    }
  }

  return { ran: false, ok: true, mode: "none", exitCode: null, summary: "No tsconfig.json or test/typecheck script detected." };
}
