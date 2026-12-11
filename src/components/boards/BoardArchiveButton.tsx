"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive } from "lucide-react";
import { archiveBoard } from "@/lib/actions/boards";
import { useT } from "@/components/providers/LocaleProvider";

/** Hover action on an owned board card that archives it (hidden from the dashboard). */
export function BoardArchiveButton({ boardId }: { boardId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        startTransition(async () => {
          await archiveBoard(boardId);
          router.refresh();
        });
      }}
      title={t("archive.archive")}
      aria-label={t("archive.archive")}
      className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-subtle opacity-0 shadow-sm transition-all hover:bg-surface-hover hover:text-fg group-hover:opacity-100 disabled:opacity-50"
    >
      <Archive size={14} />
    </button>
  );
}
