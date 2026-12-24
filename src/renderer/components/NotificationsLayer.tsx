import React, { useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertTriangle, Info, XCircle, X, Trash2 } from "lucide-react";

export type ToastKind = "info" | "success" | "warn" | "error";

export interface AppNotificationItem {
  id: string;
  title: string;
  message?: string;
  kind: ToastKind;
  timestamp: string;
  unread: boolean;
}

interface ToastDispatchDetail {
  title: string;
  message?: string;
  kind?: ToastKind;
}

const EVENT_NAME = "zydive:notify";

export function pushNotification(detail: ToastDispatchDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ToastDispatchDetail>(EVENT_NAME, { detail }));
}

function kindIcon(kind: ToastKind) {
  switch (kind) {
    case "success": return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    case "warn": return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
    case "error": return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
    default: return <Info className="w-4 h-4 text-sky-400 shrink-0" />;
  }
}

function makeId(): string {
  return String(Date.now()) + "-" + Math.random().toString(36).slice(2, 7);
}

export const NotificationBellButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotificationItem[]>([]);

  useEffect(() => {
    const onNotify = (e: Event) => {
      const detail = (e as CustomEvent<ToastDispatchDetail>).detail;
      if (!detail?.title) return;
      const entry: AppNotificationItem = {
        id: makeId(),
        title: detail.title,
        message: detail.message,
        kind: detail.kind || "info",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        unread: true,
      };
      setItems((prev) => [entry, ...prev].slice(0, 20));
    };
    window.addEventListener(EVENT_NAME, onNotify);
    return () => window.removeEventListener(EVENT_NAME, onNotify);
  }, []);

  const unreadCount = items.filter((i) => i.unread).length;
  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next && unreadCount > 0) setItems((prev) => prev.map((i) => ({ ...i, unread: false })));
  };

  return (
    <div className="relative">
      <button type="button" onClick={toggleOpen} title="Notifications" aria-label="Notifications" className="relative p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-studio-elevated transition cursor-pointer">
        <Bell className="w-3.5 h-3.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-sky-500 text-[9px] font-bold text-white flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-1.5 w-80 max-h-96 bg-studio-surface border border-studio-hairline rounded-xl shadow-panel z-50 flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b border-studio-hairline flex items-center justify-between">
            <span className="text-[11px] font-semibold text-white">Notifications</span>
            <button type="button" onClick={() => setItems([])} className="text-[10px] text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer">
              <Trash2 className="w-3 h-3" />Clear
            </button>
          </div>
          <div className="overflow-y-auto divide-y divide-studio-hairline/60">
            {items.length === 0 ? (
              <div className="p-4 text-[11px] text-zinc-400 text-center">No recent notifications.</div>
            ) : (
              items.map((item) => (
                <div key={item.id} className="px-3 py-2 flex items-start gap-2 text-[11px]">
                  <div className="mt-0.5">{kindIcon(item.kind)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-100 truncate">{item.title}</span>
                      <span className="text-[10px] text-zinc-500 shrink-0">{item.timestamp}</span>
                    </div>
                    {item.message && <p className="text-[10px] text-zinc-400 mt-0.5 break-words">{item.message}</p>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const ToastViewport: React.FC = () => {
  const [toasts, setToasts] = useState<AppNotificationItem[]>([]);

  useEffect(() => {
    const onNotify = (e: Event) => {
      const detail = (e as CustomEvent<ToastDispatchDetail>).detail;
      if (!detail?.title) return;
      const id = makeId();
      const item: AppNotificationItem = {
        id,
        title: detail.title,
        message: detail.message,
        kind: detail.kind || "info",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        unread: false,
      };
      setToasts((prev) => [item, ...prev].slice(0, 4));
      window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
    };
    window.addEventListener(EVENT_NAME, onNotify);
    return () => window.removeEventListener(EVENT_NAME, onNotify);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-9 right-4 z-[90] flex flex-col gap-2 w-80 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto bg-studio-surface/95 backdrop-blur border border-studio-hairline rounded-xl px-3 py-2.5 shadow-panel flex items-start gap-2.5">
          <div className="mt-0.5">{kindIcon(t.kind)}</div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-white truncate">{t.title}</div>
            {t.message && <div className="text-[10px] text-zinc-300 mt-0.5 break-words">{t.message}</div>}
          </div>
          <button type="button" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
