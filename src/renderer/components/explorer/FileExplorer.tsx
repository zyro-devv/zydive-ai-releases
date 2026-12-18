import React, { useEffect, useState } from "react";
import {
  Folder,
  FileCode,
  ChevronRight,
  ChevronDown,
  Trash2,
  FolderPlus,
  ExternalLink,
  Archive,
  FolderOpen,
  FilePlus,
  Pencil,
  Copy,
} from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { CheckpointMeta, FileNode } from "../../types/window";

interface ContextMenuState {
  x: number;
  y: number;
  targetPath: string;
  targetType: "file" | "folder" | "root";
}

interface InlineActionState {
  mode: "create-file" | "create-folder" | "rename";
  baseDir: string;
  targetPath?: string;
  value: string;
}

interface TreeRowProps {
  node: FileNode;
  depth: number;
  onSelectFile: (relPath: string) => void;
  onContextMenuRow: (
    e: React.MouseEvent,
    relPath: string,
    nodeType: "file" | "folder"
  ) => void;
}

const TreeRow: React.FC<TreeRowProps> = ({
  node,
  depth,
  onSelectFile,
  onContextMenuRow,
}) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const { activeTabPath } = useStudioStore();

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          onContextMenu={(e) => onContextMenuRow(e, node.relativePath, "folder")}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className="w-full flex items-center gap-1.5 py-1 pr-2 text-xs text-zinc-300 hover:bg-zinc-900 rounded transition"
        >
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          )}
          <Folder className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
          <span className="truncate">{node.name}</span>
        </button>
        {expanded &&
          node.children?.map((child) => (
            <TreeRow
              key={child.relativePath}
              node={child}
              depth={depth + 1}
              onSelectFile={onSelectFile}
              onContextMenuRow={onContextMenuRow}
            />
          ))}
      </div>
    );
  }

  const isActive = activeTabPath === node.relativePath;
  return (
    <div
      style={{ paddingLeft: `${depth * 12 + 22}px` }}
      onClick={() => onSelectFile(node.relativePath)}
      onContextMenu={(e) => onContextMenuRow(e, node.relativePath, "file")}
      className={
        isActive
          ? "group flex items-center justify-between py-1 pr-2 rounded text-xs cursor-pointer transition bg-zinc-800 text-white font-medium"
          : "group flex items-center justify-between py-1 pr-2 rounded text-xs cursor-pointer transition text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
      }
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <FileCode className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
        <span className="truncate">{node.name}</span>
      </div>
    </div>
  );
};

export const FileExplorer: React.FC = () => {
  const {
    workspaceRoot,
    fileTree,
    setWorkspace,
    openFileTab,
    refreshTreeAndCheckpoints,
    t,
  } = useStudioStore();

  const [exportNotice, setExportNotice] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [inlineAction, setInlineAction] = useState<InlineActionState | null>(null);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("zYDive-Project");
  const [newProjectStack, setNewProjectStack] = useState("auto");
  const [creatingProject, setCreatingProject] = useState(false);
  const [customParentDir, setCustomParentDir] = useState<string>('');

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  const applyFsUpdate = (res: {
    ok?: boolean;
    tree?: FileNode[];
    checkpoints?: CheckpointMeta[];
  }) => {
    if (res.tree) {
      refreshTreeAndCheckpoints(res.tree, res.checkpoints || []);
    }
  };

  const handleOpenFolder = async () => {
    const res = await window.zydive.selectFolder();
    if (res) {
      setWorkspace(res.folder, res.tree, res.checkpoints);
    }
  };

  const handleCreateProject = () => {
    setNewProjectName("zYDive-Project");
    setNewProjectStack("auto");
    setCustomParentDir('');
    setNewProjectModalOpen(true);
  };

  const submitCreateProject = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (creatingProject) return;
    setCreatingProject(true);
    try {
      const res = await window.zydive.createProjectFolder(
        newProjectName.trim() || "zYDive-Project",
        newProjectStack,
        customParentDir || undefined
      );
      if (res.ok && res.folder) {
        setWorkspace(res.folder, res.tree || [], res.checkpoints || []);
        setNewProjectModalOpen(false);
      }
    } finally {
      setCreatingProject(false);
    }
  };

  const handleOpenExplorer = async () => {
    if (workspaceRoot) {
      await window.zydive.openInExplorer(workspaceRoot);
    }
  };

  const handleExportZip = async () => {
    if (!workspaceRoot) return;
    const res = await window.zydive.exportProjectZip(workspaceRoot);
    if (res.ok && res.zipPath) {
      setExportNotice(t("exportedZip"));
      setTimeout(() => setExportNotice(""), 2000);
    }
  };

  const handleSelectFile = async (relPath: string) => {
    if (!workspaceRoot) return;
    const content = await window.zydive.readFile(workspaceRoot, relPath);
    openFileTab(relPath, content);
  };

  const handleContextMenuRow = (
    e: React.MouseEvent,
    relPath: string,
    nodeType: "file" | "folder"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      targetPath: relPath,
      targetType: nodeType,
    });
  };

  const handleContextMenuRoot = (e: React.MouseEvent) => {
    if (!workspaceRoot) return;
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      targetPath: "",
      targetType: "root",
    });
  };

  const startCreateFile = () => {
    if (!contextMenu) return;
    const baseDir =
      contextMenu.targetType === "folder"
        ? contextMenu.targetPath
        : contextMenu.targetType === "file"
        ? contextMenu.targetPath.split("/").slice(0, -1).join("/")
        : "";
    setInlineAction({
      mode: "create-file",
      baseDir,
      value: baseDir ? `${baseDir}/new-file.ts` : "new-file.ts",
    });
    setContextMenu(null);
  };

  const startCreateFolder = () => {
    if (!contextMenu) return;
    const baseDir =
      contextMenu.targetType === "folder"
        ? contextMenu.targetPath
        : contextMenu.targetType === "file"
        ? contextMenu.targetPath.split("/").slice(0, -1).join("/")
        : "";
    setInlineAction({
      mode: "create-folder",
      baseDir,
      value: baseDir ? `${baseDir}/new-folder` : "new-folder",
    });
    setContextMenu(null);
  };

  const startRename = () => {
    if (!contextMenu || !contextMenu.targetPath) return;
    setInlineAction({
      mode: "rename",
      baseDir: "",
      targetPath: contextMenu.targetPath,
      value: contextMenu.targetPath,
    });
    setContextMenu(null);
  };

  const handleDeleteTarget = async () => {
    if (!workspaceRoot || !contextMenu || !contextMenu.targetPath) return;
    const target = contextMenu.targetPath;
    setContextMenu(null);
    const res = await window.zydive.deleteFile(workspaceRoot, target);
    applyFsUpdate(res as unknown as Parameters<typeof applyFsUpdate>[0]);
  };

  const handleCopyPath = async () => {
    if (!workspaceRoot || !contextMenu) return;
    const fullPath = contextMenu.targetPath
      ? `${workspaceRoot}\\${contextMenu.targetPath.replace(/\//g, "\\")}`
      : workspaceRoot;
    try {
      await navigator.clipboard.writeText(fullPath);
    } catch {
      // ignore clipboard errors
    }
    setContextMenu(null);
  };

  const submitInlineAction = async () => {
    if (!workspaceRoot || !inlineAction) return;
    const cleanVal = inlineAction.value.trim().replace(/^\/+/, "");
    if (!cleanVal) {
      setInlineAction(null);
      return;
    }

    if (inlineAction.mode === "create-file") {
      const res = await (window.zydive as unknown as { createFile?: (...a: unknown[]) => Promise<{ ok?: boolean; tree?: unknown[]; checkpoints?: unknown[] }> }).createFile?.(workspaceRoot, cleanVal, "");
      applyFsUpdate(res as unknown as Parameters<typeof applyFsUpdate>[0]);
      const content = await window.zydive.readFile(workspaceRoot, cleanVal);
      openFileTab(cleanVal, content);
    } else if (inlineAction.mode === "create-folder") {
      const res = await (window.zydive as unknown as { createDir?: (...a: unknown[]) => Promise<{ ok?: boolean; tree?: unknown[]; checkpoints?: unknown[] }> }).createDir?.(workspaceRoot, cleanVal);
      applyFsUpdate(res as unknown as Parameters<typeof applyFsUpdate>[0]);
    } else if (inlineAction.mode === "rename" && inlineAction.targetPath) {
      const res = await (window.zydive as unknown as { renamePath?: (...a: unknown[]) => Promise<{ ok?: boolean; tree?: unknown[]; checkpoints?: unknown[] }> }).renamePath?.(
        workspaceRoot,
        inlineAction.targetPath,
        cleanVal
      );
      applyFsUpdate(res as unknown as Parameters<typeof applyFsUpdate>[0]);
    }
    setInlineAction(null);
  };

  return (
    <div className="h-full flex flex-col relative" onContextMenu={handleContextMenuRoot}>
      <div className="px-3 py-2.5 border-b border-white/[0.07] flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {t("explorer")}
        </span>
        <div className="flex items-center gap-0.5">
          {workspaceRoot && (
            <>
              <button
                type="button"
                onClick={handleOpenExplorer}
                title={t("openInExplorer")}
                className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleExportZip}
                title={t("exportZip")}
                className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition"
              >
                <Archive className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCreateProject}
            title={t("newProjectFolder")}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleOpenFolder}
            title={t("openFolder")}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition"
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="px-3 py-1 text-[11px] text-zinc-200 bg-zinc-900 border-b border-white/[0.07]">
          {exportNotice}
        </div>
      )}

      {inlineAction && (
        <div className="p-2 border-b border-white/[0.07] bg-[#111113] space-y-1.5">
          <div className="text-[10px] text-zinc-400 uppercase tracking-wider">
            {inlineAction.mode === "create-file"
              ? t("newFile")
              : inlineAction.mode === "create-folder"
              ? t("newFolder")
              : t("rename")}
          </div>
          <input
            type="text"
            autoFocus
            value={inlineAction.value}
            onChange={(e) =>
              setInlineAction((prev) => (prev ? { ...prev, value: e.target.value } : null))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") void submitInlineAction();
              if (e.key === "Escape") setInlineAction(null);
            }}
            className="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setInlineAction(null)}
              className="px-2 py-0.5 rounded text-[11px] text-zinc-400 hover:text-white"
            >
              {t("rejectAll")}
            </button>
            <button
              type="button"
              onClick={() => void submitInlineAction()}
              className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-950 text-[11px] font-semibold"
            >
              {t("acceptAll")}
            </button>
          </div>
        </div>
      )}

      {!workspaceRoot ? (
        <div className="p-4 text-center space-y-2.5 mt-4">
          <p className="text-xs text-zinc-500">{t("noWorkspace")}</p>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={handleOpenFolder}
              className="w-full px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/[0.07] text-xs text-zinc-200 transition"
            >
              {t("openFolder")}
            </button>
            <button
              type="button"
              onClick={handleCreateProject}
              className="w-full px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold text-xs font-medium transition"
            >
              {t("createNewProject")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {fileTree.map((node) => (
            <TreeRow
              key={node.relativePath}
              node={node}
              depth={0}
              onSelectFile={handleSelectFile}
              onContextMenuRow={handleContextMenuRow}
            />
          ))}
        </div>
      )}

      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 bg-[#111113] border border-white/[0.07] rounded-xl shadow-2xl py-1 text-xs text-zinc-200"
        >
          <button
            type="button"
            onClick={startCreateFile}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-800 transition"
          >
            <FilePlus className="w-3.5 h-3.5 text-zinc-400" />
            <span>{t("newFile")}</span>
          </button>
          <button
            type="button"
            onClick={startCreateFolder}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-800 transition"
          >
            <FolderPlus className="w-3.5 h-3.5 text-zinc-400" />
            <span>{t("newFolder")}</span>
          </button>
          {contextMenu.targetPath && (
            <>
              <button
                type="button"
                onClick={startRename}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-800 transition"
              >
                <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                <span>{t("rename")}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTarget()}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-zinc-200 hover:bg-zinc-800 transition"
              >
                <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
                <span>{t("delete")}</span>
              </button>
            </>
          )}
          <div className="my-1 border-t border-white/[0.07]" />
          <button
            type="button"
            onClick={() => void handleCopyPath()}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-800 transition"
          >
            <Copy className="w-3.5 h-3.5 text-zinc-400" />
            <span>{t("copyPath")}</span>
          </button>
        </div>
      )}
      {newProjectModalOpen && (
        <div
          onClick={() => setNewProjectModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void submitCreateProject(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#111113] border border-white/[0.07] rounded-xl shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Create New Project</h3>
              <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-zinc-400">
                {customParentDir || "Desktop\\zYDive-Projects"}
              </span>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-400">Project Name</label>
              <input
                type="text"
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="zYDive-Project"
                className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/[0.07] focus:border-zinc-600 text-xs text-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-400">Project Stack / Rules</label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "auto", label: "Auto Detect" },
                  { id: "lua", label: "Lua (FiveM / Roblox)" },
                  { id: "csharp", label: "C# (Unity / .NET)" },
                  { id: "web", label: "Web App (TS / HTML)" },
                  { id: "python", label: "Python 3.11+" },
                  { id: "cpp", label: "C++ / C System" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewProjectStack(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] transition ${
                      newProjectStack === opt.id
                        ? "bg-zinc-100 text-zinc-950 border-white font-medium"
                        : "bg-zinc-950 text-zinc-300 border-white/[0.07] hover:border-zinc-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 gap-2"><button type="button" onClick={async () => { const picked = await window.zydive.selectFolder(); if (picked?.folder) setCustomParentDir(picked.folder); }} className="px-2.5 py-1.5 rounded-lg border border-white/[0.07] hover:bg-zinc-900 text-[11px] text-zinc-400 hover:text-zinc-200 transition">Choose Folder...</button><div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-white/[0.07] hover:bg-zinc-900 text-xs text-zinc-300 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingProject}
                className="px-3.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold text-xs font-medium transition disabled:opacity-50"
              >
                {creatingProject ? "Creating..." : "Create Project"}
              </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};