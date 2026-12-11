"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import {
  PREF_KEYS,
  type NotificationPrefs,
  type PrefKey,
  type ChannelPref,
} from "@/lib/notifications/prefs";
import { updateNotificationPrefs } from "@/lib/actions/settings";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";

const LABEL_KEY: Record<PrefKey, string> = {
  assigned: "settings.labelAssigned",
  comment: "settings.labelComment",
  mention: "settings.labelMention",
  due: "settings.labelDue",
};

export function NotificationSettings({
  initialPrefs,
}: {
  initialPrefs: NotificationPrefs;
}) {
  const { t } = useT();
  const [prefs, setPrefs] = useState<NotificationPrefs>(initialPrefs);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function toggle(key: PrefKey, channel: keyof ChannelPref) {
    const next: NotificationPrefs = {
      ...prefs,
      [key]: { ...prefs[key], [channel]: !prefs[key][channel] },
    };
    setPrefs(next);
    setSaved(false);
    startTransition(async () => {
      const clean = await updateNotificationPrefs(next);
      setPrefs(clean);
      setSaved(true);
    });
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            {t("settings.notifTitle")}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {t("settings.notifSubtitle")}
          </p>
        </div>
        <span className="flex items-center gap-1 text-xs text-subtle">
          {pending ? (
            <>
              <Loader2 size={12} className="animate-spin" /> {t("common.saving")}
            </>
          ) : saved ? (
            <>
              <Check size={12} className="text-success" /> {t("common.saved")}
            </>
          ) : null}
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1">
        <span />
        <span className="px-1 text-center text-xs font-medium uppercase tracking-wide text-muted">
          {t("settings.inApp")}
        </span>
        <span className="px-1 text-center text-xs font-medium uppercase tracking-wide text-muted">
          {t("settings.email")}
        </span>

        {PREF_KEYS.map((key) => (
          <FragmentRow
            key={key}
            label={t(LABEL_KEY[key])}
            inApp={prefs[key].inApp}
            email={prefs[key].email}
            onToggleInApp={() => toggle(key, "inApp")}
            onToggleEmail={() => toggle(key, "email")}
          />
        ))}
      </div>
    </div>
  );
}

function FragmentRow({
  label,
  inApp,
  email,
  onToggleInApp,
  onToggleEmail,
}: {
  label: string;
  inApp: boolean;
  email: boolean;
  onToggleInApp: () => void;
  onToggleEmail: () => void;
}) {
  return (
    <>
      <span className="border-t border-border py-3 text-sm text-fg">{label}</span>
      <div className="flex justify-center border-t border-border py-3">
        <Toggle on={inApp} onClick={onToggleInApp} label={`${label} in-app`} />
      </div>
      <div className="flex justify-center border-t border-border py-3">
        <Toggle on={email} onClick={onToggleEmail} label={`${label} email`} />
      </div>
    </>
  );
}

function Toggle({
  on,
  onClick,
  label,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
        on ? "bg-primary" : "bg-border-strong",
      )}
    >
      <span
        className={cn(
          "h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
          on ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}
