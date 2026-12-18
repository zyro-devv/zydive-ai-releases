import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import http from "node:http";

const ROOT = process.env.ZYDIVE_ROOT || resolve(process.cwd());
const STUDIO_BRIDGE_PATH = resolve(ROOT, "dist-electron/main/bridge/studioBridge.js");
const PROTOCOL_PATH = resolve(ROOT, "dist-electron/shared/bridgeProtocol.js");
const reqHttp = (method, url, headers, body, port) => new Promise((resOk, resErr) => {
const r = http.request({ host: "127.0.0.1", port, path: url, method, headers }, (res) => {
let d = ""; res.on("data", c => d += c); res.on("end", () => resOk({ status: res.statusCode, body: d }));
});
r.on("error", resErr); if (body) r.write(body); r.end();
});

async function main() {
for (const [n, p] of [["studioBridge", STUDIO_BRIDGE_PATH], ["bridgeProtocol", PROTOCOL_PATH]]) {
if (!existsSync(p)) { console.error("MISSING", n, p); process.exit(2); }
}
const { studioBridge } = await import(pathToFileURL(STUDIO_BRIDGE_PATH).href);
const port = 48124;
const started = await studioBridge.start(port);
if (!started.ok) { console.error("START_FAIL", started.error); process.exit(2); }
const token = studioBridge.getSessionToken ? studioBridge.getSessionToken() : studioBridge.getBridgeSecret();
let okAll = true;
const check = (c, name) => { console.log(`ASSERT ok=${c} name=${name}`); okAll = okAll && c; };
{ const r = await reqHttp("GET", "/poll", {}, null, port); const p = JSON.parse(r.body || "{}"); check(r.status === 401 && p.error?.rootCause === "unauthorized", "missing_token_401"); }
{ const r = await reqHttp("GET", "/poll", { "X-Bridge-Secret": "0".repeat(48) }, null, port); const p = JSON.parse(r.body || "{}"); check(r.status === 401 && p.error?.rootCause === "unauthorized", "wrong_token_401"); }
{ const r = await reqHttp("GET", "/poll", { "X-Bridge-Secret": token, "X-Request-Id": "t3" }, null, port); const p = JSON.parse(r.body || "{}"); check(r.status === 200 && p.ok === true && Array.isArray(p.data?.commands), "valid_token_200"); }
{ const r = await reqHttp("POST", "/result", { "X-Bridge-Secret": token, "Content-Type": "application/json" }, "{bad", port); const p = JSON.parse(r.body || "{}"); check(r.status === 400 && p.error?.rootCause === "invalid_json", "invalid_json_400"); }
{ studioBridge.stop(); await sleep(150); let refused = false; try { await reqHttp("GET", "/poll", { "X-Bridge-Secret": token }, null, port); } catch { refused = true; } check(refused, "stop_invalidates"); }
console.log(`HARNESS_EXIT ok=${okAll}`);
process.exit(okAll ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });