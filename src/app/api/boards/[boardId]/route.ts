import { NextResponse } from "next/server";
import { getBoardData } from "@/lib/data/boards";
import { AuthzError } from "@/lib/auth/authz";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ boardId: string }> },
) {
  const { boardId } = await ctx.params;
  try {
    const data = await getBoardData(boardId);
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof AuthzError || (err as Error).message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if ((err as Error).message === "NOT_FOUND") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("board fetch error", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
