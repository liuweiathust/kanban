import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { SignJWT } from "jose";
import { and, asc, eq } from "drizzle-orm";

const h = vi.hoisted(() => ({ token: undefined as string | undefined }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "kanban_session" && h.token ? { value: h.token } : undefined,
    set: () => {},
    delete: () => {},
  }),
}));

import { db, pool } from "@/lib/db";
import {
  users,
  boards,
  boardMembers,
  columns,
  cards,
  comments,
  checklistItems,
  activity,
} from "@/lib/db/schema";
import { addComment, deleteComment } from "@/lib/actions/comments";
import {
  addChecklistItem,
  toggleChecklistItem,
  deleteChecklistItem,
} from "@/lib/actions/checklist";
import { createCard, moveCard } from "@/lib/actions/cards";
import { getBoardData } from "@/lib/data/boards";
import { AuthzError } from "@/lib/auth/authz";

const SUFFIX = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const emailFor = (n: string) => `collab-${n}-${SUFFIX}@example.com`;

async function signToken(userId: string): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

let ownerId: string, memberId: string, outsiderId: string;
let boardId: string, colId: string, col2Id: string, cardId: string;
let ownerToken: string, memberToken: string, outsiderToken: string;

beforeAll(async () => {
  const [owner, member, outsider] = await db
    .insert(users)
    .values([
      { name: "Owner", email: emailFor("owner"), passwordHash: "x" },
      { name: "Member", email: emailFor("member"), passwordHash: "x" },
      { name: "Outsider", email: emailFor("outsider"), passwordHash: "x" },
    ])
    .returning();
  ownerId = owner.id;
  memberId = member.id;
  outsiderId = outsider.id;
  ownerToken = await signToken(ownerId);
  memberToken = await signToken(memberId);
  outsiderToken = await signToken(outsiderId);

  const [board] = await db
    .insert(boards)
    .values({ name: "Collab Board", ownerId })
    .returning();
  boardId = board.id;
  await db.insert(boardMembers).values([
    { boardId, userId: ownerId, role: "owner" },
    { boardId, userId: memberId, role: "member" },
  ]);
  const [c1, c2] = await db
    .insert(columns)
    .values([
      { boardId, name: "To Do", position: 0 },
      { boardId, name: "Done", position: 1 },
    ])
    .returning();
  colId = c1.id;
  col2Id = c2.id;
  const [card] = await db
    .insert(cards)
    .values({ columnId: colId, title: "Discuss me", position: 0 })
    .returning();
  cardId = card.id;
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, ownerId));
  await db.delete(users).where(eq(users.id, memberId));
  await db.delete(users).where(eq(users.id, outsiderId));
  await pool.end();
});

describe("comments", () => {
  it("lets members comment and enforces delete permissions", async () => {
    h.token = ownerToken;
    const ownerComment = await addComment({ cardId, body: "owner says hi" });

    h.token = memberToken;
    const memberComment = await addComment({ cardId, body: "member says hi" });

    // Outsider (non-member) cannot comment.
    h.token = outsiderToken;
    await expect(addComment({ cardId, body: "nope" })).rejects.toThrow(AuthzError);

    // Member cannot delete the owner's comment (not author, not owner).
    h.token = memberToken;
    await expect(
      deleteComment({ commentId: ownerComment.id }),
    ).rejects.toThrow(AuthzError);

    // Author can delete their own comment.
    await deleteComment({ commentId: memberComment.id });

    // Owner can delete anyone's comment.
    h.token = memberToken;
    const another = await addComment({ cardId, body: "delete me" });
    h.token = ownerToken;
    await deleteComment({ commentId: another.id });

    // Only the owner's original comment remains.
    const remaining = await db
      .select()
      .from(comments)
      .where(eq(comments.cardId, cardId));
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(ownerComment.id);
  });
});

describe("checklist", () => {
  it("adds ordered items, toggles, and deletes", async () => {
    h.token = ownerToken;
    const a = await addChecklistItem({ cardId, text: "first" });
    const b = await addChecklistItem({ cardId, text: "second" });
    expect(b.position).toBeGreaterThan(a.position);

    await toggleChecklistItem({ itemId: a.id, done: true });
    const [toggled] = await db
      .select({ done: checklistItems.done })
      .from(checklistItems)
      .where(eq(checklistItems.id, a.id));
    expect(toggled.done).toBe(true);

    await deleteChecklistItem({ itemId: b.id });
    const rows = await db
      .select()
      .from(checklistItems)
      .where(eq(checklistItems.cardId, cardId));
    expect(rows.map((r) => r.id)).toEqual([a.id]);
  });
});

describe("activity logging", () => {
  it("records card.created and card.moved", async () => {
    h.token = ownerToken;
    const created = await createCard({ columnId: colId, title: "Track me" });

    const afterCreate = await db
      .select({ type: activity.type })
      .from(activity)
      .where(and(eq(activity.boardId, boardId), eq(activity.cardId, created.id)));
    expect(afterCreate.some((a) => a.type === "card.created")).toBe(true);

    await moveCard({ cardId: created.id, columnId: col2Id, position: 0 });
    const afterMove = await db
      .select({ type: activity.type })
      .from(activity)
      .where(eq(activity.cardId, created.id))
      .orderBy(asc(activity.createdAt));
    expect(afterMove.some((a) => a.type === "card.moved")).toBe(true);
  });
});

describe("getBoardData", () => {
  it("includes commentCount and checklist per card", async () => {
    h.token = ownerToken;
    const data = await getBoardData(boardId);
    const card = data.columns
      .flatMap((c) => c.cards)
      .find((c) => c.id === cardId);
    expect(card).toBeDefined();
    expect(card!.commentCount).toBe(1); // the owner's surviving comment
    expect(card!.checklist.length).toBe(1); // item "first"
    expect(card!.checklist[0].done).toBe(true);
    // The current user is exposed for client-side permission checks.
    expect(data.currentUserId).toBe(ownerId);
  });
});
