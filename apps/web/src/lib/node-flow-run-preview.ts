import {
  attachFlowResults,
  buildNodeFlowSubmission,
  canonicalFlowValue,
  compactNodeFlowRun,
  type FlowRunView,
  flowRunActive,
  flowStepMatches,
  isFlowAudio,
  type NodeFlowDocument,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { settleNodeFlowLayout } from "./node-flow-placement";

export interface FlowRunBaseline {
  document: NodeFlowDocument;
  watched: boolean;
}

export interface FlowRunPreview {
  document: NodeFlowDocument;
  changedNodeIds: ReadonlySet<string>;
}

function matchesRequest(
  document: NodeFlowDocument,
  receipt: NodeFlowRunRecord,
  billingEnabled: boolean,
) {
  try {
    const { projectId } = receipt.request.input;
    const { status, results } = receipt;
    const now = compactNodeFlowRun({
      ...buildNodeFlowSubmission(document, receipt.nodeId, projectId, receipt.id, billingEnabled),
      status,
      results: results.map((result) => ({ ...result })),
    });
    const signature = (run: NodeFlowRunRecord) =>
      canonicalFlowValue([run.request.kind, run.request.input, run.promptParts]);
    return signature(now) === signature(receipt);
  } catch {
    return false;
  }
}

export function previewFlowRuns(
  document: NodeFlowDocument,
  runs: readonly FlowRunView[],
  baselines: ReadonlyMap<string, FlowRunBaseline>,
  billingEnabled = true,
): FlowRunPreview {
  const changedNodeIds = new Set<string>();
  let attached = document;
  for (const run of [...runs].sort((a, b) => a.sequence - b.sequence)) {
    const active = flowRunActive(run);
    const arriving = run.projectedRevision !== null && document.revision < run.projectedRevision;
    const baseline = baselines.get(run.id);
    if (!baseline || (!active && !arriving)) continue;
    for (const { nodeId, receipt, attached: written } of run.steps) {
      const audio = isFlowAudio(receipt);
      if (receipt && !audio && document.runs.some((item) => item.id === receipt.id)) continue;
      if (!active && !written) continue;
      const node = document.nodes.find((item) => item.id === nodeId);
      const untouched =
        flowStepMatches(baseline.document, document, nodeId) &&
        (baseline.watched ||
          !receipt ||
          (!node?.media && (audio || matchesRequest(attached, receipt, billingEnabled))));
      if (!untouched) changedNodeIds.add(nodeId);
      else if (receipt) attached = attachFlowResults(attached, [receipt], baseline.document);
    }
  }
  return {
    document: attached === document ? document : settleNodeFlowLayout(document, attached),
    changedNodeIds,
  };
}
