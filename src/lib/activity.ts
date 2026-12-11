import "server-only";
import { db } from "@/lib/db";
import { activity } from "@/lib/db/schema";

export type ActivityType =
  | "card.created"
  | "card.moved"
  | "card.updated"
  | "card.deleted"
  | "card.archived"
  | "card.restored"
  | "column.created"
  | "column.renamed"
  | "column.deleted"
  | "member.added"
  | "member.invited"
  | "member.removed"
  | "comment.added";

/** Anything with an `.insert` method — the db client or a transaction. */
type Inserter = Pick<typeof db, "insert">;

export interface ActivityEvent {
  boardId: string;
  actorId: string | null;
  type: ActivityType;
  cardId?: string | null;
  meta?: Record<string, unknown> | null;
}

/**
 * Append an activity row. Pass the surrounding transaction when one exists so the
 * event commits atomically with the mutation; otherwise pass the shared `db`.
 * Never throws in a way that should break the mutation — activity is best-effort.
 */
export async function logActivity(runner: Inserter, event: ActivityEvent): Promise<void> {
  try {
    await runner.insert(activity).values({
      boardId: event.boardId,
      actorId: event.actorId,
      type: event.type,
      cardId: event.cardId ?? null,
      meta: event.meta ?? null,
    });
  } catch (err) {
    console.error("logActivity failed", event.type, err);
  }
}
