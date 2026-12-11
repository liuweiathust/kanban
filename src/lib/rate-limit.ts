/**
 * Minimal in-memory sliding-window rate limiter.
 *
 * Suitable for a single-instance deployment (a small team). A multi-instance
 * deployment would swap this store for Redis, keeping the same interface.
 */
const store = new Map<string, number[]>();

export interface RateLimitResult {
  ok: boolean;
  retryAfterMs: number;
  remaining: number;
}

/**
 * Record an attempt for `key` and report whether it's allowed.
 * `now` is injectable for deterministic tests.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  const recent = (store.get(key) ?? []).filter((t) => now - t < windowMs);

  if (recent.length >= limit) {
    store.set(key, recent);
    return {
      ok: false,
      retryAfterMs: windowMs - (now - recent[0]),
      remaining: 0,
    };
  }

  recent.push(now);
  store.set(key, recent);
  return { ok: true, retryAfterMs: 0, remaining: limit - recent.length };
}

/** Clear one key (e.g. after a successful login) or the whole store (tests). */
export function clearRateLimit(key?: string): void {
  if (key) store.delete(key);
  else store.clear();
}
