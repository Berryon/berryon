import {
  type DispatchResult,
  dispatchGenerationWorkflow,
  type GenerationWorkflowBindingLike,
} from "../dispatch/dispatch";
import { decideOutboxFailure, type PostgresClient, PostgresOutboxRepository } from "./repository";
import {
  DEFAULT_OUTBOX_OPTIONS,
  type OutboxClaim,
  type OutboxRecoveryOptions,
  type OutboxRecoverySummary,
} from "./types";

export interface OutboxRepositoryLike {
  claimDue(options: OutboxRecoveryOptions): Promise<readonly OutboxClaim[]>;
  markDispatched(claim: OutboxClaim): Promise<boolean>;
  markRetry(claim: OutboxClaim, nextAttemptAt: Date, error: string): Promise<boolean>;
  settleExhausted(claim: OutboxClaim): Promise<"dead" | "dispatched" | "fenced">;
}

export type OutboxDispatch = (claim: OutboxClaim) => Promise<DispatchResult>;

export async function dispatchDueOutbox(
  repository: OutboxRepositoryLike,
  dispatch: OutboxDispatch,
  options: OutboxRecoveryOptions,
): Promise<OutboxRecoverySummary> {
  const summary: OutboxRecoverySummary = {
    claimed: 0,
    dispatched: 0,
    retried: 0,
    dead: 0,
    fenced: 0,
  };
  const claims = await repository.claimDue(options);
  summary.claimed = claims.length;

  for (const claim of claims) {
    if (claim.attemptCount > options.maxAttempts) {
      summary[await repository.settleExhausted(claim)] += 1;
      continue;
    }
    try {
      await dispatch(claim);
      if (await repository.markDispatched(claim)) summary.dispatched += 1;
      else summary.fenced += 1;
    } catch (error) {
      const decision = decideOutboxFailure(claim, options, error);
      if (decision.kind === "dead") {
        summary[await repository.settleExhausted(claim)] += 1;
        continue;
      }
      const updated = await repository.markRetry(claim, decision.nextAttemptAt, decision.error);
      if (!updated) {
        summary.fenced += 1;
      } else {
        summary.retried += 1;
      }
    }
  }

  return summary;
}

export async function recoverOutbox(
  client: PostgresClient,
  workflow: GenerationWorkflowBindingLike,
  now = new Date(),
  options: Partial<Omit<OutboxRecoveryOptions, "now">> = {},
): Promise<OutboxRecoverySummary> {
  const recoveryOptions: OutboxRecoveryOptions = {
    ...DEFAULT_OUTBOX_OPTIONS,
    ...options,
    now,
  };
  const repository = new PostgresOutboxRepository(client);
  return dispatchDueOutbox(
    repository,
    (claim) => dispatchGenerationWorkflow(workflow, claim.taskId),
    recoveryOptions,
  );
}
