import type postgres from "postgres";
import {
  PRE_SUBMISSION_FAILURE_MESSAGES,
  type WorkflowFailure,
  type WorkflowOutcome,
} from "../../workflow/contracts";
import {
  getGenerationDeliveryDeadline,
  isRecoverableDeliveryTimeout,
} from "../../workflow/delivery-policy";
import { reconcileAgentOutcomeTx } from "./settlement-agent";
import { refundReservationTx } from "./settlement-credits";
import { usageOperationForTask } from "./settlement-parsing";
import type { SettlementAttemptRow, SettlementTaskRow } from "./settlement-types";

type Transaction = postgres.TransactionSql;
type RecoveryTaskRow = SettlementTaskRow & {
  executionPhase:
    | "dispatching"
    | "waiting_lane"
    | "submitting"
    | "submission_unknown"
    | "waiting_provider"
    | "materializing"
    | "finalizing"
    | null;
  providerRequestId: string | null;
  startedAt: Date | null;
};

export async function lockSettlementTask(
  tx: Transaction,
  taskId: string,
): Promise<RecoveryTaskRow> {
  const [task] = await tx<RecoveryTaskRow[]>`
    SELECT
      id AS "taskId",
      project_id AS "projectId",
      user_id AS "userId",
      type,
      source,
      status,
      request_payload AS "requestPayload",
      provider,
      provider_model AS "providerModel",
      credits_reserved AS "creditsReserved",
      credits_from_daily AS "creditsFromDaily",
      credits_from_subscription AS "creditsFromSubscription",
      credits_from_permanent AS "creditsFromPermanent",
      credits_reservation_status AS "creditsReservationStatus",
      state_version AS "stateVersion",
      execution_phase AS "executionPhase",
      provider_request_id AS "providerRequestId",
      started_at AS "startedAt",
      error_code AS "errorCode",
      deleted_at AS "deletedAt",
      cancellation_requested_at AS "cancellationRequestedAt",
      created_at AS "createdAt"
    FROM generation_tasks
    WHERE id = ${taskId}
      AND execution_engine = 'cloudflare_workflow'
    FOR UPDATE
  `;
  if (!task) throw new Error("Workflow generation task was not found during settlement");
  return task;
}

async function lockActiveAttempt(
  tx: Transaction,
  taskId: string,
): Promise<(SettlementAttemptRow & { hasProviderEvidence: boolean }) | null> {
  const [attempt] = await tx<(SettlementAttemptRow & { hasProviderEvidence: boolean })[]>`
    SELECT
      id AS "attemptId",
      task_id AS "taskId",
      status,
      provider_request_id AS "providerRequestId",
      (callback_request_id IS NOT NULL OR provider_outputs IS NOT NULL) AS "hasProviderEvidence",
      started_at AS "startedAt"
    FROM generation_attempts
    WHERE task_id = ${taskId}
      AND status NOT IN ('succeeded', 'failed', 'cancelled')
    ORDER BY number DESC
    LIMIT 1
    FOR UPDATE
  `;
  return attempt ?? null;
}

async function releaseTaskLanes(tx: Transaction, taskId: string): Promise<void> {
  await tx`DELETE FROM generation_lane_leases WHERE task_id = ${taskId}`;
}

function matchesPreSubmissionFence(
  task: RecoveryTaskRow,
  attempt: Awaited<ReturnType<typeof lockActiveAttempt>>,
  fence: { expectedStateVersion: number; attemptId: string | null },
): boolean {
  return (
    (task.status === "queued" || task.status === "awaiting_submission") &&
    task.stateVersion === fence.expectedStateVersion &&
    (task.executionPhase === "waiting_lane" || task.executionPhase === "dispatching") &&
    task.providerRequestId === null &&
    task.startedAt === null &&
    (attempt
      ? attempt.attemptId === fence.attemptId &&
        attempt.status === "prepared" &&
        attempt.providerRequestId === null &&
        attempt.startedAt === null &&
        !attempt.hasProviderEvidence
      : fence.attemptId === null)
  );
}

export async function settlePreparedFailureTx(
  tx: Transaction,
  input: {
    taskId: string;
    attemptId: string;
    expectedStateVersion: number;
    errorCode: string;
    errorMessage: string;
  },
): Promise<WorkflowOutcome> {
  const task = await lockSettlementTask(tx, input.taskId);
  if (task.status === "succeeded" || task.status === "failed" || task.status === "cancelled") {
    return { taskId: task.taskId, attemptId: input.attemptId, status: task.status };
  }
  const attempt = await lockActiveAttempt(tx, task.taskId);
  // The task lock also fences markRunning: never refund after submission may have started.
  if (!matchesPreSubmissionFence(task, attempt, input)) {
    throw new Error("generation preparation failure settlement rejected: stale_or_started_attempt");
  }
  return settleLockedWorkflowFailureTx(tx, task, attempt, input);
}

export async function settleExhaustedDispatchTx(
  tx: Transaction,
  taskId: string,
): Promise<WorkflowOutcome | null> {
  const task = await lockSettlementTask(tx, taskId);
  const attempt = await lockActiveAttempt(tx, taskId);
  // The task lock fences a late Workflow's markRunning. Once submission may have
  // started, only the existing Workflow recovery can decide whether to refund.
  if (
    task.status === "running" ||
    ((task.status === "queued" || task.status === "awaiting_submission") &&
      (task.providerRequestId !== null ||
        (attempt !== null &&
          (attempt.status !== "prepared" || attempt.providerRequestId !== null))))
  ) {
    return null;
  }
  return settleWorkflowFailureTx(tx, {
    taskId,
    errorCode: "workflow_dispatch_exhausted",
    errorMessage: "The generation task could not start. Please retry.",
  });
}

export async function settleWorkflowFailureTx(
  tx: Transaction,
  input: {
    taskId: string;
    errorCode: string;
    errorMessage: string;
  },
): Promise<WorkflowOutcome> {
  const task = await lockSettlementTask(tx, input.taskId);
  const attempt = await lockActiveAttempt(tx, task.taskId);
  return settleLockedWorkflowFailureTx(tx, task, attempt, input);
}

export async function reconcileWorkflowFailureTx(
  tx: Transaction,
  input: WorkflowFailure,
): Promise<WorkflowOutcome> {
  const task = await lockSettlementTask(tx, input.taskId);
  const attempt = await lockActiveAttempt(tx, task.taskId);
  const lateDelivery = isRecoverableDeliveryTimeout(task);
  if (
    (!lateDelivery || input.beforeSubmission) &&
    (task.status === "succeeded" || task.status === "failed" || task.status === "cancelled")
  ) {
    return {
      taskId: task.taskId,
      status: task.status,
      ...(task.errorCode ? { errorCode: task.errorCode } : {}),
    };
  }
  if (task.cancellationRequestedAt || task.deletedAt) {
    return settleLockedWorkflowFailureTx(tx, task, attempt, input);
  }
  const fence = input.beforeSubmission;
  if (fence && matchesPreSubmissionFence(task, attempt, fence)) {
    // prepareAttempt can fail before inserting a row. Only settle that case if
    // there is no attempt history; a missing active attempt alone is ambiguous.
    if (
      attempt ||
      !(await tx`SELECT 1 FROM generation_attempts WHERE task_id = ${task.taskId} LIMIT 1`).length
    ) {
      return settleLockedWorkflowFailureTx(tx, task, attempt, {
        errorCode: fence.errorCode,
        errorMessage: PRE_SUBMISSION_FAILURE_MESSAGES[fence.errorCode],
      });
    }
  }
  // Persist only a bounded code. Transport messages can contain signed URLs or provider payloads.
  const errorCode = /^[a-zA-Z0-9_]{1,120}$/.test(input.errorCode)
    ? input.errorCode
    : "workflow_recovery_pending";
  if (attempt) {
    await tx`
      UPDATE generation_attempts
      SET recovery_pending = TRUE, error_code = ${errorCode},
          error_message = 'Generation processing was interrupted and will be retried.',
          updated_at = NOW()
      WHERE id = ${attempt.attemptId}
        AND status NOT IN ('succeeded', 'failed', 'cancelled')
    `;
  }
  if (!lateDelivery) {
    await tx`
      UPDATE generation_tasks
      SET error_code = 'workflow_recovery_pending',
          error_message = 'Generation processing was interrupted and will be retried.',
          updated_at = NOW()
      WHERE id = ${task.taskId} AND state_version = ${task.stateVersion}
    `;
  }
  return {
    taskId: task.taskId,
    ...(attempt ? { attemptId: attempt.attemptId } : {}),
    status: "recovery_pending",
    errorCode,
  };
}

export async function settleDeliveryTimeoutTx(
  tx: Transaction,
  taskId: string,
  now: Date,
): Promise<WorkflowOutcome | null> {
  const task = await lockSettlementTask(tx, taskId);
  const attempt = await lockActiveAttempt(tx, taskId);
  if (
    !["awaiting_submission", "queued", "running"].includes(task.status) ||
    getGenerationDeliveryDeadline(task.createdAt, task.type, task.providerModel).getTime() >
      now.getTime()
  ) {
    return null;
  }
  return settleLockedWorkflowFailureTx(
    tx,
    task,
    attempt,
    {
      errorCode: "generation_delivery_timeout",
      errorMessage:
        "Generation is taking longer than expected. Your credits have been refunded. Any result that arrives later will be delivered for free.",
    },
    true,
  );
}

async function settleLockedWorkflowFailureTx(
  tx: Transaction,
  task: RecoveryTaskRow,
  attempt: SettlementAttemptRow | null,
  input: { errorCode: string; errorMessage: string },
  deliveryTimeout = false,
): Promise<WorkflowOutcome> {
  if (task.status === "succeeded" || task.status === "failed" || task.status === "cancelled") {
    await releaseTaskLanes(tx, task.taskId);
    return {
      taskId: task.taskId,
      status: task.status,
      ...(attempt ? { attemptId: attempt.attemptId } : {}),
    };
  }
  const errorCode = input.errorCode.slice(0, 120);
  const errorMessage = input.errorMessage.slice(0, 1_000);

  if (
    !deliveryTimeout &&
    !task.cancellationRequestedAt &&
    !task.deletedAt &&
    (task.executionPhase === "submission_unknown" ||
      (task.executionPhase === "submitting" &&
        !task.providerRequestId &&
        !attempt?.providerRequestId))
  ) {
    if (attempt) {
      await tx`
        UPDATE generation_attempts
        SET status = 'submission_unknown',
            error_code = 'provider_submission_unknown',
            error_message = 'provider submission outcome is unknown',
            updated_at = NOW()
        WHERE id = ${attempt.attemptId}
          AND status NOT IN ('succeeded', 'failed', 'cancelled')
      `;
    }
    const updated = await tx<{ id: string }[]>`
      UPDATE generation_tasks
      SET execution_phase = 'submission_unknown',
          error_code = 'provider_submission_unknown',
          error_message = 'Provider submission outcome is unknown. Please wait before retrying.',
          updated_at = NOW()
      WHERE id = ${task.taskId}
        AND status IN ('awaiting_submission', 'queued', 'running')
        AND state_version = ${task.stateVersion}
      RETURNING id
    `;
    if (updated.length !== 1) {
      throw new Error("generation submission-unknown settlement lost its fence");
    }
    await releaseTaskLanes(tx, task.taskId);
    return {
      taskId: task.taskId,
      status: "submission_unknown",
      ...(attempt ? { attemptId: attempt.attemptId } : {}),
      errorCode: "provider_submission_unknown",
    };
  }

  if (task.cancellationRequestedAt || task.deletedAt) {
    const updated = await tx<{ id: string }[]>`
      UPDATE generation_tasks
      SET status = 'cancelled',
          execution_phase = NULL,
          state_version = state_version + 1,
          finished_at = COALESCE(finished_at, NOW()),
          updated_at = NOW()
      WHERE id = ${task.taskId}
        AND status IN ('awaiting_submission', 'queued', 'running')
        AND state_version = ${task.stateVersion}
      RETURNING id
    `;
    if (updated.length !== 1) {
      throw new Error("generation cancellation recovery lost its fence");
    }
    if (attempt) {
      await tx`
        UPDATE generation_attempts
        SET status = 'cancelled',
            recovery_pending = FALSE,
            finished_at = COALESCE(finished_at, NOW()),
            updated_at = NOW()
        WHERE id = ${attempt.attemptId}
          AND status NOT IN ('succeeded', 'failed', 'cancelled')
      `;
    }
    await releaseTaskLanes(tx, task.taskId);
    await refundReservationTx(tx, task, "task_cancelled");
    await reconcileAgentOutcomeTx(tx, task, "cancelled", null);
    return {
      taskId: task.taskId,
      status: "cancelled",
      ...(attempt ? { attemptId: attempt.attemptId } : {}),
    };
  }

  const updated = await tx<{ id: string }[]>`
    UPDATE generation_tasks
    SET status = 'failed',
        execution_phase = CASE WHEN ${deliveryTimeout} THEN execution_phase ELSE NULL END,
        state_version = state_version + 1,
        provider_request_id = COALESCE(${attempt?.providerRequestId ?? null}, provider_request_id),
        error_code = ${errorCode},
        error_message = ${errorMessage},
        finished_at = NOW(),
        updated_at = NOW()
    WHERE id = ${task.taskId}
      AND status IN ('awaiting_submission', 'queued', 'running')
      AND state_version = ${task.stateVersion}
    RETURNING id
  `;
  if (updated.length !== 1) {
    throw new Error("generation workflow failure settlement lost its fence");
  }
  if (attempt) {
    if (deliveryTimeout) {
      await tx`
        UPDATE generation_attempts
        SET recovery_pending = TRUE, updated_at = NOW()
        WHERE id = ${attempt.attemptId}
          AND status NOT IN ('succeeded', 'failed', 'cancelled')
      `;
    } else {
      await tx`
        UPDATE generation_attempts
        SET status = 'failed', recovery_pending = FALSE,
            error_code = ${errorCode}, error_message = ${errorMessage},
            finished_at = NOW(), updated_at = NOW()
        WHERE id = ${attempt.attemptId}
          AND status NOT IN ('succeeded', 'failed', 'cancelled')
      `;
    }
  }
  await releaseTaskLanes(tx, task.taskId);
  await refundReservationTx(tx, task, "task_failed");
  if (!deliveryTimeout)
    await tx`
    INSERT INTO ai_usage_history (
      user_id, project_id, operation, model, provider, credits_charged,
      duration_ms, success, error_code, error_message
    )
    VALUES (
      ${task.userId}, ${task.projectId}, ${usageOperationForTask(task)},
      ${task.providerModel}, ${task.provider}, 0,
      GREATEST(
        0,
        EXTRACT(EPOCH FROM (NOW() - COALESCE(${attempt?.startedAt ?? null}, ${task.createdAt}))) * 1000
      )::int,
      FALSE, ${errorCode}, ${errorMessage}
    )
  `;
  await reconcileAgentOutcomeTx(tx, task, "failed", errorMessage);
  return {
    taskId: task.taskId,
    status: "failed",
    ...(attempt ? { attemptId: attempt.attemptId } : {}),
    errorCode,
  };
}
