"use server";

import { and, eq, isNull, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth/session";

/** Mark one of the current user's notifications as read. */
export async function markNotificationRead(input: { id: string }) {
  const user = await requireUser();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, input.id),
        eq(notifications.userId, user.id),
        isNull(notifications.readAt),
      ),
    );
}

/** Mark all of the current user's notifications as read. */
export async function markAllNotificationsRead() {
  const user = await requireUser();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(eq(notifications.userId, user.id), isNull(notifications.readAt)),
    );
}

/** Delete one of the current user's notifications. */
export async function deleteNotification(input: { id: string }) {
  const user = await requireUser();
  await db
    .delete(notifications)
    .where(
      and(eq(notifications.id, input.id), eq(notifications.userId, user.id)),
    );
}

/** Delete the current user's notifications — all of them, or only the read ones. */
export async function clearNotifications(scope: "read" | "all" = "all") {
  const user = await requireUser();
  const where =
    scope === "read"
      ? and(eq(notifications.userId, user.id), isNotNull(notifications.readAt))
      : eq(notifications.userId, user.id);
  await db.delete(notifications).where(where);
}
