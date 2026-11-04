import type { FlowTemplatePayload, NodeFlowNode } from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow.ts";

export interface NodeFlowTemplatePreviewNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: NodeFlowNode["type"];
}

export interface NodeFlowTemplatePreviewEdge {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface NodeFlowTemplatePreview {
  nodes: readonly NodeFlowTemplatePreviewNode[];
  edges: readonly NodeFlowTemplatePreviewEdge[];
}

const PREVIEW_WIDTH = 100;
const PREVIEW_HEIGHT = 64;
const PREVIEW_PADDING = 4;
const MIN_VISIBLE_SIZE = 5;

/**
 * Projects a template payload's node positions into a tiny fixed-size layout preview.
 * Nodes are uniformly scaled to fit (aspect preserved, centered); edges connect node centers.
 */
export function buildNodeFlowTemplatePreview(
  payload: Pick<FlowTemplatePayload, "nodes" | "edges">,
): NodeFlowTemplatePreview {
  if (payload.nodes.length === 0) return { nodes: [], edges: [] };
  const sized = payload.nodes.map((node) => {
    const size = getNodeFlowNodeSize(node);
    return { node, x: node.position.x, y: node.position.y, width: size.width, height: size.height };
  });
  const minX = Math.min(...sized.map((item) => item.x));
  const minY = Math.min(...sized.map((item) => item.y));
  const maxX = Math.max(...sized.map((item) => item.x + item.width));
  const maxY = Math.max(...sized.map((item) => item.y + item.height));
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = Math.min(
    (PREVIEW_WIDTH - PREVIEW_PADDING * 2) / spanX,
    (PREVIEW_HEIGHT - PREVIEW_PADDING * 2) / spanY,
  );
  const offsetX = (PREVIEW_WIDTH - spanX * scale) / 2;
  const offsetY = (PREVIEW_HEIGHT - spanY * scale) / 2;
  const mapX = (value: number) => offsetX + (value - minX) * scale;
  const mapY = (value: number) => offsetY + (value - minY) * scale;
  const center = new Map<string, { x: number; y: number }>();
  const nodes: NodeFlowTemplatePreviewNode[] = sized.map((item) => {
    const width = Math.max(MIN_VISIBLE_SIZE, item.width * scale);
    const height = Math.max(MIN_VISIBLE_SIZE, item.height * scale);
    // The min-size clamp can push a rect past the right/bottom edge; clamp it back inside.
    const x = Math.min(Math.max(mapX(item.x), 0), PREVIEW_WIDTH - width);
    const y = Math.min(Math.max(mapY(item.y), 0), PREVIEW_HEIGHT - height);
    center.set(item.node.id, { x: x + width / 2, y: y + height / 2 });
    return { id: item.node.id, x, y, width, height, type: item.node.type };
  });
  const edges: NodeFlowTemplatePreviewEdge[] = [];
  for (const edge of payload.edges) {
    const from = center.get(edge.source);
    const to = center.get(edge.target);
    if (!from || !to) continue;
    edges.push({ id: edge.id, x1: from.x, y1: from.y, x2: to.x, y2: to.y });
  }
  return { nodes, edges };
}
