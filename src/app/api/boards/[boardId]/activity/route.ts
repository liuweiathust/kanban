import { NextResponse } from "next/server";
import { getBoardActivity } from "@/lib/data/boards";
import { AuthzError } from "@/lib/auth/authz";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ boardId: string }> },
) {
  const { boardId } = await ctx.params;
  try {
    const activity = await getBoardActivity(boardId);
    return NextResponse.json({ activity });
  } catch (err) {
    if (err instanceof AuthzError || (err as Error).message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("board activity error", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
