import type { GenerationTaskSummary } from "@repo/shared";

/**
 * User-visible result of asking the server to cancel one paid generation run.
 * `"failed"` means the cancel request itself did not complete; the other values are
 * derived from the server-authoritative task list response.
 */
export type NodeFlowCancelOutcome = "cancelled" | "requested" | "unavailable" | "failed";
export type NodeFlowCancelServerOutcome = Exclude<NodeFlowCancelOutcome, "failed">;

type NodeFlowCancelTask = Pick<GenerationTaskSummary, "id" | "status">;

const CANCELLABLE_TASK_STATUSES = new Set<NodeFlowCancelTask["status"]>([
  "awaiting_submission",
  "queued",
  "running",
]);

/**
 * The cancel route only returns tasks it actually changed, so the response is the
 * single source of truth for what happened:
 *
 * - `cancelled`: the server already reached the terminal cancelled state (legacy
 *   tasks, queued Workflow tasks, or stale `submission_unknown` runs). A credit
 *   refund may have happened server-side; the caller refreshes the balance.
 * - `requested`: the task is still in flight. The server recorded the request
 *   (or already had `cancellationRequestedAt`) and the provider/worker decides the
 *   final state later. Never treat this as a terminal cancelled result or refund.
 * - `unavailable`: the response has no task for this id, so the server did not
 *   change anything (already terminal, not cancellable yet, or not owned by us).
 */
export function interpretNodeFlowCancelTasks(
  tasks: readonly NodeFlowCancelTask[],
  taskId: string,
): NodeFlowCancelServerOutcome {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return "unavailable";
  if (task.status === "cancelled") return "cancelled";
  if (CANCELLABLE_TASK_STATUSES.has(task.status)) return "requested";
  return "unavailable";
}
