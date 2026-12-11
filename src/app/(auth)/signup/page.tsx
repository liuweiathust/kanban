import { AuthForm } from "@/components/auth/AuthForm";

export const metadata = { title: "Sign up · Kanban" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; email?: string }>;
}) {
  const { invite, email } = await searchParams;
  return (
    <AuthForm
      mode="signup"
      inviteToken={invite}
      emailDefault={email}
      notice={
        invite
          ? "Create your account to accept the invitation."
          : undefined
      }
    />
  );
}
