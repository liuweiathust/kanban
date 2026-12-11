"use server";

import { revalidateBoard } from "@/lib/realtime/emit";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { labels, cardLabels } from "@/lib/db/schema";
import {
  requireBoardMember,
  requireCardAccess,
  AuthzError,
} from "@/lib/auth/authz";
import { labelNameSchema, labelColorSchema } from "@/lib/validation";

async function boardIdForLabel(labelId: string): Promise<string> {
  const [row] = await db
    .select({ boardId: labels.boardId })
    .from(labels)
    .where(eq(labels.id, labelId))
    .limit(1);
  if (!row) throw new AuthzError("NOT_FOUND");
  return row.boardId;
}

export async function createLabel(input: {
  boardId: string;
  name: string;
  color: string;
}) {
  await requireBoardMember(input.boardId);
  const name = labelNameSchema.parse(input.name);
  const color = labelColorSchema.parse(input.color);

  const [row] = await db
    .insert(labels)
    .values({ boardId: input.boardId, name, color })
    .returning();

  revalidateBoard(input.boardId);
  return row;
}

export async function deleteLabel(input: { labelId: string }) {
  const boardId = await boardIdForLabel(input.labelId);
  await requireBoardMember(boardId);
  await db.delete(labels).where(eq(labels.id, input.labelId));
  revalidateBoard(boardId);
}

/** Replace the full set of labels attached to a card. */
export async function setCardLabels(input: { cardId: string; labelIds: string[] }) {
  const { boardId } = await requireCardAccess(input.cardId);

  // Only labels belonging to this board may be attached.
  const validLabels = input.labelIds.length
    ? await db
        .select({ id: labels.id })
        .from(labels)
        .where(
          and(inArray(labels.id, input.labelIds), eq(labels.boardId, boardId)),
        )
    : [];
  const validIds = new Set(validLabels.map((l) => l.id));
  const toAttach = input.labelIds.filter((id) => validIds.has(id));

  await db.transaction(async (tx) => {
    await tx.delete(cardLabels).where(eq(cardLabels.cardId, input.cardId));
    if (toAttach.length) {
      await tx
        .insert(cardLabels)
        .values(toAttach.map((labelId) => ({ cardId: input.cardId, labelId })));
    }
  });

  revalidateBoard(boardId);
}
