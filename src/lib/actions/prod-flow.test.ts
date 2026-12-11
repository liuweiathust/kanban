import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { eq, like } from "drizzle-orm";

const h = vi.hoisted(() => ({
  token: undefined as string | undefined,
  emailSpy: vi.fn(async () => {}),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error(`NEXT_REDIRECT:${url}`);
    // @ts-expect-error mimic Next's redirect control-flow marker
    e.digest = "NEXT_REDIRECT";
    throw e;
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) =>
      n === "kanban_session" && h.token ? { value: h.token } : undefined,
    set: () => {},
    delete: () => {},
  }),
  headers: async () => ({
    get: (n: string) => (n === "x-forwarded-for" ? "10.0.0.1" : null),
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
  invites,
  passwordResetTokens,
} from "@/lib/db/schema";
import { inviteMember } from "@/lib/actions/members";
import {
  signupAction,
  loginAction,
  requestPasswordReset,
  resetPassword,
} from "@/lib/auth/actions";
import { hashPassword } from "@/lib/auth/password";
import { generateToken, expiresIn, DAY_MS } from "@/lib/tokens";
import { SignJWT } from "jose";

const SUFFIX = `prod-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const emailFor = (n: string) => `${n}-${SUFFIX}@example.com`;

async function signToken(userId: string): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

let ownerId: string, boardId: string, ownerToken: string;

beforeAll(async () => {
  const [owner] = await db
    .insert(users)
    .values({ name: "Owner", email: emailFor("owner"), passwordHash: "x" })
    .returning();
  ownerId = owner.id;
  ownerToken = await signToken(ownerId);
  const [board] = await db
    .insert(boards)
    .values({ name: "Prod Board", ownerId })
    .returning();
  boardId = board.id;
  await db.insert(boardMembers).values({ boardId, userId: ownerId, role: "owner" });
});

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${SUFFIX}%`));
  await pool.end();
});

describe("email invites for new users", () => {
  it("creates a pending invite and emails a link for an unknown address", async () => {
    h.token = ownerToken;
    const email = emailFor("newbie");
    const res = await inviteMember({ boardId, email });
    expect(res.ok).toBe(true);
    expect(res.pending).toBe(true);
    expect(h.emailSpy).toHaveBeenCalledTimes(1);

    const [inv] = await db.select().from(invites).where(eq(invites.email, email));
    expect(inv).toBeDefined();
    expect(inv.boardId).toBe(boardId);
  });
});

describe("signup auto-accepts pending invites", () => {
  it("adds the new user to the board and consumes the invite", async () => {
    const email = emailFor("joiner");
    await db.insert(invites).values({
      boardId,
      email,
      role: "member",
      token: generateToken(),
      invitedById: ownerId,
      expiresAt: expiresIn(DAY_MS),
    });

    const fd = new FormData();
    fd.set("name", "Joiner");
    fd.set("email", email);
    fd.set("password", "password123");
    try {
      await signupAction({}, fd);
    } catch {
      /* redirect throws */
    }

    const [u] = await db.select().from(users).where(eq(users.email, email));
    expect(u).toBeDefined();
    const membership = await db
      .select()
      .from(boardMembers)
      .where(eq(boardMembers.userId, u.id));
    expect(membership.some((m) => m.boardId === boardId)).toBe(true);
    const left = await db.select().from(invites).where(eq(invites.email, email));
    expect(left).toHaveLength(0);
  });
});

describe("password reset", () => {
  it("issues a token, consumes it once, and rejects reuse", async () => {
    const email = emailFor("resetter");
    const [u] = await db
      .insert(users)
      .values({ name: "Resetter", email, passwordHash: await hashPassword("oldpass123") })
      .returning();

    h.emailSpy.mockClear();
    const reqRes = await requestPasswordReset({}, formData({ email }));
    expect(reqRes.sent).toBe(true);
    expect(h.emailSpy).toHaveBeenCalledTimes(1);

    const [tok] = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, u.id));
    expect(tok).toBeDefined();

    try {
      await resetPassword({}, formData({ token: tok.token, password: "newpass123" }));
    } catch {
      /* redirect */
    }
    const [after] = await db.select().from(users).where(eq(users.id, u.id));
    expect(after.passwordHash).not.toBe(u.passwordHash);

    // Token was invalidated → reuse fails.
    const reuse = await resetPassword(
      {},
      formData({ token: tok.token, password: "evennewer123" }),
    );
    expect(reuse.error).toBeTruthy();
  });
});

describe("login rate limiting", () => {
  it("blocks after too many attempts", async () => {
    const email = emailFor("nobody"); // no such user → always invalid creds
    for (let i = 0; i < 5; i++) {
      const r = await loginAction({}, formData({ email, password: "wrong" }));
      expect(r.error).toBe("Invalid email or password");
    }
    const blocked = await loginAction({}, formData({ email, password: "wrong" }));
    expect(blocked.error).toMatch(/Too many attempts/);
  });
});

function formData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
