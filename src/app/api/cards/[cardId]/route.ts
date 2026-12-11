import { NextResponse } from "next/server";
import { getCardDetail } from "@/lib/data/cards";
import { AuthzError } from "@/lib/auth/authz";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ cardId: string }> },
) {
  const { cardId } = await ctx.params;
  try {
    const data = await getCardDetail(cardId);
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof AuthzError || (err as Error).message === "UNAUTHENTICATED") {
      const notFound = (err as Error).message === "NOT_FOUND";
      return NextResponse.json(
        { error: notFound ? "Not found" : "Forbidden" },
        { status: notFound ? 404 : 403 },
      );
    }
    console.error("card detail error", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
