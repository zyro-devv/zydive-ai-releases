export type PermissionGateLevel = "auto-run" | "confirm" | "blocked";

export interface PermissionGateDecision {
  level: PermissionGateLevel;
  reason: string;
}

const BLOCKED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\b(format|diskpart|mkfs|shutdown|reboot)\b/i, reason: "System/disk destructive command blocked." },
  { re: /\brm\s+-rf\s+[/\\](\*|$)/i, reason: "Root filesystem wipe blocked." },
  { re: /\brd\s+\/s\s+\/q\s+[a-z]:\\?$/i, reason: "Drive root recursive delete blocked." },
  { re: /:()\s*\{\s*:\|:\s*&\s*\};:/, reason: "Fork bomb blocked." },
];

const CONFIRM_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\b(rm|rmdir|del|erase|remove-item)\b/i, reason: "File/folder deletion requires confirmation." },
  { re: /\bgit\s+(push|reset\s+--hard|clean|rebase)\b/i, reason: "Destructive or remote git action requires confirmation." },
  { re: /\b(npm|pnpm|yarn|pip|cargo|winget|choco)\s+(install|add|uninstall|remove|publish)\b/i, reason: "Package/system mutation requires confirmation." },
  { re: /\b(curl|irm|invoke-webrequest)\b.*\|\s*(sh|bash|pwsh|powershell|iex)\b/i, reason: "Piped remote script execution requires confirmation." },
];

export function evaluateTerminalPermission(command: string): PermissionGateDecision {
  const trimmed = String(command || "").trim();
  if (!trimmed) {
    return { level: "blocked", reason: "Empty command." };
  }

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.re.test(trimmed)) {
      return { level: "blocked", reason: rule.reason };
    }
  }

  for (const rule of CONFIRM_PATTERNS) {
    if (rule.re.test(trimmed)) {
      return { level: "confirm", reason: rule.reason };
    }
  }

  return { level: "auto-run", reason: "Read-only or standard dev command." };
}
