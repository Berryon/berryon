import type { PostgresClient } from "../../outbox/repository";
import type { AttemptRow, TaskRow } from "./store-codec";

export type QueryExecutor = {
  json: PostgresClient["json"];
  <T extends readonly (object | undefined)[] = Array<Record<string, unknown>>>(
    template: TemplateStringsArray,
    ...parameters: readonly unknown[]
  ): Promise<T>;
  unsafe<T extends readonly (object | undefined)[] = Array<Record<string, unknown>>>(
    query: string,
    parameters?: readonly unknown[],
  ): Promise<T>;
};

export const TASK_COLUMNS = `
  id AS "taskId", status, provider, provider_model AS "providerModel",
  request_payload AS "requestPayload", state_version AS "stateVersion",
  cancellation_requested_at AS "cancellationRequestedAt",
  provider_request_id AS "providerRequestId", priority, created_at AS "createdAt",
  type, execution_phase AS "executionPhase",
  credits_reservation_status AS "creditsReservationStatus", error_code AS "errorCode",
  deleted_at AS "deletedAt"
`;

export const ATTEMPT_COLUMNS = `
  id AS "attemptId", task_id AS "taskId", number AS "attemptNumber",
  submission_key AS "submissionKey", provider, provider_model AS "providerModel",
  provider_endpoint AS "providerEndpoint", input_fingerprint AS "inputFingerprint",
  status, provider_request_id AS "providerRequestId",
  provider_deadline_at AS "providerDeadlineAt", poll_count AS "pollCount",
  callback_request_id AS "callbackRequestId", provider_outputs AS "providerOutputs",
  recovery_pending AS "recoveryPending", started_at AS "startedAt"
`;

export const LEASE_COLUMNS = `
  lane_key AS "laneKey", task_id AS "taskId", attempt_id AS "attemptId",
  lease_token AS "leaseToken", expires_at AS "expiresAt"
`;

export function queryExecutor(value: unknown): QueryExecutor {
  return value as QueryExecutor;
}

export async function selectTask(
  query: QueryExecutor,
  taskId: string,
  lock: boolean,
): Promise<TaskRow | null> {
  const rows = await query.unsafe<TaskRow[]>(
    `SELECT ${TASK_COLUMNS} FROM generation_tasks
     WHERE id = $1 AND execution_engine = 'cloudflare_workflow'${lock ? " FOR UPDATE" : ""}`,
    [taskId],
  );
  return rows[0] ?? null;
}

export async function selectAttempt(
  query: QueryExecutor,
  taskId: string,
  attemptId: string,
  lock: boolean,
): Promise<AttemptRow | null> {
  const rows = await query.unsafe<AttemptRow[]>(
    `SELECT ${ATTEMPT_COLUMNS} FROM generation_attempts
     WHERE id = $1 AND task_id = $2${lock ? " FOR UPDATE" : ""}`,
    [attemptId, taskId],
  );
  return rows[0] ?? null;
}

export async function selectActiveAttempt(
  query: QueryExecutor,
  taskId: string,
): Promise<AttemptRow | null> {
  const rows = await query.unsafe<AttemptRow[]>(
    `SELECT ${ATTEMPT_COLUMNS} FROM generation_attempts
     WHERE task_id = $1 AND status NOT IN ('succeeded', 'failed', 'cancelled')
     ORDER BY number DESC LIMIT 1 FOR UPDATE`,
    [taskId],
  );
  return rows[0] ?? null;
}

export async function selectLatestAttempt(
  query: QueryExecutor,
  taskId: string,
  lock = false,
): Promise<AttemptRow | null> {
  const rows = await query.unsafe<AttemptRow[]>(
    `SELECT ${ATTEMPT_COLUMNS} FROM generation_attempts
     WHERE task_id = $1 ORDER BY number DESC LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [taskId],
  );
  return rows[0] ?? null;
}

export function createClientCloser(client: PostgresClient): () => Promise<void> {
  return async () => {
    try {
      await client.end({ timeout: 1 });
    } catch {
      // Preserve the method's result when cleanup races the Worker shutdown.
    }
  };
}
