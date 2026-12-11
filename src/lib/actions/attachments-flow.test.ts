import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { SignJWT } from "jose";
import { eq, inArray } from "drizzle-orm";
import { mkdtempSync, rmSync } from "node:fs";
import { stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Isolate uploads under a temp dir for this test file.
const UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), "kanban-att-"));
process.env.UPLOAD_DIR = UPLOAD_DIR;

const h = vi.hoisted(() => ({
  token: undefined as string | undefined,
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
  attachments,
} from "@/lib/db/schema";
import { addComment, deleteComment } from "@/lib/actions/comments";
import { getCardDetail } from "@/lib/data/cards";
import { cleanupOrphanAttachments } from "@/lib/notifications/dueReminders";
import { saveUpload, uploadDir } from "@/lib/storage";

const SUFFIX = `att-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const emailFor = (n: string) => `${n}-${SUFFIX}@example.com`;

async function signToken(userId: string): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

let aliceId: string, bobId: string, cardId: string;
let aliceToken: string;

async function makeDraft(
  uploaderId: string,
  name: string,
  contentType: string,
  body: string,
) {
  const key = await saveUpload(Buffer.from(body), name);
  const [row] = await db
    .insert(attachments)
    .values({
      cardId,
      commentId: null,
      uploaderId,
      filename: name,
      contentType,
      size: Buffer.byteLength(body),
      storageKey: key,
    })
    .returning();
  return row;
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

  const [board] = await db
    .insert(boards)
    .values({ name: "Att Board", ownerId: aliceId })
    .returning();
  await db.insert(boardMembers).values([
    { boardId: board.id, userId: aliceId, role: "owner" },
    { boardId: board.id, userId: bobId, role: "member" },
  ]);
  const [col] = await db
    .insert(columns)
    .values({ boardId: board.id, name: "To Do", position: 0 })
    .returning();
  const [card] = await db
    .insert(cards)
    .values({ columnId: col.id, title: "Ship", position: 0 })
    .returning();
  cardId = card.id;
});

afterAll(async () => {
  await db.delete(users).where(inArray(users.id, [aliceId, bobId]));
  rmSync(UPLOAD_DIR, { recursive: true, force: true });
  await pool.end();
});

describe("attachments on comments", () => {
  it("links only the caller's own draft attachments for the card", async () => {
    const aliceDraft = await makeDraft(aliceId, "a.txt", "text/plain", "hello");
    const bobDraft = await makeDraft(bobId, "b.txt", "text/plain", "nope");

    h.token = aliceToken;
    const comment = await addComment({
      cardId,
      body: "see files",
      attachmentIds: [aliceDraft.id, bobDraft.id],
    });

    const [a] = await db
      .select()
      .from(attachments)
      .where(eq(attachments.id, aliceDraft.id));
    const [b] = await db
      .select()
      .from(attachments)
      .where(eq(attachments.id, bobDraft.id));

    expect(a.commentId).toBe(comment.id);
    expect(b.commentId).toBeNull(); // Bob's draft was NOT linked by Alice
  });

  it("getCardDetail returns each comment's attachments", async () => {
    const detail = await getCardDetail(cardId);
    const withFiles = detail.comments.find((c) => c.body === "see files");
    expect(withFiles).toBeTruthy();
    expect(withFiles!.attachments).toHaveLength(1);
    expect(withFiles!.attachments[0].filename).toBe("a.txt");
    expect(withFiles!.attachments[0].isImage).toBe(false);
    expect(withFiles!.attachments[0].url).toBe(
      `/api/attachments/${withFiles!.attachments[0].id}`,
    );
  });

  it("allows an attachment-only comment (empty body)", async () => {
    const imgDraft = await makeDraft(aliceId, "shot.png", "image/png", "PNG");
    h.token = aliceToken;
    const comment = await addComment({
      cardId,
      body: "",
      attachmentIds: [imgDraft.id],
    });
    expect(comment.body).toBe("");

    const detail = await getCardDetail(cardId);
    const c = detail.comments.find((x) => x.id === comment.id);
    expect(c!.attachments).toHaveLength(1);
    expect(c!.attachments[0].isImage).toBe(true);
  });

  it("rejects an empty comment with no attachments", async () => {
    h.token = aliceToken;
    await expect(addComment({ cardId, body: "   " })).rejects.toThrow();
  });

  it("deleteComment removes the files from disk", async () => {
    const draft = await makeDraft(aliceId, "gone.txt", "text/plain", "bye");
    const key = draft.storageKey;
    h.token = aliceToken;
    const comment = await addComment({
      cardId,
      body: "temp",
      attachmentIds: [draft.id],
    });

    const full = path.join(uploadDir(), key);
    await expect(stat(full)).resolves.toBeTruthy(); // exists before delete

    await deleteComment({ commentId: comment.id });

    await expect(stat(full)).rejects.toThrow(); // file removed
    const rows = await db
      .select()
      .from(attachments)
      .where(eq(attachments.id, draft.id));
    expect(rows).toHaveLength(0); // row cascaded away
  });

  it("cleanupOrphanAttachments deletes stale drafts + files", async () => {
    // Bob's earlier draft is still unlinked; sweep as if 25h have passed.
    const [bobDraft] = await db
      .select()
      .from(attachments)
      .where(eq(attachments.uploaderId, bobId));
    expect(bobDraft.commentId).toBeNull();
    const full = path.join(uploadDir(), bobDraft.storageKey);
    await expect(stat(full)).resolves.toBeTruthy();

    await cleanupOrphanAttachments(new Date(Date.now() + 25 * 60 * 60 * 1000));

    await expect(stat(full)).rejects.toThrow();
    const rows = await db
      .select()
      .from(attachments)
      .where(eq(attachments.id, bobDraft.id));
    expect(rows).toHaveLength(0);
  });
});
