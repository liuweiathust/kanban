"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Subscribe to the board's server-sent event stream and invalidate the board's
 * queries whenever a change signal arrives (or on (re)connect, to catch up on
 * anything missed while disconnected). EventSource reconnects automatically; the
 * polling `refetchInterval`s remain as a slow fallback.
 */
export function useBoardStream(boardId: string | null | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!boardId) return;
    const es = new EventSource(`/api/boards/${boardId}/stream`);
    const invalidate = () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      qc.invalidateQueries({ queryKey: ["activity", boardId] });
      qc.invalidateQueries({ queryKey: ["card"] }); // any open card modal
    };
    es.addEventListener("message", invalidate);
    es.addEventListener("open", invalidate); // re-sync after a reconnect
    return () => es.close();
  }, [boardId, qc]);
}

/** Subscribe to the per-user stream and refresh the notification list on a push. */
export function useUserStream() {
  const qc = useQueryClient();
  useEffect(() => {
    const es = new EventSource(`/api/stream`);
    const invalidate = () =>
      qc.invalidateQueries({ queryKey: ["notifications"] });
    es.addEventListener("message", invalidate);
    es.addEventListener("open", invalidate);
    return () => es.close();
  }, [qc]);
}
