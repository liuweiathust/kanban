"use client";

import { useState } from "react";
import {
  useSortable,
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Trash2, Plus, X } from "lucide-react";
import type { ColumnView, LabelView, BoardMemberView } from "@/lib/types";
import { hueFromString } from "@/lib/client/format";
import { IconButton } from "@/components/ui/IconButton";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";
import { Card } from "./Card";

export function Column({
  column,
  labels,
  members,
  onOpenCard,
  onAddCard,
  onRename,
  onDelete,
}: {
  column: ColumnView;
  labels: LabelView[];
  members: BoardMemberView[];
  onOpenCard: (cardId: string) => void;
  onAddCard: (columnId: string, title: string) => void;
  onRename: (columnId: string, name: string) => void;
  onDelete: (columnId: string) => void;
}) {
  const { t } = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: `col:${column.id}`, data: { type: "column" } });

  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(column.name);

  const hue = hueFromString(column.id);
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  function submitCard() {
    const t = title.trim();
    if (t) onAddCard(column.id, t);
    setTitle("");
    setAdding(false);
  }

  function submitRename() {
    const n = name.trim();
    if (n && n !== column.name) onRename(column.id, n);
    else setName(column.name);
    setEditingName(false);
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex max-h-full w-[86vw] max-w-[20rem] shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-border bg-surface-2 sm:w-72 sm:max-w-none"
    >
      <span
        className="h-1 w-full shrink-0"
        style={{ backgroundColor: `hsl(${hue} 55% 55%)` }}
      />

      <div className="flex items-center gap-1 px-2 py-2">
        {editingName ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={submitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitRename();
              if (e.key === "Escape") {
                setName(column.name);
                setEditingName(false);
              }
            }}
            className="w-full rounded-md border border-primary-accent bg-surface px-2 py-1 text-sm font-semibold text-fg outline-none"
          />
        ) : (
          <>
            <button
              {...attributes}
              {...listeners}
              aria-label={t("board.dragColumn")}
              className="group flex flex-1 cursor-grab items-center gap-1.5 rounded-md px-1 py-0.5 text-left active:cursor-grabbing"
            >
              <GripVertical
                size={14}
                className="text-subtle opacity-0 transition-opacity group-hover:opacity-100"
              />
              <span className="text-sm font-semibold text-fg">{column.name}</span>
              <span className="rounded-full bg-black/5 px-1.5 text-xs font-medium text-muted dark:bg-white/10">
                {column.cards.length}
              </span>
            </button>
            <IconButton
              aria-label={t("board.renameColumn")}
              size="sm"
              onClick={() => setEditingName(true)}
            >
              <Pencil size={14} />
            </IconButton>
            <IconButton
              aria-label={t("board.deleteColumn")}
              size="sm"
              variant="danger"
              onClick={() => {
                if (confirm(t("board.deleteColumnConfirm", { name: column.name })))
                  onDelete(column.id);
              }}
            >
              <Trash2 size={14} />
            </IconButton>
          </>
        )}
      </div>

      <div className="scroll-area flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        <SortableContext
          items={column.cards.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {column.cards.map((card) => (
            <Card
              key={card.id}
              card={card}
              labels={labels}
              members={members}
              onOpen={onOpenCard}
            />
          ))}
        </SortableContext>

        {column.cards.length === 0 && !adding && (
          <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-subtle">
            {t("board.noCards")}
          </p>
        )}

        {adding ? (
          <div className="rounded-lg border border-border bg-surface p-2 shadow-card">
            <textarea
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitCard();
                }
                if (e.key === "Escape") {
                  setTitle("");
                  setAdding(false);
                }
              }}
              placeholder={t("board.cardTitlePlaceholder")}
              rows={2}
              className="w-full resize-none rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-fg placeholder:text-subtle outline-none focus:border-primary-accent"
            />
            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                onClick={submitCard}
                className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-on-primary hover:bg-primary-hover"
              >
                {t("board.addCard")}
              </button>
              <IconButton
                aria-label={t("common.cancel")}
                size="sm"
                onClick={() => {
                  setTitle("");
                  setAdding(false);
                }}
              >
                <X size={15} />
              </IconButton>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg",
            )}
          >
            <Plus size={15} />
            {t("board.addACard")}
          </button>
        )}
      </div>
    </div>
  );
}
