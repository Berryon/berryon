import type { TaskStatus } from "@repo/generation-core";
import {
  decideProviderSubmission,
  type ProviderLookupResult,
  type ProviderSubmissionDecision,
  type ProviderSubmissionObservation,
} from "@repo/generation-core";
import type { ProviderStatusObservation } from "./contracts";

export const WORKFLOW_STEP_NAMES = {
  loadTask: "01-load-task",
  prepareAttempt: "02-prepare-attempt",
  acquireLane: "03-acquire-provider-lane",
  markRunning: "04-mark-running",
  validateSubmission: "05-validate-provider-submission",
  submitProvider: "05-submit-provider",
  reconcileSubmission: "06-reconcile-submission",
  persistSubmissionAccepted: "06-persist-submission-accepted",
  persistSubmissionUnknown: "06-persist-submission-unknown",
  cancelProvider: "04-cancel-provider",
  pollProvider: (pollNumber: number) => `07-poll-provider-${String(pollNumber).padStart(4, "0")}`,
  waitProvider: (pollNumber: number) => `08-wait-provider-${String(pollNumber).padStart(4, "0")}`,
  preparePoll: (pollNumber: number) =>
    `06-prepare-provider-poll-${String(pollNumber).padStart(4, "0")}`,
  checkBeforeMaterialization: "09-check-before-materialization",
  moderateOutput: "09-moderate-output",
  reviewComposition: "09-review-composed-output",
  materializeComposition: "10-materialize-reviewed-composition",
  materialize: "09-materialize-output",
  discardArtifacts: "10-discard-uncommitted-artifacts",
  settleSuccess: "10-finalize-success",
  settleFailure: "10-finalize-failure",
  settleCancellation: "10-finalize-cancellation",
  releaseLane: "11-release-provider-lane",
  reconcileFailure: "12-reconcile-unhandled-failure",
} as const;

// The persisted provider deadline remains authoritative. This 30-minute ceiling is only a
// runaway guard and deliberately exceeds the longest configured provider budget (20 minutes).
export const MAX_PROVIDER_POLLS = 360;
export const PROVIDER_POLL_WAIT_MS = 5_000;

export type TaskLoadDecision =
  | { kind: "terminal"; status: Extract<TaskStatus, "succeeded" | "failed" | "cancelled"> }
  | { kind: "continue" };

export function decideAfterTaskLoad(status: TaskStatus): TaskLoadDecision {
  if (status === "succeeded" || status === "failed" || status === "cancelled") {
    return { kind: "terminal", status };
  }
  return { kind: "continue" };
}

export function decideSubmission(
  supportsIdempotencyKey: boolean,
  observation: ProviderSubmissionObservation,
  lookup?: ProviderLookupResult,
): ProviderSubmissionDecision {
  return decideProviderSubmission({ supportsIdempotencyKey, observation, lookup });
}

export type ProviderPollDecision =
  | { kind: "pending"; waitMs: number }
  | {
      kind: "succeeded";
      outputs: Extract<ProviderStatusObservation, { kind: "succeeded" }>["outputs"];
    }
  | { kind: "failed"; errorCode: string; errorMessage: string };

export function decideProviderPoll(
  observation: ProviderStatusObservation,
  waitMs: number,
): ProviderPollDecision {
  if (observation.kind === "pending") return { kind: "pending", waitMs };
  if (observation.kind === "failed") return observation;
  return { kind: "succeeded", outputs: observation.outputs };
}

export function shouldCancelTask(task: { cancellationRequestedAt: string | null }): boolean {
  return task.cancellationRequestedAt !== null;
}
