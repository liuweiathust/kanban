import "server-only";

/**
 * In-process pub/sub bus for real-time (SSE) fan-out. Valid because the app runs
 * as a single instance (see docker-compose.prod.yml). If ever scaled to >1
 * replica, swap the transport for Postgres LISTEN/NOTIFY — the subscribe/emit
 * surface here can stay the same.
 *
 * Channels are plain strings: `board:<boardId>` and `user:<userId>`.
 * Held on globalThis so dev/HMR reuse one bus (mirrors the dueReminders singleton).
 */

type Listener = (data: unknown) => void;

const g = globalThis as unknown as {
  __kanbanBus?: Map<string, Set<Listener>>;
};

function channels(): Map<string, Set<Listener>> {
  if (!g.__kanbanBus) g.__kanbanBus = new Map();
  return g.__kanbanBus;
}

/** Subscribe to a channel. Returns an unsubscribe function. */
export function subscribe(channel: string, fn: Listener): () => void {
  const map = channels();
  let set = map.get(channel);
  if (!set) {
    set = new Set();
    map.set(channel, set);
  }
  set.add(fn);

  return () => {
    const s = map.get(channel);
    if (!s) return;
    s.delete(fn);
    if (s.size === 0) map.delete(channel);
  };
}

/** Publish to a channel. Best-effort: a throwing listener never affects others. */
export function emit(channel: string, data: unknown): void {
  const set = channels().get(channel);
  if (!set) return;
  for (const fn of set) {
    try {
      fn(data);
    } catch {
      // a broken subscriber must not break the emit or other subscribers
    }
  }
}

export const boardChannel = (boardId: string) => `board:${boardId}`;
export const userChannel = (userId: string) => `user:${userId}`;
