import React from "react";
import { History, RotateCcw } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

export const CheckpointsPanel: React.FC = () => {
  const { workspaceRoot, checkpoints, refreshTreeAndCheckpoints, t } = useStudioStore();

  const handleRestore = async (id: string) => {
    if (!workspaceRoot) return;
    const res = await window.zydive.restoreCheckpoint(workspaceRoot, id);
    if (res.ok) {
      refreshTreeAndCheckpoints(res.tree, res.checkpoints);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-studio-border/70 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {t("checkpoints")}
        </span>
        <History className="w-3.5 h-3.5 text-zinc-500" />
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {checkpoints.length === 0 ? (
          <div className="p-3 text-xs text-zinc-500">
            Checkpoints are created automatically before AI file changes.
          </div>
        ) : (
          checkpoints.map((cp) => (
            <div
              key={cp.id}
              className="p-2.5 rounded-xl bg-studio-elevated/70 border border-studio-border/80 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-200 truncate">{cp.label}</div>
                <div className="text-[10px] text-zinc-500">
                  {cp.fileCount} files • {new Date(cp.createdAt).toLocaleTimeString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRestore(cp.id)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-800 hover:bg-indigo-600 text-zinc-200 hover:text-white text-[11px] transition shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t("restore")}</span>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
