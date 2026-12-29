import {
  type NodeFlowDocument,
  type NodeFlowMedia,
  nodeFlowDocumentSchema,
  nodeFlowNodeSchema,
} from "@repo/shared";
import { getNodeFlowNodeSize, isNodeFlowNodeLocked } from "./node-flow";
import { getNodeFlowNodeRatio, matchesNodeFlowRatio } from "./node-flow-node-size";
import { getNodeFlowDisplayMedia, getNodeFlowResultGeometry } from "./node-flow-result-preview";

export function getNodeFlowImageDisplayPreset(
  zoom: number,
): "previewThumb" | "previewCard" | "preview" {
  if (!Number.isFinite(zoom) || zoom < 0.77) return "previewThumb";
  return zoom < 1.38 ? "previewCard" : "preview";
}

/** Primary variant loads calibrate dimensions in place; historical preview sizing is separate. */
export function applyNodeFlowImageLoad(
  document: NodeFlowDocument,
  nodeId: string,
  media: Pick<NodeFlowMedia, "id" | "url">,
  dimensions: { width: number; height: number },
): NodeFlowDocument {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (
    node?.type !== "image" ||
    isNodeFlowNodeLocked(document, nodeId) ||
    node.media?.id !== media.id ||
    node.media.url !== media.url ||
    getNodeFlowDisplayMedia(document, node)?.url !== media.url
  )
    return document;
  const metadata = nodeFlowNodeSchema.shape.imageDisplayMetadata.safeParse({
    url: media.url,
    width: dimensions.width,
    height: dimensions.height,
  });
  if (!metadata.success || !metadata.data) return document;
  const { width, height } = metadata.data;
  if (Math.round((250 * Math.max(width, height)) / Math.min(width, height)) > 10_000)
    return document;
  const keepsSize =
    node.userResized || (node.size && matchesNodeFlowRatio(node.size, metadata.data));
  const size = keepsSize
    ? getNodeFlowNodeSize(node)
    : getNodeFlowResultGeometry(node, getNodeFlowNodeRatio(node) ?? metadata.data).size;
  if (!size) return document;
  const currentSize = getNodeFlowNodeSize(node);
  if (
    node.imageDisplayMetadata?.url === media.url &&
    Math.abs(currentSize.width - size.width) <= 1 &&
    Math.abs(currentSize.height - size.height) <= 1
  )
    return document;
  const next = {
    ...document,
    nodes: document.nodes.map((item) =>
      item.id === nodeId
        ? {
            ...item,
            ...(keepsSize ? {} : { size }),
            imageDisplayMetadata: metadata.data,
          }
        : item,
    ),
  };
  return nodeFlowDocumentSchema.safeParse(next).success ? next : document;
}
