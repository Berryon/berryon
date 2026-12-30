import type { ReviewAnchor } from "@repo/shared";

export interface FlowNodeRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z?: number;
}
type Point = { x: number; y: number };

const FLOW_PAGE = "flow";
const NODE_INSET = 20;
const PIN_STEP = 34;
const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function createFlowAnchor(point: Point, node?: FlowNodeRect): ReviewAnchor {
  const anchor = { pageId: FLOW_PAGE, x: point.x, y: point.y };
  if (!node) return anchor;
  return {
    ...anchor,
    shapeId: node.id,
    localX: clamp(point.x - node.x, node.width),
    localY: clamp(point.y - node.y, node.height),
  };
}

export function resolveFlowAnchor(anchor: ReviewAnchor, node?: FlowNodeRect): Point {
  if (!node || anchor.localX === undefined || anchor.localY === undefined)
    return { x: anchor.x, y: anchor.y };
  return {
    x: node.x + clamp(anchor.localX, node.width),
    y: node.y + clamp(anchor.localY, node.height),
  };
}

export function detachFlowAnchor({ pageId, x, y }: ReviewAnchor): ReviewAnchor {
  return { pageId, x, y };
}

export function topFlowNodeAt(point: Point, nodes: readonly FlowNodeRect[]) {
  let top: FlowNodeRect | undefined;
  for (const node of nodes) {
    const inside =
      point.x >= node.x &&
      point.x <= node.x + node.width &&
      point.y >= node.y &&
      point.y <= node.y + node.height;
    if (inside && (!top || (node.z ?? 0) >= (top.z ?? 0))) top = node;
  }
  return top;
}

export function nextFlowNodePoint(node: FlowNodeRect, taken: number, zoom: number): Point {
  const inset = NODE_INSET / zoom;
  const columns = Math.max(1, Math.floor((node.width * zoom) / PIN_STEP));
  const step = PIN_STEP / zoom;
  return {
    x: node.x + clamp(node.width - inset - (taken % columns) * step, node.width),
    y: node.y + clamp(inset + Math.floor(taken / columns) * step, node.height),
  };
}
