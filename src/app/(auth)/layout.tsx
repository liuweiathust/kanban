import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Already signed in? Skip the auth screens.
  const user = await getSession();
  if (user) redirect("/boards");

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      {children}
    </div>
  );
}
