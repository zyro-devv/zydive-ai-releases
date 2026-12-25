export function toText(x: unknown): string {
  if (x == null) return "";
  if (typeof x === "string") return x;
  if (typeof x !== "object") return String(x);
  const o = x as Record<string, unknown>;
  for (const k of ["label", "message", "step", "error", "text"]) {
    if (o[k] != null && o[k] !== x) return toText(o[k]);
  }
  try { return JSON.stringify(x); } catch { return "Greška"; }
}
