"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import {
  ArrowLeft,
  Tag,
  Users,
  Plus,
  History,
  SlidersHorizontal,
  Archive,
} from "lucide-react";
import type { BoardData } from "@/lib/types";
import { positionForIndex } from "@/lib/ordering";
import {
  cardMatchesFilters,
  EMPTY_FILTERS,
  type CardFilters,
} from "@/lib/client/format";
import { useBoardStream } from "@/lib/client/realtime";
import { useT } from "@/components/providers/LocaleProvider";
import { Column } from "./Column";
import { CardOverlay } from "./Card";
import { CardModal } from "./CardModal";
import { MembersDialog, Overlay } from "./MembersDialog";
import { LabelsDialog } from "./LabelsDialog";
import { ActivityDrawer } from "./ActivityDrawer";
import { ArchivedCardsDialog } from "./ArchivedCardsDialog";
import { FilterControls } from "./FilterControls";
import { Avatar } from "@/components/ui/Avatar";
import { createColumn, moveColumn, renameColumn, deleteColumn } from "@/lib/actions/columns";
import { createCard, moveCard } from "@/lib/actions/cards";
import { renameBoardAction } from "@/lib/actions/boards";

async function fetchBoard(boardId: string): Promise<BoardData> {
  const res = await fetch(`/api/boards/${boardId}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load board");
  return res.json();
}

const isColId = (id: string) => id.startsWith("col:");
const colIdOf = (id: string) => id.slice(4);

export function BoardView({
  initialData,
  initialCardId = null,
}: {
  initialData: BoardData;
  initialCardId?: string | null;
}) {
  const boardId = initialData.id;
  const queryClient = useQueryClient();
  const { t } = useT();

  const { data } = useQuery({
    queryKey: ["board", boardId],
    queryFn: () => fetchBoard(boardId),
    initialData,
    refetchInterval: 30000, // slow fallback; real-time comes from the SSE stream
  });

  // Real-time: invalidate board/activity/card queries when the server pushes a change.
  useBoardStream(boardId);

  const [local, setLocal] = useState<BoardData>(initialData);
  const localRef = useRef(local);
  const draggingRef = useRef(false);
  useEffect(() => {
    localRef.current = local;
  }, [local]);

  // Sync polled data into the working copy unless the user is mid-drag.
  useEffect(() => {
    if (!draggingRef.current && data) setLocal(data);
  }, [data]);

  const [openCardId, setOpenCardId] = useState<string | null>(initialCardId);
  const [membersOpen, setMembersOpen] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<CardFilters>(EMPTY_FILTERS);
  const [addingColumn, setAddingColumn] = useState(false);
  const [newColName, setNewColName] = useState("");
  // The card currently being dragged (rendered lifted in the DragOverlay).
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  // Mouse drags immediately; touch requires a short press-and-hold so a normal
  // swipe scrolls the column instead of starting a drag; keyboard for a11y.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["board", boardId] });

  // ---- Column / card CRUD (optimistic-ish: mutate then refetch) ----
  function handleAddColumn() {
    const name = newColName.trim();
    if (!name) return;
    setNewColName("");
    setAddingColumn(false);
    createColumn({ boardId, name }).then(refresh);
  }

  function handleAddCard(columnId: string, title: string) {
    createCard({ columnId, title }).then(refresh);
  }

  function handleRenameColumn(columnId: string, name: string) {
    setLocal((prev) => ({
      ...prev,
      columns: prev.columns.map((c) =>
        c.id === columnId ? { ...c, name } : c,
      ),
    }));
    renameColumn({ columnId, name }).then(refresh);
  }

  function handleDeleteColumn(columnId: string) {
    setLocal((prev) => ({
      ...prev,
      columns: prev.columns.filter((c) => c.id !== columnId),
    }));
    deleteColumn({ columnId }).then(refresh);
  }

  async function handleRenameBoard(name: string) {
    if (!name.trim() || name === local.name) return;
    setLocal((prev) => ({ ...prev, name }));
    const fd = new FormData();
    fd.set("boardId", boardId);
    fd.set("name", name);
    await renameBoardAction(fd);
    refresh();
  }

  // ---- Drag and drop ----
  function onDragStart(e: DragStartEvent) {
    draggingRef.current = true;
    if (e.active.data.current?.type === "card") {
      setActiveCardId(e.active.id as string);
    }
  }

  function onDragCancel() {
    draggingRef.current = false;
    setActiveCardId(null);
    refresh();
  }

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    if (active.data.current?.type !== "card") return;

    const activeCardId = active.id as string;
    const overId = over.id as string;

    setLocal((prev) => {
      const cols = prev.columns;
      const from = cols.find((c) => c.cards.some((k) => k.id === activeCardId));
      if (!from) return prev;

      const toCol = isColId(overId)
        ? cols.find((c) => c.id === colIdOf(overId))
        : cols.find((c) => c.cards.some((k) => k.id === overId));
      if (!toCol || toCol.id === from.id) return prev;

      const card = from.cards.find((k) => k.id === activeCardId)!;
      const newFromCards = from.cards.filter((k) => k.id !== activeCardId);

      let insertIndex = toCol.cards.length;
      if (!isColId(overId)) {
        const idx = toCol.cards.findIndex((k) => k.id === overId);
        insertIndex = idx < 0 ? toCol.cards.length : idx;
      }
      const newToCards = [...toCol.cards];
      newToCards.splice(insertIndex, 0, { ...card, columnId: toCol.id });

      return {
        ...prev,
        columns: cols.map((c) =>
          c.id === from.id
            ? { ...c, cards: newFromCards }
            : c.id === toCol!.id
              ? { ...c, cards: newToCards }
              : c,
        ),
      };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    draggingRef.current = false;
    setActiveCardId(null);
    const { active, over } = e;
    if (!over) {
      refresh();
      return;
    }

    const activeType = active.data.current?.type;
    const overId = over.id as string;
    const snapshot = localRef.current;

    // --- Column reorder ---
    if (activeType === "column") {
      const activeColId = colIdOf(active.id as string);
      const overColId = isColId(overId)
        ? colIdOf(overId)
        : snapshot.columns.find((c) => c.cards.some((k) => k.id === overId))?.id;
      if (!overColId || overColId === activeColId) {
        refresh();
        return;
      }
      const cols = snapshot.columns;
      const oldIndex = cols.findIndex((c) => c.id === activeColId);
      const newIndex = cols.findIndex((c) => c.id === overColId);
      const reordered = arrayMove(cols, oldIndex, newIndex);
      const others = reordered
        .filter((c) => c.id !== activeColId)
        .map((c) => c.position);
      const targetIndex = reordered.findIndex((c) => c.id === activeColId);
      const pos = positionForIndex(others, targetIndex);
      setLocal((prev) => ({
        ...prev,
        columns: reordered.map((c) =>
          c.id === activeColId ? { ...c, position: pos } : c,
        ),
      }));
      moveColumn({ columnId: activeColId, position: pos }).then(refresh);
      return;
    }

    // --- Card move (destination reflects onDragOver state) ---
    const activeCardId = active.id as string;
    const destCol = snapshot.columns.find((c) =>
      c.cards.some((k) => k.id === activeCardId),
    );
    if (!destCol) {
      refresh();
      return;
    }
    let cards = destCol.cards;
    if (!isColId(overId)) {
      const oldIndex = cards.findIndex((k) => k.id === activeCardId);
      const newIndex = cards.findIndex((k) => k.id === overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        cards = arrayMove(cards, oldIndex, newIndex);
      }
    }
    const targetIndex = cards.findIndex((k) => k.id === activeCardId);
    const others = cards
      .filter((k) => k.id !== activeCardId)
      .map((k) => k.position);
    const pos = positionForIndex(others, targetIndex);
    const newCards = cards.map((k) =>
      k.id === activeCardId ? { ...k, position: pos, columnId: destCol.id } : k,
    );
    setLocal((prev) => ({
      ...prev,
      columns: prev.columns.map((c) =>
        c.id === destCol.id ? { ...c, cards: newCards } : c,
      ),
    }));
    moveCard({ cardId: activeCardId, columnId: destCol.id, position: pos }).then(
      refresh,
    );
  }

  const openCard =
    openCardId != null
      ? local.columns
          .flatMap((c) => c.cards)
          .find((k) => k.id === openCardId) ?? null
      : null;

  const activeCard =
    activeCardId != null
      ? local.columns
          .flatMap((c) => c.cards)
          .find((k) => k.id === activeCardId) ?? null
      : null;

  const isOwner = local.currentUserRole === "owner";

  const visibleMembers = local.members.slice(0, 4);
  const extraMembers = local.members.length - visibleMembers.length;
  const activeFilterCount =
    (filters.text.trim() ? 1 : 0) +
    (filters.assigneeId ? 1 : 0) +
    (filters.labelIds.length ? 1 : 0) +
    (filters.due !== "all" ? 1 : 0);

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface/70 px-4 py-2.5 backdrop-blur-md">
        <Link
          href="/boards"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-fg"
          aria-label={t("nav.backToBoards")}
        >
          <ArrowLeft size={17} />
        </Link>
        <input
          defaultValue={local.name}
          onBlur={(e) => handleRenameBoard(e.target.value.trim())}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          aria-label={t("board.boardNameAria")}
          className="min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-lg font-semibold tracking-tight text-fg outline-none transition-colors hover:border-border focus:border-primary-accent sm:flex-none sm:max-w-[16rem]"
        />

        {/* Filters — inline on desktop, collapsed to a sheet on mobile */}
        <FilterControls
          variant="bar"
          className="hidden flex-1 sm:flex"
          filters={filters}
          setFilters={setFilters}
          labels={local.labels}
          members={local.members}
        />

        {/* Actions */}
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setFiltersOpen(true)}
            className="relative flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg sm:hidden"
            title={t("board.filtersButton")}
            aria-label={t("board.filtersButton")}
          >
            <SlidersHorizontal size={15} />
            {activeFilterCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-on-primary">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setMembersOpen(true)}
            className="flex items-center rounded-full border border-border bg-surface py-0.5 pl-1 pr-2 transition-colors hover:bg-surface-hover"
            title={t("board.manageMembers")}
          >
            <span className="flex -space-x-1.5">
              {visibleMembers.map((m) => (
                <Avatar
                  key={m.id}
                  name={m.name}
                  seed={m.id}
                  size="sm"
                  className="ring-2 ring-surface"
                />
              ))}
            </span>
            {extraMembers > 0 && (
              <span className="ml-1.5 text-xs font-medium text-muted">
                +{extraMembers}
              </span>
            )}
            <Users size={14} className="ml-1.5 text-muted" />
          </button>

          <button
            onClick={() => setLabelsOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg"
          >
            <Tag size={15} />
            <span className="hidden sm:inline">{t("board.labels")}</span>
          </button>

          <button
            onClick={() => setActivityOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg"
            title={t("activity.title")}
          >
            <History size={15} />
            <span className="hidden sm:inline">{t("activity.title")}</span>
          </button>

          <button
            onClick={() => setArchivedOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-fg"
            title={t("archive.title")}
            aria-label={t("archive.title")}
          >
            <Archive size={15} />
          </button>
        </div>
      </div>

      {/* Board */}
      <DndContext
        id="board-dnd"
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        autoScroll={{ threshold: { x: 0.15, y: 0.1 }, acceleration: 6 }}
      >
        <div className="scroll-area flex flex-1 items-start gap-3 overflow-x-auto overscroll-x-contain p-4 max-sm:snap-x max-sm:snap-mandatory">
          <SortableContext
            items={local.columns.map((c) => `col:${c.id}`)}
            strategy={horizontalListSortingStrategy}
          >
            {local.columns.map((col) => (
              <Column
                key={col.id}
                column={{
                  ...col,
                  cards: col.cards.filter((card) =>
                    cardMatchesFilters(card, filters),
                  ),
                }}
                labels={local.labels}
                members={local.members}
                onOpenCard={setOpenCardId}
                onAddCard={handleAddCard}
                onRename={handleRenameColumn}
                onDelete={handleDeleteColumn}
              />
            ))}
          </SortableContext>

          {/* Add column */}
          <div className="w-[86vw] max-w-[20rem] shrink-0 snap-start sm:w-72 sm:max-w-none">
            {addingColumn ? (
              <div className="rounded-xl border border-border bg-surface-2 p-2">
                <input
                  autoFocus
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddColumn();
                    if (e.key === "Escape") {
                      setNewColName("");
                      setAddingColumn(false);
                    }
                  }}
                  placeholder={t("board.columnNamePlaceholder")}
                  className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-fg placeholder:text-subtle outline-none focus:border-primary-accent"
                />
                <div className="mt-1.5 flex items-center gap-1.5">
                  <button
                    onClick={handleAddColumn}
                    className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-on-primary hover:bg-primary-hover"
                  >
                    {t("board.addColumn")}
                  </button>
                  <button
                    onClick={() => {
                      setNewColName("");
                      setAddingColumn(false);
                    }}
                    className="rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-hover"
                  >
                    {t("common.cancel")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setAddingColumn(true)}
                className="flex w-full items-center gap-1.5 rounded-xl border border-dashed border-border-strong px-3 py-2.5 text-left text-sm text-muted transition-colors hover:border-primary-accent hover:bg-surface-hover hover:text-fg"
              >
                <Plus size={16} />
                {t("board.addColumn")}
              </button>
            )}
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {activeCard ? (
            <CardOverlay
              card={activeCard}
              labels={local.labels}
              members={local.members}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      {openCard && (
        <CardModal
          card={openCard}
          members={local.members}
          labels={local.labels}
          currentUserId={local.currentUserId}
          isOwner={isOwner}
          onClose={() => setOpenCardId(null)}
          onChanged={refresh}
        />
      )}
      {membersOpen && (
        <MembersDialog
          boardId={boardId}
          members={local.members}
          isOwner={isOwner}
          onClose={() => setMembersOpen(false)}
          onChanged={refresh}
        />
      )}
      {labelsOpen && (
        <LabelsDialog
          boardId={boardId}
          labels={local.labels}
          onClose={() => setLabelsOpen(false)}
          onChanged={refresh}
        />
      )}
      {activityOpen && (
        <ActivityDrawer boardId={boardId} onClose={() => setActivityOpen(false)} />
      )}
      {archivedOpen && (
        <ArchivedCardsDialog
          boardId={boardId}
          onClose={() => setArchivedOpen(false)}
          onChanged={refresh}
        />
      )}
      {filtersOpen && (
        <Overlay title={t("board.filtersButton")} onClose={() => setFiltersOpen(false)}>
          <FilterControls
            variant="sheet"
            filters={filters}
            setFilters={setFilters}
            labels={local.labels}
            members={local.members}
          />
        </Overlay>
      )}
    </div>
  );
}
