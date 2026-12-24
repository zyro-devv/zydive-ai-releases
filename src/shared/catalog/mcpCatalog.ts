export type McpCategory = "Game Engines" | "3D & Design" | "Engineering & Core";

export interface McpCatalogPreset {
  id: string;
  name: string;
  category: McpCategory;
  description: string;
  command: string;
  args: string[];
  requiresExternalInstall: boolean;
  licenseNote?: string;
  docsUrl: string;
}

export const MCP_CATEGORIES: McpCategory[] = [
  "Game Engines",
  "3D & Design",
  "Engineering & Core",
];

export const MCP_CATALOG: McpCatalogPreset[] = [
  {
    id: "roblox-studio",
    name: "Roblox Studio",
    category: "Game Engines",
    description: "Official Studio MCP / local bridge for Luau scripts, RemoteEvents, and Workspace instances.",
    command: "roblox-studio-mcp",
    args: [],
    requiresExternalInstall: true,
    docsUrl: "https://create.roblox.com/docs/studio",
  },
  {
    id: "unity",
    name: "Unity",
    category: "Game Engines",
    description: "Create/edit GameObjects, C# scripts, prefabs, and run EditMode/PlayMode checks.",
    command: "npx",
    args: ["-y", "unity-mcp"],
    requiresExternalInstall: true,
    docsUrl: "https://unity.com/",
  },
  {
    id: "godot",
    name: "Godot 4",
    category: "Game Engines",
    description: "Inspect scenes/nodes, write GDScript or C#, launch previews, and read debug logs.",
    command: "npx",
    args: ["-y", "@coding-solo/godot-mcp"],
    requiresExternalInstall: true,
    docsUrl: "https://godotengine.org/",
  },
  {
    id: "unreal-engine",
    name: "Unreal Engine 5",
    category: "Game Engines",
    description: "Manage actors, materials, Blueprints, and in-editor Python automation (external plugin).",
    command: "npx",
    args: ["-y", "unreal-mcp"],
    requiresExternalInstall: true,
    docsUrl: "https://www.unrealengine.com/",
  },
  {
    id: "fivem-sql",
    name: "FiveM / SQL",
    category: "Game Engines",
    description: "Local filesystem + terminal workflow for fxmanifest.lua, Lua/NUI resources, and SQL schemas.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem"],
    requiresExternalInstall: false,
    docsUrl: "https://docs.fivem.net/",
  },
  {
    id: "blender",
    name: "Blender",
    category: "3D & Design",
    description: "Generate and modify 3D meshes, materials, lighting, and renders via Blender Python MCP.",
    command: "uvx",
    args: ["mcp-for-blender"],
    requiresExternalInstall: true,
    docsUrl: "https://www.blender.org/",
  },
  {
    id: "sculta",
    name: "Sculta 3D",
    category: "3D & Design",
    description: "Lightweight Rust B-rep/CAD modeling sidecar exporting .gltf / .step (external binary).",
    command: "sculta",
    args: ["--mcp"],
    requiresExternalInstall: true,
    licenseNote: "External GPL-3.0 sidecar - not bundled in installer.",
    docsUrl: "https://github.com/wrong-nebula/sculta",
  },
  {
    id: "figma",
    name: "Figma",
    category: "3D & Design",
    description: "Pull layout tokens, components, and UI specs directly into React/Tailwind code.",
    command: "npx",
    args: ["-y", "figma-mcp"],
    requiresExternalInstall: true,
    docsUrl: "https://www.figma.com/",
  },
  {
    id: "supabase",
    name: "Supabase",
    category: "Engineering & Core",
    description: "Manage Postgres tables, migrations, RLS policies, and edge functions from chat.",
    command: "npx",
    args: ["-y", "@supabase/mcp-server-supabase"],
    requiresExternalInstall: true,
    docsUrl: "https://supabase.com/docs",
  },
  {
    id: "playwright",
    name: "Playwright",
    category: "Engineering & Core",
    description: "Open web previews in a headless browser, capture screenshots, and verify UI flows.",
    command: "npx",
    args: ["-y", "@playwright/mcp"],
    requiresExternalInstall: true,
    docsUrl: "https://playwright.dev/",
  },
];