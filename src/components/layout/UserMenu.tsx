"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Settings, LogOut, Bell } from "lucide-react";
import { logoutAction } from "@/lib/auth/actions";
import { Avatar } from "@/components/ui/Avatar";
import { ThemeControl } from "@/components/layout/ThemeControl";
import { LanguageControl } from "@/components/layout/LanguageControl";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";

export function UserMenu({ name, userId }: { name: string; userId: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          "flex items-center gap-1.5 rounded-lg py-0.5 pl-1 pr-1.5 transition-colors hover:bg-surface-hover",
          open && "bg-surface-hover",
        )}
      >
        <Avatar name={name} seed={userId} size="sm" />
        <span className="hidden text-sm text-fg sm:inline">{name}</span>
        <ChevronDown
          size={14}
          className={cn(
            "text-subtle transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <>
          <button
            aria-label="Close menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            className="absolute right-0 top-[calc(100%+8px)] z-50 w-60 animate-pop-in overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-pop"
          >
            <div className="truncate px-3 py-1.5 text-xs text-subtle">
              {t("nav.signedInAs", { name })}
            </div>
            <div className="my-1 h-px bg-border" />
            <div className="flex items-center justify-between px-3 py-1.5">
              <span className="text-xs text-muted">{t("theme.label")}</span>
              <ThemeControl
                labels={{
                  light: t("theme.light"),
                  dark: t("theme.dark"),
                  system: t("theme.system"),
                }}
              />
            </div>
            <div className="flex items-center justify-between px-3 py-1.5">
              <span className="text-xs text-muted">{t("language.label")}</span>
              <LanguageControl />
            </div>
            <div className="my-1 h-px bg-border" />
            <Link
              href="/notifications"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-fg transition-colors hover:bg-surface-hover"
            >
              <Bell size={15} className="text-muted" />
              {t("nav.notifications")}
            </Link>
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-fg transition-colors hover:bg-surface-hover"
            >
              <Settings size={15} className="text-muted" />
              {t("nav.settings")}
            </Link>
            <div className="my-1 h-px bg-border" />
            <form action={logoutAction}>
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger transition-colors hover:bg-danger-soft"
              >
                <LogOut size={15} />
                {t("nav.signOut")}
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
