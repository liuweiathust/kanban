import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications, users } from "@/lib/db/schema";
import type { NotificationView } from "@/lib/notifications/format";

/**
 * Notifications for a user (newest first) + the unread count.
 * `unreadOnly` powers the bell dropdown; the larger default `limit` + no filter
 * powers the full history page.
 */
export async function getUserNotifications(
  userId: string,
  opts: { unreadOnly?: boolean; limit?: number } = {},
): Promise<{ items: NotificationView[]; unreadCount: number }> {
  const { unreadOnly = false, limit = 30 } = opts;
  const scope = unreadOnly
    ? and(eq(notifications.userId, userId), isNull(notifications.readAt))
    : eq(notifications.userId, userId);

  const [rows, unread] = await Promise.all([
    db
      .select({
        id: notifications.id,
        type: notifications.type,
        boardId: notifications.boardId,
        cardId: notifications.cardId,
        actorName: users.name,
        data: notifications.data,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .leftJoin(users, eq(notifications.actorId, users.id))
      .where(scope)
      .orderBy(desc(notifications.createdAt))
      .limit(limit),
    db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      boardId: r.boardId,
      cardId: r.cardId,
      actorName: r.actorName ?? null,
      data: (r.data as Record<string, unknown> | null) ?? null,
      read: r.readAt !== null,
      createdAt: r.createdAt.toISOString(),
    })),
    unreadCount: unread[0]?.n ?? 0,
  };
}
