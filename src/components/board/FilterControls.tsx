"use client";

import type { Dispatch, SetStateAction } from "react";
import { Search, X } from "lucide-react";
import type { BoardMemberView, LabelView } from "@/lib/types";
import {
  contrastText,
  filtersActive,
  EMPTY_FILTERS,
  type CardFilters,
  type DueFilter,
} from "@/lib/client/format";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";

/**
 * The board's filter controls (search · labels · assignee · due · clear).
 * Rendered inline in the toolbar on desktop (`variant="bar"`) and stacked inside
 * the mobile filter sheet (`variant="sheet"`).
 */
export function FilterControls({
  filters,
  setFilters,
  labels,
  members,
  variant,
  className,
}: {
  filters: CardFilters;
  setFilters: Dispatch<SetStateAction<CardFilters>>;
  labels: LabelView[];
  members: BoardMemberView[];
  variant: "bar" | "sheet";
  className?: string;
}) {
  const { t } = useT();
  const sheet = variant === "sheet";
  const inputBase =
    "rounded-lg border border-border bg-surface text-sm text-fg outline-none transition-colors focus:border-primary-accent";
  const controlH = sheet ? "h-10" : "h-8";
  const fullWidth = sheet ? "w-full" : "";

  return (
    <div
      className={cn(
        sheet
          ? "flex flex-col gap-3"
          : "flex flex-wrap items-center gap-1.5",
        className,
      )}
    >
      {/* Search */}
      <div className={cn("relative", sheet && "w-full")}>
        <Search
          size={14}
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle"
        />
        <input
          value={filters.text}
          onChange={(e) => setFilters((f) => ({ ...f, text: e.target.value }))}
          placeholder={t("filters.searchPlaceholder")}
          aria-label={t("filters.searchAria")}
          className={cn(inputBase, controlH, "pl-8 pr-2", sheet ? "w-full" : "w-40")}
        />
      </div>

      {/* Label chips */}
      {labels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {labels.map((l) => {
            const active = filters.labelIds.includes(l.id);
            return (
              <button
                key={l.id}
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    labelIds: active
                      ? f.labelIds.filter((id) => id !== l.id)
                      : [...f.labelIds, l.id],
                  }))
                }
                title={t("filters.filterByLabel", { name: l.name })}
                className={cn(
                  "rounded px-2 py-1 text-[11px] font-semibold uppercase tracking-wide transition",
                  active ? "" : "opacity-55 hover:opacity-100",
                )}
                style={{
                  backgroundColor: l.color,
                  color: contrastText(l.color),
                  ...(active ? { boxShadow: `0 0 0 2px ${l.color}` } : {}),
                }}
              >
                {l.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Assignee */}
      <select
        value={filters.assigneeId ?? ""}
        onChange={(e) =>
          setFilters((f) => ({
            ...f,
            assigneeId: e.target.value === "" ? null : e.target.value,
          }))
        }
        aria-label={t("filters.assigneeAria")}
        className={cn(inputBase, controlH, "px-2 text-muted", fullWidth)}
      >
        <option value="">{t("filters.anyone")}</option>
        <option value="none">{t("filters.unassigned")}</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>

      {/* Due */}
      <select
        value={filters.due}
        onChange={(e) =>
          setFilters((f) => ({ ...f, due: e.target.value as DueFilter }))
        }
        aria-label={t("filters.dueAria")}
        className={cn(inputBase, controlH, "px-2 text-muted", fullWidth)}
      >
        <option value="all">{t("filters.anyDue")}</option>
        <option value="overdue">{t("filters.overdue")}</option>
        <option value="soon">{t("filters.dueSoon")}</option>
        <option value="none">{t("filters.noDate")}</option>
      </select>

      {/* Clear */}
      {filtersActive(filters) && (
        <button
          onClick={() => setFilters(EMPTY_FILTERS)}
          className={cn(
            "flex items-center gap-1 rounded-md px-1.5 text-xs text-subtle hover:bg-surface-hover hover:text-fg",
            sheet ? "h-9 justify-center border border-border" : "h-7",
          )}
        >
          <X size={13} />
          {t("filters.clear")}
        </button>
      )}
    </div>
  );
}
