"use client";

import Link from "next/link";
import { useActionState } from "react";
import { LayoutGrid, AlertCircle, Loader2 } from "lucide-react";
import {
  signupAction,
  loginAction,
  type AuthState,
} from "@/lib/auth/actions";
import { Button } from "@/components/ui/Button";
import { useT } from "@/components/providers/LocaleProvider";

const initialState: AuthState = {};

export function AuthForm({
  mode,
  inviteToken,
  emailDefault,
  notice,
}: {
  mode: "login" | "signup";
  inviteToken?: string;
  emailDefault?: string;
  notice?: string;
}) {
  const { t } = useT();
  const isSignup = mode === "signup";
  const action = isSignup ? signupAction : loginAction;
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
          <LayoutGrid size={20} strokeWidth={2.25} />
        </span>
        <span className="text-xl font-semibold tracking-tight">Kanban</span>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-7 shadow-card">
        <h1 className="text-xl font-semibold tracking-tight">
          {isSignup ? t("auth.signupTitle") : t("auth.loginTitle")}
        </h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          {isSignup ? t("auth.signupSubtitle") : t("auth.loginSubtitle")}
        </p>

        {notice && (
          <p className="mb-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
            {notice}
          </p>
        )}

        <form action={formAction} className="space-y-4">
          {inviteToken && <input type="hidden" name="inviteToken" value={inviteToken} />}
          {isSignup && (
            <Field
              label={t("auth.name")}
              name="name"
              type="text"
              autoComplete="name"
              placeholder={t("auth.namePlaceholder")}
              required
            />
          )}
          <Field
            label={t("auth.email")}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            defaultValue={emailDefault}
            required
          />
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-medium text-fg">
                {t("auth.password")}
              </span>
              {!isSignup && (
                <Link
                  href="/forgot-password"
                  className="text-xs text-primary-accent hover:underline"
                >
                  {t("auth.forgot")}
                </Link>
              )}
            </div>
            <input
              name="password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              placeholder={
                isSignup ? t("auth.passwordSignupPlaceholder") : "••••••••"
              }
              required
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
            />
          </div>

          {state.error && (
            <p className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{state.error}</span>
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={pending}
            className="w-full"
          >
            {pending && <Loader2 size={16} className="animate-spin" />}
            {pending
              ? t("auth.pleaseWait")
              : isSignup
                ? t("auth.createAccount")
                : t("auth.signIn")}
          </Button>
        </form>
      </div>

      <p className="mt-5 text-center text-sm text-muted">
        {isSignup ? (
          <>
            {t("auth.haveAccount")}{" "}
            <Link
              href="/login"
              className="font-medium text-primary-accent hover:underline"
            >
              {t("auth.signIn")}
            </Link>
          </>
        ) : (
          <>
            {t("auth.newHere")}{" "}
            <Link
              href="/signup"
              className="font-medium text-primary-accent hover:underline"
            >
              {t("auth.createAnAccount")}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>
      <input
        {...props}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
      />
    </label>
  );
}
