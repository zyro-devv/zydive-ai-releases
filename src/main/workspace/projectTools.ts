import fs from "fs";
import path from "path";
import zlib from "zlib";
import { FileNode } from "./fileSystem";
import { spawn } from "child_process";
import { app } from "electron";

// === Security: path validation ===
// Blocklist of system-critical directories where we must never create/modify files.
// Prevents path traversal from a renderer-supplied parentDir or folder.
const SYSTEM_BLOCKLIST_PREFIXES = [
  "c:\\windows",
  "c:\\program files",
  "c:\\program files (x86)",
  "c:\\programdata",
  "c:\\system volume information",
  "/etc",
  "/usr",
  "/bin",
  "/sbin",
  "/boot",
  "/dev",
  "/proc",
  "/sys",
  "/system",
  "/library",
  "/private",
];

function normalizePathForCheck(p: string): string {
  try {
    return path.resolve(p).replace(/\\/g, "/").toLowerCase();
  } catch {
    return String(p || "").replace(/\\/g, "/").toLowerCase();
  }
}

/**
 * Validates that an absolute path is safe to write to.
 * Throws Error with "UNSAFE_PATH: ..." prefix on violation.
 * Checks:
 *  - path must be absolute
 *  - path must not be empty
 *  - path must not contain ".." segments after normalization
 *  - path must not be inside a blocklisted system directory
 */
function assertSafeAbsolutePath(p: string, label: string): void {
  const raw = String(p || "").trim();
  if (!raw) {
    throw new Error(`UNSAFE_PATH: ${label} is empty`);
  }
  if (!path.isAbsolute(raw)) {
    throw new Error(`UNSAFE_PATH: ${label} must be an absolute path (got: ${raw})`);
  }
  const normalized = normalizePathForCheck(raw);
  if (normalized.includes("/../") || normalized.endsWith("/..") || normalized === "..") {
    throw new Error(`UNSAFE_PATH: ${label} contains parent traversal (got: ${raw})`);
  }
  for (const prefix of SYSTEM_BLOCKLIST_PREFIXES) {
    if (normalized === prefix || normalized.startsWith(prefix + "/")) {
      throw new Error(`UNSAFE_PATH: ${label} targets a protected system directory (got: ${raw})`);
    }
  }
}

const RULES_TEMPLATES: Record<string, string> = {
  lua: `# zYDive AI Project Rules (.zydiverules)
- Target: Lua / Luau (Roblox / FiveM / Standalone).
- Write clean, modular scripts with clear server/client separation where applicable.
- Avoid placeholder logic or incomplete functions; handle nil/edge cases explicitly.
`,
  csharp: `# zYDive AI Project Rules (.zydiverules)
- Target: C# (.NET / Unity).
- Use clear namespaces, proper null checks, and clean MonoBehaviour/service structure.
- Avoid magic strings where constants or serialized fields fit better.
`,
  cpp: `# zYDive AI Project Rules (.zydiverules)
- Target: Modern C++ (C++17/C++20).
- Separate declarations (.hpp) and implementations (.cpp), avoid raw ownership leaks.
`,
  web: `# zYDive AI Project Rules (.zydiverules)
- Target: Web App (HTML5 / CSS / JS).
- Keep clean responsive layout, accessible controls, and self-contained logic.
`,
  python: `# zYDive AI Project Rules (.zydiverules)
- Target: Python 3.11+.
- Use type hints, clear function boundaries, and explicit error handling.
`,
  auto: `# zYDive AI Project Rules (.zydiverules)
- Follow existing project conventions and naming style.
- Keep code clean, well-structured, and ready to run without placeholders.
`,
};

export function createStarterProjectFolder(
  baseFolder: string,
  projectName: string,
  stack = "auto"
): string {
  assertSafeAbsolutePath(baseFolder, "baseFolder");
  const safeName =
    (projectName || "zYDive-Project")
      .replace(/[<>:"/\\|?*]+/g, "-")
      .trim() || "zYDive-Project";
  const fullPath = path.join(baseFolder, safeName);
  fs.mkdirSync(fullPath, { recursive: true });

  const rulesPath = path.join(fullPath, ".zydiverules");
  if (!fs.existsSync(rulesPath)) {
    fs.writeFileSync(rulesPath, RULES_TEMPLATES[stack] || RULES_TEMPLATES.auto, "utf8");
  }

  const readmePath = path.join(fullPath, "README.md");
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      `# ${safeName}\n\nCreated with **zYDive AI**.\n`,
      "utf8"
    );
  }

  return fullPath;
}

export function ensureProjectRulesFile(folder: string, stack = "auto"): string {
  assertSafeAbsolutePath(folder, "folder");
  fs.mkdirSync(folder, { recursive: true });
  const rulesPath = path.join(folder, ".zydiverules");
  if (!fs.existsSync(rulesPath)) {
    fs.writeFileSync(rulesPath, RULES_TEMPLATES[stack] || RULES_TEMPLATES.auto, "utf8");
  }
  return fs.readFileSync(rulesPath, "utf8");
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function collectFilesForZip(
  rootDir: string,
  currentDir: string,
  out: Array<{ relPath: string; fullPath: string }>
): void {
  const ignoreNames = new Set([
    "node_modules",
    ".git",
    ".zydive-checkpoints",
    ".zydive",
    "dist",
    "dist-electron",
    "release",
  ]);
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (ignoreNames.has(entry.name)) continue;
    const full = path.join(currentDir, entry.name);
    const rel = path.relative(rootDir, full).replace(/\\/g, "/");
    if (entry.isDirectory()) {
      collectFilesForZip(rootDir, full, out);
    } else if (entry.isFile()) {
      out.push({ relPath: rel, fullPath: full });
    }
  }
}

export function createProjectZipArchive(folder: string, zipOutPath: string): void {
  assertSafeAbsolutePath(folder, "folder");
  assertSafeAbsolutePath(zipOutPath, "zipOutPath");
  const files: Array<{ relPath: string; fullPath: string }> = [];
  collectFilesForZip(folder, folder, files);

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBuf = Buffer.from(f.relPath, "utf8");
    const rawData = fs.readFileSync(f.fullPath);
    const compressed = zlib.deflateRawSync(rawData);
    const checksum = crc32(rawData);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const record = Buffer.concat([localHeader, nameBuf, compressed]);
    localParts.push(record);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(Buffer.concat([centralHeader, nameBuf]));
    offset += record.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(zipOutPath), { recursive: true });
  fs.writeFileSync(zipOutPath, Buffer.concat([...localParts, ...centralParts, eocd]));
}

export function countTreeFiles(nodes: FileNode[]): number {
  let count = 0;
  for (const n of nodes) {
    if (!n.isDirectory) count += 1;
    else if (n.children) count += countTreeFiles(n.children);
  }
  return count;
}

export type WebStarterId = "game-portal" | "saas-product" | "auth-dashboard";

export function createWebStarterProject(
  targetFolder: string,
  starterId: WebStarterId
): { ok: boolean; folder: string; entryFile: string; html: string } {
  fs.mkdirSync(targetFolder, { recursive: true });

  const templates: Record<WebStarterId, { title: string; html: string }> = {
    "game-portal": {
      title: "zYDive Game Portal",
      html: `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aether RP &amp; Obby ? Official Game Portal</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#090A0F] text-zinc-100 antialiased selection:bg-violet-600/40">
  <header class="border-b border-white/[0.08] bg-[#0F1117]/90 backdrop-blur sticky top-0 z-30">
    <div class="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
      <div class="flex items-center gap-3 font-semibold tracking-tight">
        <span class="h-2.5 w-2.5 rounded-full bg-violet-500"></span>
        <span>AETHER PORTAL</span>
      </div>
      <nav class="hidden md:flex items-center gap-6 text-sm text-zinc-400">
        <a href="#modes" class="hover:text-white transition">Modes &amp; Fleet</a>
        <a href="#vip" class="hover:text-white transition">VIP Passes</a>
        <a href="#discord" class="hover:text-white transition">Discord</a>
      </nav>
      <a href="#discord" class="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium transition">Join Server</a>
    </div>
  </header>
  <main class="max-w-6xl mx-auto px-6 py-16 space-y-20">
    <section class="grid lg:grid-cols-2 gap-10 items-center">
      <div class="space-y-6">
        <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs bg-[#161922] border border-white/[0.08] text-violet-300">
          <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
          <span id="live-players">148 / 256</span> Players Online
        </span>
        <h1 class="text-4xl md:text-5xl font-bold tracking-tight leading-tight">High-FPS Action Built For Competitive Sessions</h1>
        <p class="text-zinc-400 text-base leading-relaxed">Custom mechanics, low-latency servers, tuned vehicles, and active seasonal events for Roblox &amp; FiveM communities.</p>
        <div class="flex flex-wrap gap-3">
          <a href="#vip" class="px-5 py-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium transition">Browse VIP Passes</a>
          <a href="#modes" class="px-5 py-3 rounded-lg bg-[#161922] hover:bg-[#1E2230] border border-white/[0.08] text-sm font-medium transition">Explore Modes</a>
        </div>
      </div>
      <div class="rounded-2xl border border-white/[0.08] bg-[#0F1117] p-6 space-y-4">
        <div class="aspect-video rounded-xl bg-gradient-to-br from-violet-950/60 via-[#161922] to-[#090A0F] border border-white/[0.08] flex items-center justify-center text-sm text-zinc-300">
          Live Arena / Vehicle Showcase Preview
        </div>
        <div class="grid grid-cols-3 gap-3 text-center">
          <div class="p-3 rounded-xl bg-[#161922] border border-white/[0.08]">
            <div class="text-lg font-semibold text-white">120+</div>
            <div class="text-xs text-zinc-400">Custom Assets</div>
          </div>
          <div class="p-3 rounded-xl bg-[#161922] border border-white/[0.08]">
            <div class="text-lg font-semibold text-white">24/7</div>
            <div class="text-xs text-zinc-400">Uptime</div>
          </div>
          <div class="p-3 rounded-xl bg-[#161922] border border-white/[0.08]">
            <div class="text-lg font-semibold text-white">0.0%</div>
            <div class="text-xs text-zinc-400">Pay-to-Win</div>
          </div>
        </div>
      </div>
    </section>
    <section id="modes" class="space-y-6">
      <h2 class="text-2xl font-semibold">Featured Classes &amp; Vehicles</h2>
      <div class="grid md:grid-cols-3 gap-5">
        <div class="p-5 rounded-xl bg-[#0F1117] border border-white/[0.08] space-y-2">
          <div class="text-xs uppercase tracking-wider text-violet-400">Class / Tier 01</div>
          <h3 class="font-semibold text-lg">Vanguard Interceptor</h3>
          <p class="text-sm text-zinc-400">High acceleration handling, drift stability, and custom telemetry HUD.</p>
        </div>
        <div class="p-5 rounded-xl bg-[#0F1117] border border-white/[0.08] space-y-2">
          <div class="text-xs uppercase tracking-wider text-violet-400">Class / Tier 02</div>
          <h3 class="font-semibold text-lg">Phantom Striker</h3>
          <p class="text-sm text-zinc-400">Agile movement kit, tactical dash cooldowns, and arena perks.</p>
        </div>
        <div class="p-5 rounded-xl bg-[#0F1117] border border-white/[0.08] space-y-2">
          <div class="text-xs uppercase tracking-wider text-violet-400">Class / Tier 03</div>
          <h3 class="font-semibold text-lg">Titan Hauler</h3>
          <p class="text-sm text-zinc-400">Heavy duty chassis built for convoy runs, heists, and turf defense.</p>
        </div>
      </div>
    </section>
    <section id="vip" class="space-y-6">
      <h2 class="text-2xl font-semibold">VIP Packages</h2>
      <div class="grid md:grid-cols-2 gap-6">
        <div class="p-6 rounded-2xl bg-[#0F1117] border border-white/[0.08] space-y-4">
          <div class="flex items-baseline justify-between">
            <h3 class="text-xl font-semibold">Supporter</h3>
            <span class="text-2xl font-bold">$9.99</span>
          </div>
          <p class="text-sm text-zinc-400">Custom chat tag, priority queue access, and starter garage slot.</p>
          <button type="button" class="w-full py-2.5 rounded-lg bg-[#161922] hover:bg-[#1E2230] border border-white/[0.08] text-sm font-medium transition">Select Supporter</button>
        </div>
        <div class="p-6 rounded-2xl bg-[#0F1117] border border-violet-500/50 space-y-4">
          <div class="flex items-baseline justify-between">
            <h3 class="text-xl font-semibold">Legend VIP</h3>
            <span class="text-2xl font-bold text-violet-400">$24.99</span>
          </div>
          <p class="text-sm text-zinc-400">Exclusive cosmetics, double seasonal XP boost, and VIP lounge access.</p>
          <button type="button" class="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium transition">Select Legend VIP</button>
        </div>
      </div>
    </section>
    <section id="discord" class="p-8 rounded-2xl bg-[#0F1117] border border-white/[0.08] flex flex-col md:flex-row items-center justify-between gap-6">
      <div class="space-y-1">
        <h2 class="text-xl font-semibold">Join Our Community Discord</h2>
        <p class="text-sm text-zinc-400">Patch notes, giveaways, staff applications, and live match events.</p>
      </div>
      <a href="#discord" class="px-5 py-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium transition">Open Discord Invite</a>
    </section>
  </main>
</body>
</html>`
    },
    "saas-product": {
      title: "zYDive SaaS Landing",
      html: `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PulseForge ? AI Workflow &amp; Pricing</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#090A0F] text-zinc-100 antialiased">
  <div class="max-w-5xl mx-auto px-6 py-16 space-y-16">
    <header class="text-center space-y-4 max-w-2xl mx-auto">
      <div class="inline-block px-3 py-1 rounded-full text-xs bg-[#161922] border border-white/[0.08] text-violet-300">v2.1 Release</div>
      <h1 class="text-4xl md:text-5xl font-bold tracking-tight">Ship Faster With Automated Workflows</h1>
      <p class="text-zinc-400">Clean pricing, instant setup, and predictable limits built for solo founders and lean teams.</p>
      <div class="pt-2 flex justify-center gap-3">
        <button id="open-checkout" type="button" class="px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium transition">Buy Pro License</button>
        <a href="#faq" class="px-5 py-2.5 rounded-lg bg-[#161922] border border-white/[0.08] text-sm font-medium">Read FAQ</a>
      </div>
    </header>
    <section class="grid md:grid-cols-2 gap-6">
      <div class="p-6 rounded-2xl bg-[#0F1117] border border-white/[0.08] space-y-4">
        <h2 class="text-lg font-semibold">Starter</h2>
        <div class="text-3xl font-bold">$19<span class="text-sm font-normal text-zinc-400">/mo</span></div>
        <p class="text-sm text-zinc-400">Ideal for personal projects and early prototypes.</p>
      </div>
      <div class="p-6 rounded-2xl bg-[#0F1117] border border-violet-500/50 space-y-4">
        <h2 class="text-lg font-semibold">Pro Studio</h2>
        <div class="text-3xl font-bold text-violet-400">$49<span class="text-sm font-normal text-zinc-400">/mo</span></div>
        <p class="text-sm text-zinc-400">Priority generation, team seats, and full export access.</p>
      </div>
    </section>
    <section id="faq" class="space-y-4">
      <h2 class="text-2xl font-semibold">Frequently Asked Questions</h2>
      <div class="p-4 rounded-xl bg-[#0F1117] border border-white/[0.08]">
        <div class="font-medium">Can I switch plans anytime?</div>
        <p class="text-sm text-zinc-400 mt-1">Yes, upgrade or downgrade whenever your project needs change.</p>
      </div>
      <div class="p-4 rounded-xl bg-[#0F1117] border border-white/[0.08]">
        <div class="font-medium">Do I own the generated code?</div>
        <p class="text-sm text-zinc-400 mt-1">100% of generated source code and assets belong to you.</p>
      </div>
    </section>
  </div>
  <div id="checkout-modal" class="hidden fixed inset-0 bg-black/70 items-center justify-center p-4">
    <div class="w-full max-w-md rounded-2xl bg-[#0F1117] border border-white/[0.08] p-6 space-y-4">
      <h3 class="text-lg font-semibold">Complete Purchase</h3>
      <p class="text-sm text-zinc-400">Enter your email to receive your license key instantly.</p>
      <input type="email" placeholder="founder@domain.com" class="w-full px-3.5 py-2 rounded-lg bg-[#161922] border border-white/[0.08] text-sm outline-none" />
      <div class="flex justify-end gap-2">
        <button id="close-checkout" type="button" class="px-4 py-2 rounded-lg bg-[#161922] text-sm">Cancel</button>
        <button type="button" class="px-4 py-2 rounded-lg bg-violet-600 text-sm font-medium">Confirm Order</button>
      </div>
    </div>
  </div>
  <script>
    const modal = document.getElementById("checkout-modal");
    document.getElementById("open-checkout")?.addEventListener("click", () => { modal.classList.remove("hidden"); modal.classList.add("flex"); });
    document.getElementById("close-checkout")?.addEventListener("click", () => { modal.classList.add("hidden"); modal.classList.remove("flex"); });
  </script>
</body>
</html>`
    },
    "auth-dashboard": {
      title: "zYDive Auth & Dashboard",
      html: `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Auth &amp; Workspace Dashboard</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#090A0F] text-zinc-100 antialiased min-h-screen p-6">
  <div class="max-w-5xl mx-auto grid lg:grid-cols-2 gap-8 items-start">
    <section class="p-6 rounded-2xl bg-[#0F1117] border border-white/[0.08] space-y-5">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-semibold">Sign In / Register</h2>
        <span class="text-xs px-2.5 py-1 rounded bg-[#161922] text-violet-300 border border-white/[0.08]">Supabase Ready</span>
      </div>
      <form id="auth-form" class="space-y-3">
        <input id="auth-email" type="email" required placeholder="you@example.com" class="w-full px-3.5 py-2.5 rounded-lg bg-[#161922] border border-white/[0.08] text-sm outline-none" />
        <input id="auth-password" type="password" required placeholder="Password" class="w-full px-3.5 py-2.5 rounded-lg bg-[#161922] border border-white/[0.08] text-sm outline-none" />
        <button type="submit" class="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-medium transition">Continue With Email</button>
      </form>
      <p id="auth-status" class="text-xs text-zinc-400">Connect SUPABASE_URL &amp; SUPABASE_ANON_KEY to enable live auth.</p>
    </section>
    <section class="p-6 rounded-2xl bg-[#0F1117] border border-white/[0.08] space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <div class="text-xs text-zinc-400">Active Profile</div>
          <h3 id="profile-name" class="text-lg font-semibold">Guest Member</h3>
        </div>
        <span class="px-3 py-1 rounded-full text-xs bg-violet-600/20 text-violet-300 border border-violet-500/30">Pro Tier</span>
      </div>
      <div class="p-4 rounded-xl bg-[#161922] border border-white/[0.08] text-xs font-mono text-zinc-300">
        // supabaseClient.ts snippet\nconst supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      </div>
    </section>
  </div>
  <script>
    document.getElementById("auth-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("auth-email")?.value || "Member";
      const el = document.getElementById("profile-name");
      if (el) el.textContent = email;
      const st = document.getElementById("auth-status");
      if (st) st.textContent = "Session preview loaded for " + email;
    });
  </script>
</body>
</html>`
    }
  };

  const chosen = templates[starterId] || templates["game-portal"];
  const indexPath = path.join(targetFolder, "index.html");
  fs.writeFileSync(indexPath, chosen.html, "utf8");
  ensureProjectRulesFile(targetFolder, "web");
  return { ok: true, folder: targetFolder, entryFile: "index.html", html: chosen.html };
}


// === 6A: ripgrep workspace search ===

export interface WorkspaceSearchHit {
  file: string;
  line: number;
  text: string;
}

export interface WorkspaceSearchResult {
  ok: boolean;
  code?: "RG_NOT_FOUND" | "RG_TIMEOUT" | "RG_ERROR" | "ABORTED";
  error?: string;
  hits?: WorkspaceSearchHit[];
  truncated?: boolean;
}

function resolveRgBinary(): string | null {
  const candidates: string[] = [];
  const plat = process.platform;
  const arch = process.arch;
  const binName = plat === "win32" ? "rg.exe" : "rg";
  if (app.isPackaged) {
    candidates.push(path.join(process.resourcesPath, "app.asar.unpacked", "node_modules", "@vscode", "ripgrep-" + plat + "-" + arch, "bin", binName));
    candidates.push(path.join(process.resourcesPath, "app.asar.unpacked", "node_modules", "@vscode", "ripgrep", "bin", binName));
  }
  candidates.push(path.join(process.cwd(), "node_modules", "@vscode", "ripgrep-" + plat + "-" + arch, "bin", binName));
  candidates.push(path.join(process.cwd(), "node_modules", "@vscode", "ripgrep", "bin", binName));
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function searchInWorkspace(
  rootDir: string,
  query: string,
  opts?: { glob?: string; maxResults?: number; signal?: AbortSignal }
): Promise<WorkspaceSearchResult> {
  try {
    assertSafeAbsolutePath(rootDir, "workspaceRoot");
  } catch (err) {
    return { ok: false, code: "RG_ERROR", error: err instanceof Error ? err.message : String(err) };
  }
  const q = String(query || "").trim();
  if (!q) return { ok: false, code: "RG_ERROR", error: "query is empty" };
  const maxResults = Math.min(Math.max(1, opts?.maxResults ?? 50), 200);
  const rgBin = resolveRgBinary();
  if (!rgBin) return { ok: false, code: "RG_NOT_FOUND", error: "ripgrep binary not found. Install @vscode/ripgrep-" + process.platform + "-" + process.arch + "." };
  const args: string[] = ["--json", "--max-count", String(maxResults)];
  if (opts?.glob) args.push("--glob", opts.glob);
  args.push(q, ".");
  return new Promise<WorkspaceSearchResult>((resolve) => {
    let settled = false;
    const finish = (r: WorkspaceSearchResult) => { if (!settled) { settled = true; resolve(r); } };
    let child: ReturnType<typeof spawn>;
    try { child = spawn(rgBin, args, { cwd: rootDir, windowsHide: true }); }
    catch (err) { finish({ ok: false, code: "RG_NOT_FOUND", error: err instanceof Error ? err.message : String(err) }); return; }
    const hits: WorkspaceSearchHit[] = [];
    let stderr = "";
    let truncated = false;
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* ignore */ }
      finish({ ok: false, code: "RG_TIMEOUT", error: "ripgrep timed out after 30s" });
    }, 30000);
    if (opts?.signal) {
      if (opts.signal.aborted) {
        clearTimeout(timer);
        try { child.kill(); } catch { /* ignore */ }
        finish({ ok: false, code: "ABORTED", error: "aborted" });
        return;
      }
      opts.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        try { child.kill(); } catch { /* ignore */ }
        finish({ ok: false, code: "ABORTED", error: "aborted" });
      });
    }
    let buf = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      buf += chunk.toString("utf8");
      let idx: number;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        try {
          const obj = JSON.parse(line) as { type?: string; data?: { path?: { text?: string }; line_number?: number; lines?: { text?: string } } };
          if (obj.type === "match" && obj.data?.path?.text != null) {
            if (hits.length >= maxResults) { truncated = true; continue; }
            hits.push({ file: obj.data.path.text.replace(/\\\\/g, "/"), line: obj.data.line_number ?? 0, text: (obj.data.lines?.text ?? "").trim().slice(0, 500) });
          }
        } catch { /* ignore malformed JSON line */ }
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    child.on("error", (err) => { clearTimeout(timer); finish({ ok: false, code: "RG_NOT_FOUND", error: err.message || "Failed to spawn ripgrep" }); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 || code === 1) { finish({ ok: true, hits, truncated }); }
      else { finish({ ok: false, code: "RG_ERROR", error: stderr.trim() || ("ripgrep exited with code " + code) }); }
    });
  });
}
