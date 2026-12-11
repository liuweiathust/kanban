"use server";

import { revalidateBoard } from "@/lib/realtime/emit";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  comments,
  cards,
  columns,
  boards,
  boardMembers,
  attachments,
} from "@/lib/db/schema";
import { requireCardAccess, requireBoardMember, AuthzError } from "@/lib/auth/authz";
import { commentBodySchema } from "@/lib/validation";
import { logActivity } from "@/lib/activity";
import { notify, notifyMany } from "@/lib/notifications/notify";
import { deleteUpload } from "@/lib/storage";

export async function addComment(input: {
  cardId: string;
  body: string;
  mentions?: string[];
  attachmentIds?: string[];
}) {
  const { boardId, user } = await requireCardAccess(input.cardId);

  const attachmentIds = (input.attachmentIds ?? []).filter(Boolean);
  const rawBody = input.body ?? "";
  // Body may be empty ONLY when the comment carries attachments.
  let body = rawBody.trim();
  if (body) {
    const parsed = commentBodySchema.safeParse(rawBody);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);
    body = parsed.data;
  } else if (attachmentIds.length === 0) {
    throw new Error("Comment can't be empty");
  }

  const [row] = await db
    .insert(comments)
    .values({ cardId: input.cardId, authorId: user.id, body })
    .returning();

  // Link the caller's own draft attachments for this card to the new comment.
  if (attachmentIds.length) {
    await db
      .update(attachments)
      .set({ commentId: row.id })
      .where(
        and(
          inArray(attachments.id, attachmentIds),
          eq(attachments.cardId, input.cardId),
          eq(attachments.uploaderId, user.id),
          isNull(attachments.commentId),
        ),
      );
  }

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "comment.added",
    cardId: input.cardId,
  });

  // --- Notifications (assignee + @mentions) ---
  const [card] = await db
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

  const snippet = (body || "shared an attachment").slice(0, 140);
  const data = {
    cardTitle: card?.title ?? "a card",
    boardName: card?.boardName ?? "a board",
    actorName: user.name,
    snippet,
  };

  // Validate requested mentions are members of this board (and not the author).
  let mentioned: string[] = [];
  const requested = (input.mentions ?? []).filter((id) => id !== user.id);
  if (requested.length) {
    const rows = await db
      .select({ userId: boardMembers.userId })
      .from(boardMembers)
      .where(
        and(
          eq(boardMembers.boardId, boardId),
          inArray(boardMembers.userId, requested),
        ),
      );
    mentioned = rows.map((r) => r.userId);
  }
  if (mentioned.length) {
    await notifyMany(mentioned, {
      actorId: user.id,
      type: "mention",
      boardId,
      cardId: input.cardId,
      data,
    });
  }

  // Notify the assignee about the comment — unless they were mentioned (avoid dupes).
  if (
    card?.assigneeId &&
    card.assigneeId !== user.id &&
    !mentioned.includes(card.assigneeId)
  ) {
    await notify({
      recipientId: card.assigneeId,
      actorId: user.id,
      type: "comment",
      boardId,
      cardId: input.cardId,
      data,
    });
  }

  revalidateBoard(boardId);
  return row;
}

export async function deleteComment(input: { commentId: string }) {
  // Resolve the comment -> card -> board, and capture the author.
  const [row] = await db
    .select({
      authorId: comments.authorId,
      cardId: comments.cardId,
      boardId: columns.boardId,
    })
    .from(comments)
    .innerJoin(cards, eq(comments.cardId, cards.id))
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .where(eq(comments.id, input.commentId))
    .limit(1);
  if (!row) throw new AuthzError("NOT_FOUND");

  const { user, role } = await requireBoardMember(row.boardId);
  // Only the author or the board owner may delete a comment.
  if (row.authorId !== user.id && role !== "owner") throw new AuthzError();

  // Remove the files from disk first (the DB rows cascade with the comment).
  const files = await db
    .select({ storageKey: attachments.storageKey })
    .from(attachments)
    .where(eq(attachments.commentId, input.commentId));
  await Promise.all(files.map((f) => deleteUpload(f.storageKey)));

  await db.delete(comments).where(eq(comments.id, input.commentId));
  revalidateBoard(row.boardId);
}

/** Edit a comment's text — author only. Stamps `editedAt` for the "edited" label. */
export async function editComment(input: { commentId: string; body: string }) {
  const [row] = await db
    .select({
      authorId: comments.authorId,
      boardId: columns.boardId,
    })
    .from(comments)
    .innerJoin(cards, eq(comments.cardId, cards.id))
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .where(eq(comments.id, input.commentId))
    .limit(1);
  if (!row) throw new AuthzError("NOT_FOUND");

  const { user } = await requireBoardMember(row.boardId);
  if (row.authorId !== user.id) throw new AuthzError(); // only the author may edit

  const parsed = commentBodySchema.safeParse(input.body);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);

  await db
    .update(comments)
    .set({ body: parsed.data, editedAt: new Date() })
    .where(eq(comments.id, input.commentId));
  revalidateBoard(row.boardId);
}
