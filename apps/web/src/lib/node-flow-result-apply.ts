import type { NodeFlowDocument } from "@repo/shared";
import {
  createNodeFlowNode,
  editIdleNodeFlow,
  getNodeFlowNodeSize,
  isNodeFlowNodeLocked,
} from "./node-flow";
import { getNodeFlowRatioSize } from "./node-flow-node-size";
import { placeBesideNodeFlowNode } from "./node-flow-placement";
import { getNodeFlowResultBatches, restoreNodeFlowAppliedResultDraft } from "./node-flow-results";

export function prepareNodeFlowResultApplication(
  document: NodeFlowDocument,
  nodeId: string,
  runId: string,
  mediaId: string,
  title: string,
) {
  if (isNodeFlowNodeLocked(document, nodeId)) return null;
  const node = document.nodes.find((item) => item.id === nodeId);
  const batch = getNodeFlowResultBatches(document, nodeId).find((item) => item.runId === runId);
  const media = batch?.media.find((item) => item.id === mediaId);
  if (!node || !batch || !media) return null;
  const draft = restoreNodeFlowAppliedResultDraft(document, node, batch.run);
  if (!draft) return null;
  const size = getNodeFlowRatioSize(media) ?? getNodeFlowNodeSize(node);
  const emptyNode = createNodeFlowNode(
    node.type,
    placeBesideNodeFlowNode(document.nodes, node, size),
    { title, size },
  );
  const populatedNode = { ...emptyNode, media, origin: { runId, mediaId }, draft };
  const empty = { ...document, nodes: [...document.nodes, emptyNode] };
  const populated = { ...document, nodes: [...document.nodes, populatedNode] };
  // Preflight the final payload before recording the reference's two separate undo steps.
  if (editIdleNodeFlow(document, () => populated) === document) return null;
  return { empty, populated };
}
