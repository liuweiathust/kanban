import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { invites, boardMembers, boards, users } from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { isExpired } from "@/lib/tokens";

export interface InviteContext {
  token: string;
  email: string;
  boardId: string;
  boardName: string;
  inviterName: string;
  expired: boolean;
}

/** Everything the /invite/[token] page needs to render, or null if the token is unknown. */
export async function getInviteContext(token: string): Promise<InviteContext | null> {
  const [row] = await db
    .select({
      token: invites.token,
      email: invites.email,
      boardId: invites.boardId,
      boardName: boards.name,
      inviterName: users.name,
      expiresAt: invites.expiresAt,
    })
    .from(invites)
    .innerJoin(boards, eq(invites.boardId, boards.id))
    .leftJoin(users, eq(invites.invitedById, users.id))
    .where(eq(invites.token, token))
    .limit(1);
  if (!row) return null;
  return {
    token: row.token,
    email: row.email,
    boardId: row.boardId,
    boardName: row.boardName,
    inviterName: row.inviterName ?? "A teammate",
    expired: isExpired(row.expiresAt),
  };
}

interface AcceptingUser {
  id: string;
  email: string;
  name: string;
}

/**
 * Accept every non-expired pending invite addressed to this user's email.
 * Called after signup so invited teammates land straight on their boards.
 */
export async function acceptPendingInvitesForUser(user: AcceptingUser): Promise<void> {
  const rows = await db.select().from(invites).where(eq(invites.email, user.email));
  for (const inv of rows) {
    if (isExpired(inv.expiresAt)) continue;
    await db
      .insert(boardMembers)
      .values({ boardId: inv.boardId, userId: user.id, role: inv.role })
      .onConflictDoNothing();
    await logActivity(db, {
      boardId: inv.boardId,
      actorId: inv.invitedById ?? user.id,
      type: "member.added",
      meta: { memberName: user.name },
    });
  }
  // Clean up all invites (accepted + any expired) for this email.
  if (rows.length) {
    await db.delete(invites).where(eq(invites.email, user.email));
  }
}

export interface AcceptInviteResult {
  boardId?: string;
  error?: string;
}

/** Accept a single invite by its token for an already-logged-in user. */
export async function acceptInviteByToken(
  token: string,
  user: AcceptingUser,
): Promise<AcceptInviteResult> {
  const [inv] = await db
    .select()
    .from(invites)
    .where(eq(invites.token, token))
    .limit(1);
  if (!inv) return { error: "This invitation is invalid or has already been used." };
  if (isExpired(inv.expiresAt)) {
    await db.delete(invites).where(eq(invites.id, inv.id));
    return { error: "This invitation has expired. Ask for a new one." };
  }
  if (inv.email !== user.email) {
    return {
      error: `This invitation is for ${inv.email}. Sign in with that email to accept it.`,
    };
  }

  await db
    .insert(boardMembers)
    .values({ boardId: inv.boardId, userId: user.id, role: inv.role })
    .onConflictDoNothing();
  await logActivity(db, {
    boardId: inv.boardId,
    actorId: inv.invitedById ?? user.id,
    type: "member.added",
    meta: { memberName: user.name },
  });
  await db.delete(invites).where(eq(invites.id, inv.id));
  return { boardId: inv.boardId };
}

/** Look up an invite for display on the accept page (no side effects). */
export async function getInviteByToken(token: string) {
  const [inv] = await db
    .select()
    .from(invites)
    .where(eq(invites.token, token))
    .limit(1);
  return inv ?? null;
}

/** Does a pending invite already exist for this board + email? */
export async function findInvite(boardId: string, email: string) {
  const [inv] = await db
    .select()
    .from(invites)
    .where(and(eq(invites.boardId, boardId), eq(invites.email, email)))
    .limit(1);
  return inv ?? null;
}
