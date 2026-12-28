import { type FlowRunView, flowRunActive } from "@repo/shared";
import type { NodeFlowActivity } from "@/components/node-flow/node-flow-run-status";

export function getNodeFlowActivity(
  nodeId: string,
  work: {
    uploadingNodeId: string | undefined;
    submittingNodeIds: Iterable<string>;
    serverRuns: readonly FlowRunView[];
  },
): NodeFlowActivity | null {
  if (work.uploadingNodeId === nodeId) return "uploading";
  for (const id of work.submittingNodeIds) if (id === nodeId) return "running";
  let queued = false;
  for (const run of work.serverRuns) {
    const step = flowRunActive(run) && run.steps.find((candidate) => candidate.nodeId === nodeId);
    if (!step) continue;
    if (step.phase === "admitted") return "running";
    if (step.phase === "waiting" || step.phase === "prepared") queued = true;
  }
  return queued ? "queued" : null;
}
