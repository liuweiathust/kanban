"use client";

import { useState, useTransition } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  X,
  Trash2,
  AlignLeft,
  User,
  CalendarClock,
  Tag,
  Check,
  Loader2,
  ListChecks,
  MessageSquare,
  Square,
  CheckSquare,
  History,
  FileText,
  Download,
  Archive,
} from "lucide-react";
import type {
  CardView,
  LabelView,
  BoardMemberView,
  CardDetail,
  AttachmentView,
} from "@/lib/types";
import { updateCard, archiveCard } from "@/lib/actions/cards";
import { setCardLabels } from "@/lib/actions/labels";
import {
  addChecklistItem,
  toggleChecklistItem,
  deleteChecklistItem,
} from "@/lib/actions/checklist";
import { addComment, deleteComment, editComment } from "@/lib/actions/comments";
import {
  contrastText,
  timeAgo,
  formatActivity,
  formatBytes,
} from "@/lib/client/format";
import { cn } from "@/lib/client/cn";
import { Avatar } from "@/components/ui/Avatar";
import { useT } from "@/components/providers/LocaleProvider";
import { CommentComposer } from "./CommentComposer";

/** Render a comment body, highlighting `@Name` tokens that match board members. */
function renderCommentBody(body: string, names: string[]): React.ReactNode {
  if (!names.length) return body;
  const escaped = names
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .sort((a, b) => b.length - a.length);
  const re = new RegExp(`@(?:${escaped.join("|")})`, "g");
  const out: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (let m = re.exec(body); m; m = re.exec(body)) {
    if (m.index > last) out.push(body.slice(last, m.index));
    out.push(
      <span key={key++} className="font-medium text-primary-accent">
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < body.length) out.push(body.slice(last));
  return out;
}

/** Render a comment's attachments: images as thumbnails, other files as download chips. */
function CommentAttachments({ items }: { items: AttachmentView[] }) {
  if (!items.length) return null;
  const images = items.filter((a) => a.isImage);
  const files = items.filter((a) => !a.isImage);
  return (
    <div className="mt-1.5 space-y-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((a) => (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noreferrer"
              title={a.filename}
              className="block overflow-hidden rounded-lg border border-border transition-colors hover:border-primary-accent"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={a.url}
                alt={a.filename}
                className="max-h-48 max-w-full object-contain"
              />
            </a>
          ))}
        </div>
      )}
      {files.map((a) => (
        <a
          key={a.id}
          href={a.url}
          target="_blank"
          rel="noreferrer"
          className="group/att inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs transition-colors hover:border-primary-accent"
        >
          <FileText size={15} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-fg">{a.filename}</span>
            <span className="text-subtle">{formatBytes(a.size)}</span>
          </span>
          <Download
            size={14}
            className="shrink-0 text-subtle transition-colors group-hover/att:text-primary-accent"
          />
        </a>
      ))}
    </div>
  );
}

function isoToDateInput(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

async function fetchCardDetail(cardId: string): Promise<CardDetail> {
  const res = await fetch(`/api/cards/${cardId}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load card");
  return res.json();
}

export function CardModal({
  card,
  members,
  labels,
  currentUserId,
  isOwner,
  onClose,
  onChanged,
}: {
  card: CardView;
  members: BoardMemberView[];
  labels: LabelView[];
  currentUserId: string;
  isOwner: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description ?? "");
  const [newItem, setNewItem] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [isPending, startTransition] = useTransition();
  const { t, locale } = useT();
  const memberNames = members.map((m) => m.name);
  const queryClient = useQueryClient();

  const { data: detail } = useQuery({
    queryKey: ["card", card.id],
    queryFn: () => fetchCardDetail(card.id),
    refetchInterval: 30000, // slow fallback; real-time comes from the board SSE stream
  });

  const refreshDetail = () =>
    queryClient.invalidateQueries({ queryKey: ["card", card.id] });

  function run(fn: () => Promise<unknown>, alsoDetail = false) {
    startTransition(async () => {
      await fn();
      if (alsoDetail) refreshDetail();
      onChanged();
    });
  }

  function saveTitle() {
    const t = title.trim();
    if (t && t !== card.title) run(() => updateCard({ cardId: card.id, title: t }));
  }
  function saveDescription() {
    const d = description.trim();
    if (d !== (card.description ?? ""))
      run(() => updateCard({ cardId: card.id, description: d || null }));
  }
  function setAssignee(value: string) {
    run(() => updateCard({ cardId: card.id, assigneeId: value === "" ? null : value }));
  }
  function setDue(value: string) {
    run(() =>
      updateCard({
        cardId: card.id,
        dueDate: value ? new Date(value).toISOString() : null,
      }),
    );
  }
  function toggleLabel(labelId: string) {
    const next = card.labelIds.includes(labelId)
      ? card.labelIds.filter((id) => id !== labelId)
      : [...card.labelIds, labelId];
    run(() => setCardLabels({ cardId: card.id, labelIds: next }));
  }

  // Checklist
  const checklist = [...card.checklist].sort((a, b) => a.position - b.position);
  const doneCount = checklist.filter((i) => i.done).length;
  const pct = checklist.length ? Math.round((doneCount / checklist.length) * 100) : 0;

  function addItem() {
    const t = newItem.trim();
    if (!t) return;
    setNewItem("");
    run(() => addChecklistItem({ cardId: card.id, text: t }));
  }

  function archive() {
    startTransition(async () => {
      await archiveCard({ cardId: card.id });
      onChanged();
      onClose();
    });
  }

  function startEditComment(id: string, body: string) {
    setEditingId(id);
    setEditValue(body);
  }
  function saveEditComment() {
    const id = editingId;
    const body = editValue.trim();
    if (!id || !body) return;
    setEditingId(null);
    run(() => editComment({ commentId: id, body }), true);
  }

  return (
    <div
      className="fixed inset-0 z-40 flex animate-fade-in items-start justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm sm:p-10"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl animate-pop-in rounded-2xl border border-border bg-surface p-5 shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-lg font-semibold tracking-tight text-fg outline-none transition-colors hover:border-border focus:border-primary-accent"
          />
          <button
            onClick={onClose}
            aria-label={t("card.close")}
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-hover hover:text-fg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5">
          <Field icon={<AlignLeft size={14} />} label={t("card.description")}>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={saveDescription}
              rows={3}
              placeholder={t("card.descriptionPlaceholder")}
              className="w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle outline-none transition-colors focus:border-primary-accent"
            />
          </Field>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field icon={<User size={14} />} label={t("card.assignee")}>
              <select
                value={card.assigneeId ?? ""}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none transition-colors focus:border-primary-accent"
              >
                <option value="">{t("card.unassigned")}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field icon={<CalendarClock size={14} />} label={t("card.dueDate")}>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={isoToDateInput(card.dueDate)}
                  onChange={(e) => setDue(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none transition-colors focus:border-primary-accent"
                />
                {card.dueDate && (
                  <button
                    onClick={() => setDue("")}
                    className="rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-surface-hover hover:text-fg"
                  >
                    {t("card.clear")}
                  </button>
                )}
              </div>
            </Field>
          </div>

          <Field icon={<Tag size={14} />} label={t("card.labels")}>
            {labels.length === 0 ? (
              <p className="text-sm text-muted">{t("card.noLabelsHint")}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {labels.map((l) => {
                  const active = card.labelIds.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      onClick={() => toggleLabel(l.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold uppercase tracking-wide transition",
                        active ? "" : "opacity-45 hover:opacity-90",
                      )}
                      style={{ backgroundColor: l.color, color: contrastText(l.color) }}
                    >
                      {active && <Check size={12} strokeWidth={3} />}
                      {l.name}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>

          {/* Checklist */}
          <Field
            icon={<ListChecks size={14} />}
            label={`${t("card.checklist")}${checklist.length ? ` · ${doneCount}/${checklist.length}` : ""}`}
          >
            {checklist.length > 0 && (
              <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
            <ul className="space-y-1">
              {checklist.map((item) => (
                <li key={item.id} className="group flex items-center gap-2">
                  <button
                    onClick={() =>
                      run(() =>
                        toggleChecklistItem({ itemId: item.id, done: !item.done }),
                      )
                    }
                    className="text-muted transition-colors hover:text-primary-accent"
                    aria-label={
                      item.done ? t("card.markIncomplete") : t("card.markComplete")
                    }
                  >
                    {item.done ? (
                      <CheckSquare size={16} className="text-primary-accent" />
                    ) : (
                      <Square size={16} />
                    )}
                  </button>
                  <span
                    className={cn(
                      "flex-1 text-sm",
                      item.done ? "text-subtle line-through" : "text-fg",
                    )}
                  >
                    {item.text}
                  </span>
                  <button
                    onClick={() => run(() => deleteChecklistItem({ itemId: item.id }))}
                    aria-label={t("card.deleteItem")}
                    className="text-subtle opacity-0 transition group-hover:opacity-100 hover:text-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex items-center gap-2">
              <input
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addItem()}
                placeholder={t("card.addItemPlaceholder")}
                className="flex-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-fg placeholder:text-subtle outline-none focus:border-primary-accent"
              />
              <button
                onClick={addItem}
                className="rounded-md bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover"
              >
                {t("card.add")}
              </button>
            </div>
          </Field>

          {/* Comments */}
          <Field
            icon={<MessageSquare size={14} />}
            label={`${t("card.comments")}${detail?.comments.length ? ` · ${detail.comments.length}` : ""}`}
          >
            <div className="space-y-3">
              {detail?.comments.map((c) => {
                const canDelete = c.authorId === currentUserId || isOwner;
                const canEdit = c.authorId === currentUserId;
                const editing = editingId === c.id;
                return (
                  <div key={c.id} className="group flex gap-2.5">
                    <Avatar
                      name={c.authorName}
                      seed={c.authorId ?? c.authorName}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-medium text-fg">
                          {c.authorName}
                        </span>
                        <span className="text-xs text-subtle">
                          {timeAgo(c.createdAt, locale)}
                          {c.editedAt && ` · ${t("card.edited")}`}
                        </span>
                        {!editing && (canEdit || canDelete) && (
                          <span className="ml-auto flex gap-2 opacity-0 transition group-hover:opacity-100">
                            {canEdit && (
                              <button
                                onClick={() => startEditComment(c.id, c.body)}
                                className="text-xs text-subtle hover:text-fg"
                              >
                                {t("card.edit")}
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() =>
                                  run(() => deleteComment({ commentId: c.id }), true)
                                }
                                className="text-xs text-subtle hover:text-danger"
                              >
                                {t("card.deleteComment")}
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                      {editing ? (
                        <div className="mt-1">
                          <textarea
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            rows={2}
                            className="w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-primary-accent"
                          />
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <button
                              onClick={saveEditComment}
                              className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-on-primary hover:bg-primary-hover"
                            >
                              {t("common.save")}
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-hover"
                            >
                              {t("common.cancel")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {c.body && (
                            <p className="whitespace-pre-wrap break-words text-sm text-fg/90">
                              {renderCommentBody(c.body, memberNames)}
                            </p>
                          )}
                          <CommentAttachments items={c.attachments} />
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {detail && detail.comments.length === 0 && (
                <p className="text-sm text-subtle">{t("card.noComments")}</p>
              )}

              <CommentComposer
                cardId={card.id}
                members={members}
                onSubmit={(body, mentions, attachmentIds) =>
                  run(
                    () =>
                      addComment({ cardId: card.id, body, mentions, attachmentIds }),
                    true,
                  )
                }
              />
            </div>
          </Field>

          {/* Activity (this card) */}
          {detail && detail.activity.length > 0 && (
            <Field icon={<History size={14} />} label={t("card.activity")}>
              <ul className="space-y-1.5">
                {detail.activity.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-xs text-muted">
                    <Avatar name={a.actorName} seed={a.actorId ?? a.actorName} size="xs" />
                    <span className="flex-1">
                      <span className="font-medium text-fg">{a.actorName}</span>{" "}
                      {formatActivity({ type: a.type, meta: a.meta }, locale)}
                    </span>
                    <span className="shrink-0 text-subtle">
                      {timeAgo(a.createdAt, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </Field>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
          <button
            onClick={archive}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg"
          >
            <Archive size={15} />
            {t("card.archiveCard")}
          </button>
          <span className="flex items-center gap-1.5 text-xs text-subtle">
            {isPending && <Loader2 size={12} className="animate-spin" />}
            {isPending ? t("card.saving") : t("card.autosave")}
          </span>
        </div>
      </div>
    </div>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted">
        {icon}
        {label}
      </span>
      {children}
    </div>
  );
}
