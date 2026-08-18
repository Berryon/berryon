import {
  type GenerationTaskSnapshot,
  type TerminalTaskStatus,
  isTerminalTaskStatus,
} from "./types";

export type FinalizationOutcome = "succeeded" | "failed";

export type FinalizationDecision =
  | { kind: "apply"; status: FinalizationOutcome | "cancelled"; nextStateVersion: number }
  | { kind: "already_terminal"; status: TerminalTaskStatus }
  | { kind: "rejected"; reason: "not_running" | "stale_state_version" };

export function decideTaskFinalization(input: {
  task: GenerationTaskSnapshot;
  expectedStateVersion: number;
  outcome: FinalizationOutcome;
}): FinalizationDecision {
  if (isTerminalTaskStatus(input.task.status)) {
    return { kind: "already_terminal", status: input.task.status };
  }
  if (input.task.status === "running" && input.task.cancellationRequestedAt) {
    return {
      kind: "apply",
      status: "cancelled",
      nextStateVersion: input.task.stateVersion + 1,
    };
  }
  if (input.task.stateVersion !== input.expectedStateVersion) {
    return { kind: "rejected", reason: "stale_state_version" };
  }
  if (input.task.status !== "running") {
    return { kind: "rejected", reason: "not_running" };
  }

  return {
    kind: "apply",
    status: input.outcome,
    nextStateVersion: input.task.stateVersion + 1,
  };
}

export function splitCreditsAcrossOutputs(totalCredits: number, outputCount: number): number[] {
  if (!Number.isInteger(totalCredits) || totalCredits < 0) {
    throw new Error("totalCredits must be a non-negative integer");
  }
  if (!Number.isInteger(outputCount) || outputCount < 1) {
    throw new Error("outputCount must be a positive integer");
  }

  const base = Math.floor(totalCredits / outputCount);
  const remainder = totalCredits % outputCount;
  return Array.from({ length: outputCount }, (_, index) => base + (index < remainder ? 1 : 0));
}
