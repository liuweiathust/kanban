"use server";

import { revalidateBoard } from "@/lib/realtime/emit";
import { eq, max } from "drizzle-orm";
import { db } from "@/lib/db";
import { checklistItems } from "@/lib/db/schema";
import { requireCardAccess, requireChecklistItemAccess } from "@/lib/auth/authz";
import { checklistTextSchema } from "@/lib/validation";

export async function addChecklistItem(input: { cardId: string; text: string }) {
  const { boardId } = await requireCardAccess(input.cardId);
  const parsed = checklistTextSchema.safeParse(input.text);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);

  const [{ maxPos } = { maxPos: null }] = await db
    .select({ maxPos: max(checklistItems.position) })
    .from(checklistItems)
    .where(eq(checklistItems.cardId, input.cardId));

  const position = (maxPos ?? -1) + 1;
  const [row] = await db
    .insert(checklistItems)
    .values({ cardId: input.cardId, text: parsed.data, position })
    .returning();

  revalidateBoard(boardId);
  return row;
}

export async function toggleChecklistItem(input: { itemId: string; done: boolean }) {
  const { boardId } = await requireChecklistItemAccess(input.itemId);
  await db
    .update(checklistItems)
    .set({ done: input.done })
    .where(eq(checklistItems.id, input.itemId));
  revalidateBoard(boardId);
}

export async function deleteChecklistItem(input: { itemId: string }) {
  const { boardId } = await requireChecklistItemAccess(input.itemId);
  await db.delete(checklistItems).where(eq(checklistItems.id, input.itemId));
  revalidateBoard(boardId);
}
