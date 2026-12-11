import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { boardMembers, columns, cards, checklistItems } from "@/lib/db/schema";
import { requireUser, type SessionUser } from "./session";

export class AuthzError extends Error {
  constructor(message = "FORBIDDEN") {
    super(message);
    this.name = "AuthzError";
  }
}

export type BoardRole = "owner" | "member";

export interface BoardMembership {
  user: SessionUser;
  boardId: string;
  role: BoardRole;
}

/**
 * Verify the current user is a member of `boardId`.
 * Throws AuthzError if not. Returns the membership (with role) on success.
 * This is the single choke point for board-level authorization.
 */
export async function requireBoardMember(boardId: string): Promise<BoardMembership> {
  const user = await requireUser();
  const [membership] = await db
    .select({ role: boardMembers.role })
    .from(boardMembers)
    .where(and(eq(boardMembers.boardId, boardId), eq(boardMembers.userId, user.id)))
    .limit(1);

  if (!membership) throw new AuthzError();
  return { user, boardId, role: membership.role as BoardRole };
}

/** Require that the current user is the board OWNER (for destructive/admin ops). */
export async function requireBoardOwner(boardId: string): Promise<BoardMembership> {
  const membership = await requireBoardMember(boardId);
  if (membership.role !== "owner") throw new AuthzError();
  return membership;
}

/** Resolve the board a column belongs to, then assert membership. */
export async function requireColumnAccess(
  columnId: string,
): Promise<BoardMembership & { columnId: string }> {
  const [col] = await db
    .select({ boardId: columns.boardId })
    .from(columns)
    .where(eq(columns.id, columnId))
    .limit(1);
  if (!col) throw new AuthzError("NOT_FOUND");
  const membership = await requireBoardMember(col.boardId);
  return { ...membership, columnId };
}

/** Resolve the board a card belongs to (card -> column -> board), then assert membership. */
export async function requireCardAccess(
  cardId: string,
): Promise<BoardMembership & { cardId: string; columnId: string }> {
  const [row] = await db
    .select({ columnId: cards.columnId, boardId: columns.boardId })
    .from(cards)
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .where(eq(cards.id, cardId))
    .limit(1);
  if (!row) throw new AuthzError("NOT_FOUND");
  const membership = await requireBoardMember(row.boardId);
  return { ...membership, cardId, columnId: row.columnId };
}

/** Resolve the board a checklist item belongs to (item -> card -> column -> board). */
export async function requireChecklistItemAccess(
  itemId: string,
): Promise<BoardMembership & { itemId: string; cardId: string }> {
  const [row] = await db
    .select({ cardId: checklistItems.cardId, boardId: columns.boardId })
    .from(checklistItems)
    .innerJoin(cards, eq(checklistItems.cardId, cards.id))
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .where(eq(checklistItems.id, itemId))
    .limit(1);
  if (!row) throw new AuthzError("NOT_FOUND");
  const membership = await requireBoardMember(row.boardId);
  return { ...membership, itemId, cardId: row.cardId };
}
