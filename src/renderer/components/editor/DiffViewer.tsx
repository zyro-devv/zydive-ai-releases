import React, { useMemo } from "react";
import { Check, X, FileDiff } from "lucide-react";
import { PendingDiffItem, useStudioStore } from "../../store/useStudioStore";

function computeLineStats(oldText: string, newText: string): { added: number; removed: number } {
  const oldLines = new Set((oldText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  const newLines = new Set((newText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean));

  let added = 0;
  let removed = 0;

  for (const nl of newLines) {
    if (!oldLines.has(nl)) added += 1;
  }
  for (const ol of oldLines) {
    if (!newLines.has(ol)) removed += 1;
  }

  return { added, removed };
}

export const DiffViewer: React.FC = () => {
  const {
    pendingDiffs,
    clearPendingDiffs,
    workspaceRoot,
    refreshTreeAndCheckpoints,
    openFileTab,
    settings,
  } = useStudioStore();

  const handleAcceptSingle = async (item: PendingDiffItem) => {
    if (!workspaceRoot) return;
    const res = await window.zydive.applyChanges(
      workspaceRoot,
      [
        {
          relativePath: item.relativePath,
          content: item.newContent,
          action: (item as { action?: 'create' | 'modify' }).action || "modify",
        },
      ],
      `Accept ${item.relativePath}`,
      settings.autoCheckpoint
    );
    refreshTreeAndCheckpoints(res.tree, res.checkpoints);
    openFileTab(item.relativePath, item.newContent);
    (useStudioStore.getState() as unknown as { resolveSingleDiff?: (relativePath: string) => void }).resolveSingleDiff?.(item.relativePath);
  };

  const handleRejectSingle = (item: PendingDiffItem) => {
    (useStudioStore.getState() as unknown as { resolveSingleDiff?: (relativePath: string) => void }).resolveSingleDiff?.(item.relativePath);
  };

  const handleApplyAll = async () => {
    if (!workspaceRoot || pendingDiffs.length === 0) return;
    const files = pendingDiffs.map((d) => ({
      relativePath: d.relativePath,
      content: d.newContent,
      action: (d as { action?: 'create' | 'modify' }).action || ("modify" as const),
    }));
    const res = await window.zydive.applyChanges(
      workspaceRoot,
      files,
      "Apply diff changes",
      settings.autoCheckpoint
    );
    refreshTreeAndCheckpoints(res.tree, res.checkpoints);
    for (const f of files) {
      openFileTab(f.relativePath, f.content);
    }
    clearPendingDiffs();
  };

  const totalStats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const d of pendingDiffs) {
      const s = computeLineStats(d.oldContent || "", d.newContent || "");
      added += s.added;
      removed += s.removed;
    }
    return { added, removed };
  }, [pendingDiffs]);

  if (pendingDiffs.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-xs text-zinc-500 p-6 gap-2">
        <FileDiff className="w-5 h-5 text-zinc-600" />
        <span>No pending diff changes to review.</span>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-4 py-2.5 border-b border-studio-border bg-studio-surface/70 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-medium text-zinc-200 truncate">
            Pending Changes ({pendingDiffs.length} {pendingDiffs.length === 1 ? "file" : "files"})
          </span>
          <span className="text-[11px] font-mono text-emerald-400 shrink-0">+{totalStats.added}</span>
          <span className="text-[11px] font-mono text-red-400 shrink-0">-{totalStats.removed}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={clearPendingDiffs}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-xs text-zinc-300 transition"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reject All</span>
          </button>
          <button
            type="button"
            onClick={() => void handleApplyAll()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold text-xs font-semibold transition"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Accept All</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {pendingDiffs.map((item) => {
          const stats = computeLineStats(item.oldContent || "", item.newContent || "");
          return (
            <div
              key={item.relativePath}
              className="rounded-xl border border-studio-border bg-studio-surface overflow-hidden"
            >
              <div className="px-3 py-2 border-b border-studio-border bg-studio-bg/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs text-zinc-200 truncate">{item.relativePath}</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] text-zinc-300 shrink-0">
                    {(item as { action?: 'create' | 'modify' }).action === "create"
                      ? "NEW FILE"
                      : `SURGICAL (${(item as { hunkCount?: number }).hunkCount || 1} hunk${((item as { hunkCount?: number }).hunkCount || 1) > 1 ? "s" : ""})`}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400 shrink-0">+{stats.added}</span>
                  <span className="text-[10px] font-mono text-red-400 shrink-0">-{stats.removed}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRejectSingle(item)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] text-zinc-300 transition"
                  >
                    <X className="w-3 h-3" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAcceptSingle(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold text-[11px] font-semibold transition"
                  >
                    <Check className="w-3 h-3" />
                    <span>Accept</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-studio-border font-mono text-[11px]">
                <div className="p-3 bg-red-950/20 text-red-200/90 whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
                  <div className="text-[10px] uppercase tracking-wider text-red-400 mb-1">Before</div>
                  {item.oldContent || "(new file)"}
                </div>
                <div className="p-3 bg-emerald-950/20 text-emerald-200/90 whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-400 mb-1">After</div>
                  {item.newContent}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default DiffViewer;