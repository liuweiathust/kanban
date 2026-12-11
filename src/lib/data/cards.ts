import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments, activity, cards, users, attachments } from "@/lib/db/schema";
import { requireCardAccess } from "@/lib/auth/authz";
import { isImage } from "@/lib/storage";
import type { AttachmentView, CardDetail } from "@/lib/types";

/**
 * Full detail for a single card (comments + its activity feed), after verifying
 * the current user is a member of the owning board.
 */
export async function getCardDetail(cardId: string): Promise<CardDetail> {
  await requireCardAccess(cardId);

  const [commentRows, activityRows] = await Promise.all([
    db
      .select({
        id: comments.id,
        cardId: comments.cardId,
        authorId: comments.authorId,
        authorName: users.name,
        body: comments.body,
        createdAt: comments.createdAt,
        editedAt: comments.editedAt,
      })
      .from(comments)
      .innerJoin(users, eq(comments.authorId, users.id))
      .where(eq(comments.cardId, cardId))
      .orderBy(asc(comments.createdAt)),
    db
      .select({
        id: activity.id,
        type: activity.type,
        actorId: activity.actorId,
        actorName: users.name,
        cardId: activity.cardId,
        cardTitle: cards.title,
        meta: activity.meta,
        createdAt: activity.createdAt,
      })
      .from(activity)
      .leftJoin(users, eq(activity.actorId, users.id))
      .leftJoin(cards, eq(activity.cardId, cards.id))
      .where(eq(activity.cardId, cardId))
      .orderBy(desc(activity.createdAt))
      .limit(50),
  ]);

  // Batch-load attachments for these comments and group them per comment.
  const commentIds = commentRows.map((c) => c.id);
  const byComment = new Map<string, AttachmentView[]>();
  if (commentIds.length) {
    const attachmentRows = await db
      .select({
        id: attachments.id,
        commentId: attachments.commentId,
        filename: attachments.filename,
        contentType: attachments.contentType,
        size: attachments.size,
      })
      .from(attachments)
      .where(inArray(attachments.commentId, commentIds))
      .orderBy(asc(attachments.createdAt));
    for (const a of attachmentRows) {
      if (!a.commentId) continue;
      const view: AttachmentView = {
        id: a.id,
        filename: a.filename,
        contentType: a.contentType,
        size: a.size,
        url: `/api/attachments/${a.id}`,
        isImage: isImage(a.contentType),
      };
      const list = byComment.get(a.commentId);
      if (list) list.push(view);
      else byComment.set(a.commentId, [view]);
    }
  }

  return {
    comments: commentRows.map((c) => ({
      id: c.id,
      cardId: c.cardId,
      authorId: c.authorId,
      authorName: c.authorName,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      editedAt: c.editedAt ? c.editedAt.toISOString() : null,
      attachments: byComment.get(c.id) ?? [],
    })),
    activity: activityRows.map((a) => ({
      id: a.id,
      type: a.type,
      actorId: a.actorId,
      actorName: a.actorName ?? "Someone",
      cardId: a.cardId,
      cardTitle: a.cardTitle ?? null,
      meta: (a.meta as Record<string, unknown> | null) ?? null,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}
