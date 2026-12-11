"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { X, UserPlus, Loader2, AlertCircle, MailCheck, Clock } from "lucide-react";
import type { BoardMemberView } from "@/lib/types";
import {
  inviteMember,
  removeMember,
  listPendingInvites,
  revokeInvite,
} from "@/lib/actions/members";
import { Avatar } from "@/components/ui/Avatar";
import { useT } from "@/components/providers/LocaleProvider";

interface PendingInvite {
  id: string;
  email: string;
}

export function MembersDialog({
  boardId,
  members,
  isOwner,
  onClose,
  onChanged,
}: {
  boardId: string;
  members: BoardMemberView[];
  isOwner: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingInvite[]>([]);
  const [isPending, startTransition] = useTransition();

  const loadInvites = useCallback(() => {
    listPendingInvites(boardId)
      .then((rows) => setPending(rows.map((r) => ({ id: r.id, email: r.email }))))
      .catch(() => {});
  }, [boardId]);

  useEffect(() => {
    loadInvites();
  }, [loadInvites]);

  function invite() {
    setError(null);
    setNotice(null);
    const value = email.trim();
    if (!value) return;
    startTransition(async () => {
      const res = await inviteMember({ boardId, email: value });
      if (!res.ok) {
        setError(res.error ?? t("members.couldNotInvite"));
        return;
      }
      setEmail("");
      if (res.pending) {
        setNotice(t("members.invitedNotice", { email: value }));
        loadInvites();
      } else {
        onChanged();
      }
    });
  }

  function remove(userId: string) {
    startTransition(async () => {
      await removeMember({ boardId, userId });
      onChanged();
    });
  }

  function revoke(inviteId: string) {
    startTransition(async () => {
      await revokeInvite({ inviteId });
      loadInvites();
    });
  }

  return (
    <Overlay onClose={onClose} title={t("members.title")}>
      <ul className="mb-5 space-y-1.5">
        {members.map((m) => (
          <li
            key={m.id}
            className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
          >
            <div className="flex items-center gap-2.5">
              <Avatar name={m.name} seed={m.id} size="md" />
              <div>
                <p className="text-sm font-medium text-fg">{m.name}</p>
                <p className="text-xs text-muted">{m.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">
                {m.role === "owner"
                  ? t("members.roleOwner")
                  : t("members.roleMember")}
              </span>
              {isOwner && m.role !== "owner" && (
                <button
                  onClick={() => remove(m.id)}
                  disabled={isPending}
                  className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
                >
                  {t("members.remove")}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {pending.length > 0 && (
        <div className="mb-5">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">
            {t("members.pending")}
          </p>
          <ul className="space-y-1.5">
            {pending.map((inv) => (
              <li
                key={inv.id}
                className="flex items-center justify-between rounded-lg border border-dashed border-border px-3 py-2"
              >
                <span className="flex items-center gap-2 text-sm text-muted">
                  <Clock size={14} className="text-subtle" />
                  {inv.email}
                </span>
                {isOwner && (
                  <button
                    onClick={() => revoke(inv.id)}
                    disabled={isPending}
                    className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
                  >
                    {t("members.revoke")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="border-t border-border pt-4">
        <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
          {t("members.inviteByEmail")}
        </label>
        <div className="flex gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && invite()}
            placeholder={t("members.emailPlaceholder")}
            className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
          />
          <button
            onClick={invite}
            disabled={isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {isPending ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <UserPlus size={15} />
            )}
            {t("members.invite")}
          </button>
        </div>
        {error && (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-danger">
            <AlertCircle size={14} />
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-success">
            <MailCheck size={14} />
            {notice}
          </p>
        )}
        <p className="mt-1.5 text-xs text-subtle">{t("members.inviteHint")}</p>
      </div>
    </Overlay>
  );
}

export function Overlay({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const { t } = useT();
  return (
    <div
      className="fixed inset-0 z-40 flex animate-fade-in items-start justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm sm:p-10"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md animate-pop-in rounded-2xl border border-border bg-surface p-5 shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="flex h-8 w-8 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-hover hover:text-fg"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
