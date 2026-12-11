"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { RotateCcw, Trash2, Archive } from "lucide-react";
import {
  listArchivedCards,
  restoreCard,
  deleteCard,
  type ArchivedCard,
} from "@/lib/actions/cards";
import { timeAgo } from "@/lib/client/format";
import { useT } from "@/components/providers/LocaleProvider";
import { Overlay } from "./MembersDialog";

/** Lists a board's archived cards with restore + permanent-delete. */
export function ArchivedCardsDialog({
  boardId,
  onClose,
  onChanged,
}: {
  boardId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t, locale } = useT();
  const [items, setItems] = useState<ArchivedCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const load = useCallback(() => {
    listArchivedCards(boardId)
      .then((rows) => setItems(rows))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [boardId]);

  useEffect(() => {
    load();
  }, [load]);

  function restore(id: string) {
    startTransition(async () => {
      await restoreCard({ cardId: id });
      onChanged();
      load();
    });
  }

  function remove(id: string) {
    if (!confirm(t("archive.deleteConfirm"))) return;
    startTransition(async () => {
      await deleteCard({ cardId: id });
      load();
    });
  }

  return (
    <Overlay onClose={onClose} title={t("archive.title")}>
      {loading ? (
        <p className="py-8 text-center text-sm text-subtle">
          {t("common.loading")}
        </p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-muted">
            <Archive size={20} />
          </span>
          <p className="text-sm text-muted">{t("archive.empty")}</p>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {items.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">{c.title}</p>
                <p className="text-xs text-subtle">
                  {c.columnName} · {timeAgo(c.archivedAt, locale)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => restore(c.id)}
                  disabled={isPending}
                  className="flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-50"
                >
                  <RotateCcw size={13} />
                  {t("archive.restore")}
                </button>
                <button
                  onClick={() => remove(c.id)}
                  disabled={isPending}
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
    </Overlay>
  );
}
