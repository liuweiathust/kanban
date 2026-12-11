import "server-only";
import { revalidatePath } from "next/cache";
import { emit, boardChannel, userChannel } from "./bus";

/**
 * After a board mutation: revalidate the board's server-rendered path (unchanged
 * behavior) AND push a lightweight "changed" signal to any connected SSE clients
 * for that board. The client reacts by invalidating its board queries.
 *
 * Drop-in replacement for the bare `revalidatePath(`/boards/${boardId}`)` calls.
 */
export function revalidateBoard(boardId: string): void {
  revalidatePath(`/boards/${boardId}`);
  emit(boardChannel(boardId), { kind: "board", at: Date.now() });
}

/** Push a "new notification" signal to a specific user's SSE stream (best-effort). */
export function emitUserNotification(userId: string): void {
  emit(userChannel(userId), { kind: "notification", at: Date.now() });
}
