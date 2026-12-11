"use client";

import { useQuery } from "@tanstack/react-query";
import { X, History } from "lucide-react";
import type { ActivityView } from "@/lib/types";
import { timeAgo, formatActivity } from "@/lib/client/format";
import { Avatar } from "@/components/ui/Avatar";
import { useT } from "@/components/providers/LocaleProvider";

async function fetchActivity(boardId: string): Promise<ActivityView[]> {
  const res = await fetch(`/api/boards/${boardId}/activity`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load activity");
  const json = await res.json();
  return json.activity as ActivityView[];
}

export function ActivityDrawer({
  boardId,
  onClose,
}: {
  boardId: string;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const { data, isLoading } = useQuery({
    queryKey: ["activity", boardId],
    queryFn: () => fetchActivity(boardId),
    refetchInterval: 30000, // slow fallback; real-time comes from the board SSE stream
  });

  return (
    <div
      className="fixed inset-0 z-40 flex animate-fade-in justify-end bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-sm flex-col border-l border-border bg-surface shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <History size={17} className="text-muted" />
            {t("activity.title")}
          </h2>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="flex h-8 w-8 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-hover hover:text-fg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="scroll-area flex-1 overflow-y-auto px-4 py-3">
          {isLoading && (
            <p className="text-sm text-subtle">{t("common.loading")}</p>
          )}
          {data && data.length === 0 && (
            <p className="text-sm text-subtle">{t("activity.empty")}</p>
          )}
          <ul className="space-y-3">
            {data?.map((a) => (
              <li key={a.id} className="flex gap-2.5">
                <Avatar name={a.actorName} seed={a.actorId ?? a.actorName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug text-fg">
                    <span className="font-medium">{a.actorName}</span>{" "}
                    <span className="text-muted">
                      {formatActivity(
                        { type: a.type, cardTitle: a.cardTitle, meta: a.meta },
                        locale,
                      )}
                    </span>
                  </p>
                  <span className="text-xs text-subtle">
                    {timeAgo(a.createdAt, locale)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
