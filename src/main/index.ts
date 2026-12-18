import { app, BrowserWindow, ipcMain, shell, dialog } from "electron";
import { getMachineHwid } from "./license/hwid";
import { registerBridgeIpc } from "./bridge/bridgeIpc";
import path from "path";
import fs from "fs";
import { trayController } from "./tray";
import { verifyLicenseKey, submitLicenseOrder } from "./license/authService";

const isDev = !app.isPackaged;
const URL_RE = /^https?:\/\//i;

let mainWindow: BrowserWindow | null = null;

function resolveResource(...parts: string[]): string {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..", "..");
  return path.join(base, "resources", ...parts);
}

function getAppIconPath(): string {
  const ico = resolveResource("icon.ico");
  const png = resolveResource("icon.png");
  if (process.platform === "win32" && fs.existsSync(ico)) return ico;
  if (fs.existsSync(png)) return png;
  return ico;
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: "#0a0a0b",
    icon: getAppIconPath(),
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (isDev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

function registerIpc(): void {
  ipcMain.handle("zydive:openExternal", async (_e, url: string) => {
    if (typeof url !== "string") return { ok: false, error: "Invalid URL" };
    if (!URL_RE.test(url)) return { ok: false, error: "Only http(s) URLs allowed" };
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle("zydive:verifyLicense", async (_e, key: string) => {
    try {
      return await verifyLicenseKey(key);
    } catch (err) {
      return { ok: false, error: (err as Error).message || "Verification failed" };
    }
  });

  ipcMain.handle("zydive:submitOrder", async (_e, payload: Record<string, unknown>) => {
    try {
      return await submitLicenseOrder(payload as never);
    } catch (err) {
      return { ok: false, error: (err as Error).message || "Order failed" };
    }
  });

  ipcMain.handle("zydive:getAppVersion", () => app.getVersion());
  registerBridgeIpc();
  ipcMain.handle("studio:get-init", () => {
    try {
      const hwid = getMachineHwid();
      const version = app.getVersion();
      return { hwid, version, store: {} as Record<string, unknown> };
    } catch (err) {
      return { hwid: "", version: app.getVersion(), store: {} as Record<string, unknown>, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  trayController.init();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    // Keep app alive in tray on Windows/Linux
  }
});

app.on("before-quit", () => {
  trayController.destroy();
});

process.on("uncaughtException", (err) => {
  try {
    dialog.showErrorBox("zYDive AI — Fatal Error", String(err?.stack || err));
  } catch {
    /* ignore */
  }
});
