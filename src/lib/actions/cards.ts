"use server";

import { revalidateBoard } from "@/lib/realtime/emit";
import { and, desc, eq, inArray, isNotNull, max } from "drizzle-orm";
import { db } from "@/lib/db";
import { cards, columns, boards, boardMembers } from "@/lib/db/schema";
import {
  requireCardAccess,
  requireColumnAccess,
  requireBoardMember,
  AuthzError,
} from "@/lib/auth/authz";
import { cardTitleSchema, cardDescriptionSchema } from "@/lib/validation";
import { logActivity } from "@/lib/activity";
import { notify } from "@/lib/notifications/notify";

const FIELD_LABELS: Record<string, string> = {
  title: "title",
  description: "description",
  dueDate: "due date",
  assigneeId: "assignee",
};

export async function createCard(input: { columnId: string; title: string }) {
  const { boardId, user } = await requireColumnAccess(input.columnId);
  const parsed = cardTitleSchema.safeParse(input.title);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);

  const [{ maxPos } = { maxPos: null }] = await db
    .select({ maxPos: max(cards.position) })
    .from(cards)
    .where(eq(cards.columnId, input.columnId));

  const position = (maxPos ?? -1) + 1;
  const [row] = await db
    .insert(cards)
    .values({ columnId: input.columnId, title: parsed.data, position })
    .returning();

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "card.created",
    cardId: row.id,
  });

  revalidateBoard(boardId);
  return row;
}

export interface UpdateCardInput {
  cardId: string;
  title?: string;
  description?: string | null;
  dueDate?: string | null; // ISO string or null to clear
  assigneeId?: string | null; // user id or null to unassign
}

export async function updateCard(input: UpdateCardInput) {
  const { boardId, user } = await requireCardAccess(input.cardId);

  const patch: Partial<typeof cards.$inferInsert> = {};

  if (input.title !== undefined) {
    const parsed = cardTitleSchema.safeParse(input.title);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);
    patch.title = parsed.data;
  }

  if (input.description !== undefined) {
    if (input.description === null) {
      patch.description = null;
    } else {
      const parsed = cardDescriptionSchema.safeParse(input.description);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);
      patch.description = parsed.data ?? null;
    }
  }

  if (input.dueDate !== undefined) {
    patch.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    // A new due date should be eligible for a fresh reminder.
    patch.dueNotifiedAt = null;
  }

  let assignTarget: string | null = null;
  if (input.assigneeId !== undefined) {
    if (input.assigneeId === null) {
      patch.assigneeId = null;
    } else {
      // Assignee must be a member of this board.
      const [member] = await db
        .select({ userId: boardMembers.userId })
        .from(boardMembers)
        .where(
          and(
            eq(boardMembers.boardId, boardId),
            eq(boardMembers.userId, input.assigneeId),
          ),
        )
        .limit(1);
      if (!member) throw new AuthzError("ASSIGNEE_NOT_MEMBER");
      patch.assigneeId = input.assigneeId;
      assignTarget = input.assigneeId;
    }
  }

  if (Object.keys(patch).length === 0) return;

  // Capture context for an assignment notification (before applying the change).
  let assignmentContext: { cardTitle: string; boardName: string; changed: boolean } | null =
    null;
  if (assignTarget && assignTarget !== user.id) {
    const [row] = await db
      .select({
        title: cards.title,
        assigneeId: cards.assigneeId,
        boardName: boards.name,
      })
      .from(cards)
      .innerJoin(columns, eq(cards.columnId, columns.id))
      .innerJoin(boards, eq(columns.boardId, boards.id))
      .where(eq(cards.id, input.cardId))
      .limit(1);
    if (row) {
      assignmentContext = {
        cardTitle: row.title,
        boardName: row.boardName,
        changed: row.assigneeId !== assignTarget,
      };
    }
  }

  await db.update(cards).set(patch).where(eq(cards.id, input.cardId));
  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "card.updated",
    cardId: input.cardId,
    meta: {
      fields: Object.keys(patch)
        .filter((k) => k in FIELD_LABELS)
        .map((k) => FIELD_LABELS[k]),
    },
  });

  if (assignTarget && assignmentContext?.changed) {
    await notify({
      recipientId: assignTarget,
      actorId: user.id,
      type: "assigned",
      boardId,
      cardId: input.cardId,
      data: {
        cardTitle: assignmentContext.cardTitle,
        boardName: assignmentContext.boardName,
        actorName: user.name,
      },
    });
  }

  revalidateBoard(boardId);
}

export async function deleteCard(input: { cardId: string }) {
  const { boardId, user } = await requireCardAccess(input.cardId);
  const [existing] = await db
    .select({ title: cards.title })
    .from(cards)
    .where(eq(cards.id, input.cardId))
    .limit(1);

  await db.delete(cards).where(eq(cards.id, input.cardId));

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "card.deleted",
    meta: { title: existing?.title ?? "a card" },
  });

  revalidateBoard(boardId);
}

/** Soft-delete: hide a card from the board but keep its data (restorable). */
export async function archiveCard(input: { cardId: string }) {
  const { boardId, user } = await requireCardAccess(input.cardId);
  const [existing] = await db
    .select({ title: cards.title })
    .from(cards)
    .where(eq(cards.id, input.cardId))
    .limit(1);

  await db
    .update(cards)
    .set({ archivedAt: new Date() })
    .where(eq(cards.id, input.cardId));

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "card.archived",
    meta: { title: existing?.title ?? "a card" },
  });
  revalidateBoard(boardId);
}

/** Bring an archived card back onto the board. */
export async function restoreCard(input: { cardId: string }) {
  const { boardId, user } = await requireCardAccess(input.cardId);
  const [existing] = await db
    .select({ title: cards.title })
    .from(cards)
    .where(eq(cards.id, input.cardId))
    .limit(1);

  await db
    .update(cards)
    .set({ archivedAt: null })
    .where(eq(cards.id, input.cardId));

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "card.restored",
    meta: { title: existing?.title ?? "a card" },
  });
  revalidateBoard(boardId);
}

export interface ArchivedCard {
  id: string;
  title: string;
  columnName: string;
  archivedAt: string;
}

/** Archived cards for a board (newest first), for the "Archived" dialog. */
export async function listArchivedCards(
  boardId: string,
): Promise<ArchivedCard[]> {
  await requireBoardMember(boardId);
  const rows = await db
    .select({
      id: cards.id,
      title: cards.title,
      columnName: columns.name,
      archivedAt: cards.archivedAt,
    })
    .from(cards)
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .where(and(eq(columns.boardId, boardId), isNotNull(cards.archivedAt)))
    .orderBy(desc(cards.archivedAt));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    columnName: r.columnName,
    archivedAt: (r.archivedAt ?? new Date()).toISOString(),
  }));
}

/**
 * Move a card to a (possibly different) column at a new fractional position.
 * `position` is computed client-side from the neighbors in the drop target.
 */
export async function moveCard(input: {
  cardId: string;
  columnId: string;
  position: number;
}) {
  const card = await requireCardAccess(input.cardId);
  // Verify the target column belongs to the same board.
  const target = await requireColumnAccess(input.columnId);
  if (target.boardId !== card.boardId) throw new AuthzError();

  const changedColumn = card.columnId !== input.columnId;

  await db
    .update(cards)
    .set({ columnId: input.columnId, position: input.position })
    .where(eq(cards.id, input.cardId));

  // Only log genuine column moves — not same-column reordering (avoids noise).
  if (changedColumn) {
    const cols = await db
      .select({ id: columns.id, name: columns.name })
      .from(columns)
      .where(inArray(columns.id, [card.columnId, input.columnId]));
    const nameOf = (id: string) => cols.find((c) => c.id === id)?.name ?? "a column";
    await logActivity(db, {
      boardId: card.boardId,
      actorId: card.user.id,
      type: "card.moved",
      cardId: input.cardId,
      meta: { from: nameOf(card.columnId), to: nameOf(input.columnId) },
    });
  }

  revalidateBoard(card.boardId);
}
