import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { applyNodeFlowTask, restoreNodeFlowDocument } from "./node-flow";
import {
  fitNodeFlowFormat,
  getNodeFlowFormatRatio,
  getNodeFlowNodeSize,
  type NodeFlowSize,
} from "./node-flow-node-size";
import { getNodeFlowCollapsedMemberIds } from "./node-flow-stacks";

export const NODE_FLOW_GAP = { x: 120, y: 90 } as const;
const GRID = 15;
const LEGACY_AGENT_ROW = 340;
const LEGACY_FRAME = { width: 444, height: 250 };

type Point = { x: number; y: number };
export type NodeFlowRect = Point & NodeFlowSize;
export interface NodeFlowGridCell extends NodeFlowSize {
  id: string;
  column: number;
  row: number;
}

const snapUp = (value: number) => Math.ceil(value / GRID) * GRID;
const overlapsX = (a: NodeFlowRect, b: NodeFlowRect) => a.x < b.x + b.width && b.x < a.x + a.width;
const overlapsY = (a: NodeFlowRect, b: NodeFlowRect) =>
  a.y < b.y + b.height && b.y < a.y + a.height;

export function getNodeFlowNodeRect(node: NodeFlowNode): NodeFlowRect {
  return { ...node.position, ...getNodeFlowNodeSize(node) };
}

export function layoutNodeFlowGrid(
  cells: readonly NodeFlowGridCell[],
  origin: Point,
  gap: Point = NODE_FLOW_GAP,
): Map<string, Point> {
  const offsets = (
    track: "column" | "row",
    side: "width" | "height",
    start: number,
    space: number,
  ) => {
    const sizes = new Map<number, number>();
    for (const cell of cells)
      sizes.set(cell[track], Math.max(sizes.get(cell[track]) ?? 0, snapUp(cell[side])));
    let cursor = start;
    return new Map(
      [...sizes]
        .sort(([a], [b]) => a - b)
        .map(([index, size]) => {
          const offset = cursor;
          cursor += size + space;
          return [index, offset] as const;
        }),
    );
  };
  const columns = offsets("column", "width", origin.x, gap.x);
  const rows = offsets("row", "height", origin.y, gap.y);
  return new Map(
    cells.map((cell) => [cell.id, { x: columns.get(cell.column)!, y: rows.get(cell.row)! }]),
  );
}

export function findFreeNodeFlowPosition(
  nodes: readonly NodeFlowNode[],
  wanted: NodeFlowRect,
  gap: number = NODE_FLOW_GAP.y,
): Point {
  const column = nodes
    .map(getNodeFlowNodeRect)
    .filter((rect) => overlapsX(rect, wanted))
    .sort((a, b) => a.y - b.y);
  let y = wanted.y;
  for (const rect of column) {
    const below = rect.y + rect.height + gap;
    if (y < below && y + wanted.height + gap > rect.y) y = below;
  }
  return { x: wanted.x, y };
}

export function placeBesideNodeFlowNode(
  nodes: readonly NodeFlowNode[],
  source: NodeFlowNode,
  size: NodeFlowSize,
): Point {
  const rect = getNodeFlowNodeRect(source);
  return findFreeNodeFlowPosition(nodes, {
    ...size,
    x: rect.x + rect.width + NODE_FLOW_GAP.x,
    y: rect.y,
  });
}

function fitResultWidth(
  node: NodeFlowNode,
  previous: NodeFlowRect,
  others: readonly NodeFlowRect[],
): NodeFlowNode {
  const rect = getNodeFlowNodeRect(node);
  if (rect.width <= previous.width || node.userResized || node.resultPreview) return node;
  const reach = { ...rect, width: rect.width + GRID };
  const blocked = others.some(
    (other) =>
      other.y < previous.y + previous.height && overlapsX(reach, other) && overlapsY(rect, other),
  );
  if (!blocked) return node;
  return {
    ...node,
    size: {
      width: previous.width,
      height: Math.max(1, Math.round((previous.width * rect.height) / rect.width)),
    },
  };
}

function settle(
  document: NodeFlowDocument,
  previousRects: ReadonlyMap<string, NodeFlowRect>,
): NodeFlowDocument {
  const hidden = getNodeFlowCollapsedMemberIds(document);
  const rects = new Map(document.nodes.map((node) => [node.id, getNodeFlowNodeRect(node)]));
  const changed = document.nodes.filter((node) => {
    const previous = previousRects.get(node.id);
    const rect = rects.get(node.id)!;
    return (
      previous &&
      !hidden.has(node.id) &&
      (previous.width !== rect.width || previous.height !== rect.height)
    );
  });
  if (!changed.length) return document;
  const resized = new Map<string, NodeFlowNode>();
  for (const node of changed) {
    const others = document.nodes.flatMap((other) =>
      other.id === node.id || hidden.has(other.id) ? [] : [rects.get(other.id)!],
    );
    const fitted = fitResultWidth(node, previousRects.get(node.id)!, others);
    if (fitted === node) continue;
    resized.set(node.id, fitted);
    rects.set(node.id, getNodeFlowNodeRect(fitted));
  }
  const moving: { bottom: number; rect: NodeFlowRect }[] = [];
  const moved = new Map<string, Point>();
  const column = document.nodes
    .filter((node) => !hidden.has(node.id))
    .sort((a, b) => a.position.y - b.position.y);
  for (const node of column) {
    const rect = rects.get(node.id)!;
    const previous = previousRects.get(node.id) ?? rect;
    let y = rect.y;
    for (const above of moving) {
      if (rect.y < above.bottom || !overlapsX(above.rect, rect)) continue;
      const space = Math.min(NODE_FLOW_GAP.y, rect.y - above.bottom);
      y = Math.max(y, above.rect.y + above.rect.height + space);
    }
    const next = { ...rect, y };
    if (y !== rect.y) moved.set(node.id, { x: rect.x, y });
    if (next.y + next.height > previous.y + previous.height || rect.width > previous.width)
      moving.push({ bottom: previous.y + previous.height, rect: next });
  }
  if (!moved.size && !resized.size) return document;
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      const position = moved.get(node.id);
      const sized = resized.get(node.id) ?? node;
      return position ? { ...sized, position } : sized;
    }),
  };
}

function settledRect(node: NodeFlowNode): NodeFlowRect {
  if (!node.resultPreview) return getNodeFlowNodeRect(node);
  const { resultPreview: _preview, size: _size, ...rest } = node;
  return { ...node.position, ...getNodeFlowNodeSize(rest) };
}

export function settleNodeFlowLayout(
  before: NodeFlowDocument,
  after: NodeFlowDocument,
): NodeFlowDocument {
  if (before.nodes === after.nodes) return after;
  const previous = new Map(before.nodes.map((node) => [node.id, node]));
  const reshaped = after.nodes.map((node) => {
    const old = previous.get(node.id);
    if (!old || !node.size || node.size !== old.size) return node;
    const [from, to] = [getNodeFlowFormatRatio(old), getNodeFlowFormatRatio(node)];
    return from?.width === to?.width && from?.height === to?.height
      ? node
      : fitNodeFlowFormat(node);
  });
  if (reshaped.some((node, index) => node !== after.nodes[index]))
    after = { ...after, nodes: reshaped };
  const rects = new Map<string, NodeFlowRect>();
  for (const node of after.nodes) {
    const old = previous.get(node.id);
    const still =
      old &&
      (old === node ||
        node.resultPreview ||
        (node.userResized && node.size !== old.size) ||
        old.position.x !== node.position.x ||
        old.position.y !== node.position.y);
    rects.set(node.id, old && !still ? settledRect(old) : getNodeFlowNodeRect(node));
  }
  return settle(after, rects);
}

export function applySettledNodeFlowTask(...args: Parameters<typeof applyNodeFlowTask>) {
  return settleNodeFlowLayout(args[0], applyNodeFlowTask(...args));
}

export function openNodeFlowDocument(document: NodeFlowDocument): NodeFlowDocument {
  const restored = restoreNodeFlowDocument(document);
  const placed = new Set(restored.nodes.map((node) => `${node.position.x}:${node.position.y}`));
  const rects = new Map(
    restored.nodes.map((node) => {
      const rect = getNodeFlowNodeRect(node);
      const agentRow = !node.userResized && placed.has(`${rect.x}:${rect.y + LEGACY_AGENT_ROW}`);
      if (node.type === "video" && !node.size)
        return [node.id, { ...node.position, ...LEGACY_FRAME, width: rect.width }] as const;
      return [
        node.id,
        agentRow && node.type === "image"
          ? { ...rect, height: Math.min(rect.height, LEGACY_FRAME.height) }
          : rect,
      ] as const;
    }),
  );
  return settle(restored, rects);
}
