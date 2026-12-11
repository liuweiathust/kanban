"use server";

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth/session";
import { resolvePrefs, type NotificationPrefs } from "@/lib/notifications/prefs";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { setLocaleCookie } from "@/lib/i18n/server";

/** Save the current user's notification preferences (sanitized against defaults). */
export async function updateNotificationPrefs(prefs: NotificationPrefs) {
  const user = await requireUser();
  const clean = resolvePrefs(prefs);
  await db
    .update(users)
    .set({ notificationPrefs: clean })
    .where(eq(users.id, user.id));
  return clean;
}

/** Save the current user's language: cookie (for SSR) + users.locale (for emails/sync). */
export async function setLocale(locale: Locale): Promise<void> {
  if (!isLocale(locale)) return;
  const user = await requireUser();
  await db.update(users).set({ locale }).where(eq(users.id, user.id));
  await setLocaleCookie(locale);
}
