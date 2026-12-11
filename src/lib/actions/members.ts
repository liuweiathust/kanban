"use server";

import { revalidateBoard } from "@/lib/realtime/emit";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, boards, boardMembers, invites } from "@/lib/db/schema";
import { requireBoardMember, requireBoardOwner } from "@/lib/auth/authz";
import { logActivity } from "@/lib/activity";
import { emailSchema } from "@/lib/validation";
import { generateToken, expiresIn, DAY_MS } from "@/lib/tokens";
import { sendEmail, baseUrl } from "@/lib/email";
import { findInvite } from "@/lib/invites";
import { getT } from "@/lib/i18n/server";

export interface InviteResult {
  ok: boolean;
  error?: string;
  /** True when an email invitation was sent (the person has no account yet). */
  pending?: boolean;
}

/**
 * Invite someone to a board by email. If they already have an account they're
 * added immediately; otherwise a pending invitation is created and emailed with
 * an accept link. Any board member may invite; new members get the "member" role.
 */
export async function inviteMember(input: {
  boardId: string;
  email: string;
}): Promise<InviteResult> {
  const { user: actor } = await requireBoardMember(input.boardId);
  const parsed = emailSchema.safeParse(input.email);
  if (!parsed.success) return { ok: false, error: "Enter a valid email" };
  const email = parsed.data;

  const [user] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  // Existing account → add straight away.
  if (user) {
    const [existing] = await db
      .select({ userId: boardMembers.userId })
      .from(boardMembers)
      .where(
        and(
          eq(boardMembers.boardId, input.boardId),
          eq(boardMembers.userId, user.id),
        ),
      )
      .limit(1);
    if (existing) return { ok: false, error: "That person is already a member" };

    await db
      .insert(boardMembers)
      .values({ boardId: input.boardId, userId: user.id, role: "member" });
    await logActivity(db, {
      boardId: input.boardId,
      actorId: actor.id,
      type: "member.added",
      meta: { memberName: user.name },
    });
    revalidateBoard(input.boardId);
    return { ok: true };
  }

  // No account yet → create / refresh a pending invite and email a link.
  const [board] = await db
    .select({ name: boards.name })
    .from(boards)
    .where(eq(boards.id, input.boardId))
    .limit(1);

  const token = generateToken();
  const expiresAt = expiresIn(7 * DAY_MS);
  const existingInvite = await findInvite(input.boardId, email);
  if (existingInvite) {
    await db
      .update(invites)
      .set({ token, expiresAt, invitedById: actor.id })
      .where(eq(invites.id, existingInvite.id));
  } else {
    await db.insert(invites).values({
      boardId: input.boardId,
      email,
      role: "member",
      token,
      invitedById: actor.id,
      expiresAt,
    });
  }

  const link = `${baseUrl()}/invite/${token}`;
  const { t } = await getT();
  const boardName = board?.name ?? t("email.aBoard");
  await sendEmail({
    to: email,
    subject: t("email.inviteSubject", { board: boardName }),
    text: t("email.inviteBody", { actor: actor.name, board: boardName, link }),
  });
  await logActivity(db, {
    boardId: input.boardId,
    actorId: actor.id,
    type: "member.invited",
    meta: { email },
  });

  revalidateBoard(input.boardId);
  return { ok: true, pending: true };
}

/** Pending (unaccepted) invitations for a board — for the members dialog. */
export async function listPendingInvites(boardId: string) {
  await requireBoardMember(boardId);
  return db
    .select({ id: invites.id, email: invites.email, createdAt: invites.createdAt })
    .from(invites)
    .where(eq(invites.boardId, boardId));
}

/** Revoke a pending invitation (owner only). */
export async function revokeInvite(input: { inviteId: string }) {
  const [inv] = await db
    .select({ boardId: invites.boardId })
    .from(invites)
    .where(eq(invites.id, input.inviteId))
    .limit(1);
  if (!inv) return;
  await requireBoardOwner(inv.boardId);
  await db.delete(invites).where(eq(invites.id, input.inviteId));
  revalidateBoard(inv.boardId);
}

/** Remove a member from a board. Owner-only; the owner cannot be removed. */
export async function removeMember(input: { boardId: string; userId: string }) {
  const { user: actor } = await requireBoardOwner(input.boardId);

  const [board] = await db
    .select({ ownerId: boards.ownerId })
    .from(boards)
    .where(eq(boards.id, input.boardId))
    .limit(1);
  if (board && board.ownerId === input.userId) {
    throw new Error("Cannot remove the board owner");
  }

  const [removed] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);

  await db
    .delete(boardMembers)
    .where(
      and(
        eq(boardMembers.boardId, input.boardId),
        eq(boardMembers.userId, input.userId),
      ),
    );

  await logActivity(db, {
    boardId: input.boardId,
    actorId: actor.id,
    type: "member.removed",
    meta: { memberName: removed?.name ?? "a member" },
  });

  revalidateBoard(input.boardId);
}
