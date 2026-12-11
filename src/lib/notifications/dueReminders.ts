import { and, eq, isNotNull, isNull, lt, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { cards, columns, boards, attachments, notifications } from "@/lib/db/schema";
import { deleteUpload } from "@/lib/storage";
import { notify } from "./notify";

const SOON_MS = 48 * 60 * 60 * 1000; // notify when due within 48h
const INTERVAL_MS = 15 * 60 * 1000;
const ORPHAN_MS = 24 * 60 * 60 * 1000; // draft uploads never sent within 24h
const NOTIF_RETENTION_MS = 60 * 24 * 60 * 60 * 1000; // purge read notifications after 60d

/**
 * Notify assignees of cards that are due soon or overdue and haven't been
 * reminded yet, marking `dueNotifiedAt` so each due cycle fires once.
 * Exported (and `now`-injectable) so it can be unit-tested and run on demand.
 */
export async function runDueReminders(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() + SOON_MS);

  const rows = await db
    .select({
      id: cards.id,
      title: cards.title,
      dueDate: cards.dueDate,
      assigneeId: cards.assigneeId,
      boardId: columns.boardId,
      boardName: boards.name,
    })
    .from(cards)
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .innerJoin(boards, eq(columns.boardId, boards.id))
    .where(
      and(
        isNotNull(cards.assigneeId),
        isNotNull(cards.dueDate),
        isNull(cards.dueNotifiedAt),
        lte(cards.dueDate, cutoff),
      ),
    );

  for (const r of rows) {
    if (!r.assigneeId || !r.dueDate) continue;
    const type = r.dueDate < now ? "overdue" : "due_soon";
    await notify({
      recipientId: r.assigneeId,
      actorId: null,
      type,
      boardId: r.boardId,
      cardId: r.id,
      data: {
        cardTitle: r.title,
        boardName: r.boardName,
        dueDate: r.dueDate.toISOString(),
      },
    });
    await db.update(cards).set({ dueNotifiedAt: now }).where(eq(cards.id, r.id));
  }

  return rows.length;
}

/**
 * Delete draft attachments (never linked to a comment) older than 24h, removing
 * both the DB row and the file. Guards against uploads abandoned before send.
 * Exported + `now`-injectable for tests. Returns the number of files removed.
 */
export async function cleanupOrphanAttachments(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - ORPHAN_MS);
  const rows = await db
    .select({ id: attachments.id, storageKey: attachments.storageKey })
    .from(attachments)
    .where(
      and(isNull(attachments.commentId), lt(attachments.createdAt, cutoff)),
    );

  for (const r of rows) {
    await deleteUpload(r.storageKey);
    await db.delete(attachments).where(eq(attachments.id, r.id));
  }
  return rows.length;
}

/**
 * Purge READ notifications older than the retention window so the table doesn't
 * grow unbounded. Unread notifications are always kept. Exported + `now`-injectable
 * for tests. Returns the number of rows removed.
 */
export async function cleanupOldNotifications(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - NOTIF_RETENTION_MS);
  const deleted = await db
    .delete(notifications)
    .where(
      and(isNotNull(notifications.readAt), lt(notifications.createdAt, cutoff)),
    )
    .returning({ id: notifications.id });
  return deleted.length;
}

/** Start the periodic due-reminder + cleanup loop exactly once per process. */
export function startDueReminderLoop(): void {
  const g = globalThis as unknown as { __kanbanDueLoop?: boolean };
  if (g.__kanbanDueLoop) return;
  g.__kanbanDueLoop = true;

  const tick = () => {
    runDueReminders().catch((err) =>
      console.error("due reminders failed", err),
    );
    cleanupOrphanAttachments().catch((err) =>
      console.error("orphan attachment cleanup failed", err),
    );
    cleanupOldNotifications().catch((err) =>
      console.error("notification retention cleanup failed", err),
    );
  };

  setInterval(tick, INTERVAL_MS);
  setTimeout(tick, 30_000); // first pass shortly after boot
}
