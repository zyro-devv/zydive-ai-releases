import fs from "fs";
import path from "path";
import { scanDirectoryTree, FileNode } from "./fileSystem";

const CODE_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".lua", ".luau", ".cs", ".py", ".cpp", ".c", ".h", ".hpp",
  ".java", ".html", ".css", ".scss", ".json", ".sql", ".md", ".yaml", ".yml", ".toml", ".fxmanifest",
]);

const SYMBOL_EXTS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".lua", ".luau", ".cs", ".py", ".cpp", ".c", ".h", ".hpp", ".java",
]);

const MAX_FILE_BYTES = 32 * 1024;
const MAX_TOTAL_CONTEXT_CHARS = 18000;

export interface IndexedFileInfo {
  relativePath: string;
  symbols: string[];
  events: string[];
  deps: string[];
}

function flattenFiles(nodes: FileNode[], acc: FileNode[] = []): FileNode[] {
  for (const n of nodes) {
    if (n.isDirectory && n.children) {
      flattenFiles(n.children, acc);
    } else if (!n.isDirectory) {
      acc.push(n);
    }
  }
  return acc;
}

function extractFileSymbols(content: string): { symbols: string[]; events: string[] } {
  const lines = content.split(/\r?\n/);
  const symbols: string[] = [];
  const events: string[] = [];

  const symbolPatterns: RegExp[] = [
    /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/,
    /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z0-9_]+)\s*=\s*(?:async\s*)?\(/,
    /^\s*(?:export\s+)?class\s+([A-Za-z0-9_]+)/,
    /^\s*(?:export\s+)?interface\s+([A-Za-z0-9_]+)/,
    /^\s*(?:local\s+)?function\s+([A-Za-z0-9_.:]+)/,
    /^\s*(?:public|private|protected|internal)\s+(?:static\s+)?(?:async\s+)?[A-Za-z0-9_<>\[\]]+\s+([A-Za-z0-9_]+)\s*\(/,
    /^\s*def\s+([A-Za-z0-9_]+)\s*\(/,
  ];

  const eventRegex =
    /(?:RegisterNetEvent|AddEventHandler|TriggerServerEvent|TriggerClientEvent|OnServerEvent|OnClientEvent)\s*\(\s*["']([^"']+)["']/g;

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];

    if (symbols.length < 16) {
      for (const rx of symbolPatterns) {
        const m = ln.match(rx);
        if (m && m[1] && !symbols.includes(m[1])) {
          symbols.push(m[1]);
          break;
        }
      }
    }

    let em: RegExpExecArray | null;
    while ((em = eventRegex.exec(ln)) !== null) {
      const evName = (em[1] || "").trim();
      if (evName && !events.includes(evName) && events.length < 12) {
        events.push(evName);
      }
    }

    if (symbols.length >= 16 && events.length >= 12) break;
  }

  return { symbols, events };
}

function extractFileDependencies(content: string): string[] {
  const deps: string[] = [];
  const patterns: RegExp[] = [
    /from\s+["']([^"']+)["']/g,
    /require\s*\(\s*["']([^"']+)["']\s*\)/g,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
    /(?:src|href)\s*=\s*["']([^"']+)["']/gi,
  ];

  for (const rx of patterns) {
    let m: RegExpExecArray | null;
    while ((m = rx.exec(content)) !== null) {
      const target = (m[1] || "").trim();
      if (!target || target.startsWith("http://") || target.startsWith("https://") || target.startsWith("#")) {
        continue;
      }
      if (!deps.includes(target) && deps.length < 16) {
        deps.push(target);
      }
    }
  }

  return deps;
}

export function indexWorkspaceFiles(rootDir: string, maxFiles = 80): IndexedFileInfo[] {
  if (!rootDir || !fs.existsSync(rootDir)) return [];
  const tree = scanDirectoryTree(rootDir);
  const allFiles = flattenFiles(tree).filter((f) =>
    CODE_EXTENSIONS.has(path.extname(f.name).toLowerCase())
  );

  const indexed: IndexedFileInfo[] = [];
  for (const f of allFiles.slice(0, maxFiles)) {
    try {
      const stat = fs.statSync(f.fullPath);
      if (stat.size > MAX_FILE_BYTES) continue;
      const content = fs.readFileSync(f.fullPath, "utf8");
      const ext = path.extname(f.name).toLowerCase();
      const { symbols, events } = SYMBOL_EXTS.has(ext)
        ? extractFileSymbols(content)
        : { symbols: [], events: [] };
      const deps = extractFileDependencies(content);
      if (symbols.length > 0 || events.length > 0 || deps.length > 0) {
        indexed.push({
          relativePath: f.relativePath,
          symbols,
          events,
          deps,
        });
      }
    } catch {
      // Ignorisi necitljive fajlove
    }
  }

  return indexed;
}

export function buildDependencyGraphSummary(rootDir: string, maxFiles = 80): string {
  const indexed = indexWorkspaceFiles(rootDir, maxFiles);
  if (indexed.length === 0) return "";

  const lines: string[] = [];
  let totalChars = 0;

  for (const item of indexed) {
    const parts: string[] = [];
    if (item.deps.length > 0) parts.push(`deps=[${item.deps.slice(0, 6).join(", ")}]`);
    if (item.events.length > 0) parts.push(`events=[${item.events.slice(0, 6).join(", ")}]`);
    if (parts.length === 0) continue;

    const line = `- ${item.relativePath}: ${parts.join(" | ")}`;
    if (totalChars + line.length > 4500) break;
    lines.push(line);
    totalChars += line.length;
  }

  return lines.length > 0 ? `[DEPENDENCY & EVENT GRAPH]\n${lines.join("\n")}` : "";
}

export function buildSymbolIndexSummary(rootDir: string, maxFiles = 60): string {
  const indexed = indexWorkspaceFiles(rootDir, maxFiles);
  if (indexed.length === 0) return "";

  const lines: string[] = [];
  let totalChars = 0;

  for (const item of indexed) {
    if (item.symbols.length === 0) continue;
    const entry = `- ${item.relativePath}: ${item.symbols.join(", ")}`;
    if (totalChars + entry.length > 5000) break;
    lines.push(entry);
    totalChars += entry.length;
  }

  return lines.length > 0 ? `[SYMBOL & EVENT MAP]\n${lines.join("\n")}` : "";
}

export function buildProjectContext(
  rootDir: string,
  mentionedFiles: string[] = [],
  queryPrompt = ""
): string {
  if (!rootDir || !fs.existsSync(rootDir)) return "";

  const tree = scanDirectoryTree(rootDir);
  const allFiles = flattenFiles(tree);
  const treeLines = allFiles.map((f) => `- ${f.relativePath}`).slice(0, 120);

  const sections: string[] = [
    `[PROJECT ROOT: ${rootDir}]`,
    `[PROJECT FILE TREE]\n${treeLines.join("\n")}`,
  ];

  const symbolMap = buildSymbolIndexSummary(rootDir);
  if (symbolMap) {
    sections.push(symbolMap);
  }

  const depGraph = buildDependencyGraphSummary(rootDir);
  if (depGraph) {
    sections.push(depGraph);
  }

  let usedChars = sections.join("\n\n").length;

  const normalizedMentions = new Set(mentionedFiles.map((m) => m.replace(/\\/g, "/").toLowerCase()));
  const tokens = queryPrompt
    .toLowerCase()
    .split(/[^a-z0-9_]+/i)
    .filter((t) => t.length >= 3);

  const scored = allFiles
    .filter((f) => CODE_EXTENSIONS.has(path.extname(f.name).toLowerCase()))
    .map((f) => {
      const relLower = f.relativePath.toLowerCase();
      const baseLower = f.name.toLowerCase();
      let score = 0;
      if (normalizedMentions.has(relLower)) score += 100;
      if (queryPrompt.toLowerCase().includes(relLower) || queryPrompt.toLowerCase().includes(baseLower)) {
        score += 25;
      }
      for (const tok of tokens.slice(0, 12)) {
        if (relLower.includes(tok)) score += 6;
      }
      if (/^(index|main|app|server|client|fxmanifest)\./i.test(baseLower)) score += 2;
      return { file: f, score };
    });

  scored.sort((a, b) => b.score - a.score);

  for (const entry of scored) {
    const file = entry.file;
    try {
      const stat = fs.statSync(file.fullPath);
      if (stat.size > MAX_FILE_BYTES) continue;
      const content = fs.readFileSync(file.fullPath, "utf8");
      const block = `--- FILE: ${file.relativePath} ---\n${content}`;
      if (usedChars + block.length > MAX_TOTAL_CONTEXT_CHARS) break;
      sections.push(block);
      usedChars += block.length;
    } catch {
      // Preskoci necitljive fajlove
    }
  }

  return sections.join("\n\n");
}