import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth/session";
import { resolvePrefs } from "@/lib/notifications/prefs";
import { NotificationSettings } from "@/components/settings/NotificationSettings";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: `${t("settings.title")} · Kanban` };
}

export default async function SettingsPage() {
  const user = await requireUser();
  const [row] = await db
    .select({ prefs: users.notificationPrefs })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const prefs = resolvePrefs(row?.prefs);
  const { t } = await getT();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        {t("settings.title")}
      </h1>
      <AppearanceSettings />
      <NotificationSettings initialPrefs={prefs} />
    </div>
  );
}
