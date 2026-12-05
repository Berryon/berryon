import { buildSubmissionKey, calculateBackoffMs } from "@repo/generation-core";
import { resolveProviderLane } from "../../config/provider-lanes";
import { createHyperdriveClient, type PostgresClient } from "../../outbox/repository";
import type {
  LaneDecision,
  LaneLease,
  PollPreparation,
  PreparedAttempt,
  ProviderOutput,
  WorkflowStorePort,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { isRecoverableDeliveryTimeout } from "../../workflow/delivery-policy";
import {
  type AttemptRow,
  assertAttempt,
  assertWorkflowTask,
  buildProviderSubmissionInput,
  isCancellationRequested,
  isTerminalAttempt,
  isTerminalTask,
  type LeaseRow,
  sha256Json,
  storeError,
  type TaskRow,
  toAttempt,
  toDate,
  toLease,
  toTask,
} from "./store-codec";
import {
  ATTEMPT_COLUMNS,
  createClientCloser,
  LEASE_COLUMNS,
  type QueryExecutor,
  queryExecutor,
  selectActiveAttempt,
  selectAttempt,
  selectLatestAttempt,
  selectTask,
  TASK_COLUMNS,
} from "./store-queries";
import {
  canRecoverAttempt,
  deferRecovery,
  markPhase,
  recordProviderOutputs,
} from "./store-recovery";

export { buildProviderSubmissionInput, canonicalJson, sha256Json } from "./store-codec";

export type PostgresClientFactory = () => PostgresClient;

export type PostgresWorkflowStoreOptions = {
  uuid?: () => string;
};

function activeAttemptWrite(
  query: QueryExecutor,
  attemptId: string,
  taskId: string,
  providerDeadlineMs: number,
) {
  return query.unsafe(
    `UPDATE generation_attempts
     SET status = CASE WHEN status = 'prepared' THEN 'submitting' ELSE status END,
         provider_deadline_at = CASE WHEN status = 'prepared'
           THEN NOW() + ($3 * INTERVAL '1 millisecond') ELSE provider_deadline_at END,
         started_at = COALESCE(started_at, NOW()), updated_at = NOW()
     WHERE id = $1 AND task_id = $2 AND status IN ('prepared', 'submitting')`,
    [attemptId, taskId, providerDeadlineMs],
  );
}

export class PostgresWorkflowStore implements WorkflowStorePort {
  private readonly createClient: PostgresClientFactory;
  private readonly uuid: () => string;

  constructor(source: string | PostgresClientFactory, options: PostgresWorkflowStoreOptions = {}) {
    this.createClient = typeof source === "string" ? () => createHyperdriveClient(source) : source;
    this.uuid = options.uuid ?? (() => globalThis.crypto.randomUUID());
  }

  private async withClient<T>(work: (client: PostgresClient) => Promise<T>): Promise<T> {
    const client = this.createClient();
    const close = createClientCloser(client);
    try {
      return await work(client);
    } finally {
      await close();
    }
  }

  private transaction<T>(
    client: PostgresClient,
    work: (query: QueryExecutor) => Promise<T>,
  ): Promise<T> {
    return client.begin((transaction) => work(queryExecutor(transaction))) as unknown as Promise<T>;
  }

  private waitDecision(
    taskId: string,
    attemptId: string,
    waitNumber: number,
    lane: ReturnType<typeof resolveProviderLane>,
  ): LaneDecision {
    return {
      kind: "wait",
      backoffMs: calculateBackoffMs(waitNumber, {
        ...lane.admissionBackoff,
        seed: `${taskId}:${attemptId}`,
      }),
    };
  }

  async loadTask(taskId: string): Promise<WorkflowTaskRecord | null> {
    return this.withClient(async (client) => {
      const row = await selectTask(queryExecutor(client), taskId, false);
      return row ? toTask(row) : null;
    });
  }

  async getLatestAttempt(taskId: string): Promise<PreparedAttempt | null> {
    return this.withClient(async (client) => {
      const query = queryExecutor(client);
      if (!(await selectTask(query, taskId, false))) return null;
      const attempt = await selectLatestAttempt(query, taskId);
      return attempt ? toAttempt(attempt) : null;
    });
  }

  async recordProviderOutputs(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    outputs: readonly ProviderOutput[],
  ): Promise<void> {
    await this.withClient((client) =>
      this.transaction(client, (query) => recordProviderOutputs(query, task, attempt, outputs)),
    );
  }

  async markPhase(
    taskId: string,
    attemptId: string,
    phase: "materializing" | "finalizing",
  ): Promise<void> {
    await this.withClient((client) =>
      this.transaction(client, (query) => markPhase(query, taskId, attemptId, phase)),
    );
  }

  async deferRecovery(taskId: string, errorCode: string, errorMessage: string): Promise<void> {
    await this.withClient((client) =>
      this.transaction(client, (query) => deferRecovery(query, taskId, errorCode, errorMessage)),
    );
  }

  async prepareAttempt(task: WorkflowTaskRecord): Promise<PreparedAttempt> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
        const existing = await selectActiveAttempt(query, current.taskId);
        if (existing) return toAttempt(existing);
        if (isTerminalTask(current.status)) throw storeError("workflow_task_is_terminal");

        const lane = resolveProviderLane(
          current.provider,
          current.providerModel,
          current.requestPayload,
        );
        const providerInput = buildProviderSubmissionInput(toTask(current));
        const inputFingerprint = await sha256Json(providerInput.input);
        const attemptId = this.uuid();
        const submissionKey = buildSubmissionKey(current.taskId, attemptId);
        const maxRows = await query<{ maxNumber: number | string | null }[]>`
          SELECT COALESCE(MAX(number), 0) AS "maxNumber"
          FROM generation_attempts
          WHERE task_id = ${current.taskId}
        `;
        const attemptNumber = Number(maxRows[0]?.maxNumber ?? 0) + 1;
        const inserted = await query.unsafe<AttemptRow[]>(
          `INSERT INTO generation_attempts (
             id, task_id, number, submission_key, provider, provider_model,
             provider_endpoint, input_fingerprint, status, provider_deadline_at,
             poll_count, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'prepared',
                     NOW() + ($9 * INTERVAL '1 millisecond'), 0, NOW(), NOW())
           ON CONFLICT (task_id, number) DO NOTHING
           RETURNING ${ATTEMPT_COLUMNS}`,
          [
            attemptId,
            current.taskId,
            attemptNumber,
            submissionKey,
            lane.provider,
            lane.providerModel,
            providerInput.endpoint,
            inputFingerprint,
            lane.providerDeadlineMs,
          ],
        );
        if (!inserted[0]) throw storeError("workflow_attempt_conflict");
        await query`
          UPDATE generation_tasks
          SET execution_phase = 'waiting_lane', updated_at = NOW()
          WHERE id = ${current.taskId}
            AND execution_engine = 'cloudflare_workflow'
            AND status IN ('awaiting_submission', 'queued', 'running')
        `;
        return toAttempt(inserted[0]);
      }),
    );
  }

  async acquireLane(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    waitNumber: number,
  ): Promise<LaneDecision> {
    const lane = resolveProviderLane(task.provider, task.providerModel, task.requestPayload);
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        await query`SELECT pg_advisory_xact_lock(hashtext(${lane.laneKey})::bigint)`;
        await query`
          DELETE FROM generation_lane_leases
          WHERE lane_key = ${lane.laneKey} AND expires_at <= NOW()
        `;

        const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
        const currentAttempt = assertAttempt(
          await selectAttempt(query, current.taskId, attempt.attemptId, true),
        );
        if (
          isCancellationRequested(current) ||
          !canRecoverAttempt(current, currentAttempt.status)
        ) {
          return { kind: "cancelled" };
        }

        const existingRows = await query.unsafe<LeaseRow[]>(
          `SELECT ${LEASE_COLUMNS} FROM generation_lane_leases
           WHERE attempt_id = $1 FOR UPDATE`,
          [currentAttempt.attemptId],
        );
        const existing = existingRows[0];
        if (existing) {
          if (existing.laneKey !== lane.laneKey) throw storeError("lane_identity_conflict");
          const renewed = await query.unsafe<LeaseRow[]>(
            `UPDATE generation_lane_leases
             SET expires_at = NOW() + ($1 * INTERVAL '1 millisecond'), updated_at = NOW()
             WHERE attempt_id = $2 AND lane_key = $3 AND lease_token = $4
             RETURNING ${LEASE_COLUMNS}`,
            [lane.leaseDurationMs, currentAttempt.attemptId, lane.laneKey, existing.leaseToken],
          );
          if (!renewed[0]) throw storeError("lane_lease_lost");
          return { kind: "renewed", lease: toLease(renewed[0]) };
        }

        const earlierRows = await query<{ taskId: string }[]>`
          SELECT candidate.id AS "taskId"
          FROM generation_tasks AS candidate
          WHERE candidate.execution_engine = 'cloudflare_workflow'
            AND candidate.status = 'queued'
            AND candidate.execution_phase = 'waiting_lane'
            AND candidate.deleted_at IS NULL
            AND candidate.cancellation_requested_at IS NULL
            AND candidate.provider = ${lane.provider}
            AND candidate.id <> ${current.taskId}
            AND (
              candidate.priority < ${current.priority}
              OR (
                candidate.priority = ${current.priority}
                AND (
                  candidate.created_at < ${current.createdAt}
                  OR (candidate.created_at = ${current.createdAt} AND candidate.id < ${current.taskId})
                )
              )
            )
            AND EXISTS (
              SELECT 1 FROM generation_attempts AS candidate_attempt
              WHERE candidate_attempt.task_id = candidate.id
                AND candidate_attempt.status NOT IN ('succeeded', 'failed', 'cancelled')
            )
            AND NOT EXISTS (
              SELECT 1
              FROM generation_attempts AS candidate_attempt
              JOIN generation_lane_leases AS candidate_lease
                ON candidate_lease.attempt_id = candidate_attempt.id
              WHERE candidate_attempt.task_id = candidate.id
                AND candidate_attempt.status NOT IN ('succeeded', 'failed', 'cancelled')
                AND candidate_lease.lane_key = ${lane.laneKey}
                AND candidate_lease.expires_at > NOW()
            )
          ORDER BY candidate.priority ASC, candidate.created_at ASC, candidate.id ASC
          LIMIT 1
        `;
        if (earlierRows[0]) {
          return this.waitDecision(current.taskId, currentAttempt.attemptId, waitNumber, lane);
        }

        const countRows = await query<{ activeLeaseCount: number | string }[]>`
          SELECT COUNT(*)::int AS "activeLeaseCount"
          FROM generation_lane_leases
          WHERE lane_key = ${lane.laneKey} AND expires_at > NOW()
        `;
        if (Number(countRows[0]?.activeLeaseCount ?? 0) >= lane.maxActiveAttempts) {
          return this.waitDecision(current.taskId, currentAttempt.attemptId, waitNumber, lane);
        }

        const inserted = await query.unsafe<LeaseRow[]>(
          `INSERT INTO generation_lane_leases
             (id, lane_key, task_id, attempt_id, lease_token, expires_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5,
                   NOW() + ($6 * INTERVAL '1 millisecond'), NOW(), NOW())
           RETURNING ${LEASE_COLUMNS}`,
          [
            this.uuid(),
            lane.laneKey,
            current.taskId,
            currentAttempt.attemptId,
            this.uuid(),
            lane.leaseDurationMs,
          ],
        );
        if (!inserted[0]) throw storeError("lane_lease_conflict");
        return { kind: "acquired", lease: toLease(inserted[0]) };
      }),
    );
  }

  async markRunning(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
  ): Promise<WorkflowTaskRecord> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
        const currentAttempt = assertAttempt(
          await selectAttempt(query, current.taskId, attempt.attemptId, true),
        );
        if (
          isTerminalTask(current.status) ||
          current.cancellationRequestedAt !== null ||
          current.deletedAt !== null
        ) {
          return toTask(current);
        }
        const { providerDeadlineMs } = resolveProviderLane(
          current.provider,
          current.providerModel,
          current.requestPayload,
        );
        if (current.status === "running") {
          await activeAttemptWrite(
            query,
            currentAttempt.attemptId,
            current.taskId,
            providerDeadlineMs,
          );
          return toTask(current);
        }
        if (current.status !== "queued" || current.stateVersion !== task.stateVersion) {
          throw storeError("workflow_state_version_conflict");
        }

        await activeAttemptWrite(
          query,
          currentAttempt.attemptId,
          current.taskId,
          providerDeadlineMs,
        );
        const updated = await query.unsafe<TaskRow[]>(
          `UPDATE generation_tasks
           SET status = 'running', execution_phase = 'submitting',
               started_at = COALESCE(started_at, NOW()),
               state_version = state_version + 1, updated_at = NOW()
           WHERE id = $1 AND execution_engine = 'cloudflare_workflow'
             AND status = 'queued' AND state_version = $2
             AND cancellation_requested_at IS NULL
           RETURNING ${TASK_COLUMNS}`,
          [current.taskId, task.stateVersion],
        );
        if (!updated[0]) throw storeError("workflow_state_version_conflict");
        return toTask(updated[0]);
      }),
    );
  }

  async recordSubmissionAccepted(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    providerRequestId: string,
  ): Promise<PreparedAttempt> {
    if (typeof providerRequestId !== "string" || providerRequestId.trim().length === 0) {
      throw storeError("invalid_provider_request_id");
    }
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
        const currentAttempt = assertAttempt(
          await selectAttempt(query, current.taskId, attempt.attemptId, true),
        );
        const identities = [
          current.providerRequestId,
          currentAttempt.providerRequestId,
          currentAttempt.callbackRequestId,
        ];
        if (identities.some((id) => id !== null && id !== providerRequestId)) {
          throw storeError("provider_request_identity_conflict");
        }
        if (currentAttempt.providerRequestId === providerRequestId) {
          if (canRecoverAttempt(current, currentAttempt.status)) {
            await query`
              UPDATE generation_tasks
              SET provider_request_id = ${providerRequestId},
                  execution_phase = 'waiting_provider', updated_at = NOW()
              WHERE id = ${current.taskId}
                AND execution_engine = 'cloudflare_workflow'
            `;
          }
          return toAttempt(currentAttempt);
        }
        if (!canRecoverAttempt(current, currentAttempt.status)) {
          throw storeError("provider_submission_after_terminal");
        }
        if (
          !["submitting", "submission_unknown", "submitted", "waiting_provider"].includes(
            currentAttempt.status,
          )
        ) {
          throw storeError("provider_submission_state_conflict");
        }

        const updatedAttempt = await query.unsafe<AttemptRow[]>(
          `UPDATE generation_attempts
           SET provider_request_id = $1, status = 'waiting_provider', updated_at = NOW()
           WHERE id = $2 AND task_id = $3 AND provider_request_id IS NULL
             AND status = $4
           RETURNING ${ATTEMPT_COLUMNS}`,
          [providerRequestId, currentAttempt.attemptId, current.taskId, currentAttempt.status],
        );
        if (!updatedAttempt[0]) throw storeError("provider_request_identity_conflict");
        await query`
          UPDATE generation_tasks
          SET provider_request_id = ${providerRequestId},
              execution_phase = 'waiting_provider', updated_at = NOW()
          WHERE id = ${current.taskId}
            AND execution_engine = 'cloudflare_workflow'
        `;
        return toAttempt(updatedAttempt[0]);
      }),
    );
  }

  async markSubmissionUnknown(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    _reason: string,
  ): Promise<void> {
    await this.withClient((client) =>
      this.transaction(client, async (query) => {
        const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
        const currentAttempt = assertAttempt(
          await selectAttempt(query, current.taskId, attempt.attemptId, true),
        );
        if (isTerminalTask(current.status) || isTerminalAttempt(currentAttempt.status)) return;
        if (currentAttempt.providerRequestId !== null) return;
        await query`
          UPDATE generation_attempts
          SET status = 'submission_unknown', recovery_pending = TRUE,
              error_code = 'provider_submission_unknown',
              error_message = 'provider submission outcome is unknown', updated_at = NOW()
          WHERE id = ${currentAttempt.attemptId}
            AND task_id = ${current.taskId}
            AND provider_request_id IS NULL
            AND status NOT IN ('succeeded', 'failed', 'cancelled')
        `;
        await query`
          UPDATE generation_tasks
          SET execution_phase = 'submission_unknown', updated_at = NOW()
          WHERE id = ${current.taskId}
            AND execution_engine = 'cloudflare_workflow'
            AND status NOT IN ('succeeded', 'failed', 'cancelled')
            AND provider_request_id IS NULL
        `;
      }),
    );
  }

  async preparePoll(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    lease: LaneLease,
    pollNumber: number,
  ): Promise<PollPreparation> {
    if (!Number.isInteger(pollNumber) || pollNumber < 0) throw storeError("invalid_poll_number");
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
        const currentAttempt = assertAttempt(
          await selectAttempt(query, current.taskId, attempt.attemptId, true),
        );
        if (
          isCancellationRequested(current) ||
          !canRecoverAttempt(current, currentAttempt.status)
        ) {
          return { kind: "cancelled", task: toTask(current), attempt: toAttempt(currentAttempt) };
        }

        const nowRows = await query<{ databaseNow: Date | string }[]>`
          SELECT NOW() AS "databaseNow"
        `;
        const databaseNow = toDate(nowRows[0]?.databaseNow ?? "", "invalid_database_time");
        const deadline = toDate(currentAttempt.providerDeadlineAt, "invalid_attempt_deadline");
        const lateDelivery = isRecoverableDeliveryTimeout(current);
        if (!lateDelivery && databaseNow.getTime() >= deadline.getTime()) {
          return {
            kind: "deadline_exceeded",
            task: toTask(current),
            attempt: toAttempt(currentAttempt),
          };
        }
        if (
          currentAttempt.providerRequestId === null ||
          !["submitted", "waiting_provider"].includes(currentAttempt.status)
        ) {
          throw storeError("provider_poll_state_conflict");
        }

        const updatedAttempt = await query.unsafe<AttemptRow[]>(
          `UPDATE generation_attempts
           SET poll_count = GREATEST(poll_count, $1), status = 'waiting_provider', updated_at = NOW()
           WHERE id = $2 AND task_id = $3 AND status = $4
           RETURNING ${ATTEMPT_COLUMNS}`,
          [pollNumber + 1, currentAttempt.attemptId, current.taskId, currentAttempt.status],
        );
        if (!updatedAttempt[0]) throw storeError("provider_poll_state_conflict");
        const lane = resolveProviderLane(
          current.provider,
          current.providerModel,
          current.requestPayload,
        );
        if (lease.attemptId !== currentAttempt.attemptId || lease.laneKey !== lane.laneKey) {
          throw storeError("lane_lease_identity_conflict");
        }
        const renewedLease = await query.unsafe<LeaseRow[]>(
          `UPDATE generation_lane_leases
           SET expires_at = NOW() + ($1 * INTERVAL '1 millisecond'), updated_at = NOW()
           WHERE attempt_id = $2 AND lane_key = $3 AND lease_token = $4 AND expires_at > NOW()
           RETURNING ${LEASE_COLUMNS}`,
          [lane.leaseDurationMs, lease.attemptId, lease.laneKey, lease.leaseToken],
        );
        if (!renewedLease[0]) throw storeError("lane_lease_lost");
        return {
          kind: "continue",
          task: toTask(current),
          attempt: toAttempt(updatedAttempt[0]),
          lease: toLease(renewedLease[0]),
        };
      }),
    );
  }

  async releaseLane(lease: LaneLease): Promise<void> {
    await this.withClient(async (client) => {
      await queryExecutor(client)`
        DELETE FROM generation_lane_leases
        WHERE attempt_id = ${lease.attemptId} AND lease_token = ${lease.leaseToken}
      `;
    });
  }
}
