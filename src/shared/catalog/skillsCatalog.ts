export interface SkillProfile {
  id: string;
  name: string;
  category: "Frontend" | "Game Dev" | "Security" | "Marketing";
  description: string;
  systemAppend: string;
}

export const SKILLS_CATALOG: SkillProfile[] = [
  {
    id: "frontend-linear-ui",
    name: "Frontend / Linear-UI Design",
    category: "Frontend",
    description: "Dark hairline borders, crisp 8px spacing, high-contrast typography, zero generic templates.",
    systemAppend:
      "SKILL [Frontend / Linear-UI]: Use restrained dark surfaces, hairline borders, 8px spacing rhythm, crisp typography, accessible contrast, and complete responsive states. Avoid bloated dependencies and placeholder copy.",
  },
  {
    id: "luau-fivem-optimizer",
    name: "Luau / FiveM Optimizer (0.00ms)",
    category: "Game Dev",
    description: "Strict local variables, event validation, anti-cheat guards, and minimal tick overhead.",
    systemAppend:
      "SKILL [Luau / FiveM Optimizer]: Always use `local`, avoid unnecessary `Wait(0)` loops (target 0.00ms idle resmon), validate every server event payload and distance/permission server-side, and guard against nil/re-entry.",
  },
  {
    id: "unity-csharp-architect",
    name: "Unity C# Architect",
    category: "Game Dev",
    description: "Cached component references, non-blocking async, clean OOP, and safe lifecycle cleanup.",
    systemAppend:
      "SKILL [Unity C# Architect]: Cache GetComponent lookups in Awake/Start, avoid allocations in Update loops, keep async/await non-blocking, unsubscribe events in OnDisable/OnDestroy, and ship complete compilable scripts.",
  },
  {
    id: "security-diff-reviewer",
    name: "Security & Diff Reviewer",
    category: "Security",
    description: "Minimal surgical diffs, path-traversal guards, input validation, and no silent catches.",
    systemAppend:
      "SKILL [Security & Diff Reviewer]: Check path traversal, shell injection, SQL injection, missing auth/permission gates, unhandled promise rejections, and dead code. Prefer minimal, reversible diffs with clear error codes.",
  },
  {
    id: "marketing-copy",
    name: "Marketing / Landing Copy",
    category: "Marketing",
    description: "Direct benefit-led headlines, crisp feature bullets, and conversion-focused CTAs.",
    systemAppend:
      "SKILL [Marketing Copy]: Write punchy, concrete, benefit-driven copy without filler phrases. Lead with the core outcome, back claims with real specifics, and keep CTAs clear and actionable.",
  },
];