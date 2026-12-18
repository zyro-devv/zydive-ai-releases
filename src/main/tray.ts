import { Tray, Menu, nativeImage, app } from "electron";
import path from "path";
import fs from "fs";

const resolveIconFile = (name: string): string => {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..", "..");
  return path.join(base, "resources", name);
};

const loadTrayImage = (): Electron.NativeImage => {
  const candidates = ["tray.png", "tray@16.png", "icon.png"];
  for (const name of candidates) {
    const p = resolveIconFile(name);
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) {
        const size = process.platform === "win32" ? 32 : 22;
        return img.resize({ width: size, height: size, quality: "best" });
      }
    }
  }
  return nativeImage.createEmpty();
};

export class TrayController {
  private tray: Tray | null = null;

  public init(licenseLabel = "License: Active"): void {
    if (this.tray) return;
    this.tray = new Tray(loadTrayImage());
    this.tray.setToolTip("zYDive AI");

    const menu = Menu.buildFromTemplate([
      { label: "zYDive AI", enabled: false },
      { label: licenseLabel, enabled: false },
      { type: "separator" },
      {
        label: "Show Window",
        click: () => {
          const { BrowserWindow } = require("electron");
          const wins = BrowserWindow.getAllWindows();
          if (wins.length > 0) {
            const w = wins[0];
            if (w.isMinimized()) w.restore();
            w.show();
            w.focus();
          }
        },
      },
      { type: "separator" },
      {
        label: "Quit",
        click: () => {
          app.quit();
        },
      },
    ]);

    this.tray.setContextMenu(menu);
    this.tray.on("double-click", () => {
      const { BrowserWindow } = require("electron");
      const wins = BrowserWindow.getAllWindows();
      if (wins.length > 0) {
        const w = wins[0];
        if (w.isMinimized()) w.restore();
        w.show();
        w.focus();
      }
    });
  }

  public setLicenseLabel(label: string): void {
    if (!this.tray) return;
    const menu = Menu.buildFromTemplate([
      { label: "zYDive AI", enabled: false },
      { label, enabled: false },
      { type: "separator" },
      {
        label: "Show Window",
        click: () => {
          const { BrowserWindow } = require("electron");
          const wins = BrowserWindow.getAllWindows();
          if (wins.length > 0) {
            const w = wins[0];
            if (w.isMinimized()) w.restore();
            w.show();
            w.focus();
          }
        },
      },
      { type: "separator" },
      {
        label: "Quit",
        click: () => {
          app.quit();
        },
      },
    ]);
    this.tray.setContextMenu(menu);
  }

  public destroy(): void {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}

export const trayController = new TrayController();
