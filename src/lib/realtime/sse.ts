import "server-only";
import { subscribe } from "./bus";

/**
 * Build a server-sent-events Response that relays every message on `channel` to
 * the client as `data: <json>` frames, with a periodic heartbeat comment to keep
 * the connection alive through idle timeouts. Unsubscribes + closes when the
 * client disconnects (request abort) or the stream is cancelled.
 */
export function sseStream(channel: string, signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // stream already closed — ignore
        }
      };

      write(": connected\n\n"); // open the stream immediately

      unsubscribe = subscribe(channel, (data) => {
        write(`data: ${JSON.stringify(data)}\n\n`);
      });

      heartbeat = setInterval(() => write(": ping\n\n"), 25_000);

      const cleanup = () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      if (signal.aborted) cleanup();
      else signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Defensively disable any proxy buffering (harmless for Traefik).
      "X-Accel-Buffering": "no",
    },
  });
}
