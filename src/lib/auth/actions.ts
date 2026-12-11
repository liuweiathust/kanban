"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, passwordResetTokens } from "@/lib/db/schema";
import { authValidation } from "@/lib/validation";
import { hashPassword, verifyPassword } from "./password";
import { createSession, destroySession } from "./session";
import { rateLimit, clearRateLimit } from "@/lib/rate-limit";
import { generateToken, expiresIn, isExpired, HOUR_MS } from "@/lib/tokens";
import { sendEmail, baseUrl } from "@/lib/email";
import { acceptPendingInvitesForUser, acceptInviteByToken } from "@/lib/invites";
import { setLocaleCookie, getLocale } from "@/lib/i18n/server";
import { isLocale, defaultLocale } from "@/lib/i18n/config";
import { makeT } from "@/lib/i18n";

const MIN = 60 * 1000;

async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0] : (h.get("x-real-ip") ?? "local")).trim() || "local";
}

export interface AuthState {
  error?: string;
}

export interface ResetRequestState {
  error?: string;
  sent?: boolean;
}

export async function signupAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const ip = await clientIp();
  if (!rateLimit(`signup:${ip}`, 10, HOUR_MS).ok) {
    return { error: "Too many attempts. Please try again shortly." };
  }

  const parsed = authValidation(await getLocale()).signup.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { name, email, password } = parsed.data;

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing) {
    return { error: "An account with that email already exists" };
  }

  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash })
    .returning({ id: users.id });

  await createSession(user.id);

  // If they signed up via an invite link, accept it (and any other pending ones).
  const inviteToken = String(formData.get("inviteToken") ?? "");
  let targetBoard: string | undefined;
  if (inviteToken) {
    const res = await acceptInviteByToken(inviteToken, { id: user.id, email, name });
    if (res.boardId) targetBoard = res.boardId;
  }
  await acceptPendingInvitesForUser({ id: user.id, email, name });

  redirect(targetBoard ? `/boards/${targetBoard}` : "/boards");
}

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = authValidation(await getLocale()).login.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { email, password } = parsed.data;

  const ip = await clientIp();
  const key = `login:${ip}:${email}`;
  if (!rateLimit(key, 5, 15 * MIN).ok) {
    return { error: "Too many attempts. Try again in a few minutes." };
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  // Constant-ish message to avoid leaking which part was wrong.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Invalid email or password" };
  }

  clearRateLimit(key);
  await createSession(user.id);
  if (isLocale(user.locale)) await setLocaleCookie(user.locale);
  redirect("/boards");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

export async function requestPasswordReset(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const ip = await clientIp();
  if (!rateLimit(`reset:${ip}`, 5, HOUR_MS).ok) {
    return { error: "Too many attempts. Please try again shortly." };
  }
  const locale = await getLocale();
  const parsed = authValidation(locale).email.safeParse(formData.get("email"));
  if (!parsed.success) return { error: makeT(locale)("validation.emailInvalid") };
  const email = parsed.data;

  const [user] = await db
    .select({ id: users.id, name: users.name, locale: users.locale })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (user) {
    const token = generateToken();
    await db
      .insert(passwordResetTokens)
      .values({ userId: user.id, token, expiresAt: expiresIn(HOUR_MS) });
    const link = `${baseUrl()}/reset-password/${token}`;
    const t = makeT(isLocale(user.locale) ? user.locale : defaultLocale);
    await sendEmail({
      to: email,
      subject: t("email.resetSubject"),
      text: t("email.resetBody", { name: user.name, link }),
    });
  }

  // Always report success so we don't reveal whether an account exists.
  return { sent: true };
}

export async function resetPassword(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const token = String(formData.get("token") ?? "");
  const parsed = authValidation(await getLocale()).newPassword.safeParse(
    formData.get("password"),
  );
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid password" };
  }

  const [row] = await db
    .select()
    .from(passwordResetTokens)
    .where(eq(passwordResetTokens.token, token))
    .limit(1);
  if (!row || isExpired(row.expiresAt)) {
    return { error: "This reset link is invalid or has expired. Request a new one." };
  }

  const passwordHash = await hashPassword(parsed.data);
  await db.update(users).set({ passwordHash }).where(eq(users.id, row.userId));
  // Invalidate every outstanding reset token for this user.
  await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, row.userId));

  redirect("/login?reset=1");
}
