import React from "react";
import {
  Terminal,
  Code2,
  Cpu,
  Globe,
  Braces,
  Database,
  FolderOpen,
} from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

interface TemplateItem {
  id: string;
  title: string;
  desc: string;
  stack: string;
  prompt: string;
  icon: React.ReactNode;
}

const TEMPLATES: TemplateItem[] = [
  {
    id: "lua",
    title: "Lua Script (Roblox / FiveM / Standalone)",
    desc: "Generate complete Lua or Luau scripts — just specify Roblox, FiveM, or standalone.",
    stack: "lua",
    prompt:
      "Write a clean, well-structured Lua script (specify whether it targets Roblox Luau, FiveM, or standalone Lua) with clear comments and error handling:",
    icon: <Terminal className="w-4 h-4 text-zinc-200" />,
  },
  {
    id: "csharp",
    title: "C# Script (Unity / .NET)",
    desc: "Complete C# classes, Unity MonoBehaviours, controllers, and clean architecture.",
    stack: "csharp",
    prompt:
      "Create a well-structured C# class/script following clean architecture and clear naming conventions:",
    icon: <Code2 className="w-4 h-4 text-zinc-200" />,
  },
  {
    id: "cpp",
    title: "C++ / C System",
    desc: "Modern C++20 / C17 modules, headers, memory-safe logic, and utilities.",
    stack: "cpp",
    prompt:
      "Implement a modern, memory-safe C++ / C module with clean headers, edge-case checks, and clear build notes:",
    icon: <Cpu className="w-4 h-4 text-zinc-200" />,
  },
  {
    id: "web",
    title: "Web App & Live Preview",
    desc: "Responsive HTML5 + Tailwind/CSS + JS with instant live rendering in Preview tab.",
    stack: "web",
    prompt:
      "Build a responsive, modern web interface with clean semantic markup, styling, and interactive behavior:",
    icon: <Globe className="w-4 h-4 text-zinc-200" />,
  },
  {
    id: "python",
    title: "Python Automation & Bots",
    desc: "Clean Python 3.11+ scripts, Discord bots, APIs, and CLI tools.",
    stack: "python",
    prompt:
      "Write a clean, type-annotated Python 3.11+ script with modular structure, configuration handling, and error logging:",
    icon: <Braces className="w-4 h-4 text-zinc-200" />,
  },
  {
    id: "api-db",
    title: "Backend API & Database",
    desc: "REST/WebSocket APIs, SQL/NoSQL schemas, auth, and clean service layers.",
    stack: "backend",
    prompt:
      "Design and implement a clean, modular backend API and database schema with validation, error handling, and clear documentation:",
    icon: <Database className="w-4 h-4 text-zinc-200" />,
  },
];

interface WelcomeTemplatesProps {
  onPickTemplate: (stack: string, prompt: string) => void;
}

export const WelcomeTemplates: React.FC<WelcomeTemplatesProps> = ({ onPickTemplate }) => {
  const { workspaceRoot, setWorkspace, t } = useStudioStore();

  const handleOpenFolder = async () => {
    const res = await window.zydive.selectFolder();
    if (res) {
      setWorkspace(res.folder, res.tree, res.checkpoints);
    }
  };

  return (
    <div className="h-full w-full flex flex-col items-center justify-center px-5 py-3 overflow-y-auto">
      <div className="max-w-3xl w-full space-y-3.5 animate-fade-in">
        <div className="text-center space-y-1.5">
          <img
            src="./zydive_logo.png"
            alt="zYDive AI"
            className="w-16 h-16 mx-auto object-contain mb-2"
          />
          <h2 className="text-xl font-semibold tracking-tight text-white">
            Start Building with zYDive AI
          </h2>
          <p className="text-xs text-zinc-400 max-w-lg mx-auto">
            {workspaceRoot ? `Active folder: ${workspaceRoot}` : t("noWorkspace")}
          </p>
          {!workspaceRoot && (
            <button
              type="button"
              onClick={handleOpenFolder}
              className="mt-1.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-xs font-medium text-white transition"
            >
              <FolderOpen className="w-3.5 h-3.5 text-zinc-200" />
              <span>{t("openFolder")}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onPickTemplate(tpl.stack, tpl.prompt)}
              className="group text-left p-3.5 rounded-2xl bg-studio-surface/90 hover:bg-studio-elevated border border-studio-border hover:border-zinc-500/50 transition shadow-sm"
            >
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-7 h-7 rounded-lg bg-studio-bg border border-studio-border flex items-center justify-center group-hover:scale-105 transition shrink-0">
                  {tpl.icon}
                </div>
                <div className="text-xs font-semibold text-white truncate transition">
                  {tpl.title}
                </div>
              </div>
              <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">{tpl.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};