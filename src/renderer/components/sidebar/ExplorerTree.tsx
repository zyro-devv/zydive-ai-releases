import React, { useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  FileCode2,
  Folder,
  FolderOpen,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { FileNode } from "../../types/window";

interface TreeRowProps {
  node: FileNode;
  depth: number;
  onSelectFile: (relPath: string) => void;
  onDeleteFile: (relPath: string) => void;
}

const TreeRow: React.FC<TreeRowProps> = ({ node, depth, onSelectFile, onDeleteFile }) => {
  const [expanded, setExpanded] = useState(depth < 2);
  const { activeTabPath } = useStudioStore();

  if (Boolean((node as { isDirectory?: boolean; type?: string }).isDirectory ?? (node as { type?: string }).type === 'directory')) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className="w-full flex items-center gap-1.5 py-1 pr-2 text-left text-xs text-zinc-300 hover:bg-studio-elevated/80 rounded transition"
        >
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          )}
          {expanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-indigo-400/80 shrink-0" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {expanded &&
          node.children?.map((child) => (
            <TreeRow
              key={child.relativePath}
              node={child}
              depth={depth + 1}
              onSelectFile={onSelectFile}
              onDeleteFile={onDeleteFile}
            />
          ))}
      </div>
    );
  }

  const isActive = activeTabPath === node.relativePath;

  return (
    <div
      style={{ paddingLeft: `${depth * 12 + 22}px` }}
      className={`group flex items-center justify-between py-1 pr-2 rounded text-xs cursor-pointer transition ${
        isActive
          ? "bg-indigo-500/15 text-indigo-200 font-medium"
          : "text-zinc-400 hover:bg-studio-elevated/70 hover:text-zinc-200"
      }`}
      onClick={() => onSelectFile(node.relativePath)}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <FileCode2 className="w-3.5 h-3.5 text-zinc-500 group-hover:text-indigo-400 shrink-0" />
        <span className="truncate">{node.name}</span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDeleteFile(node.relativePath);
        }}
        title="Delete file"
        className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-500 hover:text-red-400 transition"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );
};

export const ExplorerTree: React.FC = () => {
  const {
    workspaceRoot,
    fileTree,
    openFileTab,
    setEditorViewMode,
    refreshTreeAndCheckpoints,
    t,
  } = useStudioStore();

  const handleSelectFile = async (relPath: string) => {
    if (!workspaceRoot) return;
    const content = await window.zydive.readFile(workspaceRoot, relPath);
    openFileTab(relPath, content);
    setEditorViewMode("code");
  };

  const handleDeleteFile = async (relPath: string) => {
    if (!workspaceRoot) return;
    const res = await window.zydive.deleteFile(workspaceRoot, relPath);
    refreshTreeAndCheckpoints(res.tree, res.checkpoints);
  };

  const handleRefresh = async () => {
    if (!workspaceRoot) return;
    const tree = await (window.zydive as unknown as { scanWorkspace?: (root: string) => Promise<unknown> }).scanWorkspace?.(workspaceRoot);
    const cp = await window.zydive.listCheckpoints(workspaceRoot);
    refreshTreeAndCheckpoints((Array.isArray(tree) ? tree : []) as never, cp);
  };

  if (!workspaceRoot) {
    return (
      <div className="p-4 text-xs text-zinc-500 leading-relaxed">
        {t("noWorkspace")}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-studio-border/70 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {t("explorer")}
        </span>
        <button
          type="button"
          onClick={handleRefresh}
          title="Refresh files"
          className="p-1 text-zinc-400 hover:text-white rounded hover:bg-studio-elevated transition"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {fileTree.map((node) => (
          <TreeRow
            key={node.relativePath}
            node={node}
            depth={0}
            onSelectFile={handleSelectFile}
            onDeleteFile={handleDeleteFile}
          />
        ))}
      </div>
    </div>
  );
};
