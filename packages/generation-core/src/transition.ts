import { type GenerationTaskSnapshot, type TaskStatus, isTerminalTaskStatus } from "./types";

const LEGAL_TRANSITIONS: Readonly<Record<TaskStatus, readonly TaskStatus[]>> = {
  awaiting_submission: ["queued", "cancelled"],
  queued: ["running", "cancelled"],
  running: ["succeeded", "failed", "cancelled"],
  succeeded: [],
  failed: [],
  cancelled: [],
};

export type TransitionRejectionReason =
  | "illegal_transition"
  | "terminal_immutable"
  | "stale_state_version"
  | "already_in_state";

export type TransitionDecision =
  | { kind: "applied"; task: GenerationTaskSnapshot }
  | {
      kind: "rejected";
      reason: TransitionRejectionReason;
      task: GenerationTaskSnapshot;
    };

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return LEGAL_TRANSITIONS[from].includes(to);
}

export function transitionTask(
  task: GenerationTaskSnapshot,
  nextStatus: TaskStatus,
  expectedStateVersion = task.stateVersion,
): TransitionDecision {
  if (task.stateVersion !== expectedStateVersion) {
    return { kind: "rejected", reason: "stale_state_version", task };
  }

  if (isTerminalTaskStatus(task.status)) {
    return { kind: "rejected", reason: "terminal_immutable", task };
  }

  if (task.status === nextStatus) {
    return { kind: "rejected", reason: "already_in_state", task };
  }

  if (!canTransition(task.status, nextStatus)) {
    return { kind: "rejected", reason: "illegal_transition", task };
  }

  return {
    kind: "applied",
    task: {
      ...task,
      status: nextStatus,
      stateVersion: task.stateVersion + 1,
    },
  };
}
