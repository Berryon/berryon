import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { isNodeFlowNodeLocked } from "../../lib/node-flow";
import { getNodeFlowDisplayMedia } from "../../lib/node-flow-result-preview";
import { getNodeFlowResultBatches } from "../../lib/node-flow-results";

export function getNodeFlowPreviewApplyAction(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  disabled: boolean,
  onApply: (nodeId: string, runId: string, mediaId: string) => boolean,
): (() => boolean) | null {
  if (
    disabled ||
    !document.nodes.some((item) => item.id === node.id) ||
    isNodeFlowNodeLocked(document, node.id)
  )
    return null;
  const media = getNodeFlowDisplayMedia(document, node);
  const origin = node.resultPreview ?? node.origin;
  if (!media || !origin || origin.mediaId !== media.id) return null;
  const batch = getNodeFlowResultBatches(document, node.id).find(
    (item) => item.runId === origin.runId,
  );
  if (!batch?.media.some((result) => result.id === media.id && result.url === media.url))
    return null;
  return () => onApply(node.id, batch.runId, media.id) === true;
}
