"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, Loader2, AlertCircle, Check } from "lucide-react";
import type { LabelView } from "@/lib/types";
import { createLabel, deleteLabel } from "@/lib/actions/labels";
import { contrastText } from "@/lib/client/format";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";
import { Overlay } from "./MembersDialog";

const PRESET_COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
];

export function LabelsDialog({
  boardId,
  labels,
  onClose,
  onChanged,
}: {
  boardId: string;
  labels: LabelView[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [color, setColor] = useState(PRESET_COLORS[6]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function create() {
    setError(null);
    const n = name.trim();
    if (!n) return;
    startTransition(async () => {
      try {
        await createLabel({ boardId, name: n, color });
        setName("");
        onChanged();
      } catch (e) {
        setError((e as Error).message || t("labels.couldNotCreate"));
      }
    });
  }

  function remove(labelId: string) {
    startTransition(async () => {
      await deleteLabel({ labelId });
      onChanged();
    });
  }

  return (
    <Overlay onClose={onClose} title={t("labels.title")}>
      <ul className="mb-5 space-y-1.5">
        {labels.length === 0 && (
          <li className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted">
            {t("labels.empty")}
          </li>
        )}
        {labels.map((l) => (
          <li
            key={l.id}
            className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
          >
            <span
              className="rounded px-2 py-1 text-xs font-semibold uppercase tracking-wide"
              style={{ backgroundColor: l.color, color: contrastText(l.color) }}
            >
              {l.name}
            </span>
            <button
              onClick={() => remove(l.id)}
              disabled={isPending}
              aria-label={t("labels.deleteLabel", { name: l.name })}
              className="flex h-7 w-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-50"
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>

      <div className="border-t border-border pt-4">
        <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
          {t("labels.newLabel")}
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create()}
          placeholder={t("labels.namePlaceholder")}
          maxLength={40}
          className="mb-3 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
        />
        <div className="mb-4 flex flex-wrap gap-2">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition",
                color === c && "ring-2 ring-offset-2 ring-offset-surface",
              )}
              style={{
                backgroundColor: c,
                ...(color === c ? { boxShadow: `0 0 0 2px ${c}` } : {}),
              }}
              aria-label={t("labels.colorAria", { color: c })}
            >
              {color === c && (
                <Check size={14} strokeWidth={3} color={contrastText(c)} />
              )}
            </button>
          ))}
        </div>
        <button
          onClick={create}
          disabled={isPending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Plus size={15} />
          )}
          Add label
        </button>
        {error && (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-danger">
            <AlertCircle size={14} />
            {error}
          </p>
        )}
      </div>
    </Overlay>
  );
}
