import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { SignJWT } from "jose";
import { eq, inArray } from "drizzle-orm";

const h = vi.hoisted(() => ({ token: undefined as string | undefined }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) =>
      n === "kanban_session" && h.token ? { value: h.token } : undefined,
    set: () => {},
    delete: () => {},
  }),
}));
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async () => {}),
  baseUrl: () => "http://test.local",
}));

import { db, pool } from "@/lib/db";
import {
  users,
  boards,
  boardMembers,
  columns,
  cards,
  comments,
} from "@/lib/db/schema";
import {
  archiveCard,
  restoreCard,
  deleteCard,
  listArchivedCards,
} from "@/lib/actions/cards";
import {
  archiveBoard,
  restoreBoard,
  deleteBoard,
} from "@/lib/actions/boards";
import { addComment, editComment } from "@/lib/actions/comments";
import { AuthzError } from "@/lib/auth/authz";
import {
  getBoardData,
  getBoardsForUser,
  getArchivedBoardsForUser,
} from "@/lib/data/boards";

const SUFFIX = `arch-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const emailFor = (n: string) => `${n}-${SUFFIX}@example.com`;

async function signToken(userId: string) {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

let aliceId: string, bobId: string, boardId: string, colId: string, cardId: string;
let aliceToken: string, bobToken: string;

beforeAll(async () => {
  const [alice, bob] = await db
    .insert(users)
    .values([
      { name: "Alice", email: emailFor("alice"), passwordHash: "x" },
      { name: "Bob", email: emailFor("bob"), passwordHash: "x" },
    ])
    .returning();
  aliceId = alice.id;
  bobId = bob.id;
  aliceToken = await signToken(aliceId);
  bobToken = await signToken(bobId);

  const [board] = await db
    .insert(boards)
    .values({ name: "Arch Board", ownerId: aliceId })
    .returning();
  boardId = board.id;
  await db.insert(boardMembers).values([
    { boardId, userId: aliceId, role: "owner" },
    { boardId, userId: bobId, role: "member" },
  ]);
  const [col] = await db
    .insert(columns)
    .values({ boardId, name: "To Do", position: 0 })
    .returning();
  colId = col.id;
  const [card] = await db
    .insert(cards)
    .values({ columnId: colId, title: "Ship it", position: 0 })
    .returning();
  cardId = card.id;
});

afterAll(async () => {
  await db.delete(users).where(inArray(users.id, [aliceId, bobId]));
  await pool.end();
});

function cardCount(board: Awaited<ReturnType<typeof getBoardData>>) {
  return board.columns.reduce((n, c) => n + c.cards.length, 0);
}

describe("card archive", () => {
  it("hides an archived card from the board and lists it under archived; restores it", async () => {
    h.token = aliceToken;
    await archiveCard({ cardId });
    expect(cardCount(await getBoardData(boardId))).toBe(0);
    const archived = await listArchivedCards(boardId);
    expect(archived).toHaveLength(1);
    expect(archived[0].id).toBe(cardId);

    await restoreCard({ cardId });
    expect(cardCount(await getBoardData(boardId))).toBe(1);
    expect(await listArchivedCards(boardId)).toHaveLength(0);
  });

  it("permanently deletes an archived card", async () => {
    h.token = aliceToken;
    await archiveCard({ cardId });
    await deleteCard({ cardId });
    expect(
      await db.select().from(cards).where(eq(cards.id, cardId)),
    ).toHaveLength(0);
    // recreate for later independence
    const [again] = await db
      .insert(cards)
      .values({ columnId: colId, title: "Ship it", position: 0 })
      .returning();
    cardId = again.id;
  });
});

describe("board archive", () => {
  it("hides an archived board from the dashboard; owner sees it under archived", async () => {
    h.token = aliceToken;
    await archiveBoard(boardId);

    const active = await getBoardsForUser(aliceId);
    expect(active.some((b) => b.id === boardId)).toBe(false);

    const aliceArchived = await getArchivedBoardsForUser(aliceId);
    expect(aliceArchived.some((b) => b.id === boardId)).toBe(true);

    // Bob is a member, not the owner → not in his archived list.
    const bobArchived = await getArchivedBoardsForUser(bobId);
    expect(bobArchived.some((b) => b.id === boardId)).toBe(false);

    await restoreBoard(boardId);
    expect((await getBoardsForUser(aliceId)).some((b) => b.id === boardId)).toBe(
      true,
    );
  });

  it("rejects archiving by a non-owner member", async () => {
    h.token = bobToken;
    await expect(archiveBoard(boardId)).rejects.toBeInstanceOf(AuthzError);
  });
});

describe("comment editing", () => {
  it("lets the author edit (sets editedAt) and rejects a non-author", async () => {
    h.token = aliceToken;
    const c = await addComment({ cardId, body: "frist draft" });

    await editComment({ commentId: c.id, body: "first draft (fixed)" });
    const [row] = await db.select().from(comments).where(eq(comments.id, c.id));
    expect(row.body).toBe("first draft (fixed)");
    expect(row.editedAt).not.toBeNull();

    // Bob is a board member but not the author → cannot edit.
    h.token = bobToken;
    await expect(
      editComment({ commentId: c.id, body: "hacked" }),
    ).rejects.toBeInstanceOf(AuthzError);
  });
});

describe("permanent board delete", () => {
  it("removes the board entirely", async () => {
    h.token = aliceToken;
    await deleteBoard(boardId);
    expect(
      await db.select().from(boards).where(eq(boards.id, boardId)),
    ).toHaveLength(0);
  });
});
