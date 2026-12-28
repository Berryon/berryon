import {
  type NodeFlowDocument,
  type NodeFlowMedia,
  type NodeFlowNode,
  nodeFlowDocumentSchema,
  nodeFlowNodeSchema,
  nodeFlowRunMediaType,
  videoEditDuration,
} from "@repo/shared";
import { getNodeFlowNodeSize, isNodeFlowNodeLocked } from "./node-flow";

type Dimensions = { width: number; height: number };
export interface NodeFlowResultPreviewSnapshot {
  media: Pick<NodeFlowMedia, "id" | "url"> | null;
  position: NodeFlowNode["position"];
  size?: NodeFlowNode["size"];
  resultPreview?: NodeFlowNode["resultPreview"];
  imageDisplayMetadata?: NodeFlowNode["imageDisplayMetadata"];
}

function resultMedia(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  runId: string,
  mediaId: string,
): NodeFlowMedia | null {
  if (node.type !== "image" && node.type !== "video") return null;
  if (
    !node.resultHistory?.some((batch) => batch.runId === runId && batch.mediaIds.includes(mediaId))
  )
    return null;
  const run = document.runs.find(
    (item) => item.id === runId && nodeFlowRunMediaType(item) === node.type,
  );
  const result = run?.results.find(
    (item) => item.mediaId === mediaId && item.mediaType === node.type,
  );
  if (!result) return null;
  return {
    id: result.mediaId,
    ...(run?.request.kind === "video-edit" && { duration: videoEditDuration(run.request.input) }),
    url: result.url,
    ...(result.width !== undefined && { width: result.width }),
    ...(result.height !== undefined && { height: result.height }),
  };
}

export function getNodeFlowDisplayMedia(
  document: NodeFlowDocument,
  node: NodeFlowNode,
): NodeFlowMedia | null {
  if (node.resultPreview) {
    const media = resultMedia(document, node, node.resultPreview.runId, node.resultPreview.mediaId);
    if (media) return media;
  }
  return node.media;
}

export function captureNodeFlowResultPreview(node: NodeFlowNode): NodeFlowResultPreviewSnapshot {
  return {
    media: node.media && { id: node.media.id, url: node.media.url },
    position: { ...node.position },
    ...(node.size !== undefined && { size: { ...node.size } }),
    ...(node.resultPreview !== undefined && { resultPreview: { ...node.resultPreview } }),
    ...(node.imageDisplayMetadata !== undefined && {
      imageDisplayMetadata: { ...node.imageDisplayMetadata },
    }),
  };
}

function validDimensions(dimensions?: Partial<Dimensions>): dimensions is Dimensions {
  return (
    !!dimensions &&
    [dimensions.width, dimensions.height].every(
      (value) =>
        typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 100_000,
    )
  );
}

/** Both result selection and temporary previews preserve horizontal center and bottom. */
export function getNodeFlowResultGeometry(node: NodeFlowNode, dimensions?: Partial<Dimensions>) {
  if (!validDimensions(dimensions))
    return { position: node.position, ...(node.size !== undefined && { size: node.size }) };
  const ratio = dimensions.width / dimensions.height;
  const size =
    ratio >= 1
      ? { width: Math.round(250 * ratio), height: 250 }
      : { width: 250, height: Math.round(250 / ratio) };
  if (size.width > 10_000 || size.height > 10_000)
    return { position: node.position, ...(node.size !== undefined && { size: node.size }) };
  const previous = getNodeFlowNodeSize(node);
  return {
    size,
    position: {
      x: node.position.x + (previous.width - size.width) / 2,
      y: node.position.y + previous.height - size.height,
    },
  };
}

function replaceNode(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  replacement: NodeFlowNode,
): NodeFlowDocument {
  const parsed = nodeFlowNodeSchema.safeParse(replacement);
  if (!parsed.success) return document;
  if (JSON.stringify(nodeFlowNodeSchema.parse(node)) === JSON.stringify(parsed.data))
    return document;
  const next = {
    ...document,
    nodes: document.nodes.map((item) => (item.id === node.id ? replacement : item)),
  };
  return nodeFlowDocumentSchema.safeParse(next).success ? next : document;
}

export function previewNodeFlowResult(
  document: NodeFlowDocument,
  nodeId: string,
  runId: string,
  mediaId: string,
  dimensions?: Dimensions,
): NodeFlowDocument {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node || isNodeFlowNodeLocked(document, nodeId)) return document;
  const media = resultMedia(document, node, runId, mediaId);
  if (!media) return document;
  const intrinsic = validDimensions(media) ? media : dimensions;
  const geometry = getNodeFlowResultGeometry(node, intrinsic);
  const imageDisplayMetadata =
    node.type === "image" &&
    validDimensions(intrinsic) &&
    Number.isInteger(intrinsic.width) &&
    Number.isInteger(intrinsic.height)
      ? { url: media.url, width: intrinsic.width, height: intrinsic.height }
      : undefined;
  const { resultPreview: _preview, ...previous } = node;
  return replaceNode(document, node, {
    ...previous,
    ...geometry,
    ...(imageDisplayMetadata && { imageDisplayMetadata }),
    ...(media.url !== node.media?.url && { resultPreview: { runId, mediaId } }),
  });
}

export function restoreNodeFlowResultPreview(
  document: NodeFlowDocument,
  nodeId: string,
  snapshot: NodeFlowResultPreviewSnapshot,
): NodeFlowDocument {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (
    !node ||
    isNodeFlowNodeLocked(document, nodeId) ||
    node.media?.id !== snapshot.media?.id ||
    node.media?.url !== snapshot.media?.url
  )
    return document;
  const {
    size: _size,
    resultPreview: _preview,
    imageDisplayMetadata: _metadata,
    ...previous
  } = node;
  return replaceNode(document, node, {
    ...previous,
    position: { ...snapshot.position },
    ...(snapshot.size !== undefined && { size: { ...snapshot.size } }),
    ...(snapshot.resultPreview !== undefined && { resultPreview: { ...snapshot.resultPreview } }),
    ...(snapshot.imageDisplayMetadata !== undefined && {
      imageDisplayMetadata: { ...snapshot.imageDisplayMetadata },
    }),
  });
}
