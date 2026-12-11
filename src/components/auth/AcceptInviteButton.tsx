"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2, Check } from "lucide-react";
import { acceptInviteAction, type AcceptState } from "@/lib/actions/invites";
import { Button } from "@/components/ui/Button";
import { useT } from "@/components/providers/LocaleProvider";

const initial: AcceptState = {};

export function AcceptInviteButton({ token }: { token: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(acceptInviteAction, initial);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
        {pending ? t("auth.joining") : t("auth.acceptInvitation")}
      </Button>
      {state.error && (
        <p className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{state.error}</span>
        </p>
      )}
    </form>
  );
}
