import { AuthForm } from "@/components/auth/AuthForm";

export const metadata = { title: "Sign in · Kanban" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const { reset } = await searchParams;
  return (
    <AuthForm
      mode="login"
      notice={
        reset === "1"
          ? "Your password has been reset. Sign in with your new password."
          : undefined
      }
    />
  );
}
