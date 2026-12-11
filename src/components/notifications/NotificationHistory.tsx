"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCheck,
  CalendarClock,
  Bell,
  Trash2,
  ChevronDown,
} from "lucide-react";
import {
  formatNotification,
  notificationHasActor,
  type NotificationView,
} from "@/lib/notifications/format";
import { timeAgo } from "@/lib/client/format";
import { useT } from "@/components/providers/LocaleProvider";
import {
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearNotifications,
} from "@/lib/actions/notifications";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/client/cn";

interface Payload {
  items: NotificationView[];
  unreadCount: number;
}

async function fetchHistory(): Promise<Payload> {
  const res = await fetch("/api/notifications", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load notifications");
  return res.json();
}

export function NotificationHistory({ initialData }: { initialData: Payload }) {
  const { t, locale } = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [clearOpen, setClearOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ["notifications", "history"],
    queryFn: fetchHistory,
    initialData,
    refetchInterval: 60_000, // fallback; SSE (via the bell) invalidates in real time
  });

  const items = data?.items ?? [];
  const unread = data?.unreadCount ?? 0;
  const hasRead = items.some((n) => n.read);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["notifications"] });

  function open(n: NotificationView) {
    if (!n.read) markNotificationRead({ id: n.id }).then(refresh);
    router.push(
      n.cardId
        ? `/boards/${n.boardId}?card=${n.cardId}`
        : `/boards/${n.boardId}`,
    );
  }

  function remove(id: string) {
    // Optimistic: drop it locally, then persist.
    queryClient.setQueryData<Payload>(["notifications", "history"], (prev) =>
      prev
        ? {
            items: prev.items.filter((n) => n.id !== id),
            unreadCount: prev.items.find((n) => n.id === id && !n.read)
              ? prev.unreadCount - 1
              : prev.unreadCount,
          }
        : prev,
    );
    deleteNotification({ id }).then(refresh);
  }

  function clear(scope: "read" | "all") {
    setClearOpen(false);
    if (scope === "all" && !confirm(t("notifications.clearAllConfirm"))) return;
    clearNotifications(scope).then(refresh);
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("notifications.historyTitle")}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t("notifications.historySubtitle")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {unread > 0 && (
            <button
              onClick={() => markAllNotificationsRead().then(refresh)}
              className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg"
            >
              <CheckCheck size={15} />
              {t("notifications.markAllRead")}
            </button>
          )}
          {items.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setClearOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={clearOpen}
                className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg"
              >
                <Trash2 size={15} />
                {t("notifications.clear")}
                <ChevronDown size={13} className={cn(clearOpen && "rotate-180")} />
              </button>
              {clearOpen && (
                <>
                  <button
                    aria-label="Close menu"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setClearOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-[calc(100%+6px)] z-50 w-40 animate-pop-in overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-pop"
                  >
                    <button
                      role="menuitem"
                      disabled={!hasRead}
                      onClick={() => clear("read")}
                      className="flex w-full items-center px-3 py-2 text-sm text-fg transition-colors hover:bg-surface-hover disabled:opacity-40"
                    >
                      {t("notifications.clearRead")}
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => clear("all")}
                      className="flex w-full items-center px-3 py-2 text-sm text-danger transition-colors hover:bg-danger-soft"
                    >
                      {t("notifications.clearAll")}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-8 py-16 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary-accent">
            <Bell size={22} />
          </span>
          <p className="text-sm text-muted">{t("notifications.historyEmpty")}</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
          {items.map((n) => (
            <li
              key={n.id}
              className={cn(
                "group relative flex items-center transition-colors hover:bg-surface-hover",
                !n.read && "bg-primary-soft/40",
              )}
            >
              <button
                onClick={() => open(n)}
                className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left"
              >
                {notificationHasActor(n.type) && n.actorName ? (
                  <Avatar name={n.actorName} seed={n.actorName} size="md" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <CalendarClock size={16} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-snug text-fg">
                    {notificationHasActor(n.type) && n.actorName && (
                      <span className="font-medium">{n.actorName} </span>
                    )}
                    <span className="text-muted">
                      {formatNotification({ type: n.type, data: n.data }, locale)}
                    </span>
                  </span>
                  <span className="text-xs text-subtle">
                    {timeAgo(n.createdAt, locale)}
                  </span>
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-2 pr-3">
                {!n.read && (
                  <span className="h-2 w-2 rounded-full bg-primary" />
                )}
                <button
                  onClick={() => remove(n.id)}
                  aria-label={t("notifications.deleteAria")}
                  className="rounded-md p-1 text-subtle opacity-0 transition group-hover:opacity-100 hover:bg-surface-hover hover:text-danger"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
