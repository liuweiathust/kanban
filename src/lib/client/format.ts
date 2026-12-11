import type { CardView } from "@/lib/types";
import { makeT } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";

/** BCP-47 tag for Intl date formatting per app locale. */
const LOCALE_TAG: Record<Locale, string> = { en: "en-US", zh: "zh-CN" };

/** Stable hue (0–359) derived from a string, for per-entity color identity. */
export function hueFromString(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) % 360;
  }
  return h;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export type DueStatus = "overdue" | "soon" | "later";

export function dueStatus(iso: string | null): DueStatus | null {
  if (!iso) return null;
  const due = new Date(iso).getTime();
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  if (due < now) return "overdue";
  if (due - now < 2 * dayMs) return "soon";
  return "later";
}

export function formatDueDate(iso: string, locale: Locale = "en"): string {
  const d = new Date(iso);
  return d.toLocaleDateString(LOCALE_TAG[locale], { month: "short", day: "numeric" });
}

/** Deterministic color palette used by label swatches / avatars if needed. */
export function contrastText(hex: string): "#000" | "#fff" {
  const c = hex.replace("#", "");
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  // Perceived luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#000" : "#fff";
}

/** Sort cards by fractional position ascending (stable helper for the UI). */
export function sortByPosition<T extends { position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position);
}

export function cardMatchesLabelFilter(
  card: CardView,
  activeLabelIds: string[],
): boolean {
  if (activeLabelIds.length === 0) return true;
  return activeLabelIds.every((id) => card.labelIds.includes(id));
}

export type DueFilter = "all" | "overdue" | "soon" | "none";

export interface CardFilters {
  text: string;
  assigneeId: string | null; // null = any; "none" = unassigned; otherwise a member id
  labelIds: string[];
  due: DueFilter;
}

export const EMPTY_FILTERS: CardFilters = {
  text: "",
  assigneeId: null,
  labelIds: [],
  due: "all",
};

export function filtersActive(f: CardFilters): boolean {
  return (
    f.text.trim() !== "" ||
    f.assigneeId !== null ||
    f.labelIds.length > 0 ||
    f.due !== "all"
  );
}

/** True when a card passes every active filter (AND semantics). */
export function cardMatchesFilters(card: CardView, f: CardFilters): boolean {
  // Text — title or description
  const text = f.text.trim().toLowerCase();
  if (text) {
    const haystack = `${card.title} ${card.description ?? ""}`.toLowerCase();
    if (!haystack.includes(text)) return false;
  }
  // Assignee
  if (f.assigneeId === "none") {
    if (card.assigneeId !== null) return false;
  } else if (f.assigneeId) {
    if (card.assigneeId !== f.assigneeId) return false;
  }
  // Labels (AND)
  if (f.labelIds.length && !f.labelIds.every((id) => card.labelIds.includes(id))) {
    return false;
  }
  // Due status
  if (f.due !== "all") {
    if (f.due === "none") {
      if (card.dueDate) return false;
    } else {
      if (dueStatus(card.dueDate) !== f.due) return false;
    }
  }
  return true;
}

/** Human-readable byte size, e.g. "512 B", "3.4 KB", "12.1 MB", "1.2 GB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let val = bytes / 1024;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val < 10 ? val.toFixed(1) : Math.round(val)} ${units[i]}`;
}

/** Compact relative time, e.g. "just now", "5m ago", "3d ago", or a short date. */
export function timeAgo(iso: string, locale: Locale = "en"): string {
  const t = makeT(locale);
  const then = new Date(iso).getTime();
  const s = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (s < 45) return t("time.justNow");
  const m = Math.floor(s / 60);
  if (m < 60) return t("time.minutes", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("time.hours", { n: h });
  const d = Math.floor(h / 24);
  if (d < 7) return t("time.days", { n: d });
  const w = Math.floor(d / 7);
  if (w < 5) return t("time.weeks", { n: w });
  return new Date(iso).toLocaleDateString(LOCALE_TAG[locale], {
    month: "short",
    day: "numeric",
  });
}

/**
 * Human sentence for an activity event, WITHOUT the actor name (the UI renders the
 * actor separately). e.g. formatActivity({type:"card.moved", ...}) -> "moved «Fix bug» from To Do to Done".
 */
export function formatActivity(
  a: {
    type: string;
    cardTitle?: string | null;
    meta?: Record<string, unknown> | null;
  },
  locale: Locale = "en",
): string {
  const t = makeT(locale);
  const meta = a.meta ?? {};
  const card = a.cardTitle ? `“${a.cardTitle}”` : t("act.aCard");
  const str = (v: unknown, fallback: string) =>
    typeof v === "string" && v ? v : fallback;

  switch (a.type) {
    case "card.created":
      return t("act.created", { card });
    case "card.moved":
      return t("act.moved", {
        card,
        from: str(meta.from, t("act.aColumn")),
        to: str(meta.to, t("act.aColumn")),
      });
    case "card.updated": {
      const fields = Array.isArray(meta.fields) ? (meta.fields as string[]) : [];
      return fields.length
        ? t("act.updatedFields", { fields: fields.join(", "), card })
        : t("act.updated", { card });
    }
    case "card.deleted":
      return t("act.deleted", { title: str(meta.title, t("act.aCard")) });
    case "card.archived":
      return t("act.cardArchived", {
        card: meta.title ? `“${String(meta.title)}”` : t("act.aCard"),
      });
    case "card.restored":
      return t("act.cardRestored", {
        card: meta.title ? `“${String(meta.title)}”` : t("act.aCard"),
      });
    case "column.created":
      return t("act.columnCreated", { name: str(meta.name, t("act.aColumn")) });
    case "column.renamed":
      return t("act.columnRenamed", { name: str(meta.name, t("act.aColumn")) });
    case "column.deleted":
      return t("act.columnDeleted", { name: str(meta.name, t("act.aColumn")) });
    case "member.added":
      return t("act.memberAdded", { name: str(meta.memberName, t("act.aMember")) });
    case "member.invited":
      return t("act.memberInvited", { email: str(meta.email, t("act.someone")) });
    case "member.removed":
      return t("act.memberRemoved", {
        name: str(meta.memberName, t("act.aMember")),
      });
    case "comment.added":
      return t("act.commentAdded", { card });
    default:
      return a.type;
  }
}
