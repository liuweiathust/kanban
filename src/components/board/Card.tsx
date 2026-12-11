"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarClock,
  AlertTriangle,
  AlignLeft,
  MessageSquare,
  CheckSquare,
} from "lucide-react";
import type { CardView, LabelView, BoardMemberView } from "@/lib/types";
import { dueStatus, formatDueDate, contrastText } from "@/lib/client/format";
import { Avatar } from "@/components/ui/Avatar";
import { useT } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/client/cn";

const dueStyles: Record<string, string> = {
  overdue: "bg-danger-soft text-danger",
  soon: "bg-accent-soft text-accent",
  later: "bg-surface-2 text-muted",
};

export function Card({
  card,
  labels,
  members,
  onOpen,
}: {
  card: CardView;
  labels: LabelView[];
  members: BoardMemberView[];
  onOpen: (cardId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id, data: { type: "card", columnId: card.columnId } });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(card.id)}
      className={cn(
        "group cursor-grab rounded-lg border border-border bg-surface p-3 shadow-card transition-colors hover:border-primary-accent/60 active:cursor-grabbing",
        // While dragging, leave a dimmed placeholder; the DragOverlay shows the live card.
        isDragging && "opacity-40",
      )}
    >
      <CardContent card={card} labels={labels} members={members} />
    </div>
  );
}

/** The card's visual face, used both inside the sortable Card and the DragOverlay. */
function CardContent({
  card,
  labels,
  members,
}: {
  card: CardView;
  labels: LabelView[];
  members: BoardMemberView[];
}) {
  const { t, locale } = useT();
  const cardLabels = card.labelIds
    .map((id) => labels.find((l) => l.id === id))
    .filter(Boolean) as LabelView[];
  const assignee = members.find((m) => m.id === card.assigneeId) ?? null;
  const due = dueStatus(card.dueDate);
  const hasDescription = Boolean(card.description && card.description.trim());
  const checklistTotal = card.checklist.length;
  const checklistDone = card.checklist.filter((i) => i.done).length;
  const checklistComplete = checklistTotal > 0 && checklistDone === checklistTotal;
  const hasMeta =
    Boolean(due) ||
    Boolean(assignee) ||
    hasDescription ||
    card.commentCount > 0 ||
    checklistTotal > 0;

  return (
    <>
      {cardLabels.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {cardLabels.map((l) => (
            <span
              key={l.id}
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
              style={{ backgroundColor: l.color, color: contrastText(l.color) }}
            >
              {l.name}
            </span>
          ))}
        </div>
      )}

      <p className="text-sm font-medium leading-snug text-fg">{card.title}</p>

      {hasMeta && (
        <div className="mt-2.5 flex items-center gap-2 text-subtle">
          {card.dueDate && due && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium",
                dueStyles[due],
              )}
            >
              {due === "overdue" ? (
                <AlertTriangle size={11} />
              ) : (
                <CalendarClock size={11} />
              )}
              {formatDueDate(card.dueDate, locale)}
            </span>
          )}
          {hasDescription && (
            <AlignLeft size={14} aria-label={t("cardFace.hasDescription")} />
          )}
          {checklistTotal > 0 && (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-medium",
                checklistComplete ? "text-success" : "text-muted",
              )}
              title={t("cardFace.checklistProgress")}
            >
              <CheckSquare size={13} />
              {checklistDone}/{checklistTotal}
            </span>
          )}
          {card.commentCount > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted"
              title={t("cardFace.comments")}
            >
              <MessageSquare size={13} />
              {card.commentCount}
            </span>
          )}
          {assignee && (
            <span className="ml-auto">
              <Avatar name={assignee.name} seed={assignee.id} size="sm" />
            </span>
          )}
        </div>
      )}
    </>
  );
}

/** Lifted card preview rendered inside the DragOverlay while dragging. */
export function CardOverlay({
  card,
  labels,
  members,
}: {
  card: CardView;
  labels: LabelView[];
  members: BoardMemberView[];
}) {
  return (
    <div className="cursor-grabbing rounded-lg border border-primary-accent/60 bg-surface p-3 shadow-pop">
      <CardContent card={card} labels={labels} members={members} />
    </div>
  );
}
