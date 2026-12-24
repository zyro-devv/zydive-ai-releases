import React, { useEffect, useState } from "react";

interface IntroOverlayProps {
  visible: boolean;
  onDismiss: () => void;
}

const STORAGE_KEY = "zydive_intro_seen_v3";

export function hasSeenIntro(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // ignore storage quota errors
  }
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({ visible, onDismiss }) => {
  const [exiting, setExiting] = useState(false);

  const finish = () => {
    if (exiting) return;
    setExiting(true);
    markIntroSeen();
    window.setTimeout(() => {
      onDismiss();
    }, 240);
  };

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(finish, 2600);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="zYDive AI Intro"
      onClick={finish}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#090a0d] transition-opacity duration-200 ${
        exiting ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-4 select-none px-6 text-center">
        <svg
          width="72"
          height="72"
          viewBox="0 0 72 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="text-indigo-400"
        >
          <rect x="6" y="6" width="60" height="60" rx="16" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
          <path d="M22 24H50L22 48H50" stroke="#f4f4f5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="50" cy="24" r="3" fill="#818cf8" />
        </svg>
        <div className="space-y-1">
          <div className="text-lg font-semibold tracking-tight text-zinc-100">zYDive AI Studio</div>
          <div className="text-xs text-zinc-400">Click, press Enter or Space to continue</div>
        </div>
      </div>
    </div>
  );
};
