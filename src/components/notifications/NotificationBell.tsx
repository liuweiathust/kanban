"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, CalendarClock, ArrowRight } from "lucide-react";
import {
  formatNotification,
  notificationHasActor,
  type NotificationView,
} from "@/lib/notifications/format";
import { timeAgo } from "@/lib/client/format";
import { useUserStream } from "@/lib/client/realtime";
import { useT } from "@/components/providers/LocaleProvider";
import {
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/actions/notifications";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/client/cn";

interface Payload {
  items: NotificationView[];
  unreadCount: number;
}

async function fetchNotifications(): Promise<Payload> {
  const res = await fetch("/api/notifications?unread=1", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load notifications");
  return res.json();
}

export function NotificationBell() {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: fetchNotifications,
    refetchInterval: 60_000, // slow fallback; real-time comes from the user SSE stream
    refetchOnWindowFocus: true,
  });

  // Real-time: refresh the bell the moment a notification is pushed to this user.
  useUserStream();

  const items = data?.items ?? [];
  const unread = data?.unreadCount ?? 0;

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["notifications"] });

  function openNotification(n: NotificationView) {
    setOpen(false);
    if (!n.read) markNotificationRead({ id: n.id }).then(refresh);
    const href = n.cardId
      ? `/boards/${n.boardId}?card=${n.cardId}`
      : `/boards/${n.boardId}`;
    router.push(href);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t("nav.notifications")}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-fg"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-on-primary">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            aria-label={t("notifications.closeAria")}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-80 max-w-[calc(100vw-2rem)] animate-pop-in overflow-hidden rounded-xl border border-border bg-surface shadow-pop">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <span className="text-sm font-semibold">
                {t("nav.notifications")}
              </span>
              {unread > 0 && (
                <button
                  onClick={() => markAllNotificationsRead().then(refresh)}
                  className="flex items-center gap-1 text-xs text-primary-accent hover:underline"
                >
                  <CheckCheck size={13} />
                  {t("notifications.markAllRead")}
                </button>
              )}
            </div>

            <div className="scroll-area max-h-[70vh] overflow-y-auto">
              {items.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-subtle">
                  {t("notifications.empty")}
                </p>
              ) : (
                <ul>
                  {items.map((n) => (
                    <li key={n.id}>
                      <button
                        onClick={() => openNotification(n)}
                        className={cn(
                          "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-surface-hover",
                          !n.read && "bg-primary-soft/40",
                        )}
                      >
                        {notificationHasActor(n.type) && n.actorName ? (
                          <Avatar name={n.actorName} seed={n.actorName} size="sm" />
                        ) : (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-accent">
                            <CalendarClock size={13} />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm leading-snug text-fg">
                            {notificationHasActor(n.type) && n.actorName && (
                              <span className="font-medium">{n.actorName} </span>
                            )}
                            <span className="text-muted">
                              {formatNotification(
                                { type: n.type, data: n.data },
                                locale,
                              )}
                            </span>
                          </span>
                          <span className="text-xs text-subtle">
                            {timeAgo(n.createdAt, locale)}
                          </span>
                        </span>
                        {!n.read && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1 border-t border-border px-3 py-2 text-xs font-medium text-primary-accent transition-colors hover:bg-surface-hover"
            >
              {t("notifications.viewAll")}
              <ArrowRight size={13} />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
