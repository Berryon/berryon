import type { NodeFlowDocument } from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow";
import { getNodeFlowStackFrames, type NodeFlowStackBounds } from "./node-flow-stacks";

/**
 * Geometry for the display-only edges that reconnect external connections to a collapsed stack
 * card (matrix OR08 "external edge handling").
 *
 * Collapsed stack members are hidden in the React Flow display layer, so their real edges are
 * hidden too. This planner produces one cubic path per external document edge: a card edge anchor
 * on the collapsed side and the usual right/left handle midpoint on a visible node. Same-stack
 * edges are skipped (the card represents the stack interior) while edges between two collapsed
 * stacks connect both cards. The document is never mutated and the returned paths are pure display
 * state; expanding the stack restores the real edges.
 */

/** Collapsed stack card size. Keep in sync with `.nf-stack-card` in stack-cards.css. */
export const NODE_FLOW_STACK_CARD_WIDTH = 272;
export const NODE_FLOW_STACK_CARD_HEIGHT = 113;

export interface NodeFlowStackProxyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NodeFlowStackProxyOptions {
  /** Member ids of currently collapsed stacks. Only edges touching one of them get a proxy. */
  collapsedMemberIds: ReadonlySet<string>;
  /**
   * Live node rectangles from the React Flow store, keyed by node id. Missing ids fall back to
   * document geometry so the planner stays usable without a mounted canvas.
   */
  nodeRects?: ReadonlyMap<string, NodeFlowStackProxyRect>;
}

export interface NodeFlowStackProxyEdge {
  edgeId: string;
  /** SVG path in flow coordinates (the stack layer shares the React Flow viewport transform). */
  path: string;
}

type Side = "left" | "right" | "top" | "bottom";

interface Point {
  x: number;
  y: number;
}

interface Normal {
  x: number;
  y: number;
}

interface Anchor {
  point: Point;
  normal: Normal;
}

const MIN_CONTROL_OFFSET = 40;
const MAX_CONTROL_OFFSET = 160;
const CONTROL_OFFSET_RATIO = 0.35;

export function planNodeFlowStackProxyEdges(
  document: NodeFlowDocument,
  options: NodeFlowStackProxyOptions,
): NodeFlowStackProxyEdge[] {
  const { collapsedMemberIds, nodeRects } = options;
  if (collapsedMemberIds.size === 0) return [];
  const frames = getNodeFlowStackFrames(document);
  if (frames.length === 0) return [];

  // Only collapsed stacks participate; the member map also tells us whether two hidden endpoints
  // belong to the same card (internal edge) or two different cards (card-to-card edge).
  const stackByMember = new Map<string, NodeFlowStackBounds>();
  for (const frame of frames) {
    if (frame.stack.collapsed === false) continue;
    for (const nodeId of frame.stack.nodeIds) {
      if (collapsedMemberIds.has(nodeId)) stackByMember.set(nodeId, frame.bounds);
    }
  }
  if (stackByMember.size === 0) return [];

  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const rectById = new Map<string, NodeFlowStackProxyRect>();
  const ensureRect = (nodeId: string): NodeFlowStackProxyRect | null => {
    const cached = rectById.get(nodeId);
    if (cached) return cached;
    const node = nodesById.get(nodeId);
    if (!node) return null;
    const live = nodeRects?.get(nodeId);
    const size = live ?? { ...getNodeFlowNodeSize(node) };
    const rect = {
      x: live?.x ?? node.position.x,
      y: live?.y ?? node.position.y,
      width: size.width,
      height: size.height,
    };
    if (
      ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return null;
    }
    rectById.set(nodeId, rect);
    return rect;
  };
  const centerOf = (nodeId: string): Point | null => {
    const bounds = stackByMember.get(nodeId);
    if (bounds) {
      return {
        x: bounds.x + NODE_FLOW_STACK_CARD_WIDTH / 2,
        y: bounds.y + NODE_FLOW_STACK_CARD_HEIGHT / 2,
      };
    }
    const rect = ensureRect(nodeId);
    if (!rect) return null;
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };

  const proxies: NodeFlowStackProxyEdge[] = [];
  for (const edge of document.edges) {
    const sourceBounds = stackByMember.get(edge.source);
    const targetBounds = stackByMember.get(edge.target);
    if (sourceBounds && targetBounds && sourceBounds === targetBounds) continue;
    if (!sourceBounds && !targetBounds) continue;
    const sourceCenter = centerOf(edge.source);
    const targetCenter = centerOf(edge.target);
    if (!sourceCenter || !targetCenter) continue;

    const source = anchorFor(edge.source, "source", sourceBounds, targetCenter, ensureRect);
    const target = anchorFor(edge.target, "target", targetBounds, sourceCenter, ensureRect);
    if (!source || !target) continue;
    proxies.push({ edgeId: edge.id, path: buildPath(source, target) });
  }
  return proxies;
}

function anchorFor(
  nodeId: string,
  role: "source" | "target",
  cardBounds: NodeFlowStackBounds | undefined,
  toward: Point,
  ensureRect: (nodeId: string) => NodeFlowStackProxyRect | null,
): Anchor | null {
  if (cardBounds) return cardAnchor(cardBounds, toward);
  const rect = ensureRect(nodeId);
  if (!rect) return null;
  const y = rect.y + rect.height / 2;
  if (role === "source") {
    return { point: { x: rect.x + rect.width, y }, normal: { x: 1, y: 0 } };
  }
  return { point: { x: rect.x, y }, normal: { x: -1, y: 0 } };
}

/** Picks the card edge midpoint facing `toward`; the normal always points away from the card. */
function cardAnchor(bounds: NodeFlowStackBounds, toward: Point): Anchor {
  const centerX = bounds.x + NODE_FLOW_STACK_CARD_WIDTH / 2;
  const centerY = bounds.y + NODE_FLOW_STACK_CARD_HEIGHT / 2;
  const dx = toward.x - centerX;
  const dy = toward.y - centerY;
  const side = pickSide(dx, dy);
  return anchorOnCardSide(bounds, centerX, centerY, side);
}

function pickSide(dx: number, dy: number): Side {
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

function anchorOnCardSide(
  bounds: NodeFlowStackBounds,
  centerX: number,
  centerY: number,
  side: Side,
): Anchor {
  switch (side) {
    case "right":
      return {
        point: { x: bounds.x + NODE_FLOW_STACK_CARD_WIDTH, y: centerY },
        normal: { x: 1, y: 0 },
      };
    case "left":
      return { point: { x: bounds.x, y: centerY }, normal: { x: -1, y: 0 } };
    case "bottom":
      return {
        point: { x: centerX, y: bounds.y + NODE_FLOW_STACK_CARD_HEIGHT },
        normal: { x: 0, y: 1 },
      };
    case "top":
      return { point: { x: centerX, y: bounds.y }, normal: { x: 0, y: -1 } };
  }
}

function buildPath(source: Anchor, target: Anchor): string {
  const distance = Math.hypot(target.point.x - source.point.x, target.point.y - source.point.y);
  const rawOffset = distance * CONTROL_OFFSET_RATIO;
  const offset = Math.min(MAX_CONTROL_OFFSET, Math.max(MIN_CONTROL_OFFSET, rawOffset));
  const sourceControl = {
    x: source.point.x + source.normal.x * offset,
    y: source.point.y + source.normal.y * offset,
  };
  const targetControl = {
    x: target.point.x + target.normal.x * offset,
    y: target.point.y + target.normal.y * offset,
  };
  return [
    "M",
    formatNumber(source.point.x),
    formatNumber(source.point.y),
    "C",
    formatNumber(sourceControl.x),
    formatNumber(sourceControl.y),
    formatNumber(targetControl.x),
    formatNumber(targetControl.y),
    formatNumber(target.point.x),
    formatNumber(target.point.y),
  ].join(" ");
}

function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}
