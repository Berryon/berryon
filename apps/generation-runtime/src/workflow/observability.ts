import type { WorkflowOutcome } from "./contracts";
import type { WorkflowStepRunner } from "./run";

type WorkflowMetricLogger = Pick<Console, "error" | "log">;

type ObservedWorkflowStepOptions = {
  taskId: string;
  instanceId: string;
  logger?: WorkflowMetricLogger;
  clock?: () => number;
};

function writeMetric(
  logger: WorkflowMetricLogger,
  level: "error" | "log",
  fields: Record<string, boolean | number | string>,
) {
  logger[level](JSON.stringify(fields));
}

export function createObservedWorkflowStep(
  step: WorkflowStepRunner,
  options: ObservedWorkflowStepOptions,
): WorkflowStepRunner {
  const logger = options.logger ?? console;
  const clock = options.clock ?? Date.now;
  const context = {
    taskId: options.taskId,
    workflowInstanceId: options.instanceId,
  };

  return {
    async do<T>(name: string, policy: object, callback: () => Promise<T>): Promise<T> {
      return step.do(name, policy, async () => {
        const startedAt = clock();
        try {
          const result = await callback();
          writeMetric(logger, "log", {
            event: "generation_workflow_step_completed",
            ...context,
            stepName: name,
            durationMs: Math.max(0, clock() - startedAt),
          });
          return result;
        } catch (error) {
          writeMetric(logger, "error", {
            event: "generation_workflow_step_failed",
            ...context,
            stepName: name,
            durationMs: Math.max(0, clock() - startedAt),
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          throw error;
        }
      });
    },
    async sleep(name: string, duration: string | number): Promise<void> {
      writeMetric(logger, "log", {
        event: "generation_workflow_sleep_scheduled",
        ...context,
        stepName: name,
        duration: String(duration),
      });
      await step.sleep(name, duration);
    },
  };
}

export async function observeWorkflowRun<T extends Pick<WorkflowOutcome, "status">>(
  input: {
    taskId: string;
    instanceId: string;
    logger?: WorkflowMetricLogger;
    clock?: () => number;
  },
  run: () => Promise<T>,
): Promise<T> {
  const logger = input.logger ?? console;
  const clock = input.clock ?? Date.now;
  const startedAt = clock();
  const context = {
    taskId: input.taskId,
    workflowInstanceId: input.instanceId,
  };
  writeMetric(logger, "log", { event: "generation_workflow_started", ...context });
  try {
    const outcome = await run();
    writeMetric(logger, "log", {
      event: "generation_workflow_completed",
      outcome: outcome.status,
      ...context,
      durationMs: Math.max(0, clock() - startedAt),
    });
    return outcome;
  } catch (error) {
    writeMetric(logger, "error", {
      event: "generation_workflow_failed",
      ...context,
      durationMs: Math.max(0, clock() - startedAt),
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw error;
  }
}
