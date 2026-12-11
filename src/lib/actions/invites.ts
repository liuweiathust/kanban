"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { acceptInviteByToken } from "@/lib/invites";

export interface AcceptState {
  error?: string;
}

/** Accept an invitation as the currently logged-in user (used with useActionState). */
export async function acceptInviteAction(
  _prev: AcceptState,
  formData: FormData,
): Promise<AcceptState> {
  const token = String(formData.get("token") ?? "");
  const user = await requireUser();
  const result = await acceptInviteByToken(token, {
    id: user.id,
    email: user.email,
    name: user.name,
  });
  if (result.error) return { error: result.error };
  redirect(`/boards/${result.boardId}`);
}
