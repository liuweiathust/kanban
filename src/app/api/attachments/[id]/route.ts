import { NextResponse } from "next/server";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { attachments, cards, columns } from "@/lib/db/schema";
import { requireBoardMember, AuthzError } from "@/lib/auth/authz";
import { readUpload, deleteUpload, isImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Resolve an attachment -> its board, asserting the caller is a board member. */
async function loadForMember(id: string) {
  const [row] = await db
    .select({
      id: attachments.id,
      commentId: attachments.commentId,
      uploaderId: attachments.uploaderId,
      filename: attachments.filename,
      contentType: attachments.contentType,
      size: attachments.size,
      storageKey: attachments.storageKey,
      boardId: columns.boardId,
    })
    .from(attachments)
    .innerJoin(cards, eq(attachments.cardId, cards.id))
    .innerJoin(columns, eq(cards.columnId, columns.id))
    .where(eq(attachments.id, id))
    .limit(1);
  if (!row) throw new AuthzError("NOT_FOUND");
  const { user } = await requireBoardMember(row.boardId);
  return { row, user };
}

function errorResponse(err: unknown) {
  if (err instanceof AuthzError || (err as Error).message === "UNAUTHENTICATED") {
    const notFound = (err as Error).message === "NOT_FOUND";
    return NextResponse.json(
      { error: notFound ? "Not found" : "Forbidden" },
      { status: notFound ? 404 : 403 },
    );
  }
  console.error("attachment error", err);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}

/** Stream an attachment to a board member. Images render inline; everything else downloads. */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  try {
    const { row } = await loadForMember(id);
    const { path, size } = await readUpload(row.storageKey);

    const inline = isImage(row.contentType);
    const asciiName = row.filename.replace(/[^\x20-\x7e]/g, "_");
    const encodedName = encodeURIComponent(row.filename);

    const webStream = Readable.toWeb(
      createReadStream(path),
    ) as unknown as ReadableStream<Uint8Array>;

    return new Response(webStream, {
      headers: {
        "Content-Type": row.contentType || "application/octet-stream",
        "Content-Length": String(size),
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Remove a still-draft attachment (uploader only, before its comment is sent). */
export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  try {
    const { row, user } = await loadForMember(id);
    if (row.uploaderId !== user.id || row.commentId !== null) {
      throw new AuthzError();
    }
    await deleteUpload(row.storageKey);
    await db.delete(attachments).where(eq(attachments.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
