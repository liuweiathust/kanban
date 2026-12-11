import { NextResponse } from "next/server";
import { requireBoardMember, AuthzError } from "@/lib/auth/authz";
import { boardChannel } from "@/lib/realtime/bus";
import { sseStream } from "@/lib/realtime/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Real-time stream of "board changed" signals for members of this board. */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ boardId: string }> },
) {
  const { boardId } = await ctx.params;
  try {
    await requireBoardMember(boardId);
  } catch (err) {
    if (err instanceof AuthzError || (err as Error).message === "UNAUTHENTICATED") {
      const status = (err as Error).message === "UNAUTHENTICATED" ? 401 : 403;
      return NextResponse.json({ error: "Forbidden" }, { status });
    }
    console.error("board stream error", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
  return sseStream(boardChannel(boardId), req.signal);
}
