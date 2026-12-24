import fs from "fs";
import path from "path";

export interface ProjectMemoryResult {
  sources: string[];
  content: string;
  truncated: boolean;
}

const CANDIDATE_FILES = [
  ".zydive/rules.md",
  "AGENTS.md",
  ".zydiverules",
];

const MAX_CHARS = 8000;

export function loadProjectMemory(folder: string, maxChars = MAX_CHARS): ProjectMemoryResult {
  const resolved = path.resolve(folder);
  const sources: string[] = [];
  const chunks: string[] = [];
  let total = 0;
  let truncated = false;

  for (const rel of CANDIDATE_FILES) {
    const full = path.resolve(resolved, rel);
    if (!full.startsWith(resolved + path.sep) && full !== resolved) continue;
    if (!fs.existsSync(full)) continue;

    try {
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;
      const raw = fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n").trim();
      if (!raw) continue;

      const remaining = maxChars - total;
      if (remaining <= 0) {
        truncated = true;
        break;
      }

      const slice = raw.length > remaining ? raw.slice(0, remaining) : raw;
      if (raw.length > remaining) truncated = true;

      sources.push(rel);
      chunks.push(`[PROJECT MEMORY: ${rel}]\n${slice}`);
      total += slice.length;
    } catch {
      // ignore unreadable rules file
    }
  }

  return {
    sources,
    content: chunks.join("\n\n"),
    truncated,
  };
}
