import fs from "fs";
import path from "path";
import { scanDirectoryTree, FileNode, writeWorkspaceFile } from "./fileSystem";

export interface CheckpointMeta {
  id: string;
  label: string;
  createdAt: string;
  fileCount: number;
}

function getCheckpointsDir(rootDir: string): string {
  return path.join(rootDir, ".zydive", "checkpoints");
}

function collectFiles(nodes: FileNode[], acc: string[] = []): string[] {
  for (const n of nodes) {
    if (n.isDirectory && n.children) collectFiles(n.children, acc);
    else if (!n.isDirectory) acc.push(n.relativePath);
  }
  return acc;
}

export function createCheckpoint(rootDir: string, label: string): CheckpointMeta {
  const id = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cpFolder = path.join(getCheckpointsDir(rootDir), id);
  fs.mkdirSync(cpFolder, { recursive: true });

  const tree = scanDirectoryTree(rootDir);
  const relFiles = collectFiles(tree);
  const snapshot: Record<string, string> = {};

  for (const rel of relFiles) {
    try {
      const full = path.join(rootDir, rel);
      const stat = fs.statSync(full);
      if (stat.size <= 512 * 1024) {
        snapshot[rel] = fs.readFileSync(full, "utf8");
      }
    } catch {
      // Ignore unreadable file
    }
  }

  const meta: CheckpointMeta = {
    id,
    label,
    createdAt: new Date().toISOString(),
    fileCount: Object.keys(snapshot).length,
  };

  fs.writeFileSync(path.join(cpFolder, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
  fs.writeFileSync(path.join(cpFolder, "snapshot.json"), JSON.stringify(snapshot), "utf8");

  return meta;
}

export function listCheckpoints(rootDir: string): CheckpointMeta[] {
  const base = getCheckpointsDir(rootDir);
  if (!fs.existsSync(base)) return [];
  const entries = fs.readdirSync(base, { withFileTypes: true });
  const list: CheckpointMeta[] = [];

  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const metaPath = path.join(base, e.name, "meta.json");
    if (fs.existsSync(metaPath)) {
      try {
        list.push(JSON.parse(fs.readFileSync(metaPath, "utf8")));
      } catch {
        // Skip corrupt meta
      }
    }
  }

  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function restoreCheckpoint(rootDir: string, checkpointId: string): boolean {
  const snapPath = path.join(getCheckpointsDir(rootDir), checkpointId, "snapshot.json");
  if (!fs.existsSync(snapPath)) return false;

  const snapshot = JSON.parse(fs.readFileSync(snapPath, "utf8")) as Record<string, string>;
  for (const [relPath, content] of Object.entries(snapshot)) {
    writeWorkspaceFile(rootDir, relPath, content);
  }
  return true;
}
