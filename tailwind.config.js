/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/renderer/**/*.{html,ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        studio: {
          bg: "rgb(var(--s-bg, 9 9 11) / <alpha-value>)",
          surface: "rgb(var(--s-surface, 17 17 20) / <alpha-value>)",
          elevated: "rgb(var(--s-elevated, 24 24 28) / <alpha-value>)",
          border: "rgb(var(--s-border, 39 39 42) / <alpha-value>)",
          accent: "rgb(var(--s-accent, 99 102 241) / <alpha-value>)",
          accentGlow: "#818cf8",
          hairline: "rgba(255, 255, 255, 0.06)",
          muted: "#71717a",
          accentSoft: "rgba(99, 102, 241, 0.12)",
          success: "#10b981",
          danger: "#ef4444",
          warning: "#f59e0b",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "Consolas", "monospace"],
      },
      boxShadow: {
        glow: "0 0 25px -5px rgba(99, 102, 241, 0.28)",
        panel: "0 10px 30px -10px rgba(0, 0, 0, 0.65)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "fade-in": "fadeIn 0.2s ease-out",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
