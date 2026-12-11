"use client";

import { createContext, useContext, useMemo } from "react";
import { makeT, type TFunction } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";

interface LocaleContextValue {
  locale: Locale;
  t: TFunction;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/** Provides the active locale + a bound translator to all client components. */
export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const value = useMemo(() => ({ locale, t: makeT(locale) }), [locale]);
  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

/** `const { t, locale } = useT();` then `t("nav.settings")`. */
export function useT(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useT must be used within LocaleProvider");
  return ctx;
}
