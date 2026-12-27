import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { getSessionOrMock } from "../../lib/mock-session";
import { isCrossProcessRealtimeActive, subscribeUserEvents } from "../../lib/realtime-bus";
import { errors } from "../../lib/response";

const eventsRoute = new Hono().get("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const userId = session.user.id;
  c.header("Cache-Control", "no-cache, no-transform");
  c.header("X-Accel-Buffering", "no");

  return streamSSE(c, async (stream) => {
    let closed = false;
    let resolveClose!: () => void;
    const closedPromise = new Promise<void>((resolve) => {
      resolveClose = resolve;
    });

    const unsubscribe = subscribeUserEvents(userId, (event) => {
      if (closed || event.kind !== "generation_task_user") return;
      void stream
        .writeSSE({
          event: event.kind,
          data: JSON.stringify(event),
        })
        .catch(() => {
          closed = true;
          resolveClose();
        });
    });

    const heartbeat = setInterval(() => {
      if (closed) return;
      void stream.write(": ping\n\n").catch(() => {
        closed = true;
        resolveClose();
      });
    }, 25_000);
    heartbeat.unref?.();

    stream.onAbort(() => {
      closed = true;
      resolveClose();
    });

    try {
      await stream.writeSSE({
        event: "connected",
        data: JSON.stringify({
          userId,
          crossProcessRealtime: isCrossProcessRealtimeActive(),
        }),
      });
      await closedPromise;
    } finally {
      closed = true;
      clearInterval(heartbeat);
      unsubscribe();
    }
  });
});

export default eventsRoute;
