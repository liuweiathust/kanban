// Client-safe notification helpers (no server imports).
import { makeT } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";

export interface NotificationView {
  id: string;
  type: string;
  boardId: string;
  cardId: string | null;
  actorName: string | null;
  data: Record<string, unknown> | null;
  read: boolean;
  createdAt: string; // ISO
}

/** One-line message for a notification, WITHOUT the actor name (rendered separately). */
export function formatNotification(
  n: {
    type: string;
    data: Record<string, unknown> | null;
  },
  locale: Locale = "en",
): string {
  const t = makeT(locale);
  const d = n.data ?? {};
  const card = d.cardTitle ? `“${String(d.cardTitle)}”` : t("notif.aCard");
  switch (n.type) {
    case "assigned":
      return t("notif.assigned", { card });
    case "comment":
      return t("notif.comment", { card });
    case "mention":
      return t("notif.mention", { card });
    case "due_soon":
      return t("notif.dueSoon", { card });
    case "overdue":
      return t("notif.overdue", { card });
    default:
      return n.type;
  }
}

/** Due-status notifications have no actor; the rest read "Name <message>". */
export function notificationHasActor(type: string): boolean {
  return type !== "due_soon" && type !== "overdue";
}
