#!/usr/bin/env node
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.env.ZYDIVE_ROOT || "C:\\Users\\computer\\OneDrive\\Desktop\\zydive-studio";
function fail(msg) { process.stdout.write("FAIL " + msg + "\n"); process.exitCode = 1; }
function ok(msg) { process.stdout.write("OK   " + msg + "\n"); }
function info(msg) { process.stdout.write("INFO " + msg + "\n"); }
function readText(p) { return readFileSync(p, "utf8"); }
function walk(dir, out) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) {
      if (e === "node_modules" || e === "dist" || e === "dist-electron" || e === "release" || e === ".git") continue;
      walk(p, out);
    } else if (/\.(ts|tsx|mjs|js)$/.test(e)) out.push(p);
  }
}

const contractsPath = join(root, "src", "shared", "contracts", "ipcChannels.ts");
if (!existsSync(contractsPath)) { fail("contracts file missing"); process.exit(1); }
const contractsRaw = readText(contractsPath);
const invokeFromContracts = [...contractsRaw.matchAll(/"([a-z]+:[a-z-]+)"/g)].map(m => m[1]);
const uniqueInvoke = [...new Set(invokeFromContracts)];
process.stdout.write("Contracts channels (" + uniqueInvoke.length + ")\n");

const mainFiles = []; walk(join(root, "src", "main"), mainFiles);
const mainHandlers = new Set();
for (const f of mainFiles) {
  const raw = readText(f);
  const re = /ipcMain\.handle\s*\(\s*IPC\.([a-zA-Z]+)\.([a-zA-Z]+)/g;
  let m;
  while ((m = re.exec(raw)) !== null) mainHandlers.add(m[1] + ":" + m[2].replace(/([A-Z])/g, "-$1").toLowerCase());
  const reLit = /ipcMain\.handle\s*\(\s*["'`]([a-z]+:[a-z-]+)["'`]/g;
  while ((m = reLit.exec(raw)) !== null) fail("hardcoded ipcMain.handle: " + m[1] + " in " + f);
}

const preloadFiles = []; walk(join(root, "src", "preload"), preloadFiles);
const preloadStringLiterals = new Set();
for (const f of preloadFiles) {
  const raw = readText(f);
  const reLit = /ipcRenderer\.invoke\s*\(\s*["'`]([a-z]+:[a-z-]+)["'`]/g;
  let m;
  while ((m = reLit.exec(raw)) !== null) preloadStringLiterals.add(m[1]);
}

let missing = 0;
for (const ch of uniqueInvoke) {
  if (!mainHandlers.has(ch)) { fail("MISSING handler in main: " + ch); missing++; }
}
if (missing === 0) ok("all " + uniqueInvoke.length + " contract channels have handlers in main");
if (preloadStringLiterals.size > 0) info("Phase 2 channels still using string literals in preload (" + preloadStringLiterals.size + ")");

for (const f of mainFiles) {
  if (readText(f).includes('"zydive:')) fail("legacy zydive:* handler in " + f);
}
ok("no legacy zydive:* handlers");

if (existsSync(join(root, "src", "renderer", "types", "window.d.ts"))) fail("window.d.ts still exists");
else ok("window.d.ts removed");

process.stdout.write("\nVERIFY_IPC_MATRIX_DONE exit=" + (process.exitCode || 0) + "\n");