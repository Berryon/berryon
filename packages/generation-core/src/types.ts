export const TASK_STATUSES = [
  "awaiting_submission",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const GENERATION_EXECUTION_ENGINES = ["legacy_worker", "cloudflare_workflow"] as const;

export type GenerationExecutionEngine = (typeof GENERATION_EXECUTION_ENGINES)[number];

export const TERMINAL_TASK_STATUSES = ["succeeded", "failed", "cancelled"] as const;

export type TerminalTaskStatus = (typeof TERMINAL_TASK_STATUSES)[number];

export const PROVIDER_ATTEMPT_STATUSES = [
  "prepared",
  "submitting",
  "submitted",
  "submission_unknown",
  "waiting_provider",
  "succeeded",
  "failed",
  "cancelled",
] as const;

export type ProviderAttemptStatus = (typeof PROVIDER_ATTEMPT_STATUSES)[number];

export type GenerationTaskSnapshot = {
  status: TaskStatus;
  stateVersion: number;
  cancellationRequestedAt: string | null;
};

export function isTerminalTaskStatus(status: TaskStatus): status is TerminalTaskStatus {
  return TERMINAL_TASK_STATUSES.includes(status as TerminalTaskStatus);
}
