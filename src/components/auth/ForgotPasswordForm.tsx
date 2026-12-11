"use client";

import Link from "next/link";
import { useActionState } from "react";
import { LayoutGrid, AlertCircle, Loader2, MailCheck } from "lucide-react";
import { requestPasswordReset, type ResetRequestState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/Button";
import { useT } from "@/components/providers/LocaleProvider";

const initial: ResetRequestState = {};

export function ForgotPasswordForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(requestPasswordReset, initial);

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
          <LayoutGrid size={20} strokeWidth={2.25} />
        </span>
        <span className="text-xl font-semibold tracking-tight">Kanban</span>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-7 shadow-card">
        {state.sent ? (
          <div className="text-center">
            <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-success-soft text-success">
              <MailCheck size={22} />
            </span>
            <h1 className="text-xl font-semibold tracking-tight">
              {t("auth.checkEmailTitle")}
            </h1>
            <p className="mt-1 text-sm text-muted">{t("auth.checkEmailBody")}</p>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold tracking-tight">
              {t("auth.forgotTitle")}
            </h1>
            <p className="mb-6 mt-1 text-sm text-muted">
              {t("auth.forgotSubtitle")}
            </p>
            <form action={action} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-fg">
                  {t("auth.email")}
                </span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
                />
              </label>
              {state.error && (
                <p className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{state.error}</span>
                </p>
              )}
              <Button type="submit" variant="primary" disabled={pending} className="w-full">
                {pending && <Loader2 size={16} className="animate-spin" />}
                {pending ? t("auth.sending") : t("auth.sendResetLink")}
              </Button>
            </form>
          </>
        )}
      </div>

      <p className="mt-5 text-center text-sm text-muted">
        <Link href="/login" className="font-medium text-primary-accent hover:underline">
          {t("auth.backToSignIn")}
        </Link>
      </p>
    </div>
  );
}
