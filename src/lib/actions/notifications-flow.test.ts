import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { SignJWT } from "jose";
import { and, eq, inArray, isNull } from "drizzle-orm";

const h = vi.hoisted(() => ({
  token: undefined as string | undefined,
  emailSpy: vi.fn(async () => {}),
}));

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
  sendEmail: h.emailSpy,
  baseUrl: () => "http://test.local",
}));

import { db, pool } from "@/lib/db";
import {
  users,
  boards,
  boardMembers,
  columns,
  cards,
  notifications,
} from "@/lib/db/schema";
import { updateCard } from "@/lib/actions/cards";
import { addComment } from "@/lib/actions/comments";
import {
  markAllNotificationsRead,
  deleteNotification,
  clearNotifications,
} from "@/lib/actions/notifications";
import {
  runDueReminders,
  cleanupOldNotifications,
} from "@/lib/notifications/dueReminders";

const SUFFIX = `notif-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const emailFor = (n: string) => `${n}-${SUFFIX}@example.com`;

async function signToken(userId: string): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

let aliceId: string, bobId: string, boardId: string, colId: string, cardId: string;
let aliceToken: string, bobToken: string;

function bobNotifs(type?: string) {
  const conds = [eq(notifications.userId, bobId)];
  if (type) conds.push(eq(notifications.type, type));
  return db.select().from(notifications).where(and(...conds));
}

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
    .values({ name: "Notif Board", ownerId: aliceId })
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

beforeEach(() => h.emailSpy.mockClear());

afterAll(async () => {
  await db.delete(users).where(inArray(users.id, [aliceId, bobId]));
  await pool.end();
});

describe("assignment notifications", () => {
  it("notifies the new assignee (in-app + email) and never self-notifies", async () => {
    h.token = aliceToken;
    await updateCard({ cardId, assigneeId: bobId });

    const rows = await bobNotifs("assigned");
    expect(rows).toHaveLength(1);
    expect(h.emailSpy).toHaveBeenCalledTimes(1); // default: assigned email = on

    // Bob assigning a fresh card to himself → no notification.
    const [card2] = await db
      .insert(cards)
      .values({ columnId: colId, title: "Self", position: 1 })
      .returning();
    h.token = bobToken;
    await updateCard({ cardId: card2.id, assigneeId: bobId });
    const selfNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.cardId, card2.id));
    expect(selfNotifs).toHaveLength(0);
  });
});

describe("comment + mention notifications", () => {
  it("notifies the assignee about a comment (in-app only by default)", async () => {
    h.token = aliceToken; // cardId is assigned to Bob
    await addComment({ cardId, body: "How's this going?" });

    const rows = await bobNotifs("comment");
    expect(rows).toHaveLength(1);
    expect(h.emailSpy).not.toHaveBeenCalled(); // default: comment email = off
  });

  it("notifies mentioned members (and not via a duplicate comment notice)", async () => {
    h.token = aliceToken;
    await addComment({ cardId, body: "cc @Bob", mentions: [bobId] });

    const mentions = await bobNotifs("mention");
    expect(mentions).toHaveLength(1);
    expect(h.emailSpy).toHaveBeenCalledTimes(1); // default: mention email = on
    // The comment notice was suppressed for Bob (already mentioned): still just 1 comment row.
    expect(await bobNotifs("comment")).toHaveLength(1);
  });
});

describe("due reminders", () => {
  it("notifies the assignee, sets dueNotifiedAt, and is idempotent", async () => {
    await db
      .update(cards)
      .set({
        dueDate: new Date(Date.now() - 60_000),
        dueNotifiedAt: null,
        assigneeId: bobId,
      })
      .where(eq(cards.id, cardId));

    await runDueReminders();
    expect(await bobNotifs("overdue")).toHaveLength(1);
    const [c] = await db
      .select({ n: cards.dueNotifiedAt })
      .from(cards)
      .where(eq(cards.id, cardId));
    expect(c.n).not.toBeNull();

    // Second run does not re-notify (dueNotifiedAt is set).
    await runDueReminders();
    expect(await bobNotifs("overdue")).toHaveLength(1);
  });
});

describe("mark all read", () => {
  it("clears the unread count for the user", async () => {
    h.token = bobToken;
    await markAllNotificationsRead();
    const unread = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, bobId), isNull(notifications.readAt)));
    expect(unread).toHaveLength(0);
  });
});

describe("channel preferences", () => {
  it("suppresses email when the user disables it", async () => {
    await db
      .update(users)
      .set({ notificationPrefs: { assigned: { inApp: true, email: false } } })
      .where(eq(users.id, bobId));

    const [card3] = await db
      .insert(cards)
      .values({ columnId: colId, title: "Prefs", position: 2 })
      .returning();
    h.emailSpy.mockClear();
    h.token = aliceToken;
    await updateCard({ cardId: card3.id, assigneeId: bobId });

    const rows = await db
      .select()
      .from(notifications)
      .where(
        and(eq(notifications.cardId, card3.id), eq(notifications.type, "assigned")),
      );
    expect(rows).toHaveLength(1); // in-app still created
    expect(h.emailSpy).not.toHaveBeenCalled(); // email suppressed
  });
});

describe("notification deletion", () => {
  it("deletes a single notification (owner only)", async () => {
    const [mine] = await db
      .insert(notifications)
      .values({ userId: bobId, type: "comment", boardId, data: {} })
      .returning();
    const [alices] = await db
      .insert(notifications)
      .values({ userId: aliceId, type: "comment", boardId, data: {} })
      .returning();

    h.token = bobToken;
    await deleteNotification({ id: mine.id }); // removed
    await deleteNotification({ id: alices.id }); // not Bob's → no-op

    expect(
      await db.select().from(notifications).where(eq(notifications.id, mine.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(notifications).where(eq(notifications.id, alices.id)),
    ).toHaveLength(1);
    await db.delete(notifications).where(eq(notifications.id, alices.id));
  });

  it("clears only read notifications with scope 'read'", async () => {
    await db.delete(notifications).where(eq(notifications.userId, bobId));
    await db.insert(notifications).values([
      { userId: bobId, type: "comment", boardId, data: {}, readAt: new Date() },
      { userId: bobId, type: "comment", boardId, data: {} }, // unread
    ]);
    h.token = bobToken;
    await clearNotifications("read");
    const remaining = await bobNotifs();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].readAt).toBeNull();
  });

  it("clears everything with scope 'all'", async () => {
    h.token = bobToken;
    await clearNotifications("all");
    expect(await bobNotifs()).toHaveLength(0);
  });
});

describe("notification retention", () => {
  it("purges read notifications past the window; keeps recent + unread", async () => {
    const old = new Date(Date.now() - 61 * 24 * 60 * 60 * 1000);
    await db.insert(notifications).values([
      { userId: bobId, type: "comment", boardId, data: {}, readAt: old, createdAt: old },
      { userId: bobId, type: "comment", boardId, data: {}, createdAt: old }, // old but unread
      { userId: bobId, type: "comment", boardId, data: {}, readAt: new Date() }, // recent read
    ]);
    await cleanupOldNotifications();
    const rows = await bobNotifs();
    expect(rows).toHaveLength(2); // only the old-read one was purged
    expect(rows.some((r) => r.readAt === null)).toBe(true); // unread kept
  });
});
