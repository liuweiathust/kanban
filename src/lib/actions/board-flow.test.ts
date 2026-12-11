import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { SignJWT } from "jose";
import { eq, inArray, asc } from "drizzle-orm";

// --- Mock the Next.js request primitives so server actions run under vitest ---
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
import { users, boards, boardMembers, columns, cards } from "@/lib/db/schema";
import { createColumn, moveColumn } from "@/lib/actions/columns";
import { createCard, moveCard, updateCard } from "@/lib/actions/cards";
import { AuthzError } from "@/lib/auth/authz";

const SUFFIX = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const emailFor = (n: string) => `test-${n}-${SUFFIX}@example.com`;

async function signToken(userId: string): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

let ownerId: string;
let outsiderId: string;
let boardId: string;
let ownerToken: string;
let outsiderToken: string;

beforeAll(async () => {
  const [owner, outsider] = await db
    .insert(users)
    .values([
      { name: "Owner", email: emailFor("owner"), passwordHash: "x" },
      { name: "Outsider", email: emailFor("outsider"), passwordHash: "x" },
    ])
    .returning();
  ownerId = owner.id;
  outsiderId = outsider.id;
  ownerToken = await signToken(ownerId);
  outsiderToken = await signToken(outsiderId);

  const [board] = await db
    .insert(boards)
    .values({ name: "Test Board", ownerId })
    .returning();
  boardId = board.id;
  await db
    .insert(boardMembers)
    .values({ boardId, userId: ownerId, role: "owner" });
});

afterAll(async () => {
  await db.delete(users).where(inArray(users.id, [ownerId, outsiderId]));
  await pool.end();
});

describe("column + card flow (auth + ordering)", () => {
  it("creates columns with increasing positions", async () => {
    h.token = ownerToken;
    const todo = await createColumn({ boardId, name: "To Do" });
    const doing = await createColumn({ boardId, name: "Doing" });
    expect(doing.position).toBeGreaterThan(todo.position);
  });

  it("creates cards and moves one to the front, persisting order", async () => {
    h.token = ownerToken;
    const [col] = await db
      .select()
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .orderBy(asc(columns.position))
      .limit(1);

    const a = await createCard({ columnId: col.id, title: "A" });
    const b = await createCard({ columnId: col.id, title: "B" });
    const c = await createCard({ columnId: col.id, title: "C" });
    expect([a.position, b.position, c.position]).toEqual(
      [...[a.position, b.position, c.position]].sort((x, y) => x - y),
    );

    // Move C to the front (position before A).
    await moveCard({ cardId: c.id, columnId: col.id, position: a.position - 1 });

    const ordered = await db
      .select({ title: cards.title })
      .from(cards)
      .where(eq(cards.columnId, col.id))
      .orderBy(asc(cards.position));
    expect(ordered.map((r) => r.title)).toEqual(["C", "A", "B"]);
  });

  it("moves a card across columns", async () => {
    h.token = ownerToken;
    const cols = await db
      .select()
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .orderBy(asc(columns.position));
    const [from, to] = cols;

    const card = await createCard({ columnId: from.id, title: "Movable" });
    await moveCard({ cardId: card.id, columnId: to.id, position: 0 });

    const [moved] = await db
      .select({ columnId: cards.columnId })
      .from(cards)
      .where(eq(cards.id, card.id));
    expect(moved.columnId).toBe(to.id);
  });

  it("updates a card's title", async () => {
    h.token = ownerToken;
    const [col] = await db
      .select()
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .limit(1);
    const card = await createCard({ columnId: col.id, title: "Old title" });
    await updateCard({ cardId: card.id, title: "New title" });
    const [updated] = await db
      .select({ title: cards.title })
      .from(cards)
      .where(eq(cards.id, card.id));
    expect(updated.title).toBe("New title");
  });
});

describe("authorization", () => {
  it("rejects a non-member creating a card", async () => {
    h.token = ownerToken;
    const [col] = await db
      .select()
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .limit(1);

    h.token = outsiderToken; // switch identity to the outsider
    await expect(createCard({ columnId: col.id, title: "Nope" })).rejects.toThrow(
      AuthzError,
    );
  });

  it("rejects an unauthenticated column move", async () => {
    h.token = undefined;
    const [col] = await db
      .select()
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .limit(1);
    await expect(
      moveColumn({ columnId: col.id, position: 99 }),
    ).rejects.toThrow();
  });
});
