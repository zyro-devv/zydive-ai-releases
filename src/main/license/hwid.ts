import { execSync } from "child_process";
import crypto from "crypto";

function safeExec(cmd: string): string {
  try {
    return execSync(cmd, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 4000,
      windowsHide: true,
    }).trim();
  } catch {
    return "";
  }
}

function getMachineGuid(): string {
  const raw = safeExec(
    'reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid'
  );
  const m = raw.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
  return m?.[1]?.trim() || "";
}

function getBaseboardUuid(): string {
  const raw = safeExec("wmic csproduct get uuid");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^uuid$/i.test(l));
  const uuid = lines[0] || "";
  if (!uuid || /^ffffffff/i.test(uuid) || /^00000000/i.test(uuid)) return "";
  return uuid;
}

function getCpuId(): string {
  const raw = safeExec("wmic cpu get ProcessorId");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^processorid$/i.test(l));
  return lines[0] || "";
}

function getDiskSerial(): string {
  const raw = safeExec("wmic diskdrive get SerialNumber");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^serialnumber$/i.test(l));
  return lines[0] || "";
}

/**
 * Stabilan HWID — isključivo hardverski identifikatori.
 * Nema hostname, MAC, IP, ni mrežnih adaptera (VPN/Wi-Fi promene ne utiču).
 * Redosled: MachineGuid (Registry) + UUID matične + CPU ID + serijski broj diska.
 */
export function getMachineHwid(): string {
  const parts = [
    getMachineGuid(),
    getBaseboardUuid(),
    getCpuId(),
    getDiskSerial(),
  ].filter(Boolean);

  if (parts.length === 0) {
    // Apsolutni fallback — samo arhitektura, bez mrežnih podataka
    parts.push(`arch:${process.arch}`);
  }

  return crypto
    .createHash("sha256")
    .update(parts.join("|"))
    .digest("hex")
    .slice(0, 32)
    .toUpperCase();
}
