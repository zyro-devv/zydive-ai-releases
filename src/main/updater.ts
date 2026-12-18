import { spawn } from "child_process";
import { app, BrowserWindow, shell } from "electron";
import fs from "fs";
import https from "https";
import path from "path";
import { checkRemoteHealth } from "./license/authService";
import { IPC } from "../shared/contracts/ipcChannels";

export interface UpdateStatus {
  available: boolean;
  currentVersion: string;
  latestVersion?: string;
  downloadUrl?: string;
  downloadedPath?: string;
}

let cachedLatestStatus: UpdateStatus | null = null;

function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function downloadFileSilent(url: string, destPath: string, redirects = 0): Promise<string> {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error("Too many redirects"));
      return;
    }

    try {
      if (fs.existsSync(destPath) && fs.statSync(destPath).size > 1024 * 500) {
        resolve(destPath);
        return;
      }
    } catch {
      // Continue download
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const file = fs.createWriteStream(destPath);

    const req = https
      .get(url, { timeout: 25000, headers: { "User-Agent": "zYDive-AI-Updater" } }, (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          file.close();
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          downloadFileSilent(res.headers.location, destPath, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          file.close();
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          reject(new Error(`Download failed (${res.statusCode})`));
          return;
        }
        res.pipe(file);
        file.on("finish", () => {
          file.close();
          resolve(destPath);
        });
      })
      .on("timeout", () => {
        req.destroy();
        file.close();
        reject(new Error("Download timed out"));
      })
      .on("error", (err) => {
        file.close();
        reject(err);
      });
  });
}

export async function runSilentUpdateCheck(mainWindow?: BrowserWindow): Promise<UpdateStatus> {
  const currentVersion = app.getVersion() || "2.0.0";
  const health = await checkRemoteHealth();

  if (!health.ok || !health.latest_version) {
    return { available: false, currentVersion };
  }

  const isNewer = compareVersions(health.latest_version, currentVersion) > 0;
  if (!isNewer) {
    return {
      available: false,
      currentVersion,
      latestVersion: health.latest_version,
      downloadUrl: health.download_url,
    };
  }

  const resolvedExeUrl =
    health.download_url && /\.exe$/i.test(health.download_url)
      ? health.download_url
      : `https://github.com/zyro-devv/zydive-ai-releases/releases/download/v${health.latest_version}/zYDive-AI-Setup-${health.latest_version}.exe`;

  let downloadedPath: string | undefined;
  try {
    const target = path.join(
      app.getPath("userData"),
      "updates",
      `zYDive-AI-Setup-${health.latest_version}.exe`
    );
    downloadedPath = await downloadFileSilent(resolvedExeUrl, target);
  } catch {
    // Fallback to browser URL if silent download fails
  }

  const status: UpdateStatus = {
    available: true,
    currentVersion,
    latestVersion: health.latest_version,
    downloadUrl: health.download_url || resolvedExeUrl,
    downloadedPath,
  };
  cachedLatestStatus = status;

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.updater.available, status);
  }

  return status;
}

export async function installDownloadedUpdateAndQuit(): Promise<{ ok: boolean; error?: string }> {
  if (cachedLatestStatus?.downloadedPath && fs.existsSync(cachedLatestStatus.downloadedPath)) {
    try {
      const child = spawn(cachedLatestStatus.downloadedPath, [], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      (app as unknown as { isQuitting?: boolean }).isQuitting = true;
      setTimeout(() => app.quit(), 250);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Failed to launch installer" };
    }
  }

  if (cachedLatestStatus?.downloadUrl && /^https?:\/\//i.test(cachedLatestStatus.downloadUrl)) {
    await shell.openExternal(cachedLatestStatus.downloadUrl);
    return { ok: true };
  }

  return { ok: false, error: "No update package ready." };
}
