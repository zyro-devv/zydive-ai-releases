import React from "react";
import { MessageSquarePlus, MessageSquare } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";

export const SessionsPanel: React.FC = () => {
  const { sessions, activeSessionId, switchSession, createNewSession, t } = useStudioStore();

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-studio-border/70 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {t("sessions")}
        </span>
        <button
          type="button"
          onClick={createNewSession}
          className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 text-[11px] font-medium transition"
        >
          <MessageSquarePlus className="w-3 h-3" />
          <span>New</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {sessions.map((s) => {
          const active = s.id === activeSessionId;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => switchSession(s.id)}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition ${
                active
                  ? "bg-studio-elevated text-white border border-zinc-700/70"
                  : "text-zinc-400 hover:bg-studio-elevated/60 hover:text-zinc-200"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{s.title}</div>
                <div className="text-[10px] text-zinc-500">{s.messages.length} msg</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
