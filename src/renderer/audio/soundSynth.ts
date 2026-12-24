export type SoundCue = "startup" | "send" | "done" | "notify" | "error";

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") void audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(ctx: AudioContext, freq: number, startOffset: number, duration: number, type: OscillatorType, peakGain: number): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakGain), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSoundCue(cue: SoundCue, opts?: { muted?: boolean; volume?: number }): void {
  if (opts?.muted) return;
  const vol = Math.min(1, Math.max(0, opts?.volume ?? 0.35));
  if (vol <= 0.005) return;
  try {
    const ctx = getContext();
    if (!ctx) return;
    switch (cue) {
      case "startup":
        tone(ctx, 440, 0, 0.28, "sine", 0.14 * vol);
        tone(ctx, 554.37, 0.08, 0.32, "triangle", 0.11 * vol);
        tone(ctx, 659.25, 0.16, 0.45, "sine", 0.12 * vol);
        break;
      case "send":
        tone(ctx, 520, 0, 0.08, "sine", 0.12 * vol);
        break;
      case "done":
        tone(ctx, 659.25, 0, 0.14, "sine", 0.15 * vol);
        tone(ctx, 880, 0.09, 0.24, "sine", 0.14 * vol);
        break;
      case "notify":
        tone(ctx, 587.33, 0, 0.11, "triangle", 0.13 * vol);
        tone(ctx, 587.33, 0.16, 0.13, "triangle", 0.13 * vol);
        break;
      case "error":
        tone(ctx, 190, 0, 0.22, "sawtooth", 0.11 * vol);
        tone(ctx, 145, 0.09, 0.25, "sine", 0.14 * vol);
        break;
    }
  } catch {}
}
