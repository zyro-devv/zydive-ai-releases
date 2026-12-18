import React, { useState } from "react";
import { FolderTree, MessageSquare, History, Plus, Trash2 } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { FileExplorer } from "../explorer/FileExplorer";

export const Sidebar: React.FC = () => {
  const {
    sessions,
    activeSessionId,
    createNewSession,
    switchSession,
    checkpoints,
    workspaceRoot,
    refreshTreeAndCheckpoints,
    t,
  } = useStudioStore();

  const [section, setSection] = useState<"files" | "chats" | "checkpoints">("files");
  const [deletedSessionIds, setDeletedSessionIds] = useState<string[]>([]);

  const visibleSessions = sessions.filter((s) => !deletedSessionIds.includes(s.id));

  const handleDeleteSession = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    const remaining = visibleSessions.filter((s) => s.id !== sessionId);
    if (remaining.length === 0) {
      createNewSession();
    } else if (activeSessionId === sessionId) {
      switchSession(remaining[0].id);
    }
    setDeletedSessionIds((prev) => (prev.includes(sessionId) ? prev : [...prev, sessionId]));
  };

  const handleRestore = async (checkpointId: string) => {
    if (!workspaceRoot) return;
    const res = await window.zydive.restoreCheckpoint(workspaceRoot, checkpointId);
    if (res.ok) {
      refreshTreeAndCheckpoints(res.tree, res.checkpoints);
    }
  };

  return (
    <aside className="w-64 h-full bg-[#0c0c0e] border-r border-white/[0.07] flex flex-col shrink-0 select-none overflow-hidden">
      <div className="h-9 px-2 border-b border-white/[0.07] flex items-center justify-between gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setSection("files")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition ${
            section === "files"
              ? "bg-zinc-800 text-white border border-zinc-700"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
          }`}
        >
          <FolderTree className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Files</span>
        </button>

        <button
          type="button"
          onClick={() => setSection("chats")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition ${
            section === "chats"
              ? "bg-zinc-800 text-white border border-zinc-700"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Chats</span>
        </button>

        <button
          type="button"
          onClick={() => setSection("checkpoints")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition ${
            section === "checkpoints"
              ? "bg-zinc-800 text-white border border-zinc-700"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
          }`}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Checkpoints</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {section === "files" && <FileExplorer />}

        {section === "chats" && (
          <div className="p-2.5 space-y-2.5">
            <button
              type="button"
              onClick={() => createNewSession()}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold text-xs font-semibold transition shadow-sm"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>+ New Chat</span>
            </button>

            <div className="space-y-1">
              {visibleSessions.length === 0 ? (
                <p className="text-[11px] text-zinc-500 text-center py-4 px-2">
                  No chat sessions yet.
                </p>
              ) : (
                visibleSessions.map((s) => {
                  const isActive = s.id === activeSessionId;
                  return (
                    <div
                      key={s.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => switchSession(s.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          switchSession(s.id);
                        }
                      }}
                      className={`group w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                        isActive
                          ? "bg-zinc-800/90 text-white border border-zinc-700 font-medium"
                          : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/90 border border-transparent"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{s.title || "New Build Session"}</div>
                        <div className="text-[10px] text-zinc-500">
                          {s.messages.length} {s.messages.length === 1 ? "message" : "messages"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, s.id)}
                        title="Delete chat"
                        aria-label="Delete chat"
                        className="p-1 rounded-md text-zinc-500 hover:text-red-400 hover:bg-zinc-800 opacity-75 group-hover:opacity-100 shrink-0 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {section === "checkpoints" && (
          <div className="p-2.5 space-y-1.5">
            {checkpoints.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center mt-6 px-3">
                {t("noCheckpoints") || "No checkpoints created yet."}
              </p>
            ) : (
              checkpoints.map((cp) => (
                <div
                  key={cp.id}
                  className="p-2.5 rounded-xl bg-[#111115] border border-white/[0.07] text-xs space-y-1.5"
                >
                  <div className="font-medium text-zinc-200 truncate">{cp.label}</div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span>{cp.fileCount} files</span>
                    <button
                      type="button"
                      onClick={() => void handleRestore(cp.id)}
                      className="text-zinc-200 hover:text-white underline"
                    >
                      Restore
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};