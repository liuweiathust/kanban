"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, RotateCcw, Trash2 } from "lucide-react";
import { restoreBoard, deleteBoard } from "@/lib/actions/boards";
import { timeAgo } from "@/lib/client/format";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";
import type { ArchivedBoard } from "@/lib/data/boards";

/** Collapsible "Archived boards" section at the bottom of the dashboard (owner-only). */
export function ArchivedBoards({ boards }: { boards: ArchivedBoard[] }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  if (boards.length === 0) return null;

  const restore = (id: string) =>
    startTransition(async () => {
      await restoreBoard(id);
      router.refresh();
    });

  const remove = (id: string) => {
    if (!confirm(t("archive.deleteBoardConfirm"))) return;
    startTransition(async () => {
      await deleteBoard(id);
      router.refresh();
    });
  };

  return (
    <div className="mt-10">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg"
      >
        <ChevronDown
          size={15}
          className={cn("transition-transform", open && "rotate-180")}
        />
        {t("archive.boardsTitle")} · {boards.length}
      </button>

      {open && (
        <ul className="mt-3 space-y-1.5">
          {boards.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">{b.name}</p>
                <p className="text-xs text-subtle">
                  {timeAgo(b.archivedAt, locale)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => restore(b.id)}
                  disabled={pending}
                  className="flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-50"
                >
                  <RotateCcw size={13} />
                  {t("archive.restore")}
                </button>
                <button
                  onClick={() => remove(b.id)}
                  disabled={pending}
                  aria-label={t("archive.deletePermanently")}
                  title={t("archive.deletePermanently")}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
