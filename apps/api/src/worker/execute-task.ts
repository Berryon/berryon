import type {
  ClaimedTaskExecutionPayload,
  GenerationTaskRepository,
} from "../lib/generation-task-repository";

export type TaskExecutionResult =
  | {
      status: "succeeded";
    }
  | {
      status: "failed";
      errorCode?: string | null;
      errorMessage?: string | null;
    }
  | {
      status: "retryable";
      errorCode?: string | null;
      errorMessage?: string | null;
      retryAfterMs?: number | null;
    }
  | {
      status: "deferred";
    };

interface ExecuteTaskOptions {
  repository: Pick<GenerationTaskRepository, "updateHeartbeat" | "requeueTask">;
  heartbeatIntervalMs: number;
  runTask: (
    task: ClaimedTaskExecutionPayload,
    signal?: AbortSignal,
  ) => Promise<TaskExecutionResult>;
  signal?: AbortSignal;
  logger?: Pick<Console, "error" | "log">;
}

export async function executeTask(task: ClaimedTaskExecutionPayload, options: ExecuteTaskOptions) {
  const logger = options.logger ?? console;
  const claim = {
    id: task.id,
    attemptCount: task.attemptCount,
  };
  const taskLogContext = {
    taskId: task.id,
    type: task.type,
    provider: task.provider,
    providerModel: task.providerModel,
    attemptCount: task.attemptCount,
  };

  logger.log("[Worker] Executing task", taskLogContext);

  const interval = setInterval(() => {
    void options.repository.updateHeartbeat(claim, { now: new Date() }).catch((error) => {
      logger.error("[Worker] Failed to update heartbeat", error);
    });
  }, options.heartbeatIntervalMs);

  try {
    let result: TaskExecutionResult;
    try {
      result = await options.runTask(task, options.signal);
    } catch (error) {
      if (options.signal?.aborted) {
        return;
      }
      throw error;
    }

    if (result.status === "succeeded") {
      logger.log("[Worker] Succeeded task", taskLogContext);
      return;
    }

    if (result.status === "failed") {
      logger.error("[Worker] Failed task", {
        ...taskLogContext,
        errorCode: result.errorCode ?? "PROVIDER_EXECUTION_FAILED",
        errorMessage: result.errorMessage ?? "Task execution failed",
      });
      return;
    }

    if (result.status === "retryable") {
      logger.log("[Worker] Requeueing retryable task", {
        ...taskLogContext,
        errorCode: result.errorCode ?? "PROVIDER_RETRYABLE",
      });
      await options.repository.requeueTask(claim, {
        now: new Date(),
        errorCode: result.errorCode ?? "PROVIDER_RETRYABLE",
        errorMessage: result.errorMessage ?? "Task execution should be retried",
        retryAfterMs: result.retryAfterMs ?? null,
      });
      return;
    }

    if (result.status === "deferred") {
      logger.log("[Worker] Deferred task", taskLogContext);
    }
  } finally {
    clearInterval(interval);
  }
}
