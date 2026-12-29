import { type FlowRunView, flowRunActive } from "@repo/shared";
import type { NodeFlowActivity } from "@/components/node-flow/node-flow-run-status";

const STEP_ACTIVITY: Partial<Record<FlowRunView["steps"][number]["phase"], NodeFlowActivity>> = {
  waiting: "queued",
  prepared: "queued",
  admitted: "running",
  failed: "failed",
  blocked: "notStarted",
  cancelled: "notStarted",
};

export function getNodeFlowActivity(
  nodeId: string,
  work: {
    uploadingNodeId: string | undefined;
    submittingNodeIds: Iterable<string>;
    serverRuns: readonly FlowRunView[];
    changedNodeIds?: ReadonlySet<string>;
  },
): NodeFlowActivity | null {
  if (work.uploadingNodeId === nodeId) return "uploading";
  for (const id of work.submittingNodeIds) if (id === nodeId) return "running";
  const found = work.serverRuns.flatMap((run) => {
    const step = flowRunActive(run) && run.steps.find((candidate) => candidate.nodeId === nodeId);
    return (step && STEP_ACTIVITY[step.phase]) || [];
  });
  const busy = found.find((item) => item === "running") ?? found.find((item) => item === "queued");
  if (busy || work.changedNodeIds?.has(nodeId)) return busy ?? null;
  return found[0] ?? null;
}
