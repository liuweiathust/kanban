import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { userChannel } from "@/lib/realtime/bus";
import { sseStream } from "@/lib/realtime/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Per-user real-time stream (drives the notification bell). */
export async function GET(req: Request) {
  let userId: string;
  try {
    const user = await requireUser();
    userId = user.id;
  } catch {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }
  return sseStream(userChannel(userId), req.signal);
}
