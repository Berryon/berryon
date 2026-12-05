export type OutboxClaim = {
  id: string;
  taskId: string;
  workflowInstanceId: string;
  attemptCount: number;
};

export type OutboxRecoveryOptions = {
  batchSize: number;
  maxAttempts: number;
  claimLeaseMs: number;
  now: Date;
};

export type OutboxFailureDecision =
  | { kind: "retry"; nextAttemptAt: Date; error: string }
  | { kind: "dead"; error: string };

export type OutboxRecoverySummary = {
  claimed: number;
  dispatched: number;
  retried: number;
  dead: number;
  fenced: number;
};

export const DEFAULT_OUTBOX_OPTIONS: Omit<OutboxRecoveryOptions, "now"> = {
  batchSize: 10,
  maxAttempts: 8,
  claimLeaseMs: 60_000,
};
