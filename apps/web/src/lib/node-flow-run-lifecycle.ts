import type { NodeFlowDocument, NodeFlowRunRecord } from "@repo/shared";
import { getNodeFlowErrorKey } from "./generation-preparation-error";
import { getNodeFlowRun } from "./node-flow";
import { getNodeFlowResultCount } from "./node-flow-results";

export { getNodeFlowErrorKey };

/**
 * GN10–GN12: one presentation contract for a node's latest generation run.
 *
 * The document stores a run's raw server state (`submitting` … `cancelled`). The canvas needs a
 * smaller, user-facing vocabulary on top of it:
 *
 * - `partial` is a succeeded run that returned fewer results than requested (e.g. 3 of 4 images);
 *   the returned results stay on the canvas and a retry creates a new run.
 * - `cancelling` is a queued/running run whose cancel request the server already accepted; it is
 *   still active until the server reports a terminal state.
 * - `failed` also covers a "succeeded" task with no usable results, because showing "Complete"
 *   with nothing on the node is misleading.
 */
export type NodeFlowRunLifecycleKind =
  | "idle"
  | "submitting"
  | "unknown"
  | "queued"
  | "running"
  | "cancelling"
  | "succeeded"
  | "partial"
  | "failed"
  | "cancelled";

export interface NodeFlowRunLifecycle {
  run: NodeFlowRunRecord | null;
  kind: NodeFlowRunLifecycleKind;
  /** i18n key under the nodeFlow namespace; null when no status copy should be rendered. */
  labelKey: string | null;
  active: boolean;
  canCancel: boolean;
  /** Retry is possible as a fresh run; the composer decides the button copy via its own allowlist. */
  canRetry: boolean;
  requestedCount: number;
  /** Results returned by the latest run. */
  resultCount: number;
  /** Every distinct successful result the node still owns (this run, earlier runs, history). */
  retainedCount: number;
  partial: boolean;
  error: string | null;
  errorCode: string | null;
}

/** Number of outputs a run asked the provider for (video runs are always single-output). */
export function getNodeFlowRunRequestedCount(run: NodeFlowRunRecord): number {
  if (run.request.kind === "video") return 1;
  return run.request.input.numberOfImages ?? 1;
}

function idleLifecycle(retainedCount: number): NodeFlowRunLifecycle {
  return {
    run: null,
    kind: "idle",
    labelKey: null,
    active: false,
    canCancel: false,
    canRetry: false,
    requestedCount: 0,
    resultCount: 0,
    retainedCount,
    partial: false,
    error: null,
    errorCode: null,
  };
}

export function getNodeFlowRunLifecycle(
  document: NodeFlowDocument,
  nodeId: string,
): NodeFlowRunLifecycle {
  const run = getNodeFlowRun(document, nodeId) ?? null;
  const retainedCount = getNodeFlowResultCount(document, nodeId);
  if (!run) return idleLifecycle(retainedCount);
  const requestedCount = getNodeFlowRunRequestedCount(run);
  const resultCount = run.results.length;
  const base = {
    run,
    requestedCount,
    resultCount,
    retainedCount,
    partial: false,
    error: run.error ?? null,
    errorCode: run.errorCode ?? null,
  };
  switch (run.status) {
    case "submitting":
      return {
        ...base,
        kind: "submitting",
        labelKey: "status.submitting",
        active: true,
        canCancel: false,
        canRetry: false,
      };
    case "unknown":
      return {
        ...base,
        kind: "unknown",
        labelKey: "status.unknown",
        active: true,
        canCancel: false,
        canRetry: true,
      };
    case "queued":
    case "running":
      if (run.cancelRequestedAt)
        return {
          ...base,
          kind: "cancelling",
          labelKey: "status.cancelling",
          active: true,
          canCancel: false,
          canRetry: false,
        };
      return {
        ...base,
        kind: run.status,
        labelKey: `status.${run.status}`,
        active: true,
        canCancel: true,
        canRetry: false,
      };
    case "failed":
      return {
        ...base,
        kind: "failed",
        labelKey: "status.failed",
        active: false,
        canCancel: false,
        canRetry: true,
      };
    case "cancelled":
      return {
        ...base,
        kind: "cancelled",
        labelKey: "status.cancelled",
        active: false,
        canCancel: false,
        canRetry: true,
      };
    case "succeeded": {
      if (resultCount === 0)
        return {
          ...base,
          kind: "failed",
          labelKey: "status.emptyResult",
          active: false,
          canCancel: false,
          canRetry: true,
        };
      if (resultCount < requestedCount)
        return {
          ...base,
          kind: "partial",
          labelKey: "status.partial",
          active: false,
          canCancel: false,
          canRetry: true,
          partial: true,
        };
      return {
        ...base,
        kind: "succeeded",
        labelKey: null,
        active: false,
        canCancel: false,
        canRetry: true,
      };
    }
  }
}

/**
 * Records that the server accepted a cancel request. Terminal server updates drop this marker via
 * `applyNodeFlowTask`, so the persisted document never claims a finished run is still cancelling.
 */
export function markNodeFlowRunCancelRequested(
  document: NodeFlowDocument,
  runId: string,
  requestedAt: string,
): NodeFlowDocument {
  let changed = false;
  const runs = document.runs.map((run) => {
    if (
      run.id !== runId ||
      run.cancelRequestedAt !== undefined ||
      (run.status !== "queued" && run.status !== "running")
    )
      return run;
    changed = true;
    return { ...run, cancelRequestedAt: requestedAt };
  });
  return changed ? { ...document, runs } : document;
}
