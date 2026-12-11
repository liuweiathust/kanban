"use client";

import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme, type Theme } from "@/components/providers/ThemeProvider";
import { cn } from "@/lib/client/cn";

const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

/** Segmented Light / Dark / System theme switch. */
export function ThemeControl({ labels }: { labels?: Record<Theme, string> }) {
  const { theme, setTheme } = useTheme();
  return (
    <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
      {OPTIONS.map(({ value, label, Icon }) => {
        const text = labels?.[value] ?? label;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            title={text}
            aria-label={text}
            aria-pressed={theme === value}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              theme === value
                ? "bg-surface text-fg shadow-sm"
                : "text-muted hover:text-fg",
            )}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}
