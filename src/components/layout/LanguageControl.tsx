"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLocale } from "@/lib/actions/settings";
import { useT } from "@/components/providers/LocaleProvider";
import { locales, localeLabels, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/client/cn";

/** Segmented English / 中文 language switch. Persists + reloads server content. */
export function LanguageControl() {
  const { locale } = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale || pending) return;
    startTransition(async () => {
      await setLocale(next);
      router.refresh();
    });
  }

  return (
    <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          onClick={() => choose(l)}
          aria-pressed={locale === l}
          className={cn(
            "rounded-md px-2 py-1 text-xs font-medium transition-colors disabled:opacity-60",
            locale === l
              ? "bg-surface text-fg shadow-sm"
              : "text-muted hover:text-fg",
          )}
        >
          {localeLabels[l]}
        </button>
      ))}
    </div>
  );
}
