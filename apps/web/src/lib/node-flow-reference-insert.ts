import type { NodeFlowDocument, NodeFlowMedia } from "@repo/shared";
import { canConnectNodeFlow, createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow";
import { appendNodeFlowReferenceEdge } from "./node-flow-references";

const COLUMN_GAP = 120;
const ROW_GAP = 48;

export function insertNodeFlowReferenceImages(
  document: NodeFlowDocument,
  targetId: string,
  images: readonly { media: NodeFlowMedia; title: string }[],
): NodeFlowDocument {
  const target = document.nodes.find((node) => node.id === targetId);
  if (!target) return document;
  let next = document;
  for (const { media, title } of images) {
    const node = createNodeFlowNode("image", { x: 0, y: target.position.y }, { media, title });
    const size = getNodeFlowNodeSize(node);
    node.position.x = target.position.x - COLUMN_GAP - size.width;
    const overlapping = () =>
      next.nodes.find((other) => {
        const otherSize = getNodeFlowNodeSize(other);
        return (
          other.position.x < node.position.x + size.width &&
          other.position.x + otherSize.width > node.position.x &&
          other.position.y < node.position.y + size.height + ROW_GAP &&
          other.position.y + otherSize.height + ROW_GAP > node.position.y
        );
      });
    for (let blocker = overlapping(); blocker; blocker = overlapping())
      node.position.y = blocker.position.y + getNodeFlowNodeSize(blocker).height + ROW_GAP;
    const withNode = { ...next, nodes: [...next.nodes, node] };
    if (!canConnectNodeFlow(withNode, { source: node.id, target: targetId })) return document;
    next = appendNodeFlowReferenceEdge(withNode, targetId, node.id, crypto.randomUUID());
  }
  return next;
}
