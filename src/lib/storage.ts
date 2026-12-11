import "server-only";
import { createWriteStream } from "node:fs";
import { mkdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Local-disk attachment storage. Files live under UPLOAD_DIR keyed by a random
 * `YYYY/MM/<uuid><ext>` path; the DB row holds the human filename + content type.
 * Reads are guarded against path traversal. In prod the dir is a mounted Docker
 * volume (see docker-compose.prod.yml / Dockerfile).
 */

/** Root directory for uploads. Absolute, resolved once. */
export function uploadDir(): string {
  return path.resolve(process.env.UPLOAD_DIR || "./uploads");
}

/** Max bytes per file (MAX_UPLOAD_MB env, default 500 MB). */
export const MAX_UPLOAD_BYTES = Math.floor(
  (Number(process.env.MAX_UPLOAD_MB) || 500) * 1024 * 1024,
);

export function isImage(contentType: string | null | undefined): boolean {
  return typeof contentType === "string" && contentType.startsWith("image/");
}

/**
 * Make a stored filename safe to echo back in headers: drop any path components,
 * strip control chars / quotes / backslashes, collapse whitespace, cap length.
 */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .replace(/[\x00-\x1f\x7f"'\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const safe = cleaned || "file";
  return safe.length > 200 ? safe.slice(-200) : safe;
}

/** Build a fresh storage key preserving the (lowercased) extension, if any. */
function newStorageKey(filename: string): string {
  const ext = path.extname(filename).toLowerCase().slice(0, 16);
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const keepExt = /^\.[a-z0-9]+$/i.test(ext) ? ext : "";
  return `${yyyy}/${mm}/${randomUUID()}${keepExt}`;
}

/** Resolve a storage key to an absolute path, rejecting anything outside UPLOAD_DIR. */
function resolveKey(key: string): string {
  const root = uploadDir();
  const full = path.resolve(root, key);
  const rel = path.relative(root, full);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Invalid storage key");
  }
  return full;
}

/** Persist a whole buffer. Returns the storage key. */
export async function saveUpload(
  bytes: Buffer | Uint8Array,
  filename: string,
): Promise<string> {
  const key = newStorageKey(filename);
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await pipeline(Readable.from(bytes), createWriteStream(full));
  return key;
}

/**
 * Stream a web ReadableStream to disk, enforcing `maxBytes`. Returns the key +
 * byte count. On overflow (or any error) the partial file is removed and the
 * error re-thrown so the route can return 413.
 */
export async function saveUploadStream(
  stream: ReadableStream<Uint8Array>,
  filename: string,
  maxBytes: number = MAX_UPLOAD_BYTES,
): Promise<{ key: string; size: number }> {
  const key = newStorageKey(filename);
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });

  let size = 0;
  const limiter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > maxBytes) {
        controller.error(new Error("FILE_TOO_LARGE"));
        return;
      }
      controller.enqueue(chunk);
    },
  });

  try {
    await pipeline(
      Readable.fromWeb(
        stream.pipeThrough(limiter) as import("stream/web").ReadableStream,
      ),
      createWriteStream(full),
    );
  } catch (err) {
    await unlink(full).catch(() => {});
    throw err;
  }
  return { key, size };
}

/** Resolve a key to its absolute path + size, verifying it exists inside UPLOAD_DIR. */
export async function readUpload(
  key: string,
): Promise<{ path: string; size: number }> {
  const full = resolveKey(key);
  const s = await stat(full);
  return { path: full, size: s.size };
}

/** Best-effort delete; never throws (missing file is fine). */
export async function deleteUpload(key: string): Promise<void> {
  try {
    await unlink(resolveKey(key));
  } catch {
    // already gone / never written — ignore
  }
}
