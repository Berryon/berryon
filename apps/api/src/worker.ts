import { closeDatabase, getDb } from "./db";
import { createFalTaskRunner } from "./lib/fal-task-runner";
import { GenerationTaskRepository } from "./lib/generation-task-repository";
import type { ClaimedTaskExecutionPayload } from "./lib/generation-task-repository";
import {
  resolveFeishuPaymentNotificationConfig,
  runPaymentNotificationLoop,
} from "./lib/payment-notifications/worker";
import { getDefaultAIService, getDefaultR2Service } from "./middleware/services";
import { type TaskExecutionResult, executeTask } from "./worker/execute-task";
import { runWorkerLoop } from "./worker/loop";

export interface WorkerEnv {
  DATABASE_URL: string;
  NODE_ENV: string;
  GOOGLE_VERTEX_PROJECT?: string;
  GOOGLE_VERTEX_LOCATION?: string;
  GOOGLE_CREDENTIALS_BASE64?: string;
  FAL_KEY?: string;
  APIMART_API_KEY?: string;
  APIMART_BASE_URL?: string;
  REPLICATE_API_TOKEN?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  R2_CDN_DOMAIN?: string;
  GENERATION_WORKER_CONCURRENCY?: string;
  GENERATION_WORKER_POLL_INTERVAL_MS?: string;
  GENERATION_TASK_STALE_AFTER_MS?: string;
  GENERATION_TASK_HEARTBEAT_INTERVAL_MS?: string;
  GENERATION_PROVIDER_CONCURRENCY?: string;
  FEISHU_PAYMENT_WEBHOOK_URL?: string;
  FEISHU_PAYMENT_WEBHOOK_SECRET?: string;
}

type NumberSettingKey =
  | "GENERATION_WORKER_CONCURRENCY"
  | "GENERATION_WORKER_POLL_INTERVAL_MS"
  | "GENERATION_TASK_STALE_AFTER_MS"
  | "GENERATION_TASK_HEARTBEAT_INTERVAL_MS"
  | "GENERATION_PROVIDER_CONCURRENCY";

function getNumberSetting(env: WorkerEnv, name: NumberSettingKey, fallback: number) {
  const rawValue = env[name];
  if (!rawValue) return fallback;
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getDatabaseLogTarget(databaseUrl: string) {
  try {
    const url = new URL(databaseUrl);
    return `${url.hostname}${url.port ? `:${url.port}` : ""}${url.pathname}`;
  } catch {
    return "invalid-url";
  }
}

function waitForAbort(signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (!signal) {
      resolve();
      return;
    }

    if (signal.aborted) {
      resolve();
      return;
    }

    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

export function createPlaceholderTaskRunner() {
  return async (
    _task: ClaimedTaskExecutionPayload,
    signal?: AbortSignal,
  ): Promise<TaskExecutionResult> => {
    await waitForAbort(signal);
    return { status: "deferred" };
  };
}

export async function startWorker(env: WorkerEnv) {
  getDb();

  const concurrency = getNumberSetting(env, "GENERATION_WORKER_CONCURRENCY", 10);
  const pollIntervalMs = getNumberSetting(env, "GENERATION_WORKER_POLL_INTERVAL_MS", 2_000);
  const staleAfterMs = getNumberSetting(env, "GENERATION_TASK_STALE_AFTER_MS", 60_000);
  const heartbeatIntervalMs = getNumberSetting(env, "GENERATION_TASK_HEARTBEAT_INTERVAL_MS", 5_000);
  const providerConcurrency = getNumberSetting(env, "GENERATION_PROVIDER_CONCURRENCY", 8);

  const repository = new GenerationTaskRepository();
  const aiService = getDefaultAIService();
  const r2Service = getDefaultR2Service();
  const runTask = createFalTaskRunner({
    aiService,
    r2Service,
    providerConcurrency,
  });
  const controller = new AbortController();
  let shutdownSignal: string | null = null;

  const requestShutdown = (signal: string) => {
    if (shutdownSignal) {
      return;
    }

    shutdownSignal = signal;
    console.log(`[Worker] ${signal} received, waiting for in-flight tasks to finish`);
    controller.abort();
  };

  process.once("SIGTERM", () => requestShutdown("SIGTERM"));
  process.once("SIGINT", () => requestShutdown("SIGINT"));

  console.log(
    `[Worker] Starting with concurrency=${concurrency}, providerConcurrency=${providerConcurrency}, poll=${pollIntervalMs}ms, stale=${staleAfterMs}ms`,
  );
  console.log("[Worker] Runtime configuration", {
    database: getDatabaseLogTarget(env.DATABASE_URL),
    falConfigured: Boolean(env.FAL_KEY),
    apimartConfigured: Boolean(env.APIMART_API_KEY),
  });

  const generationLoop = runWorkerLoop({
    repository,
    concurrency,
    pollIntervalMs,
    staleAfterMs,
    signal: controller.signal,
    executeTask: (task, { signal }) =>
      executeTask(task, {
        repository,
        heartbeatIntervalMs,
        signal,
        runTask,
      }),
  });
  const notificationLoop = runPaymentNotificationLoop({
    config: resolveFeishuPaymentNotificationConfig(env),
    signal: controller.signal,
  }).catch(async (error) => {
    console.error("[PaymentNotificationWorker] Supervisor contained a fatal loop error", error);
    await waitForAbort(controller.signal);
  });

  try {
    await Promise.all([generationLoop, notificationLoop]);
  } finally {
    controller.abort();
    await Promise.allSettled([generationLoop, notificationLoop]);
    await closeDatabase();
  }
}
