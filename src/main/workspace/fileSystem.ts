import fs from "fs";
import path from "path";

export interface FileNode {
  name: string;
  relativePath: string;
  fullPath: string;
  isDirectory: boolean;
  children?: FileNode[];
}

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "dist-electron",
  "build",
  "__pycache__",
  ".zydive",
]);

export function resolveSafePath(rootDir: string, targetRelative: string): string {
  const normalizedRoot = path.resolve(rootDir);
  const cleaned = targetRelative.replace(/^[/\\]+/, "");
  const resolved = path.resolve(normalizedRoot, cleaned);
  if (!resolved.startsWith(normalizedRoot + path.sep) && resolved !== normalizedRoot) {
    throw new Error(`Neispravna ili nebezbjedna putanja fajla: ${targetRelative}`);
  }
  return resolved;
}

export function scanDirectoryTree(dirPath: string, rootDir = dirPath, depth = 0): FileNode[] {
  if (!fs.existsSync(dirPath) || depth > 8) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  const filtered = entries
    .filter((e) => !e.name.startsWith(".") || e.name === ".env.example")
    .filter((e) => !(e.isDirectory() && IGNORED_DIRS.has(e.name)))
    .sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

  return filtered.map((entry) => {
    const fullPath = path.join(dirPath, entry.name);
    const relativePath = path.relative(rootDir, fullPath).replace(/\\/g, "/");
    if (entry.isDirectory()) {
      return {
        name: entry.name,
        relativePath,
        fullPath,
        isDirectory: true,
        children: scanDirectoryTree(fullPath, rootDir, depth + 1),
      };
    }
    return {
      name: entry.name,
      relativePath,
      fullPath,
      isDirectory: false,
    };
  });
}

export function readWorkspaceFile(rootDir: string, relativePath: string): string {
  const fullPath = resolveSafePath(rootDir, relativePath);
  return fs.readFileSync(fullPath, "utf8");
}

export function writeWorkspaceFile(rootDir: string, relativePath: string, content: string): void {
  const fullPath = resolveSafePath(rootDir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
}

export function deleteWorkspaceFile(rootDir: string, relativePath: string): void {
  const fullPath = resolveSafePath(rootDir, relativePath);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}
