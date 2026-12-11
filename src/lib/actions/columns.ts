"use server";

import { revalidateBoard } from "@/lib/realtime/emit";
import { and, asc, eq, max } from "drizzle-orm";
import { db } from "@/lib/db";
import { columns } from "@/lib/db/schema";
import { requireBoardMember, requireColumnAccess } from "@/lib/auth/authz";
import { columnNameSchema } from "@/lib/validation";
import { logActivity } from "@/lib/activity";

export async function createColumn(input: { boardId: string; name: string }) {
  const { user } = await requireBoardMember(input.boardId);
  const parsed = columnNameSchema.safeParse(input.name);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);

  // Append after the current last column.
  const [{ maxPos } = { maxPos: null }] = await db
    .select({ maxPos: max(columns.position) })
    .from(columns)
    .where(eq(columns.boardId, input.boardId));

  const position = (maxPos ?? -1) + 1;
  const [row] = await db
    .insert(columns)
    .values({ boardId: input.boardId, name: parsed.data, position })
    .returning();

  await logActivity(db, {
    boardId: input.boardId,
    actorId: user.id,
    type: "column.created",
    meta: { name: row.name },
  });

  revalidateBoard(input.boardId);
  return row;
}

export async function renameColumn(input: { columnId: string; name: string }) {
  const { boardId, user } = await requireColumnAccess(input.columnId);
  const parsed = columnNameSchema.safeParse(input.name);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);

  await db
    .update(columns)
    .set({ name: parsed.data })
    .where(eq(columns.id, input.columnId));

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "column.renamed",
    meta: { name: parsed.data },
  });

  revalidateBoard(boardId);
}

export async function deleteColumn(input: { columnId: string }) {
  const { boardId, user } = await requireColumnAccess(input.columnId);
  const [existing] = await db
    .select({ name: columns.name })
    .from(columns)
    .where(eq(columns.id, input.columnId))
    .limit(1);

  await db.delete(columns).where(eq(columns.id, input.columnId));

  await logActivity(db, {
    boardId,
    actorId: user.id,
    type: "column.deleted",
    meta: { name: existing?.name ?? "a column" },
  });

  revalidateBoard(boardId);
}

/** Reorder a column by writing its new fractional position (computed client-side). */
export async function moveColumn(input: { columnId: string; position: number }) {
  const { boardId } = await requireColumnAccess(input.columnId);
  await db
    .update(columns)
    .set({ position: input.position })
    .where(eq(columns.id, input.columnId));
  revalidateBoard(boardId);
}

/** Utility: fetch ordered positions for a board's columns (used by rebalancing/tests). */
export async function listColumnPositions(boardId: string): Promise<number[]> {
  await requireBoardMember(boardId);
  const rows = await db
    .select({ position: columns.position })
    .from(columns)
    .where(and(eq(columns.boardId, boardId)))
    .orderBy(asc(columns.position));
  return rows.map((r) => r.position);
}
