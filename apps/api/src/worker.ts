import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { closeDatabase, getDb } from "./db";
import { validateEnv } from "./env";
import { createFalTaskRunner } from "./lib/fal-task-runner";
import { GenerationTaskRepository } from "./lib/generation-task-repository";
import type { ClaimedTaskExecutionPayload } from "./lib/generation-task-repository";
import { getDefaultAIService, getDefaultR2Service } from "./middleware/services";
import { type TaskExecutionResult, executeTask } from "./worker/execute-task";
import { runWorkerLoop } from "./worker/loop";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

function getNumberSetting(name: string, fallback: number) {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }

  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const env = validateEnv();

const concurrency = getNumberSetting("GENERATION_WORKER_CONCURRENCY", 2);
const pollIntervalMs = getNumberSetting("GENERATION_WORKER_POLL_INTERVAL_MS", 2_000);
const staleAfterMs = getNumberSetting("GENERATION_TASK_STALE_AFTER_MS", 60_000);
const heartbeatIntervalMs = getNumberSetting("GENERATION_TASK_HEARTBEAT_INTERVAL_MS", 5_000);
const providerConcurrency = getNumberSetting("GENERATION_PROVIDER_CONCURRENCY", concurrency);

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

async function main() {
  getDb();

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

  process.on("SIGTERM", () => requestShutdown("SIGTERM"));
  process.on("SIGINT", () => requestShutdown("SIGINT"));

  console.log(
    `[Worker] Starting with concurrency=${concurrency}, poll=${pollIntervalMs}ms, stale=${staleAfterMs}ms`,
  );

  await runWorkerLoop({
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

  await closeDatabase();
}

if (env.NODE_ENV !== "test") {
  void main().catch(async (error) => {
    console.error("[Worker] Fatal error", error);
    await closeDatabase();
    process.exit(1);
  });
}
