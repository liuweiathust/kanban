"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Plus,
  X,
  Loader2,
  FileText,
  AlertCircle,
  Paperclip,
} from "lucide-react";
import type { BoardMemberView } from "@/lib/types";
import { Avatar } from "@/components/ui/Avatar";
import { formatBytes } from "@/lib/client/format";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";

interface Upload {
  localId: string;
  name: string;
  size: number;
  isImage: boolean;
  previewUrl?: string;
  status: "uploading" | "done" | "error";
  progress: number; // 0..100
  attachmentId?: string;
  error?: string;
  xhr?: XMLHttpRequest;
}

let uploadSeq = 0;

/**
 * Comment textarea with an `@mention` autocomplete plus file/image attachments.
 * Files upload immediately (paperclip · drag-drop · paste) to draft attachment
 * rows; on send we report the body, the still-referenced mention ids, and the
 * ids of successfully-uploaded attachments.
 */
export function CommentComposer({
  cardId,
  members,
  onSubmit,
}: {
  cardId: string;
  members: BoardMemberView[];
  onSubmit: (body: string, mentions: string[], attachmentIds: string[]) => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [query, setQuery] = useState<string | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const mentioned = useRef<Map<string, string>>(new Map()); // userId -> name

  // Auto-grow the textarea: one line when empty, expanding with content up to a cap.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  // Revoke any object URLs on unmount.
  useEffect(() => {
    return () => {
      uploads.forEach((u) => u.previewUrl && URL.revokeObjectURL(u.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suggestions =
    query === null
      ? []
      : members
          .filter((m) => m.name.toLowerCase().includes(query.toLowerCase()))
          .slice(0, 6);

  function syncQuery(el: HTMLTextAreaElement) {
    const before = el.value.slice(0, el.selectionStart);
    const m = before.match(/(^|\s)@(\S*)$/);
    setQuery(m ? m[2] : null);
  }

  function pick(member: BoardMemberView) {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart;
    const before = value.slice(0, caret);
    const m = before.match(/(^|\s)@(\S*)$/);
    if (!m) return;
    const start = caret - m[2].length - 1; // index of '@'
    const insert = `@${member.name} `;
    const next = value.slice(0, start) + insert + value.slice(caret);
    mentioned.current.set(member.id, member.name);
    setValue(next);
    setQuery(null);
    const newCaret = start + insert.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(newCaret, newCaret);
    });
  }

  function patchUpload(localId: string, patch: Partial<Upload>) {
    setUploads((prev) =>
      prev.map((u) => (u.localId === localId ? { ...u, ...patch } : u)),
    );
  }

  function startUpload(file: File) {
    const localId = `u${uploadSeq++}`;
    const isImg = file.type.startsWith("image/");
    const previewUrl = isImg ? URL.createObjectURL(file) : undefined;
    const xhr = new XMLHttpRequest();

    setUploads((prev) => [
      ...prev,
      {
        localId,
        name: file.name,
        size: file.size,
        isImage: isImg,
        previewUrl,
        status: "uploading",
        progress: 0,
        xhr,
      },
    ]);

    xhr.open("POST", `/api/attachments?cardId=${encodeURIComponent(cardId)}`);
    xhr.setRequestHeader(
      "Content-Type",
      file.type || "application/octet-stream",
    );
    xhr.setRequestHeader("x-filename", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        patchUpload(localId, { progress: Math.round((e.loaded / e.total) * 100) });
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          patchUpload(localId, {
            status: "done",
            progress: 100,
            attachmentId: res.id,
            xhr: undefined,
          });
        } catch {
          patchUpload(localId, {
            status: "error",
            error: t("comments.errBad"),
            xhr: undefined,
          });
        }
      } else {
        let msg =
          xhr.status === 413 ? t("comments.errTooLarge") : t("comments.errFailed");
        try {
          msg = JSON.parse(xhr.responseText).error || msg;
        } catch {
          // keep default
        }
        patchUpload(localId, { status: "error", error: msg, xhr: undefined });
      }
    };
    xhr.onerror = () =>
      patchUpload(localId, {
        status: "error",
        error: t("comments.errNetwork"),
        xhr: undefined,
      });
    xhr.send(file);
  }

  function addFiles(files: FileList | File[]) {
    Array.from(files).forEach(startUpload);
  }

  const isFileDrag = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes("Files");

  function removeUpload(localId: string) {
    setUploads((prev) => {
      const u = prev.find((x) => x.localId === localId);
      if (u) {
        u.xhr?.abort();
        if (u.previewUrl) URL.revokeObjectURL(u.previewUrl);
        // Clean up an already-persisted draft on the server.
        if (u.status === "done" && u.attachmentId) {
          fetch(`/api/attachments/${u.attachmentId}`, { method: "DELETE" }).catch(
            () => {},
          );
        }
      }
      return prev.filter((x) => x.localId !== localId);
    });
  }

  const uploading = uploads.some((u) => u.status === "uploading");
  const readyIds = uploads
    .filter((u) => u.status === "done" && u.attachmentId)
    .map((u) => u.attachmentId!);
  const canSend =
    !uploading && (value.trim().length > 0 || readyIds.length > 0);

  function send() {
    if (!canSend) return;
    const body = value.trim();
    const mentions = [...mentioned.current.entries()]
      .filter(([, name]) => value.includes(`@${name}`))
      .map(([id]) => id);
    onSubmit(body, mentions, readyIds);
    // Reset; the attachments are now owned by the sent comment.
    uploads.forEach((u) => u.previewUrl && URL.revokeObjectURL(u.previewUrl));
    setUploads([]);
    setValue("");
    setQuery(null);
    mentioned.current.clear();
  }

  return (
    <div
      className={cn(
        "relative rounded-2xl border bg-surface transition-colors",
        dragging
          ? "border-dashed border-primary-accent bg-primary-soft/40"
          : "border-border focus-within:border-primary-accent",
      )}
      onDragEnter={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(e) => {
        if (isFileDrag(e)) e.preventDefault(); // allow drop
      }}
      onDragLeave={(e) => {
        if (!isFileDrag(e)) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-2xl bg-primary-soft/70 backdrop-blur-sm">
          <Paperclip size={16} className="text-primary-accent" />
          <p className="text-sm font-medium text-primary-accent">
            Drop files to attach
          </p>
        </div>
      )}
      {/* Attachment previews sit above the text, like a chat composer. */}
      {uploads.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3 pt-3">
          {uploads.map((u) => (
            <div
              key={u.localId}
              className={cn(
                "group relative flex items-center gap-2 rounded-lg border bg-surface px-2 py-1.5 text-xs",
                u.status === "error" ? "border-danger/60" : "border-border",
              )}
            >
              {u.isImage && u.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={u.previewUrl}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-surface-2 text-muted">
                  {u.status === "error" ? (
                    <AlertCircle size={16} className="text-danger" />
                  ) : (
                    <FileText size={16} />
                  )}
                </span>
              )}
              <span className="min-w-0 max-w-[10rem]">
                <span className="block truncate font-medium text-fg">{u.name}</span>
                <span className="text-subtle">
                  {u.status === "uploading"
                    ? `${u.progress}%`
                    : u.status === "error"
                      ? u.error
                      : formatBytes(u.size)}
                </span>
              </span>
              {u.status === "uploading" && (
                <Loader2 size={14} className="shrink-0 animate-spin text-muted" />
              )}
              <button
                onClick={() => removeUpload(u.localId)}
                aria-label={t("comments.remove", { name: u.name })}
                className="shrink-0 rounded-full p-0.5 text-subtle transition-colors hover:bg-surface-hover hover:text-danger"
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        ref={ref}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          syncQuery(e.target);
        }}
        onKeyUp={(e) => syncQuery(e.currentTarget)}
        onClick={(e) => syncQuery(e.currentTarget)}
        onPaste={(e) => {
          const files = Array.from(e.clipboardData.files);
          if (files.length) {
            e.preventDefault();
            addFiles(files);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQuery(null);
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            send();
          }
        }}
        rows={1}
        placeholder={t("comments.placeholder")}
        className="block max-h-[200px] w-full resize-none border-0 bg-transparent px-3.5 pt-3 pb-1 text-sm text-fg placeholder:text-subtle outline-none focus-visible:shadow-none!"
      />

      {/* Bottom bar: add (attach) on the left, send on the right. */}
      <div className="flex items-center justify-between px-2 pb-2">
        <button
          onClick={() => fileInput.current?.click()}
          aria-label={t("comments.attach")}
          title={t("comments.attach")}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          <Plus size={18} />
        </button>
        <button
          onClick={send}
          disabled={!canSend}
          aria-label={t("comments.send")}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-primary"
        >
          <ArrowUp size={17} strokeWidth={2.5} />
        </button>
      </div>

      {query !== null && suggestions.length > 0 && (
        <ul className="absolute bottom-full left-2 z-10 mb-1 w-56 overflow-hidden rounded-lg border border-border bg-surface shadow-pop">
          {suggestions.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(m);
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm hover:bg-surface-hover"
              >
                <Avatar name={m.name} seed={m.id} size="sm" />
                {m.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={fileInput}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
