import { calculateBackoffMs } from "@repo/generation-core";
import postgres from "postgres";
import { settleExhaustedDispatchTx } from "../adapters/postgres/settlement-preflight";
import type { OutboxClaim, OutboxFailureDecision, OutboxRecoveryOptions } from "./types";

export type PostgresClient = ReturnType<typeof postgres>;

type OutboxRow = {
  id: string;
  taskId: string;
  workflowInstanceId: string;
  attemptCount: number;
};

export function createHyperdriveClient(connectionString: string): PostgresClient {
  return postgres(connectionString, {
    max: 1,
    fetch_types: false,
  });
}

export function decideOutboxFailure(
  claim: OutboxClaim,
  options: Pick<OutboxRecoveryOptions, "maxAttempts" | "now">,
  error: unknown,
): OutboxFailureDecision {
  const message = error instanceof Error ? error.message.slice(0, 1_000) : "unknown dispatch error";
  if (claim.attemptCount >= options.maxAttempts) return { kind: "dead", error: message };

  const delayMs = calculateBackoffMs(claim.attemptCount, {
    baseMs: 5_000,
    maxMs: 5 * 60_000,
    jitterRatio: 0,
    seed: claim.id,
  });
  return {
    kind: "retry",
    nextAttemptAt: new Date(options.now.getTime() + delayMs),
    error: message,
  };
}

export class PostgresOutboxRepository {
  constructor(private readonly client: PostgresClient) {}

  async claimDue(options: OutboxRecoveryOptions): Promise<readonly OutboxClaim[]> {
    const claimUntil = new Date(options.now.getTime() + options.claimLeaseMs);
    const rows = await this.client<OutboxRow[]>`
      WITH pending_candidates AS (
        SELECT outbox.id, outbox.next_attempt_at, outbox.created_at
        FROM generation_dispatch_outbox AS outbox
        WHERE outbox.status = 'pending'
          AND outbox.next_attempt_at <= ${options.now}
        ORDER BY outbox.next_attempt_at, outbox.created_at, outbox.id
        FOR UPDATE OF outbox SKIP LOCKED
        LIMIT ${options.batchSize}
      ),
      dead_candidates AS (
        SELECT outbox.id, outbox.next_attempt_at, outbox.created_at
        FROM generation_dispatch_outbox AS outbox
        WHERE outbox.status = 'dead'
          AND outbox.next_attempt_at <= ${options.now}
          AND EXISTS (
            SELECT 1 FROM generation_tasks AS task
            WHERE task.id = outbox.task_id
              AND task.status IN ('awaiting_submission', 'queued', 'running')
          )
        ORDER BY outbox.next_attempt_at, outbox.created_at, outbox.id
        FOR UPDATE OF outbox SKIP LOCKED
        LIMIT ${options.batchSize}
      ),
      candidates AS (
        SELECT id
        FROM (
          SELECT * FROM pending_candidates
          UNION ALL
          SELECT * FROM dead_candidates
        ) AS combined
        ORDER BY next_attempt_at, created_at, id
        LIMIT ${options.batchSize}
      )
      UPDATE generation_dispatch_outbox AS outbox
      SET attempt_count = outbox.attempt_count + 1,
          next_attempt_at = ${claimUntil},
          updated_at = NOW()
      FROM candidates
      WHERE outbox.id = candidates.id
      RETURNING
        outbox.id,
        outbox.task_id AS "taskId",
        outbox.workflow_instance_id AS "workflowInstanceId",
        outbox.attempt_count AS "attemptCount"
    `;
    return rows;
  }

  async markDispatched(claim: OutboxClaim): Promise<boolean> {
    const rows = await this.client<{ id: string }[]>`
      UPDATE generation_dispatch_outbox
      SET status = 'dispatched',
          dispatched_at = COALESCE(dispatched_at, NOW()),
          updated_at = NOW()
      WHERE id = ${claim.id}
        AND status = 'pending'
        AND attempt_count = ${claim.attemptCount}
      RETURNING id
    `;
    return rows.length === 1;
  }

  async markRetry(claim: OutboxClaim, nextAttemptAt: Date, error: string): Promise<boolean> {
    const rows = await this.client<{ id: string }[]>`
      UPDATE generation_dispatch_outbox
      SET status = 'pending',
          next_attempt_at = ${nextAttemptAt},
          last_error = ${error},
          updated_at = NOW()
      WHERE id = ${claim.id}
        AND status = 'pending'
        AND attempt_count = ${claim.attemptCount}
      RETURNING id
    `;
    return rows.length === 1;
  }

  async settleExhausted(claim: OutboxClaim): Promise<"dead" | "dispatched" | "fenced"> {
    return this.client.begin(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        SELECT id FROM generation_dispatch_outbox
        WHERE id = ${claim.id} AND status IN ('pending', 'dead')
          AND attempt_count = ${claim.attemptCount}
        FOR UPDATE
      `;
      if (rows.length !== 1) return "fenced" as const;
      const outcome = await settleExhaustedDispatchTx(tx, claim.taskId);
      const status = outcome ? "dead" : "dispatched";
      await tx`
        UPDATE generation_dispatch_outbox
        SET status = ${status},
            last_error = ${outcome ? "workflow_dispatch_exhausted" : null},
            dispatched_at = CASE WHEN ${status} = 'dispatched'
              THEN COALESCE(dispatched_at, NOW()) ELSE dispatched_at END,
            updated_at = NOW()
        WHERE id = ${claim.id}
      `;
      return status;
    });
  }
}
