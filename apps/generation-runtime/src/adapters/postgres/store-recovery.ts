import type { PreparedAttempt, ProviderOutput, WorkflowTaskRecord } from "../../workflow/contracts";
import { isRecoverableDeliveryTimeout } from "../../workflow/delivery-policy";
import {
  assertAttempt,
  assertWorkflowTask,
  isTerminalAttempt,
  isTerminalTask,
  storeError,
  type TaskRow,
} from "./store-codec";
import {
  type QueryExecutor,
  selectAttempt,
  selectLatestAttempt,
  selectTask,
} from "./store-queries";

export function canRecoverTask(task: TaskRow): boolean {
  if (task.deletedAt !== null || task.cancellationRequestedAt !== null) return false;
  return !isTerminalTask(task.status) || isRecoverableDeliveryTimeout(task);
}

export function canRecoverAttempt(task: TaskRow, status: string): boolean {
  return canRecoverTask(task) && !isTerminalAttempt(status);
}

export async function recordProviderOutputs(
  query: QueryExecutor,
  task: WorkflowTaskRecord,
  attempt: PreparedAttempt,
  outputs: readonly ProviderOutput[],
): Promise<void> {
  if (!Array.isArray(outputs) || outputs.length === 0) {
    throw storeError("invalid_provider_outputs");
  }
  const current = assertWorkflowTask(await selectTask(query, task.taskId, true));
  const currentAttempt = assertAttempt(
    await selectAttempt(query, task.taskId, attempt.attemptId, true),
  );
  if (!canRecoverAttempt(current, currentAttempt.status)) return;
  await query.unsafe(
    `UPDATE generation_attempts
     SET provider_outputs = COALESCE(provider_outputs, $1::jsonb),
         recovery_pending = FALSE, updated_at = NOW()
     WHERE id = $2 AND task_id = $3`,
    [query.json(outputs), attempt.attemptId, task.taskId],
  );
  await query`
    UPDATE generation_tasks SET execution_phase = 'materializing', updated_at = NOW()
    WHERE id = ${task.taskId}
  `;
}

export async function markPhase(
  query: QueryExecutor,
  taskId: string,
  attemptId: string,
  phase: "materializing" | "finalizing",
): Promise<void> {
  const task = assertWorkflowTask(await selectTask(query, taskId, true));
  const attempt = assertAttempt(await selectAttempt(query, taskId, attemptId, true));
  if (!canRecoverAttempt(task, attempt.status)) return;
  await query`
    UPDATE generation_tasks SET execution_phase = ${phase}, updated_at = NOW()
    WHERE id = ${taskId}
  `;
}

export async function deferRecovery(
  query: QueryExecutor,
  taskId: string,
  errorCode: string,
  _errorMessage: string,
): Promise<void> {
  const task = assertWorkflowTask(await selectTask(query, taskId, true));
  if (!canRecoverTask(task)) return;
  const attempt = await selectLatestAttempt(query, taskId, true);
  if (!attempt || !canRecoverAttempt(task, attempt.status)) return;
  const safeCode = /^[a-z][a-z0-9_]{0,99}$/.test(errorCode)
    ? errorCode
    : "generation_recovery_pending";
  await query`
    UPDATE generation_attempts
    SET recovery_pending = TRUE, error_code = ${safeCode},
        error_message = 'generation recovery pending', updated_at = NOW()
    WHERE id = ${attempt.attemptId} AND task_id = ${taskId}
  `;
}
