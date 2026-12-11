"use client";

import { useActionState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { createBoardAction, type ActionState } from "@/lib/actions/boards";
import { Button } from "@/components/ui/Button";
import { useT } from "@/components/providers/LocaleProvider";

const initialState: ActionState = {};

export function CreateBoardForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(createBoardAction, initialState);

  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <div className="flex-1">
        <input
          name="name"
          placeholder={t("dashboard.newBoardPlaceholder")}
          required
          maxLength={120}
          className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
        />
        {state.error && <p className="mt-1.5 text-sm text-danger">{state.error}</p>}
      </div>
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Plus size={16} strokeWidth={2.25} />
        )}
        {pending ? t("dashboard.creating") : t("dashboard.createBoard")}
      </Button>
    </form>
  );
}
