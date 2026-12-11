import Link from "next/link";
import type { Metadata } from "next";
import { LayoutGrid, ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getBoardsForUser, getArchivedBoardsForUser } from "@/lib/data/boards";
import { CreateBoardForm } from "@/components/boards/CreateBoardForm";
import { BoardArchiveButton } from "@/components/boards/BoardArchiveButton";
import { ArchivedBoards } from "@/components/boards/ArchivedBoards";
import { hueFromString } from "@/lib/client/format";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dashboard.metaTitle") };
}

export default async function BoardsPage() {
  const user = await requireUser();
  const [boards, archivedBoards] = await Promise.all([
    getBoardsForUser(user.id),
    getArchivedBoardsForUser(user.id),
  ]);
  const { t } = await getT();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("dashboard.title")}
        </h1>
        <p className="mt-1 text-sm text-muted">{t("dashboard.subtitle")}</p>
      </div>

      <div className="mb-8 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <CreateBoardForm />
      </div>

      {boards.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-8 py-16 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary-accent">
            <LayoutGrid size={22} />
          </span>
          <p className="font-medium">{t("dashboard.emptyTitle")}</p>
          <p className="mt-1 max-w-xs text-sm text-muted">
            {t("dashboard.emptyBody")}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((b) => {
            const hue = hueFromString(b.id);
            return (
              <li key={b.id} className="group relative">
                {b.role === "owner" && <BoardArchiveButton boardId={b.id} />}
                <Link
                  href={`/boards/${b.id}`}
                  className="block h-full overflow-hidden rounded-2xl border border-border bg-surface p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-border-strong hover:shadow-raise"
                >
                  <span
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ backgroundColor: `hsl(${hue} 60% 55%)` }}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: `hsl(${hue} 52% 48%)` }}
                    >
                      <LayoutGrid size={18} />
                    </span>
                    {b.role === "owner" && (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary-accent">
                        {t("dashboard.owner")}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-medium">{b.name}</span>
                    <ArrowRight
                      size={16}
                      className="text-subtle opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <ArchivedBoards boards={archivedBoards} />
    </div>
  );
}
