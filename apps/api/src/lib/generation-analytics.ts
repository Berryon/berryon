import { sql } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { db } from "../db";
import { env } from "../env";
import { appLogger } from "./logger";
import { getSessionOrMock } from "./mock-session";
import { requestContext } from "./request-context";

const COLLECT_URL = "https://www.google-analytics.com/mp/collect";
const SWEEP_INTERVAL_MS = 60_000;
const SEND_TIMEOUT_MS = 10_000;
const BATCH_SIZE = 50;

export type AnalyticsConfig = { measurementId: string; apiSecret: string };
export type AnalyticsIdentity = { clientId: string; sessionId: string | null };

type CompletedTask = {
  id: string;
  type: string;
  source: string;
  provider: string;
  providerModel: string;
  operation: string | null;
  toolSlug: string | null;
  resultCount: number;
  reservedMicroUsd: string | number;
  finishedAtMs: string | number;
  identity: AnalyticsIdentity;
};

function getAnalyticsConfig(): AnalyticsConfig | null {
  const measurementId = env.GA_MEASUREMENT_ID;
  const apiSecret = env.GA_API_SECRET;
  return measurementId && apiSecret ? { measurementId, apiSecret } : null;
}

export function parseAnalyticsIdentity(
  clientCookie: string | undefined,
  sessionCookie: string | undefined,
): AnalyticsIdentity | null {
  const clientId = clientCookie?.match(/^GA\d+\.\d+\.(\d{1,20}\.\d{1,20})$/)?.[1];
  if (!clientId) return null;
  const sessionId = sessionCookie?.match(/^GS\d+\.\d+\.s?(\d{1,20})(?:[.$]|$)/)?.[1];
  return { clientId, sessionId: sessionId ?? null };
}

export function analyticsIdentityMiddleware(
  config: AnalyticsConfig | null = getAnalyticsConfig(),
): MiddlewareHandler {
  return async (c, next) => {
    await next();
    if (!config || c.req.method !== "POST" || !requestContext.getStore()?.userId) return;
    const identity = parseAnalyticsIdentity(
      getCookie(c, "_ga"),
      getCookie(c, `_ga_${config.measurementId.replace(/^G-/, "")}`),
    );
    if (!identity) return;
    try {
      const current = await getSessionOrMock(c);
      if (!current || current.session.impersonatedBy) return;
      const value = JSON.stringify(identity);
      await db.execute(sql`
        UPDATE "user" SET analytics_identity = ${value}::jsonb
        WHERE id = ${current.user.id} AND analytics_identity IS DISTINCT FROM ${value}::jsonb
      `);
    } catch (err) {
      appLogger.warn({ err }, "analytics identity capture failed");
    }
  };
}

function buildGenerationCompletedPayload(task: CompletedTask) {
  const params = {
    media_type: task.type,
    task_source: task.source,
    provider: task.provider,
    model: task.providerModel,
    operation: task.operation,
    tool_slug: task.toolSlug,
    result_count: task.resultCount,
    reserved_micro_usd: Number(task.reservedMicroUsd),
    session_id: task.identity.sessionId,
    engagement_time_msec: 1,
  };
  return {
    client_id: task.identity.clientId,
    timestamp_micros: Math.round(Number(task.finishedAtMs)) * 1000,
    events: [
      {
        name: "generation_completed",
        params: Object.fromEntries(
          Object.entries(params)
            .filter(([, value]) => value !== null)
            .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 100) : value]),
        ),
      },
    ],
  };
}

async function claimCompletedTasks(): Promise<CompletedTask[]> {
  const rows = await db.execute<CompletedTask>(sql`
    WITH due AS (
      SELECT t.id, u.analytics_identity
      FROM generation_tasks t
      JOIN "user" u ON u.id = t.user_id
      WHERE t.status = 'succeeded'
        AND t.analytics_reported_at IS NULL
        AND t.finished_at > now() - interval '24 hours'
        AND t.provider <> 'berryon'
        AND u.analytics_identity IS NOT NULL
      ORDER BY t.finished_at
      LIMIT ${BATCH_SIZE}
      FOR UPDATE OF t SKIP LOCKED
    )
    UPDATE generation_tasks t
    SET analytics_reported_at = now()
    FROM due
    WHERE t.id = due.id
    RETURNING
      t.id, t.type, t.source, t.provider,
      t.provider_model AS "providerModel",
      t.request_payload->>'operation' AS operation,
      t.request_payload#>>'{metadata,marketingTool,toolSlug}' AS "toolSlug",
      CASE WHEN jsonb_typeof(t.results) = 'array' THEN jsonb_array_length(t.results) ELSE 0 END
        AS "resultCount",
      t.reserved_micro_usd AS "reservedMicroUsd",
      extract(epoch FROM t.finished_at) * 1000 AS "finishedAtMs",
      due.analytics_identity AS identity
  `);
  return [...rows];
}

export async function reportCompletedGenerations(
  config: AnalyticsConfig,
  send: typeof fetch = fetch,
): Promise<{ sent: number; failed: number }> {
  const url = new URL(COLLECT_URL);
  url.searchParams.set("measurement_id", config.measurementId);
  url.searchParams.set("api_secret", config.apiSecret);
  let failed = 0;
  const tasks = await claimCompletedTasks();
  for (const task of tasks) {
    try {
      const response = await send(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildGenerationCompletedPayload(task)),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`GA4 responded ${response.status}`);
    } catch (error) {
      failed += 1;
      const reasonWithoutSecretUrl = error instanceof Error ? error.name : "unknown";
      appLogger.warn(
        { taskId: task.id, reason: reasonWithoutSecretUrl },
        "generation analytics send failed",
      );
      await db.execute(
        sql`UPDATE generation_tasks SET analytics_reported_at = NULL WHERE id = ${task.id}`,
      );
    }
  }
  return { sent: tasks.length - failed, failed };
}

export function startGenerationAnalyticsSweep(): (() => Promise<void>) | undefined {
  const config = getAnalyticsConfig();
  if (!config) return undefined;
  let running: Promise<void> | undefined;
  const timer = setInterval(() => {
    running ??= reportCompletedGenerations(config)
      .then(() => undefined)
      .catch((err) => appLogger.error({ err }, "generation analytics sweep failed"))
      .finally(() => {
        running = undefined;
      });
  }, SWEEP_INTERVAL_MS);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
