import {app, BrowserWindow, ipcMain, shell, dialog, session, Menu} from "electron";
import path from "path";
import fs from "fs";
import { trayController } from "./tray";
import { registerAllIpc } from "./ipc/registerAll";
import { IPC } from "../shared/contracts/ipcChannels";

const isDev = !app.isPackaged;
const URL_RE = /^https?:\/\//i;

let mainWindow: BrowserWindow | null = null;
let activeTaskbarBusy = false;

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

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
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    frame: false,
    autoHideMenuBar: true,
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

  // External links open in system browser; deny all in-app popups
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (URL_RE.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  // Block navigation away from the app (dev server or file://)
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env["ELECTRON_RENDERER_URL"] || process.env["VITE_DEV_SERVER_URL"];
    const allowed = isDev && devUrl ? url.startsWith(devUrl) : url.startsWith("file://");
    if (!allowed) {
      event.preventDefault();
      if (URL_RE.test(url)) void shell.openExternal(url);
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (isDev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    const distHtml = path.resolve(app.getAppPath(), "dist/index.html");
    const fallbackHtml = path.join(__dirname, "../renderer/index.html");
    mainWindow.loadFile(fs.existsSync(distHtml) ? distHtml : fallbackHtml);
  }
}

function registerIpc(): void {
  registerAllIpc();
  ipcMain.handle(IPC.studio.setTaskbarState, (_event, payload: { busy?: boolean; progress?: number; flash?: boolean; error?: boolean }) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false };
    activeTaskbarBusy = Boolean(payload?.busy);
    if (payload?.error) {
      mainWindow.setProgressBar(1, { mode: "error" });
      if (!mainWindow.isFocused()) mainWindow.flashFrame(true);
      return { ok: true };
    }
    if (payload?.busy) {
      const p = typeof payload.progress === 'number' ? Math.max(0, Math.min(1, payload.progress)) : 0.5;
      mainWindow.setProgressBar(p);
      return { ok: true };
    }
    mainWindow.setProgressBar(-1);
    if (payload?.flash && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
    return { ok: true };
  });
}

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:* https://zydive-ai.zyroxcor.workers.dev https://api.github.com https://github.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-src 'self' blob: data:",
  "form-action 'self'",
].join("; ");

function installSecurityHandlers(): void {
  // Defense-in-depth: CSP header for all responses (meta tag in index.html is primary)
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [CSP_HEADER],
      },
    });
  });

  // Deny all permissions except clipboard (AuthGate / StatusBar use clipboard-write)
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = permission === "clipboard-read" || permission === "clipboard-sanitized-write";
    callback(allowed);
  });
}

app.whenReady().then(() => {
  installSecurityHandlers();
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