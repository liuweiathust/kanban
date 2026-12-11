import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  boards,
  boardMembers,
  columns,
  cards,
  labels,
  cardLabels,
  comments,
  checklistItems,
  activity,
  users,
} from "@/lib/db/schema";
import { requireBoardMember } from "@/lib/auth/authz";
import type { BoardData, CardView, ActivityView } from "@/lib/types";

export type {
  BoardData,
  BoardMemberView,
  CardView,
  ColumnView,
  LabelView,
} from "@/lib/types";

export interface BoardSummary {
  id: string;
  name: string;
  role: "owner" | "member";
  createdAt: Date;
}

/** Active (non-archived) boards the user belongs to, newest first. */
export async function getBoardsForUser(userId: string): Promise<BoardSummary[]> {
  const rows = await db
    .select({
      id: boards.id,
      name: boards.name,
      role: boardMembers.role,
      createdAt: boards.createdAt,
    })
    .from(boardMembers)
    .innerJoin(boards, eq(boardMembers.boardId, boards.id))
    .where(and(eq(boardMembers.userId, userId), isNull(boards.archivedAt)))
    .orderBy(asc(boards.createdAt));

  return rows.map((r) => ({ ...r, role: r.role as "owner" | "member" }));
}

export interface ArchivedBoard {
  id: string;
  name: string;
  archivedAt: string;
}

/** Archived boards the user OWNS (only owners can archive/restore/delete). */
export async function getArchivedBoardsForUser(
  userId: string,
): Promise<ArchivedBoard[]> {
  const rows = await db
    .select({
      id: boards.id,
      name: boards.name,
      archivedAt: boards.archivedAt,
    })
    .from(boardMembers)
    .innerJoin(boards, eq(boardMembers.boardId, boards.id))
    .where(
      and(
        eq(boardMembers.userId, userId),
        eq(boardMembers.role, "owner"),
        isNotNull(boards.archivedAt),
      ),
    )
    .orderBy(desc(boards.archivedAt));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    archivedAt: (r.archivedAt ?? new Date()).toISOString(),
  }));
}

// ---- Full board payload (used by the board page + polling endpoint) ----

/**
 * Load a complete board (columns -> cards -> labels + members) after verifying
 * the current user is a member. Throws AuthzError otherwise.
 */
export async function getBoardData(boardId: string): Promise<BoardData> {
  const membership = await requireBoardMember(boardId);

  const [board] = await db
    .select({ id: boards.id, name: boards.name, ownerId: boards.ownerId })
    .from(boards)
    .where(eq(boards.id, boardId))
    .limit(1);
  if (!board) throw new Error("NOT_FOUND");

  const [memberRows, labelRows, columnRows] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        image: users.image,
        role: boardMembers.role,
      })
      .from(boardMembers)
      .innerJoin(users, eq(boardMembers.userId, users.id))
      .where(eq(boardMembers.boardId, boardId))
      .orderBy(asc(users.name)),
    db
      .select({ id: labels.id, name: labels.name, color: labels.color })
      .from(labels)
      .where(eq(labels.boardId, boardId))
      .orderBy(asc(labels.name)),
    db
      .select({
        id: columns.id,
        name: columns.name,
        position: columns.position,
      })
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .orderBy(asc(columns.position)),
  ]);

  const columnIds = columnRows.map((c) => c.id);
  const cardRows = columnIds.length
    ? await db
        .select({
          id: cards.id,
          columnId: cards.columnId,
          title: cards.title,
          description: cards.description,
          position: cards.position,
          dueDate: cards.dueDate,
          assigneeId: cards.assigneeId,
        })
        .from(cards)
        .where(and(inArray(cards.columnId, columnIds), isNull(cards.archivedAt)))
        .orderBy(asc(cards.position))
    : [];

  const cardIds = cardRows.map((c) => c.id);
  const [cardLabelRows, commentCountRows, checklistRows] = cardIds.length
    ? await Promise.all([
        db
          .select({ cardId: cardLabels.cardId, labelId: cardLabels.labelId })
          .from(cardLabels)
          .where(inArray(cardLabels.cardId, cardIds)),
        db
          .select({ cardId: comments.cardId, n: count() })
          .from(comments)
          .where(inArray(comments.cardId, cardIds))
          .groupBy(comments.cardId),
        db
          .select({
            id: checklistItems.id,
            cardId: checklistItems.cardId,
            text: checklistItems.text,
            done: checklistItems.done,
            position: checklistItems.position,
          })
          .from(checklistItems)
          .where(inArray(checklistItems.cardId, cardIds))
          .orderBy(asc(checklistItems.position)),
      ])
    : [[], [], []];

  const labelsByCard = new Map<string, string[]>();
  for (const cl of cardLabelRows) {
    const arr = labelsByCard.get(cl.cardId) ?? [];
    arr.push(cl.labelId);
    labelsByCard.set(cl.cardId, arr);
  }

  const commentCountByCard = new Map<string, number>();
  for (const r of commentCountRows) commentCountByCard.set(r.cardId, r.n);

  const checklistByCard = new Map<string, CardView["checklist"]>();
  for (const it of checklistRows) {
    const arr = checklistByCard.get(it.cardId) ?? [];
    arr.push({ id: it.id, text: it.text, done: it.done, position: it.position });
    checklistByCard.set(it.cardId, arr);
  }

  const cardsByColumn = new Map<string, CardView[]>();
  for (const c of cardRows) {
    const arr = cardsByColumn.get(c.columnId) ?? [];
    arr.push({
      id: c.id,
      columnId: c.columnId,
      title: c.title,
      description: c.description,
      position: c.position,
      dueDate: c.dueDate ? c.dueDate.toISOString() : null,
      assigneeId: c.assigneeId,
      labelIds: labelsByCard.get(c.id) ?? [],
      commentCount: commentCountByCard.get(c.id) ?? 0,
      checklist: checklistByCard.get(c.id) ?? [],
    });
    cardsByColumn.set(c.columnId, arr);
  }

  return {
    id: board.id,
    name: board.name,
    ownerId: board.ownerId,
    currentUserId: membership.user.id,
    currentUserRole: membership.role,
    members: memberRows.map((m) => ({ ...m, role: m.role as "owner" | "member" })),
    labels: labelRows,
    columns: columnRows.map((col) => ({
      id: col.id,
      name: col.name,
      position: col.position,
      cards: cardsByColumn.get(col.id) ?? [],
    })),
  };
}

/** Recent activity for a board (newest first), for the activity drawer. */
export async function getBoardActivity(
  boardId: string,
  limit = 50,
): Promise<ActivityView[]> {
  await requireBoardMember(boardId);
  const rows = await db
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
    .where(eq(activity.boardId, boardId))
    .orderBy(desc(activity.createdAt))
    .limit(limit);

  return rows.map((a) => ({
    id: a.id,
    type: a.type,
    actorId: a.actorId,
    actorName: a.actorName ?? "Someone",
    cardId: a.cardId,
    cardTitle: a.cardTitle ?? null,
    meta: (a.meta as Record<string, unknown> | null) ?? null,
    createdAt: a.createdAt.toISOString(),
  }));
}

/** Lightweight existence + membership check used by the page before rendering. */
export async function userIsBoardMember(boardId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ boardId: boardMembers.boardId })
    .from(boardMembers)
    .where(and(eq(boardMembers.boardId, boardId), eq(boardMembers.userId, userId)))
    .limit(1);
  return Boolean(row);
}
