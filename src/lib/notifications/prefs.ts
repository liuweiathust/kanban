// Notification types (fine-grained) and the coarser preference keys they map to.
export type NotificationType =
  | "assigned"
  | "comment"
  | "mention"
  | "due_soon"
  | "overdue";

export type PrefKey = "assigned" | "comment" | "mention" | "due";

export interface ChannelPref {
  inApp: boolean;
  email: boolean;
}

export type NotificationPrefs = Record<PrefKey, ChannelPref>;

export const PREF_KEYS: PrefKey[] = ["assigned", "comment", "mention", "due"];

export const PREF_LABELS: Record<PrefKey, string> = {
  assigned: "Assigned to a card",
  comment: "New comment on your card",
  mention: "Mentioned in a comment",
  due: "Card due soon or overdue",
};

// In-app on for everything; email on for the higher-signal events only.
export const DEFAULT_PREFS: NotificationPrefs = {
  assigned: { inApp: true, email: true },
  comment: { inApp: true, email: false },
  mention: { inApp: true, email: true },
  due: { inApp: true, email: false },
};

export function prefKey(type: NotificationType): PrefKey {
  return type === "due_soon" || type === "overdue" ? "due" : type;
}

/** Merge a stored (possibly partial/invalid) prefs object over the defaults. */
export function resolvePrefs(stored: unknown): NotificationPrefs {
  const result: NotificationPrefs = {
    assigned: { ...DEFAULT_PREFS.assigned },
    comment: { ...DEFAULT_PREFS.comment },
    mention: { ...DEFAULT_PREFS.mention },
    due: { ...DEFAULT_PREFS.due },
  };
  if (stored && typeof stored === "object") {
    for (const key of PREF_KEYS) {
      const s = (stored as Record<string, unknown>)[key];
      if (s && typeof s === "object") {
        const obj = s as Record<string, unknown>;
        result[key] = {
          inApp: typeof obj.inApp === "boolean" ? obj.inApp : DEFAULT_PREFS[key].inApp,
          email: typeof obj.email === "boolean" ? obj.email : DEFAULT_PREFS[key].email,
        };
      }
    }
  }
  return result;
}
