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

function parseIpcObject(src) {
  const m = src.match(/const\s+IPC\s*=\s*\{([\s\S]*?)\}\s*as\s*const\s*;/);
  if (!m) return null;
  const body = m[1];
  const result = new Map();
  const groupRe = /([a-zA-Z]+)\s*:\s*\{([^}]*)\}/g;
  let gm;
  while ((gm = groupRe.exec(body)) !== null) {
    const group = gm[1];
    const groupBody = gm[2];
    const valRe = /([a-zA-Z]+)\s*:\s*"([^"]+)"/g;
    let vm;
    if (!result.has(group)) result.set(group, new Map());
    while ((vm = valRe.exec(groupBody)) !== null) {
      result.get(group).set(vm[1], vm[2]);
    }
  }
  return result;
}

const contractsIpc = parseIpcObject(contractsRaw);
if (!contractsIpc) { fail("could not parse contracts IPC object"); process.exit(1); }

const refToValue = new Map();
for (const [group, methods] of contractsIpc) {
  for (const [method, value] of methods) {
    refToValue.set(group + "." + method, value);
  }
}

const eventMatch = contractsRaw.match(/export\s+type\s+IpcEventChannel\s*=([\s\S]*?);/);
const eventChannels = new Set();
if (eventMatch) {
  const ev = eventMatch[1];
  const evRe = /typeof\s+IPC\.([a-zA-Z]+)\.([a-zA-Z]+)/g;
  let em;
  while ((em = evRe.exec(ev)) !== null) {
    const refKey = em[1] + "." + em[2];
    const actualValue = refToValue.get(refKey);
    if (actualValue) eventChannels.add(actualValue);
    else fail("IpcEventChannel references unknown IPC ref: " + refKey);
  }
}

const allChannels = [];
for (const [, methods] of contractsIpc) {
  for (const [, value] of methods) allChannels.push(value);
}
const invokeChannels = allChannels.filter(ch => !eventChannels.has(ch));
process.stdout.write("Contracts invoke channels (" + invokeChannels.length + "), event channels (" + eventChannels.size + ")\n");
if (eventChannels.size > 0) info("Event channels: " + [...eventChannels].sort().join(", "));

const mainFiles = []; walk(join(root, "src", "main"), mainFiles);
const mainHandlers = new Set();
const mainEventSenders = new Set();
for (const f of mainFiles) {
  const raw = readText(f);
  const re = /ipcMain\.handle\s*\(\s*IPC\.([a-zA-Z]+)\.([a-zA-Z]+)/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const refKey = m[1] + "." + m[2];
    const actualValue = refToValue.get(refKey);
    if (actualValue) mainHandlers.add(actualValue);
    else fail("unknown IPC ref in main handler: " + refKey + " in " + f);
  }
  const reSend = /webContents\.send\s*\(\s*IPC\.([a-zA-Z]+)\.([a-zA-Z]+)/g;
  while ((m = reSend.exec(raw)) !== null) {
    const refKey = m[1] + "." + m[2];
    const actualValue = refToValue.get(refKey);
    if (actualValue) mainEventSenders.add(actualValue);
  }
  const reLit = /ipcMain\.handle\s*\(\s*["'`]([a-z]+:[a-z-]+)["'`]/g;
  while ((m = reLit.exec(raw)) !== null) fail("hardcoded ipcMain.handle: " + m[1] + " in " + f);
}

const preloadFiles = []; walk(join(root, "src", "preload"), preloadFiles);
const preloadInvoke = new Set();
const preloadEvent = new Set();
for (const f of preloadFiles) {
  const raw = readText(f);
  const reInv = /ipcRenderer\.invoke\s*\(\s*IPC\.([a-zA-Z]+)\.([a-zA-Z]+)/g;
  let m;
  while ((m = reInv.exec(raw)) !== null) {
    const refKey = m[1] + "." + m[2];
    const actualValue = refToValue.get(refKey);
    if (actualValue) preloadInvoke.add(actualValue);
    else fail("unknown IPC ref in preload invoke: " + refKey + " in " + f);
  }
  const reOn = /ipcRenderer\.on\s*\(\s*IPC\.([a-zA-Z]+)\.([a-zA-Z]+)/g;
  while ((m = reOn.exec(raw)) !== null) {
    const refKey = m[1] + "." + m[2];
    const actualValue = refToValue.get(refKey);
    if (actualValue) preloadEvent.add(actualValue);
    else fail("unknown IPC ref in preload on: " + refKey + " in " + f);
  }
  const reLit = /ipcRenderer\.(invoke|on)\s*\(\s*["'`]([a-z]+:[a-z-]+)["'`]/g;
  while ((m = reLit.exec(raw)) !== null) fail("hardcoded ipcRenderer." + m[1] + " string literal: " + m[2] + " in " + f);
}

let missingMain = 0;
for (const ch of invokeChannels) {
  if (!mainHandlers.has(ch)) { fail("MISSING invoke handler in main: " + ch); missingMain++; }
}
if (missingMain === 0) ok("all " + invokeChannels.length + " invoke channels have handlers in main");

let missingPreload = 0;
for (const ch of invokeChannels) {
  if (!preloadInvoke.has(ch)) { fail("MISSING preload invoke: " + ch); missingPreload++; }
}
if (missingPreload === 0) ok("all " + invokeChannels.length + " invoke channels referenced in preload");

let missingEventPreload = 0;
for (const ch of eventChannels) {
  if (!preloadEvent.has(ch)) { fail("MISSING preload event listener: " + ch); missingEventPreload++; }
}
if (missingEventPreload === 0) ok("all " + eventChannels.size + " event channels have preload listeners");

const missingEventSenders = [...eventChannels].filter(ch => !mainEventSenders.has(ch));
if (missingEventSenders.length === 0) ok("all " + eventChannels.size + " event channels have main senders");
else info("Event channels pending main senders (Korak 3): " + missingEventSenders.sort().join(", "));

let preloadIpc = null;
for (const f of preloadFiles) {
  const raw = readText(f);
  const parsed = parseIpcObject(raw);
  if (parsed) { preloadIpc = parsed; break; }
}

if (!preloadIpc) fail("could not parse preload local IPC object");
else {
  let drift = 0;
  for (const [group, methods] of contractsIpc) {
    if (!preloadIpc.has(group)) { fail("preload IPC missing group: " + group); drift++; continue; }
    const preGroup = preloadIpc.get(group);
    for (const [method, value] of methods) {
      if (!preGroup.has(method)) { fail("preload IPC missing method: " + group + "." + method); drift++; }
      else if (preGroup.get(method) !== value) { fail("preload IPC value mismatch: " + group + "." + method); drift++; }
    }
  }
  for (const [group, methods] of preloadIpc) {
    if (!contractsIpc.has(group)) { fail("preload IPC has extra group: " + group); drift++; continue; }
    const conGroup = contractsIpc.get(group);
    for (const [method] of methods) {
      if (!conGroup.has(method)) { fail("preload IPC has extra method: " + group + "." + method); drift++; }
    }
  }
  if (drift === 0) ok("preload local IPC matches contracts IPC (no drift)");
}

for (const f of mainFiles) {
  if (readText(f).includes('"zydive:')) fail("legacy zydive:* handler in " + f);
}
ok("no legacy zydive:* handlers");

if (existsSync(join(root, "src", "renderer", "types", "window.d.ts"))) fail("window.d.ts still exists");
else ok("window.d.ts removed");

process.stdout.write("\nVERIFY_IPC_MATRIX_DONE exit=" + (process.exitCode || 0) + "\n");