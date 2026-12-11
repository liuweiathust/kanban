// Locale configuration shared by client + server. No dependencies so it is safe
// to import from anywhere (client components, server helpers, edge-free routes).

export const locales = ["en", "zh"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

export const LOCALE_COOKIE = "kanban-locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** Human label for each locale (shown in the language switcher, in its own script). */
export const localeLabels: Record<Locale, string> = {
  en: "English",
  zh: "中文",
};
