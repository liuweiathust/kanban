import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("server-only", () => ({}));

// Point UPLOAD_DIR at a throwaway temp dir before importing the module (it reads
// the env lazily per call, but MAX_UPLOAD_BYTES is captured at import time).
const dir = mkdtempSync(path.join(tmpdir(), "kanban-storage-"));
process.env.UPLOAD_DIR = dir;
process.env.MAX_UPLOAD_MB = "1";

const {
  sanitizeFilename,
  isImage,
  saveUpload,
  readUpload,
  deleteUpload,
  saveUploadStream,
  MAX_UPLOAD_BYTES,
} = await import("./storage");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("sanitizeFilename", () => {
  it("strips path components", () => {
    expect(sanitizeFilename("/etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("../../secret.txt")).toBe("secret.txt");
    expect(sanitizeFilename("C:\\Users\\me\\a.png")).toBe("a.png");
  });
  it("strips quotes/backslashes/control chars", () => {
    expect(sanitizeFilename('re"port\'.pdf')).toBe("report.pdf");
    expect(sanitizeFilename("a\nb\tc.txt")).toBe("abc.txt");
  });
  it("falls back to 'file' when empty", () => {
    expect(sanitizeFilename("")).toBe("file");
    expect(sanitizeFilename("///")).toBe("file");
  });
  it("caps very long names", () => {
    const name = "x".repeat(500) + ".bin";
    expect(sanitizeFilename(name).length).toBe(200);
  });
});

describe("isImage", () => {
  it("detects image content types", () => {
    expect(isImage("image/png")).toBe(true);
    expect(isImage("image/jpeg")).toBe(true);
    expect(isImage("application/pdf")).toBe(false);
    expect(isImage(null)).toBe(false);
    expect(isImage(undefined)).toBe(false);
  });
});

describe("MAX_UPLOAD_BYTES", () => {
  it("derives from MAX_UPLOAD_MB", () => {
    expect(MAX_UPLOAD_BYTES).toBe(1 * 1024 * 1024);
  });
});

describe("saveUpload / readUpload round-trip", () => {
  it("stores and reads back a buffer, then deletes it", async () => {
    const bytes = Buffer.from("hello attachment");
    const key = await saveUpload(bytes, "note.txt");
    expect(key).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]+\.txt$/);

    const { size } = await readUpload(key);
    expect(size).toBe(bytes.length);

    await deleteUpload(key);
    await expect(readUpload(key)).rejects.toThrow();
  });
});

describe("readUpload path-traversal guard", () => {
  it("rejects keys that escape UPLOAD_DIR", async () => {
    await expect(readUpload("../../etc/passwd")).rejects.toThrow(
      /Invalid storage key/,
    );
    await expect(readUpload("/etc/passwd")).rejects.toThrow(/Invalid storage key/);
    await expect(readUpload("..")).rejects.toThrow(/Invalid storage key/);
  });
});

describe("saveUploadStream size limit", () => {
  function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
    let i = 0;
    return new ReadableStream({
      pull(controller) {
        if (i < chunks.length) controller.enqueue(chunks[i++]);
        else controller.close();
      },
    });
  }

  it("accepts a stream within the limit", async () => {
    const { key, size } = await saveUploadStream(
      streamOf([new Uint8Array(10), new Uint8Array(5)]),
      "a.bin",
      100,
    );
    expect(size).toBe(15);
    const stat = await readUpload(key);
    expect(stat.size).toBe(15);
    await deleteUpload(key);
  });

  it("rejects (and cleans up) a stream over the limit", async () => {
    await expect(
      saveUploadStream(
        streamOf([new Uint8Array(60), new Uint8Array(60)]),
        "big.bin",
        100,
      ),
    ).rejects.toThrow(/FILE_TOO_LARGE/);
  });
});
