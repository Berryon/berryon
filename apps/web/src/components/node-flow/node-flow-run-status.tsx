import { useTranslation } from "react-i18next";
import { Shimmer } from "@/components/ui/shimmer";
import {
  getNodeFlowErrorKey,
  type NodeFlowRunLifecycle,
  type NodeFlowRunLifecycleKind,
} from "@/lib/node-flow-run-lifecycle";

// Only work that is actually in flight gets the shimmer; `unknown` and `cancelling` are settling
// states that must read as calm because the client is waiting on the server either way.
const SHIMMER_KINDS: ReadonlySet<NodeFlowRunLifecycleKind> = new Set([
  "submitting",
  "queued",
  "running",
]);

function resolveStatusTooltip(
  lifecycle: NodeFlowRunLifecycle,
  t: (key: string) => string,
): string | undefined {
  if (lifecycle.kind === "cancelled") {
    return t("errors.cancelled");
  }
  if (lifecycle.errorCode) {
    return t(getNodeFlowErrorKey(lifecycle.errorCode));
  }
  if (lifecycle.kind === "failed") {
    return lifecycle.labelKey === "status.emptyResult"
      ? t("status.emptyResult")
      : t("errors.failed");
  }
  return undefined;
}

/**
 * Canvas status chip for a node's latest run. Pure presentation: every decision (copy key,
 * activity, partial counts) comes from `getNodeFlowRunLifecycle`, so the chip cannot drift from the
 * composer. Rendered for every non-idle/non-succeeded kind, including failures, so a reopened
 * canvas still explains what happened to the node.
 */
export function NodeFlowRunStatus({ lifecycle }: { lifecycle: NodeFlowRunLifecycle }) {
  const { t } = useTranslation("nodeFlow");
  if (!lifecycle.labelKey) return null;
  return (
    <div
      className="nf-node-status"
      aria-live="polite"
      data-run-status={lifecycle.kind}
      data-run-result-count={lifecycle.resultCount}
      data-run-requested-count={lifecycle.requestedCount}
      data-run-partial={lifecycle.partial ? "true" : undefined}
      data-run-cancel-requested={lifecycle.kind === "cancelling" ? "true" : undefined}
      title={resolveStatusTooltip(lifecycle, t)}
    >
      <Shimmer active={SHIMMER_KINDS.has(lifecycle.kind)}>
        {t(lifecycle.labelKey)}
        {lifecycle.partial && (
          <>
            {" · "}
            <span className="nf-node-status-partial-count">
              {t("status.partialCount", {
                count: lifecycle.resultCount,
                requested: lifecycle.requestedCount,
              })}
            </span>
          </>
        )}
      </Shimmer>
    </div>
  );
}
