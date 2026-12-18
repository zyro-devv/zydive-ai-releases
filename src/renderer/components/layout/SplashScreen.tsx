const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "2.1.0";
import React, { useEffect, useState } from "react";

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [phase, setPhase] = useState<"loading" | "reveal" | "exit">("loading");
  const [progress, setProgress] = useState<number>(12);

  useEffect(() => {
    const p1 = setTimeout(() => setProgress(54), 160);
    const p2 = setTimeout(() => {
      setProgress(100);
      setPhase("reveal");
    }, 520);
    const p3 = setTimeout(() => setPhase("exit"), 1450);
    const p4 = setTimeout(() => onFinish(), 1850);

    return () => {
      clearTimeout(p1);
      clearTimeout(p2);
      clearTimeout(p3);
      clearTimeout(p4);
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#090a0d] text-white select-none transition-all duration-400 ${
        phase === "exit" ? "opacity-0 scale-[1.03] pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Subtle monochrome ambient glow */}
      <div
        className="pointer-events-none absolute w-72 h-72 rounded-full blur-3xl transition-all duration-700"
        style={{
          background:
            phase === "reveal"
              ? "radial-gradient(circle, rgba(255,255,255,0.14) 0%, rgba(161,161,170,0.04) 55%, transparent 75%)"
              : "radial-gradient(circle, rgba(255,255,255,0.06) 0%, transparent 70%)",
        }}
      />

      {/* Animated Logo + Brand Name */}
      <div className="relative flex flex-col items-center gap-4">
        <div
          className={`relative flex items-center justify-center w-24 h-24 rounded-2xl border transition-all duration-700 ${
            phase === "reveal"
              ? "border-white/35 bg-zinc-900/90 scale-105 shadow-[0_0_45px_rgba(255,255,255,0.14)]"
              : "border-white/[0.07] bg-zinc-950/80 scale-95"
          }`}
        >
          <span
            className={`absolute inset-0 rounded-2xl border border-white/20 transition-all duration-1000 ${
              phase === "reveal" ? "scale-115 opacity-0" : "scale-100 opacity-60 animate-pulse"
            }`}
          />
          <img
            src="./zydive_logo.png"
            alt="zYDive AI"
            className={`w-14 h-14 object-contain mix-blend-lighten transition-all duration-700 ${
              phase === "reveal"
                ? "opacity-100 scale-100 brightness-125 drop-shadow-[0_0_14px_rgba(255,255,255,0.45)]"
                : "opacity-70 scale-90"
            }`}
          />
        </div>

        <div className="flex flex-col items-center gap-1 overflow-hidden">
          <div
            className={`flex items-center gap-2 transition-all duration-700 ${
              phase === "reveal"
                ? "opacity-100 translate-y-0 tracking-[0.22em]"
                : "opacity-45 translate-y-2 tracking-[0.14em]"
            }`}
          >
            <span className="text-2xl font-bold bg-gradient-to-r from-zinc-400 via-white to-zinc-300 bg-clip-text text-transparent">
              zYDive AI
            </span>
          </div>
          <span
            className={`text-[11px] uppercase tracking-[0.28em] transition-all duration-500 ${
              phase === "reveal" ? "text-zinc-300 opacity-100" : "text-zinc-500 opacity-75"
            }`}
          >
            {phase === "reveal" ? "Studio Ready" : "Initializing Workspace"}
          </span>
        </div>
      </div>

      {/* Slim monochrome loading bar */}
      <div className="mt-8 w-44 h-[2px] bg-zinc-800/90 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-zinc-500 via-white to-zinc-200 transition-all duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
