#!/usr/bin/env node
// Phase 5D smoke test — static verification of build artifacts + security flags.
// Does NOT launch Electron. Exit 0 = all checks pass, exit 1 = something missing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

let failed = 0;
let passed = 0;

function ok(msg) {
  console.log("OK   " + msg);
  passed++;
}

function fail(msg) {
  console.log("FAIL " + msg);
  failed++;
}

function checkFile(rel, hint) {
  const p = path.join(root, rel);
  if (fs.existsSync(p)) {
    const size = fs.statSync(p).size;
    ok(rel + " (" + size + " bytes)");
    return true;
  }
  fail(rel + " MISSING" + (hint ? " — " + hint : ""));
  return false;
}

function checkContains(rel, needle, hint) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) {
    fail(rel + " MISSING (cannot check contains)");
    return false;
  }
  const text = fs.readFileSync(p, "utf8");
  if (text.includes(needle)) {
    ok(rel + " contains " + JSON.stringify(needle));
    return true;
  }
  fail(rel + " does NOT contain " + JSON.stringify(needle) + (hint ? " — " + hint : ""));
  return false;
}

function checkGlobCount(relDir, ext, min) {
  const dir = path.join(root, relDir);
  if (!fs.existsSync(dir)) {
    fail(relDir + " directory MISSING");
    return false;
  }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(ext));
  if (files.length >= min) {
    ok(relDir + " has " + files.length + " *" + ext + " files (min " + min + ")");
    return true;
  }
  fail(relDir + " has only " + files.length + " *" + ext + " files (min " + min + ")");
  return false;
}

console.log("=== 1) Renderer build artifacts ===");
checkFile("dist/index.html", "run npm run build:renderer");
checkContains("dist/index.html", "Content-Security-Policy", "CSP meta tag must be in index.html");
checkGlobCount("dist/assets", ".js", 3);
checkGlobCount("dist/assets", ".css", 2);

console.log("");
console.log("=== 2) Main process build artifacts ===");
checkFile("dist-electron/main/index.js", "run npm run build:electron");
checkContains("dist-electron/main/index.js", "contextIsolation", "security flag");
checkContains("dist-electron/main/index.js", "nodeIntegration", "security flag");
checkContains("dist-electron/main/index.js", "sandbox", "security flag");
checkContains("dist-electron/main/index.js", "setWindowOpenHandler", "CSP hardening 5A");
checkContains("dist-electron/main/index.js", "will-navigate", "CSP hardening 5A");
checkContains("dist-electron/main/index.js", "setPermissionRequestHandler", "CSP hardening 5A");
checkContains("dist-electron/main/index.js", "Content-Security-Policy", "CSP header 5A");

console.log("");
console.log("=== 3) Preload build artifact ===");
checkFile("dist-electron/preload/preload.js", "run npm run build:electron");
checkContains("dist-electron/preload/preload.js", "exposeInMainWorld", "contextBridge");
checkContains("dist-electron/preload/preload.js", "installUpdateNow", "updater install 5B");
checkContains("dist-electron/preload/preload.js", "updater:install", "updater install channel 5B");

console.log("");
console.log("=== 4) Updater IPC build artifact ===");
checkFile("dist-electron/main/ipc/updaterIpc.js", "run npm run build:electron");
checkContains("dist-electron/main/ipc/updaterIpc.js", "updater.install", "5B channel (property access in compiled JS)");

console.log("");
console.log("=== 5) package.json — installer config ===");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
if (pkg.build && pkg.build.win && pkg.build.win.target) {
  const t = pkg.build.win.target;
  const isNsis = Array.isArray(t) ? t.some((x) => x.target === "nsis") : t === "nsis";
  if (isNsis) ok("package.json build.win.target includes nsis");
  else fail("package.json build.win.target does NOT include nsis");
} else {
  fail("package.json build.win.target MISSING");
}
if (pkg.build && pkg.build.artifactName) {
  ok("package.json build.artifactName = " + pkg.build.artifactName);
} else {
  fail("package.json build.artifactName MISSING (5C)");
}
if (pkg.build && pkg.build.nsis && pkg.build.nsis.deleteAppDataOnUninstall === false) {
  ok("package.json build.nsis.deleteAppDataOnUninstall === false");
} else {
  fail("package.json build.nsis.deleteAppDataOnUninstall not false (5C)");
}
if (pkg.scripts && pkg.scripts.smoke) {
  ok("package.json scripts.smoke = " + pkg.scripts.smoke);
} else {
  fail("package.json scripts.smoke MISSING");
}

console.log("");
console.log("=== 6) Source CSP meta (defense-in-depth) ===");
checkContains("src/renderer/index.html", "Content-Security-Policy", "5A source");

console.log("");
console.log("=== SMOKE SUMMARY ===");
console.log("passed: " + passed + ", failed: " + failed);
if (failed > 0) {
  console.log("SMOKE_FAILED");
  process.exit(1);
}
console.log("SMOKE_OK");
process.exit(0);
