import {
  knownWorkerModel,
  reportWorkerFailure,
  type WorkerStage,
} from "@repo/shared/worker-sentry";
import { WORKFLOW_STEP_NAMES } from "./decisions";
import type { WorkflowStepRunner } from "./run";
import { NO_RETRY_SIDE_EFFECT } from "./step-policy";

function failureStage(name: string): WorkerStage {
  if (name === WORKFLOW_STEP_NAMES.moderateOutput || name === WORKFLOW_STEP_NAMES.reviewComposition)
    return "moderate-output";
  if (name === WORKFLOW_STEP_NAMES.materializeComposition) return "materialization";
  if (name === "02-prepare-media-inputs") return "prepare-inputs";
  const phases: Record<string, WorkerStage> = {
    "01": "load-task",
    "02": "prepare-attempt",
    "03": "acquire-lane",
    "04": "mark-running",
    "05": "submission",
    "06": "reconciliation",
    "07": "poll-provider",
    "09": "materialization",
    "10": "settlement",
    "11": "release-lane",
    "12": "reconciliation",
  };
  if (name === WORKFLOW_STEP_NAMES.cancelProvider) return "submission";
  if (name.startsWith("06-prepare-provider-poll-")) return "poll-provider";
  return phases[name.slice(0, 2)] ?? "workflow";
}

export async function withWorkflowErrorReporting<T>(
  step: WorkflowStepRunner,
  dsn: string | undefined,
  taskId: string,
  run: (observed: WorkflowStepRunner) => Promise<T>,
): Promise<T> {
  if (!dsn) return run(step);
  let stage: WorkerStage | undefined;
  let model: string | undefined;
  const observed: WorkflowStepRunner = {
    recordFailureStage(failedStage) {
      stage ??= failedStage;
    },
    async do(name, policy, callback) {
      try {
        const result = await step.do(name, policy, callback);
        if (
          name === WORKFLOW_STEP_NAMES.loadTask &&
          result &&
          typeof result === "object" &&
          "providerModel" in result
        ) {
          model = knownWorkerModel(result.providerModel);
        }
        return result;
      } catch (error) {
        // This boundary sees exhausted retries, including failures later converted to refunds.
        const terminalRace =
          name === WORKFLOW_STEP_NAMES.prepareAttempt &&
          error instanceof Error &&
          error.message === "workflow_task_is_terminal";
        if (!terminalRace) stage ??= failureStage(name);
        throw error;
      }
    },
    sleep: (name, duration) => step.sleep(name, duration),
  };
  try {
    return await run(observed);
  } catch (error) {
    stage ??= "workflow";
    throw error;
  } finally {
    const failedStage = stage;
    if (failedStage) {
      try {
        // Settlement and lane cleanup have completed. Isolate telemetry from business step retries.
        await step.do(
          "13-report-workflow-failure",
          { ...NO_RETRY_SIDE_EFFECT, timeout: "5 seconds" },
          async () => {
            await reportWorkerFailure(dsn, {
              service: "generation-runtime",
              stage: failedStage,
              taskId,
              model,
            });
            return null;
          },
        );
      } catch {
        // A telemetry checkpoint failure cannot change the workflow outcome.
      }
    }
  }
}
