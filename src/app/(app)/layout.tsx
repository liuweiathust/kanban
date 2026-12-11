import Link from "next/link";
import { redirect } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { UserMenu } from "@/components/layout/UserMenu";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface/85 px-4 backdrop-blur-md">
        <Link
          href="/boards"
          className="flex items-center gap-2 font-semibold tracking-tight"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-on-primary">
            <LayoutGrid size={16} strokeWidth={2.25} />
          </span>
          Kanban
        </Link>

        <div className="flex items-center gap-2">
          <NotificationBell />
          <UserMenu name={user.name} userId={user.id} />
        </div>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}
