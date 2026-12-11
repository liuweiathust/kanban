"use client";

import { useT } from "@/components/providers/LocaleProvider";
import { ThemeControl } from "@/components/layout/ThemeControl";
import { LanguageControl } from "@/components/layout/LanguageControl";

/** Settings card for theme + language, mirroring the NotificationSettings card. */
export function AppearanceSettings() {
  const { t } = useT();
  return (
    <div className="mb-6 rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="mb-4">
        <h2 className="text-base font-semibold tracking-tight">
          {t("settings.appearance")}
        </h2>
        <p className="mt-0.5 text-sm text-muted">{t("settings.appearanceHint")}</p>
      </div>
      <div className="divide-y divide-border">
        <div className="flex items-center justify-between py-3">
          <span className="text-sm text-fg">{t("settings.themeRow")}</span>
          <ThemeControl
            labels={{
              light: t("theme.light"),
              dark: t("theme.dark"),
              system: t("theme.system"),
            }}
          />
        </div>
        <div className="flex items-center justify-between py-3">
          <span className="text-sm text-fg">{t("settings.languageRow")}</span>
          <LanguageControl />
        </div>
      </div>
    </div>
  );
}
