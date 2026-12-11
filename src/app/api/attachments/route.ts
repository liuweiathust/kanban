import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { attachments } from "@/lib/db/schema";
import { requireCardAccess, AuthzError } from "@/lib/auth/authz";
import {
  saveUploadStream,
  sanitizeFilename,
  isImage,
  MAX_UPLOAD_BYTES,
} from "@/lib/storage";

export const dynamic = "force-dynamic";
// Uploads can be large; never try to statically analyze / cache the body.
export const maxDuration = 300;

/**
 * Upload one file for a card. The raw file is streamed straight to disk (constant
 * memory even for large files) via `?cardId=` + `x-filename` header + the file as
 * the request body. Creates an unattached (draft) attachment row; `addComment`
 * later links it to the sent comment. 413 if it exceeds MAX_UPLOAD_BYTES.
 */
export async function POST(req: Request) {
  const cardId = new URL(req.url).searchParams.get("cardId");
  if (!cardId) {
    return NextResponse.json({ error: "cardId required" }, { status: 400 });
  }

  try {
    const { user } = await requireCardAccess(cardId);

    if (!req.body) {
      return NextResponse.json({ error: "Empty body" }, { status: 400 });
    }

    // Fast reject when the client declares an over-limit size.
    const declared = Number(req.headers.get("content-length") || 0);
    if (declared && declared > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "File too large" }, { status: 413 });
    }

    const rawName = req.headers.get("x-filename") || "file";
    let decoded = rawName;
    try {
      decoded = decodeURIComponent(rawName);
    } catch {
      // keep raw if it isn't valid percent-encoding
    }
    const filename = sanitizeFilename(decoded);
    const contentType =
      req.headers.get("content-type") || "application/octet-stream";

    let key: string;
    let size: number;
    try {
      ({ key, size } = await saveUploadStream(req.body, filename));
    } catch (err) {
      if ((err as Error).message === "FILE_TOO_LARGE") {
        return NextResponse.json({ error: "File too large" }, { status: 413 });
      }
      throw err;
    }

    const [row] = await db
      .insert(attachments)
      .values({
        cardId,
        commentId: null,
        uploaderId: user.id,
        filename,
        contentType,
        size,
        storageKey: key,
      })
      .returning();

    return NextResponse.json({
      id: row.id,
      filename: row.filename,
      contentType: row.contentType,
      size: row.size,
      url: `/api/attachments/${row.id}`,
      isImage: isImage(row.contentType),
    });
  } catch (err) {
    if (err instanceof AuthzError || (err as Error).message === "UNAUTHENTICATED") {
      const notFound = (err as Error).message === "NOT_FOUND";
      return NextResponse.json(
        { error: notFound ? "Not found" : "Forbidden" },
        { status: notFound ? 404 : 403 },
      );
    }
    console.error("attachment upload error", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
