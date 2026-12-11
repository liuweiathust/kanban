import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { getUserNotifications } from "@/lib/data/notifications";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const unreadOnly = new URL(req.url).searchParams.get("unread") === "1";
    const data = await getUserNotifications(user.id, {
      unreadOnly,
      limit: unreadOnly ? 50 : 100,
    });
    return NextResponse.json(data);
  } catch (err) {
    if ((err as Error).message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }
    console.error("notifications fetch error", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
