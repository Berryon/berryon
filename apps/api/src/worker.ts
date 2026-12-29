import { closeDatabase, getDb } from "./db";
import { ensureCloudSecurityReady } from "./lib/cloud-security-loader";
import { withDesktopRoute } from "./lib/desktop-cloud-session";
import { runDesktopCloudTask } from "./lib/desktop-cloud-worker";
import { isDesktopMode } from "./lib/desktop-security";
import { createFalTaskRunner } from "./lib/fal-task-runner";
import { GenerationTaskRepository } from "./lib/generation-task-repository";
import { isSelfHostMode } from "./lib/self-host-mode";
import { getDefaultAIService, getDefaultR2Service } from "./middleware/services";
import { clearTerminalDeliveries } from "./worker/delivery-checkpoint";
import { executeTask } from "./worker/execute-task";
import { type DesktopWorkerControl, runWorkerLoop } from "./worker/loop";

export interface WorkerEnv {
  DATABASE_URL?: string;
  DB_DRIVER?: string;
  NODE_ENV: string;
  FAL_KEY?: string;
  APIMART_API_KEY?: string;
  APIMART_BASE_URL?: string;
  REPLICATE_API_TOKEN?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  R2_CDN_DOMAIN?: string;
  STORAGE_DRIVER?: string;
  LOCAL_STORAGE_ROOT?: string;
  GENERATION_WORKER_CONCURRENCY?: string;
  GENERATION_WORKER_POLL_INTERVAL_MS?: string;
  GENERATION_TASK_STALE_AFTER_MS?: string;
  GENERATION_TASK_HEARTBEAT_INTERVAL_MS?: string;
  FAL_PROVIDER_CONCURRENCY?: string;
  APIMART_PROVIDER_CONCURRENCY?: string;
  LEGACY_GENERATION_CLAIMS_ENABLED?: boolean;
}

export interface StartWorkerOptions {
  desktopControl?: DesktopWorkerControl;
  signal?: AbortSignal;
  shutdownSignal?: AbortSignal;
  closeDbOnExit?: boolean;
  registerSignalHandlers?: boolean;
}

type NumberSettingKey =
  | "GENERATION_WORKER_CONCURRENCY"
  | "GENERATION_WORKER_POLL_INTERVAL_MS"
  | "GENERATION_TASK_STALE_AFTER_MS"
  | "GENERATION_TASK_HEARTBEAT_INTERVAL_MS"
  | "FAL_PROVIDER_CONCURRENCY"
  | "APIMART_PROVIDER_CONCURRENCY";

function getNumberSetting(env: WorkerEnv, name: NumberSettingKey, fallback: number) {
  const rawValue = env[name];
  if (!rawValue) return fallback;
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getDatabaseLogTarget(databaseUrl: string | undefined) {
  if (!databaseUrl) return process.env.DB_DRIVER === "pglite" ? "pglite" : "unconfigured";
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

export async function startWorker(env: WorkerEnv, options: StartWorkerOptions = {}) {
  await ensureCloudSecurityReady({
    required:
      process.env.BERRYON_REQUIRE_CLOUD_SECURITY === "true" ||
      process.env.BERRYON_REQUIRE_CLOUD_SECURITY === "1",
  });
  getDb();

  const closeDbOnExit = options.closeDbOnExit ?? true;
  const registerSignalHandlers = options.registerSignalHandlers ?? true;

  const falProviderConcurrency = getNumberSetting(env, "FAL_PROVIDER_CONCURRENCY", 10);
  const apimartProviderConcurrency = getNumberSetting(env, "APIMART_PROVIDER_CONCURRENCY", 500);
  const concurrency = getNumberSetting(
    env,
    "GENERATION_WORKER_CONCURRENCY",
    falProviderConcurrency + apimartProviderConcurrency,
  );
  const pollIntervalMs = getNumberSetting(env, "GENERATION_WORKER_POLL_INTERVAL_MS", 2_000);
  const staleAfterMs = getNumberSetting(env, "GENERATION_TASK_STALE_AFTER_MS", 60_000);
  const heartbeatIntervalMs = getNumberSetting(env, "GENERATION_TASK_HEARTBEAT_INTERVAL_MS", 5_000);

  const generationClaimsEnabled = env.LEGACY_GENERATION_CLAIMS_ENABLED ?? true;
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  let shutdownSignal: string | null = null;

  const requestShutdown = (signal: string) => {
    if (shutdownSignal) {
      return;
    }

    shutdownSignal = signal;
    console.log(`[Worker] ${signal} received, waiting for in-flight tasks to finish`);
    controller.abort();
  };

  if (registerSignalHandlers) {
    process.once("SIGTERM", () => requestShutdown("SIGTERM"));
    process.once("SIGINT", () => requestShutdown("SIGINT"));
  }

  console.log(
    `[Worker] Starting with concurrency=${concurrency}, falConcurrency=${falProviderConcurrency}, apimartConcurrency=${apimartProviderConcurrency}, poll=${pollIntervalMs}ms, stale=${staleAfterMs}ms`,
  );
  console.log("[Worker] Runtime configuration", {
    database: getDatabaseLogTarget(env.DATABASE_URL),
    falConfigured: Boolean(env.FAL_KEY),
    apimartConfigured: Boolean(env.APIMART_API_KEY),
    generationClaimsEnabled,
  });

  const pruneDeliveries = () => {
    void clearTerminalDeliveries().catch(() =>
      console.warn("[Worker] Failed to prune delivery checkpoints"),
    );
  };
  const pruneTimer = generationClaimsEnabled ? setInterval(pruneDeliveries, 60 * 60_000) : null;
  pruneTimer?.unref?.();
  if (generationClaimsEnabled) pruneDeliveries();

  const generationLoop = generationClaimsEnabled
    ? (() => {
        const desktop = isSelfHostMode() && isDesktopMode() && env.DB_DRIVER === "pglite";
        const repository = new GenerationTaskRepository(
          undefined,
          desktop ? new Date(Date.now() - 1) : undefined,
          desktop ? options.desktopControl?.active : undefined,
        );
        const runTask = createFalTaskRunner({
          shutdownSignal: desktop ? options.shutdownSignal : undefined,
          aiService: getDefaultAIService(),
          r2Service: getDefaultR2Service(),
          providerConcurrency: {
            fal: falProviderConcurrency,
            apimart: apimartProviderConcurrency,
          },
        });
        return runWorkerLoop({
          desktop: desktop ? options.desktopControl : undefined,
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
              runTask: desktop
                ? (claim, signal) =>
                    task.provider === "desktop_cloud"
                      ? runDesktopCloudTask(task, options.shutdownSignal ?? signal)
                      : withDesktopRoute({ aiSource: "byok", accountId: null }, () =>
                          runTask(claim),
                        )
                : runTask,
            }),
        });
      })()
    : waitForAbort(controller.signal);
  // Payment notifications are owned by the Cloudflare payment Workflow; the legacy poller and
  // its team chat sender were removed. This process only claims legacy generation tasks.
  try {
    await generationLoop;
  } finally {
    options.signal?.removeEventListener("abort", onExternalAbort);
    controller.abort();
    if (pruneTimer) clearInterval(pruneTimer);
    await Promise.allSettled([generationLoop]);
    if (closeDbOnExit) {
      await closeDatabase();
    }
  }
}
