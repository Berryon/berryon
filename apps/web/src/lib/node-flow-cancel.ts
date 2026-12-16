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
 * The route response determines the outcome. `cancelled` is terminal and prompts a balance refresh.
 * `requested` remains active until the provider or worker decides the outcome. A missing task
 * means `unavailable`, with no server-side change.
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
