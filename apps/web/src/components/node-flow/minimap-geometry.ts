import type { Node, Rect, Viewport, XYPosition } from "@xyflow/react";

type MiniMapNode = Pick<
  Node,
  "id" | "parentId" | "position" | "measured" | "width" | "height" | "hidden"
>;
type CanvasSize = { width: number; height: number };

function nodePosition(
  node: MiniMapNode,
  nodes: Map<string, MiniMapNode>,
  visited = new Set<string>(),
): XYPosition {
  if (visited.has(node.id)) return { ...node.position };
  visited.add(node.id);
  const parent = node.parentId ? nodes.get(node.parentId) : undefined;
  if (!parent) return { ...node.position };
  const position = nodePosition(parent, nodes, visited);
  return { x: node.position.x + position.x, y: node.position.y + position.y };
}

function nodeBounds(nodes: readonly MiniMapNode[]): Rect {
  if (!nodes.length) return { x: 0, y: 0, width: 0, height: 0 };
  const lookup = new Map(nodes.map((node) => [node.id, node]));
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const node of nodes) {
    const position = nodePosition(node, lookup);
    left = Math.min(left, position.x);
    top = Math.min(top, position.y);
    right = Math.max(right, position.x + (node.measured?.width ?? node.width ?? 0));
    bottom = Math.max(bottom, position.y + (node.measured?.height ?? node.height ?? 0));
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function getNodeFlowMiniMapGeometry(
  nodes: readonly MiniMapNode[],
  viewport: Viewport,
  canvas: CanvasSize,
) {
  const nodesRect = nodeBounds(nodes);
  const visible = {
    x: -viewport.x / viewport.zoom,
    y: -viewport.y / viewport.zoom,
    width: canvas.width / viewport.zoom,
    height: canvas.height / viewport.zoom,
  };
  const left = Math.min(nodesRect.x, visible.x);
  const top = Math.min(nodesRect.y, visible.y);
  const right = Math.max(nodesRect.x + nodesRect.width, visible.x + visible.width);
  const bottom = Math.max(nodesRect.y + nodesRect.height, visible.y + visible.height);
  const bounds = { x: left, y: top, width: right - left, height: bottom - top };
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  if (bounds.width !== 0 && bounds.height !== 0) {
    scale = Math.min(200 / bounds.width, 150 / bounds.height);
    offsetX = -bounds.x * scale + (200 - bounds.width * scale) / 2;
    offsetY = -bounds.y * scale + (150 - bounds.height * scale) / 2;
  }
  return {
    scale,
    offsetX,
    offsetY,
    bounds,
    frame: {
      x: visible.x * scale + offsetX,
      y: visible.y * scale + offsetY,
      width: visible.width * scale,
      height: visible.height * scale,
    },
  };
}

export function isNodeFlowMiniMapFramePoint(point: XYPosition, frame: Rect) {
  return (
    point.x >= frame.x &&
    point.x <= frame.x + frame.width &&
    point.y >= frame.y &&
    point.y <= frame.y + frame.height
  );
}

export function getNodeFlowMiniMapClickViewport(
  point: XYPosition,
  mapping: ReturnType<typeof getNodeFlowMiniMapGeometry>,
  viewport: Viewport,
  canvas: CanvasSize,
): Viewport {
  return {
    x: canvas.width / 2 - ((point.x - mapping.offsetX) / mapping.scale) * viewport.zoom,
    y: canvas.height / 2 - ((point.y - mapping.offsetY) / mapping.scale) * viewport.zoom,
    zoom: viewport.zoom,
  };
}

export function getNodeFlowMiniMapDragViewport(
  delta: XYPosition,
  scale: number,
  start: Viewport,
): Viewport {
  return {
    x: start.x - (delta.x / scale) * start.zoom,
    y: start.y - (delta.y / scale) * start.zoom,
    zoom: start.zoom,
  };
}
