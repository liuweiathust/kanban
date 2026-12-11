import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getUserNotifications } from "@/lib/data/notifications";
import { NotificationHistory } from "@/components/notifications/NotificationHistory";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: `${t("notifications.historyTitle")} · Kanban` };
}

export default async function NotificationsPage() {
  const user = await requireUser();
  const data = await getUserNotifications(user.id, { limit: 100 });
  return <NotificationHistory initialData={data} />;
}
