import type {
  ClaimedTaskExecutionPayload,
  GenerationTaskRepository,
} from "../lib/generation-task-repository";

export type TaskExecutionResult =
  | {
      status: "completed";
    }
  | {
      status: "retryable";
      errorCode?: string | null;
      errorMessage?: string | null;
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
  logger?: Pick<Console, "error">;
}

export async function executeTask(task: ClaimedTaskExecutionPayload, options: ExecuteTaskOptions) {
  const logger = options.logger ?? console;
  const claim = {
    id: task.id,
    attemptCount: task.attemptCount,
  };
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

    if (result.status === "completed") {
      return;
    }

    if (result.status === "retryable") {
      await options.repository.requeueTask(claim, {
        now: new Date(),
        errorCode: result.errorCode ?? "PROVIDER_RETRYABLE",
        errorMessage: result.errorMessage ?? "Task execution should be retried",
      });
    }
  } finally {
    clearInterval(interval);
  }
}
