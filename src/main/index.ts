import { app, BrowserWindow, ipcMain, shell, dialog } from "electron";
import path from "path";
import fs from "fs";
import { trayController } from "./tray";
import { registerAllIpc } from "./ipc/registerAll";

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
  registerAllIpc();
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