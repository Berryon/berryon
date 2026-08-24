import type { generationTasks } from "../db/schema";
import { type Env, env } from "../env";
import { appLogger } from "./logger";

const DEFAULT_DISPATCH_TIMEOUT_MS = 5_000;
const MAX_LOG_VALUE_LENGTH = 128;

type DispatchableTask = Pick<
  typeof generationTasks.$inferSelect,
  "id" | "workflowInstanceId" | "executionEngine" | "status" | "executionPhase"
>;

type RuntimeDispatchConfig = Pick<
  Env,
  "GENERATION_RUNTIME_URL" | "GENERATION_RUNTIME_SERVICE_TOKEN"
>;

type WarningReason =
  | "missing_configuration"
  | "missing_workflow_identity"
  | "task_not_queued_for_dispatch"
  | "http_error"
  | "timeout"
  | "request_failed";

type DispatchSkipReason = "engine_not_workflow" | "task_not_queued_for_dispatch";

export type GenerationRuntimeDispatchResult =
  | { attempted: false; reason: DispatchSkipReason | WarningReason }
  | { attempted: true; dispatched: true; httpStatus: number }
  | {
      attempted: true;
      dispatched: false;
      reason: Exclude<WarningReason, "missing_workflow_identity" | "missing_configuration">;
      httpStatus?: number;
    };

type FetchLike = (input: Parameters<typeof fetch>[0], init?: RequestInit) => Promise<Response>;
type WarningFields = Record<string, string | number | null | undefined>;

export type GenerationRuntimeDispatchOptions = {
  config?: RuntimeDispatchConfig;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  info?: (fields: WarningFields, message: string) => void;
  warn?: (fields: WarningFields, message: string) => void;
};

function bounded(value: string): string {
  return value.slice(0, MAX_LOG_VALUE_LENGTH);
}

function isDispatchableTask(task: DispatchableTask): boolean {
  return (
    task.executionEngine === "cloudflare_workflow" &&
    task.status === "queued" &&
    task.executionPhase === "dispatching"
  );
}

function isTimeoutError(error: unknown): boolean {
  return (
    (error instanceof DOMException || error instanceof Error) &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function logWarning(
  task: DispatchableTask,
  reason: WarningReason,
  options: GenerationRuntimeDispatchOptions,
  httpStatus?: number,
  durationMs?: number,
) {
  const fields: WarningFields = {
    event: "generation_runtime_dispatch_warning",
    taskId: bounded(task.id),
    workflowInstanceId: task.workflowInstanceId ? bounded(task.workflowInstanceId) : undefined,
    executionEngine: task.executionEngine,
    status: task.status,
    executionPhase: task.executionPhase,
    reason,
    httpStatus,
    timeoutMs: options.timeoutMs ?? DEFAULT_DISPATCH_TIMEOUT_MS,
    durationMs,
  };
  const warn = options.warn ?? ((warningFields, message) => appLogger.warn(warningFields, message));
  warn(fields, "generation runtime dispatch deferred");
}

function logResult(
  task: DispatchableTask,
  outcome: "dispatched" | "skipped",
  options: GenerationRuntimeDispatchOptions,
  fields: WarningFields,
) {
  const info = options.info ?? ((infoFields, message) => appLogger.info(infoFields, message));
  info(
    {
      event: "generation_runtime_dispatch_result",
      taskId: bounded(task.id),
      workflowInstanceId: task.workflowInstanceId ? bounded(task.workflowInstanceId) : undefined,
      executionEngine: task.executionEngine,
      status: task.status,
      executionPhase: task.executionPhase,
      outcome,
      timeoutMs: options.timeoutMs ?? DEFAULT_DISPATCH_TIMEOUT_MS,
      ...fields,
    },
    "generation runtime dispatch completed",
  );
}

export async function dispatchGenerationTask(
  task: DispatchableTask,
  options: GenerationRuntimeDispatchOptions = {},
): Promise<GenerationRuntimeDispatchResult> {
  if (task.executionEngine !== "cloudflare_workflow") {
    return { attempted: false, reason: "engine_not_workflow" };
  }

  if (!isDispatchableTask(task)) {
    const reason = "task_not_queued_for_dispatch";
    if (task.status === "queued") {
      logWarning(task, reason, options);
    } else {
      logResult(task, "skipped", options, { reason });
    }
    return { attempted: false, reason: "task_not_queued_for_dispatch" };
  }

  if (!task.workflowInstanceId) {
    logWarning(task, "missing_workflow_identity", options);
    return { attempted: false, reason: "missing_workflow_identity" };
  }

  const config = options.config ?? {
    GENERATION_RUNTIME_URL: env.GENERATION_RUNTIME_URL,
    GENERATION_RUNTIME_SERVICE_TOKEN: env.GENERATION_RUNTIME_SERVICE_TOKEN,
  };
  if (!config.GENERATION_RUNTIME_URL || !config.GENERATION_RUNTIME_SERVICE_TOKEN) {
    logWarning(task, "missing_configuration", options);
    return { attempted: false, reason: "missing_configuration" };
  }

  const timeoutMs = Math.max(1, Math.floor(options.timeoutMs ?? DEFAULT_DISPATCH_TIMEOUT_MS));
  const endpoint = `${config.GENERATION_RUNTIME_URL.replace(/\/+$/, "")}/internal/dispatch`;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const startedAt = performance.now();

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.GENERATION_RUNTIME_SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        taskId: task.id,
        workflowInstanceId: task.workflowInstanceId,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      logWarning(
        task,
        "http_error",
        options,
        response.status,
        Math.round(performance.now() - startedAt),
      );
      return {
        attempted: true,
        dispatched: false,
        reason: "http_error",
        httpStatus: response.status,
      };
    }

    logResult(task, "dispatched", options, {
      httpStatus: response.status,
      durationMs: Math.round(performance.now() - startedAt),
    });

    return {
      attempted: true,
      dispatched: true,
      httpStatus: response.status,
    };
  } catch (error) {
    const reason = isTimeoutError(error) ? "timeout" : "request_failed";
    logWarning(task, reason, options, undefined, Math.round(performance.now() - startedAt));
    return { attempted: true, dispatched: false, reason };
  }
}
