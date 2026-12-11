import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getInviteContext } from "@/lib/invites";
import { AcceptInviteButton } from "@/components/auth/AcceptInviteButton";
import { Button } from "@/components/ui/Button";

export const metadata = { title: "Board invitation · Kanban" };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
            <LayoutGrid size={20} strokeWidth={2.25} />
          </span>
          <span className="text-xl font-semibold tracking-tight">Kanban</span>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-7 shadow-card">
          {children}
        </div>
      </div>
    </div>
  );
}

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getInviteContext(token);

  if (!invite || invite.expired) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold tracking-tight">Invitation unavailable</h1>
        <p className="mt-1 text-sm text-muted">
          {invite?.expired
            ? "This invitation has expired. Ask for a new one."
            : "This invitation link is invalid or has already been used."}
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block text-sm font-medium text-primary-accent hover:underline"
        >
          Go to sign in
        </Link>
      </Shell>
    );
  }

  const user = await getSession();

  return (
    <Shell>
      <h1 className="text-xl font-semibold tracking-tight">
        Join &ldquo;{invite.boardName}&rdquo;
      </h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        {invite.inviterName} invited <span className="text-fg">{invite.email}</span> to
        collaborate on this board.
      </p>

      {!user ? (
        <div className="space-y-2">
          <Link
            href={`/signup?invite=${invite.token}&email=${encodeURIComponent(invite.email)}`}
            className="block"
          >
            <Button variant="primary" className="w-full">
              Create an account to join
            </Button>
          </Link>
          <Link href={`/login`} className="block">
            <Button variant="secondary" className="w-full">
              I already have an account
            </Button>
          </Link>
        </div>
      ) : user.email === invite.email ? (
        <AcceptInviteButton token={invite.token} />
      ) : (
        <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
          You&apos;re signed in as {user.email}, but this invite is for {invite.email}.
          Sign out and sign in with that address to accept.
        </p>
      )}
    </Shell>
  );
}
