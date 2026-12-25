import React, { useState } from "react";
import { ChevronRight, Search, Sparkles } from "lucide-react";
import { MCP_CATALOG, McpCatalogPreset } from "../../../shared/catalog/mcpCatalog";
import { SKILLS_CATALOG } from "../../../shared/catalog/skillsCatalog";
import { BrandIcon } from "../icons/BrandIcon";

const FILTERS = ["All", "Connectors", "Engines", "Skills"] as const;
const BLURBS: Record<string, string> = {
  "roblox-studio": "Edit Luau scripts and Workspace objects in Roblox Studio.",
  unity: "Work with scenes, scripts and assets in the Unity editor.",
  godot: "Read and change Godot scenes and scripts.",
  "unreal-engine": "Automate the Unreal Editor and its project assets.",
  "fivem-sql": "Query and manage your FiveM server database.",
  blender: "Create and edit 3D scenes in Blender.",
  sculta: "Generate and edit 3D models with Sculta.",
  figma: "Bring Figma frames and design values into your code.",
  supabase: "Manage your Supabase database and project.",
  playwright: "Drive a browser to test your web app.",
  "frontend-linear-ui": "Calm, consistent interface design.",
  "luau-fivem-optimizer": "Faster, lighter Luau and FiveM scripts.",
  "unity-csharp-architect": "Well-structured C# for Unity projects.",
  "security-diff-reviewer": "Checks code changes for security risks.",
  "marketing-copy": "Clear product and launch copy.",
};

interface Props {
  servers: Array<{ name: string; command: string; connected: boolean; toolsCount: number; error?: string }>;
  toolsCount: number;
  configText: string;
  onConfigChange: (v: string) => void;
  onAdd: (p: McpCatalogPreset) => void;
  onSave: () => void;
  onReload: () => void;
  busy: boolean;
  notice: string;
}

export const PluginHub: React.FC<Props> = (p) => {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [query, setQuery] = useState("");
  const [advanced, setAdvanced] = useState(false);

  let configured: string[] = [];
  try {
    configured = Object.keys(JSON.parse(p.configText || "{}").mcpServers || {});
  } catch {
    // Invalid JSON is reported when saving
  }

  const items = [
    ...MCP_CATALOG.map((preset) => ({
      id: preset.id,
      name: preset.name,
      kind: preset.category === "Game Engines" ? "Engines" : "Connectors",
      preset: preset as McpCatalogPreset | undefined,
    })),
    ...SKILLS_CATALOG.map((s) => ({ id: s.id, name: s.name.replace(/\s*\(.*\)$/, ""), kind: "Skills", preset: undefined })),
  ].filter(
    (i) =>
      (filter === "All" || i.kind === filter) &&
      `${i.name} ${BLURBS[i.id] ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg ${filter === f ? "bg-studio-elevated text-white" : "text-zinc-400 hover:text-white"}`}>
              {f}
            </button>
          ))}
        </div>
        <label className="zd-card flex items-center gap-2 px-3 py-2 w-64">
          <Search className="w-3.5 h-3.5 text-zinc-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search plugins" className="bg-transparent outline-none flex-1 text-zinc-100" />
        </label>
      </div>

      {items.length === 0 && <p className="text-zinc-500">No plugins match. Try another search or filter.</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((item) => {
          const server = p.servers.find((s) => s.name === item.id);
          const added = configured.includes(item.id);
          return (
            <div key={item.id} className="zd-card flex items-center gap-3 p-4">
              <div className="w-10 h-10 shrink-0 grid place-items-center rounded-lg bg-studio-elevated text-zinc-100">
                {item.preset ? <BrandIcon id={item.id} className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-zinc-100">{item.name}</div>
                <p className="text-zinc-400 leading-snug">{BLURBS[item.id]}</p>
                {added && (
                  <p className="text-[11px] text-zinc-500">{server ? (server.connected ? "Installed, connected" : "Installed, not connected") : "Added, not saved yet"}</p>
                )}
                {!added && item.preset?.requiresExternalInstall && <p className="text-[11px] text-zinc-500">Needs the app or its helper installed</p>}
              </div>
              {!item.preset ? (
                <span className="text-zinc-500 shrink-0">Built in</span>
              ) : (
                <button type="button" className="zd-btn shrink-0" onClick={() => (added ? setAdvanced(true) : p.onAdd(item.preset!))}>
                  {added ? "Configure" : "Add"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span role="status" className="text-zinc-400">{p.notice}</span>
        <button type="button" className="zd-btn shrink-0" disabled={p.busy} onClick={p.onSave}>Save and connect</button>
      </div>

      <div className="zd-card">
        <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)} className="w-full flex items-center gap-2 p-3 text-zinc-300">
          <ChevronRight className={`w-3.5 h-3.5 ${advanced ? "rotate-90" : ""}`} />
          Advanced: MCP servers and JSON
        </button>
        {advanced && (
          <div className="p-4 pt-0 space-y-3">
            <div className="flex items-center justify-between text-zinc-500">
              <span>Studio Bridge 127.0.0.1:48123, {p.toolsCount} tools available</span>
              <button type="button" className="zd-btn" disabled={p.busy} onClick={p.onReload}>Reload</button>
            </div>
            {p.servers.map((s) => (
              <div key={s.name} className="flex justify-between gap-3">
                <span className="text-zinc-200">{s.name} <span className="text-zinc-500">{s.command}</span></span>
                <span className="text-zinc-400 truncate">{s.connected ? `${s.toolsCount} tools` : s.error || "Not connected"}</span>
              </div>
            ))}
            <textarea aria-label="MCP configuration JSON" value={p.configText} onChange={(e) => p.onConfigChange(e.target.value)} rows={10} spellCheck={false}
              className="w-full rounded-lg bg-studio-bg border border-studio-border p-3 font-mono text-[11px] text-zinc-100" />
          </div>
        )}
      </div>
    </div>
  );
};
