"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { boards, boardMembers, columns } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth/session";
import { requireBoardMember, requireBoardOwner } from "@/lib/auth/authz";
import { boardNameSchema } from "@/lib/validation";

const DEFAULT_COLUMNS = ["To Do", "In Progress", "Done"];

export interface ActionState {
  error?: string;
}

export async function createBoardAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = boardNameSchema.safeParse(formData.get("name"));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid name" };
  }

  const boardId = await db.transaction(async (tx) => {
    const [board] = await tx
      .insert(boards)
      .values({ name: parsed.data, ownerId: user.id })
      .returning({ id: boards.id });

    await tx.insert(boardMembers).values({
      boardId: board.id,
      userId: user.id,
      role: "owner",
    });

    await tx.insert(columns).values(
      DEFAULT_COLUMNS.map((name, i) => ({
        boardId: board.id,
        name,
        position: i,
      })),
    );

    return board.id;
  });

  revalidatePath("/boards");
  redirect(`/boards/${boardId}`);
}

export async function renameBoardAction(formData: FormData): Promise<void> {
  const boardId = String(formData.get("boardId") ?? "");
  await requireBoardMember(boardId);
  const parsed = boardNameSchema.safeParse(formData.get("name"));
  if (!parsed.success) return;

  await db.update(boards).set({ name: parsed.data }).where(eq(boards.id, boardId));
  revalidatePath(`/boards/${boardId}`);
  revalidatePath("/boards");
}

export async function deleteBoardAction(formData: FormData): Promise<void> {
  const boardId = String(formData.get("boardId") ?? "");
  await requireBoardOwner(boardId); // only the owner may delete
  await db.delete(boards).where(eq(boards.id, boardId));
  revalidatePath("/boards");
  redirect("/boards");
}

/** Soft-delete: hide a board from the dashboard but keep its data (restorable). */
export async function archiveBoard(boardId: string): Promise<void> {
  await requireBoardOwner(boardId);
  await db
    .update(boards)
    .set({ archivedAt: new Date() })
    .where(eq(boards.id, boardId));
  revalidatePath("/boards");
}

/** Bring an archived board back to the dashboard. */
export async function restoreBoard(boardId: string): Promise<void> {
  await requireBoardOwner(boardId);
  await db.update(boards).set({ archivedAt: null }).where(eq(boards.id, boardId));
  revalidatePath("/boards");
}

/** Permanently delete a board and everything under it (from the archive view). */
export async function deleteBoard(boardId: string): Promise<void> {
  await requireBoardOwner(boardId);
  await db.delete(boards).where(eq(boards.id, boardId));
  revalidatePath("/boards");
}
