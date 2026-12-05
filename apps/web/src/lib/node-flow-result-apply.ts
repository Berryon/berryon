import type { NodeFlowDocument } from "@repo/shared";
import {
  createNodeFlowNode,
  editIdleNodeFlow,
  getNodeFlowNodeSize,
  isNodeFlowNodeLocked,
} from "./node-flow";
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
  const emptyNode = createNodeFlowNode(
    node.type,
    { x: node.position.x + 1000, y: node.position.y },
    { title },
  );
  const populatedNode = {
    ...emptyNode,
    media,
    origin: { runId, mediaId },
    draft,
    size: getNodeFlowNodeSize(node),
  };
  const empty = { ...document, nodes: [...document.nodes, emptyNode] };
  const populated = { ...document, nodes: [...document.nodes, populatedNode] };
  // Preflight the final payload before recording the reference's two separate undo steps.
  if (editIdleNodeFlow(document, () => populated) === document) return null;
  return { empty, populated };
}
