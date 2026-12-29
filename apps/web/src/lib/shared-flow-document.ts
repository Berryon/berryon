import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type SharedFlow,
  type SharedFlowNode,
} from "@repo/shared";
import type { Node } from "@xyflow/react";
import {
  getNodeFlowNodeSize,
  getNodeFlowRatioSize,
  type NodeFlowSize,
} from "./node-flow-node-size";
import { openNodeFlowDocument } from "./node-flow-placement";

export type SharedNode = Node<{ node: NodeFlowNode; shared: SharedFlowNode }, "shared">;
export type MeasuredMedia = Readonly<Record<string, NodeFlowSize>>;

function keyframeShape(flow: SharedFlow, nodeId: string, measured: MeasuredMedia) {
  const sources = new Set(
    flow.edges.filter((edge) => edge.target === nodeId).map((edge) => edge.source),
  );
  const frame = flow.nodes.find((node) => sources.has(node.id) && node.type === "image");
  return (frame?.media && measured[frame.media]) || frame?.size;
}

export function toSharedFlowDocument(
  flow: Pick<SharedFlow, "nodes" | "edges" | "name" | "allowCopy">,
  measured: MeasuredMedia,
  mediaUrl: (media: string) => string,
): NodeFlowDocument {
  const nodes = flow.nodes.map((node): NodeFlowNode => {
    const { id, type, position, size, title, text, media } = node;
    const known = media ? measured[media] : undefined;
    const expected = type === "video" && !size ? keyframeShape(flow, id, measured) : undefined;
    const expectedSize = getNodeFlowRatioSize(expected);
    return {
      id,
      type,
      position,
      ...(size && { size }),
      ...(!media && expectedSize && { size: expectedSize }),
      title,
      ...(text !== undefined && { text }),
      media: media ? { id: media, url: mediaUrl(media), ...(known ?? expected) } : null,
      draft: { prompt: "", count: 1 },
      origin: null,
    };
  });
  return openNodeFlowDocument({ ...createNodeFlowDocument(), nodes, edges: flow.edges });
}

export function toSharedFlowNodes(
  document: NodeFlowDocument,
  shared: readonly SharedFlowNode[],
  selectedId: string | null,
): SharedNode[] {
  return document.nodes.map((node, index) => {
    const size = getNodeFlowNodeSize(node);
    return {
      id: node.id,
      type: "shared",
      position: node.position,
      ...size,
      measured: size,
      selected: node.id === selectedId,
      data: { node, shared: shared[index]! },
    };
  });
}
