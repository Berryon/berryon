import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { db, isPgliteDriver } from "../db";
import { appLogger } from "./logger";

const REALTIME_CHANNEL = "berryon_realtime";
const INSTANCE_ID = randomUUID();

export type RealtimeEvent =
  | {
      kind: "generation_task";
      projectId: string;
      taskId: string;
      status: string;
    }
  | {
      kind: "generation_task_user";
      userId: string;
      taskId: string;
      status: string;
    }
  | {
      kind: "agent_question";
      projectId: string;
      runId: string;
      questionId: string;
      status: string;
    }
  | {
      kind: "canvas_ack";
      projectId: string;
      runId: string;
      toolCallId: string;
      status: "success" | "error";
    }
  | {
      kind: "generation_clearance";
      userId: string;
      sessionId: string;
    }
  | {
      kind: "project_review";
      projectId: string;
      revision?: number;
    };

type WireRealtimePayload = RealtimeEvent & {
  origin?: string;
};

const emitter = new EventEmitter();
emitter.setMaxListeners(0);

let listenClient: ReturnType<typeof postgres> | null = null;
let listenSetup: Promise<void> | null = null;
let pgListenActive = false;
let isClosed = false;

/**
 * Resolves a direct (non-PgBouncer) Postgres URL suitable for LISTEN/NOTIFY.
 * On Neon, `-pooler.` hosts run transaction-mode PgBouncer which silently drops LISTEN;
 * stripping `-pooler.` targets the matching direct Neon compute endpoint.
 */
function resolveListenDatabaseUrl(): string | null {
  const explicit =
    process.env.REALTIME_PG_LISTEN_URL?.trim() || process.env.DATABASE_URL_UNPOOLED?.trim();
  if (explicit) return explicit;
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes("-pooler.")) {
      parsed.hostname = parsed.hostname.replace("-pooler.", ".");
      return parsed.toString();
    }
    return raw;
  } catch {
    return raw;
  }
}

export function isCrossProcessRealtimeActive(): boolean {
  return pgListenActive;
}

function dispatchLocal(event: RealtimeEvent) {
  emitter.emit("event", event);
  if ("projectId" in event && event.projectId) {
    emitter.emit(`project:${event.projectId}`, event);
  }
  if ("userId" in event && event.userId) {
    emitter.emit(`user:${event.userId}`, event);
  }
}

function isRealtimeEvent(value: unknown): value is WireRealtimePayload {
  if (!value || typeof value !== "object") return false;
  const kind = (value as { kind?: unknown }).kind;
  return (
    kind === "generation_task" ||
    kind === "generation_task_user" ||
    kind === "agent_question" ||
    kind === "canvas_ack" ||
    kind === "generation_clearance" ||
    kind === "project_review"
  );
}

/**
 * Lazily opens a single dedicated Postgres LISTEN connection (non-test only) so
 * cross-process writers (Cloudflare generation-runtime, other API replicas) push
 * realtime events into this Node instance with sub-15ms latency.
 */
export function ensureRealtimeListener(): void {
  if (
    isClosed ||
    listenSetup ||
    process.env.NODE_ENV === "test" ||
    process.env.REALTIME_PG_LISTEN === "false" ||
    isPgliteDriver() ||
    !process.env.DATABASE_URL
  ) {
    return;
  }

  const listenUrl = resolveListenDatabaseUrl();
  if (!listenUrl) {
    return;
  }

  listenSetup = (async () => {
    try {
      const client = postgres(listenUrl, {
        max: 1,
        idle_timeout: 0,
        connect_timeout: 10,
        prepare: false,
        onclose: () => {
          pgListenActive = false;
        },
      });
      listenClient = client;
      await client.listen(
        REALTIME_CHANNEL,
        (raw) => {
          try {
            const parsed = JSON.parse(raw) as unknown;
            if (!isRealtimeEvent(parsed)) return;
            // Skip events already dispatched locally in this process.
            if (parsed.origin === INSTANCE_ID) return;
            const { origin: _origin, ...event } = parsed;
            dispatchLocal(event as RealtimeEvent);
          } catch {
            // Ignore malformed notifications.
          }
        },
        () => {
          pgListenActive = true;
          appLogger.info({ channel: REALTIME_CHANNEL }, "realtime postgres listener connected");
        },
      );
    } catch (error) {
      pgListenActive = false;
      appLogger.warn(
        { err: error },
        "realtime postgres listener failed; falling back to local bus",
      );
      listenSetup = null;
      if (listenClient) {
        const failed = listenClient;
        listenClient = null;
        await failed.end({ timeout: 2 }).catch(() => undefined);
      }
    }
  })();
}

/**
 * Publishes an event immediately in-process (<0.1ms) and optionally fans it out
 * across processes via Postgres NOTIFY (fire-and-forget; never fails mutations).
 */
export function publishRealtimeEvent(
  event: RealtimeEvent,
  options: { crossProcess?: boolean } = {},
): void {
  dispatchLocal(event);

  if (
    options.crossProcess === false ||
    process.env.NODE_ENV === "test" ||
    isPgliteDriver() ||
    !process.env.DATABASE_URL
  ) {
    return;
  }

  const wirePayload = JSON.stringify({ ...event, origin: INSTANCE_ID });
  void db.execute(sql`SELECT pg_notify(${REALTIME_CHANNEL}, ${wirePayload})`).catch(() => {
    // Best-effort cross-process fanout; safety fallback polling still covers delivery.
  });
}

export function subscribeProjectEvents(
  projectId: string,
  handler: (event: RealtimeEvent) => void,
): () => void {
  ensureRealtimeListener();
  const channel = `project:${projectId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}

export function subscribeUserEvents(
  userId: string,
  handler: (event: RealtimeEvent) => void,
): () => void {
  ensureRealtimeListener();
  const channel = `user:${userId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}

/**
 * Waits until a matching realtime event arrives, the timeout expires, or signal aborts.
 * Returns `true` if woken by a matching event, `false` on timeout/abort.
 */
export function waitForRealtimeMatch(
  predicate: (event: RealtimeEvent) => boolean,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<boolean> {
  if (timeoutMs <= 0 || signal?.aborted) {
    return Promise.resolve(false);
  }
  ensureRealtimeListener();

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (matched: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      emitter.off("event", onEvent);
      signal?.removeEventListener("abort", onAbort);
      resolve(matched);
    };

    const onEvent = (event: RealtimeEvent) => {
      if (predicate(event)) {
        finish(true);
      }
    };

    const onAbort = () => finish(false);

    const timer = setTimeout(() => finish(false), timeoutMs);
    timer.unref?.();

    emitter.on("event", onEvent);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function closeRealtimeBus(): Promise<void> {
  isClosed = true;
  pgListenActive = false;
  emitter.removeAllListeners();
  const client = listenClient;
  listenClient = null;
  listenSetup = null;
  if (client) {
    await client.end({ timeout: 2 }).catch(() => undefined);
  }
}
