/**
 * Next.js startup hook. Runs once when the server boots. We use it to start the
 * in-process due-reminder loop (only in the Node.js runtime, never at build/edge).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { startDueReminderLoop } = await import("@/lib/notifications/dueReminders");
    startDueReminderLoop();
  }
}
