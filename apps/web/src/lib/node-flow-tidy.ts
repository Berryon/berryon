import type { NodeFlowDocument } from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow-node-size";
import {
  getNodeFlowNodeRect,
  layoutNodeFlowGrid,
  NODE_FLOW_GAP,
  type NodeFlowRect,
} from "./node-flow-placement";
import { NODE_FLOW_STACK_CARD_HEIGHT, NODE_FLOW_STACK_CARD_WIDTH } from "./node-flow-stack-proxy";

type Point = { x: number; y: number };
type Link = { source: string; target: string };
export type NodeFlowTidyItem = NodeFlowRect & { id: string };

const GROUP_PADDING = 24;
const LOOSE_COLUMNS = 4;

const byPlace = (a: NodeFlowTidyItem, b: NodeFlowTidyItem) =>
  a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : 1);

function splitComponents(items: readonly NodeFlowTidyItem[], links: readonly Link[]) {
  const neighbours = new Map<string, string[]>(items.map((item) => [item.id, []]));
  for (const { source, target } of links) {
    neighbours.get(source)!.push(target);
    neighbours.get(target)!.push(source);
  }
  const seen = new Set<string>();
  return items.flatMap((first) => {
    if (seen.has(first.id)) return [];
    const ids = new Set([first.id]);
    for (const id of ids) for (const next of neighbours.get(id)!) ids.add(next);
    for (const id of ids) seen.add(id);
    return [items.filter((item) => ids.has(item.id))];
  });
}

function assignColumns(items: readonly NodeFlowTidyItem[], links: readonly Link[]) {
  const sources = new Map<string, string[]>(items.map((item) => [item.id, []]));
  const targets = new Map<string, string[]>(items.map((item) => [item.id, []]));
  for (const { source, target } of links) {
    sources.get(target)!.push(source);
    targets.get(source)!.push(target);
  }
  const columns = new Map<string, number>();
  const walking = new Set<string>();
  const visit = (id: string): number => {
    const known = columns.get(id);
    if (known !== undefined) return known;
    if (walking.has(id)) return -1;
    walking.add(id);
    const column = Math.max(-1, ...sources.get(id)!.map(visit)) + 1;
    walking.delete(id);
    columns.set(id, column);
    return column;
  };
  for (const item of items) visit(item.id);
  for (const item of items) {
    const next = targets.get(item.id)!.map((id) => columns.get(id)!);
    if (!sources.get(item.id)!.length && next.length)
      columns.set(item.id, Math.max(0, Math.min(...next) - 1));
  }
  return { columns, sources };
}

export function computeNodeFlowTidyLayout(
  items: readonly NodeFlowTidyItem[],
  links: readonly Link[],
  gap: Point = NODE_FLOW_GAP,
): Map<string, Point> {
  const positions = new Map<string, Point>();
  if (!items.length) return positions;
  const ids = new Set(items.map((item) => item.id));
  const sorted = [...items].sort(byPlace);
  const known = links.filter(
    ({ source, target }) => source !== target && ids.has(source) && ids.has(target),
  );
  const components = splitComponents(sorted, known);
  const connected = components.filter((component) => component.length > 1);
  const loose = components.filter((component) => component.length === 1).flat();
  const origin = {
    x: Math.min(...items.map((item) => item.x)),
    y: Math.min(...items.map((item) => item.y)),
  };
  let top = origin.y;
  const place = (cells: Parameters<typeof layoutNodeFlowGrid>[0]) => {
    const placed = layoutNodeFlowGrid(cells, { x: origin.x, y: top }, gap);
    for (const cell of cells) {
      const point = placed.get(cell.id)!;
      positions.set(cell.id, point);
      top = Math.max(top, point.y + cell.height + gap.y);
    }
  };
  for (const component of connected) {
    const inside = new Set(component.map((item) => item.id));
    const { columns, sources } = assignColumns(
      component,
      known.filter((link) => inside.has(link.source)),
    );
    const rows = new Map<string, number>();
    const free = new Map<number, number>();
    for (const column of [...new Set(columns.values())].sort((a, b) => a - b)) {
      const wanted = (item: NodeFlowTidyItem) =>
        Math.min(...sources.get(item.id)!.map((id) => rows.get(id) ?? Infinity), Infinity);
      const members = component
        .filter((item) => columns.get(item.id) === column)
        .sort((a, b) => {
          const [left, right] = [wanted(a), wanted(b)];
          return left === right ? byPlace(a, b) : left - right;
        });
      for (const item of members) {
        const row = Math.max(
          free.get(column) ?? 0,
          Number.isFinite(wanted(item)) ? wanted(item) : 0,
        );
        rows.set(item.id, row);
        free.set(column, row + 1);
      }
    }
    place(
      component.map((item) => ({
        ...item,
        column: columns.get(item.id)!,
        row: rows.get(item.id)!,
      })),
    );
  }
  place(
    loose.map((item, index) => ({
      ...item,
      column: index % LOOSE_COLUMNS,
      row: Math.floor(index / LOOSE_COLUMNS),
    })),
  );
  return positions;
}

export function tidyNodeFlowDocument(document: NodeFlowDocument): NodeFlowDocument {
  if (document.nodes.length < 2) return document;
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const inner = new Map<string, Point>();
  const owner = new Map(document.nodes.map((node) => [node.id, node.id]));
  const items: NodeFlowTidyItem[] = [];
  const blocks = [
    ...(document.groups ?? []).map((group) => ({ ...group, collapsed: false, tidy: true })),
    ...(document.stacks ?? []).map((stack) => ({
      ...stack,
      collapsed: stack.collapsed !== false,
      tidy: false,
    })),
  ];
  for (const block of blocks) {
    const id = `block:${block.id}`;
    const members = block.nodeIds.flatMap((nodeId) => {
      const node = nodes.get(nodeId);
      return node ? [{ id: nodeId, ...getNodeFlowNodeRect(node) }] : [];
    });
    if (!members.length) continue;
    const left = Math.min(...members.map((item) => item.x));
    const top = Math.min(...members.map((item) => item.y));
    const placed: ReadonlyMap<string, Point> = block.tidy
      ? computeNodeFlowTidyLayout(members, document.edges)
      : new Map(members.map((item) => [item.id, item]));
    let width = 0;
    let height = 0;
    for (const item of members) {
      const point = placed.get(item.id)!;
      const offset = { x: point.x - left + GROUP_PADDING, y: point.y - top + GROUP_PADDING };
      inner.set(item.id, offset);
      owner.set(item.id, id);
      width = Math.max(width, offset.x + item.width + GROUP_PADDING);
      height = Math.max(height, offset.y + item.height + GROUP_PADDING);
    }
    items.push({
      id,
      x: left - GROUP_PADDING,
      y: top - GROUP_PADDING,
      width: block.collapsed ? NODE_FLOW_STACK_CARD_WIDTH : width,
      height: block.collapsed ? NODE_FLOW_STACK_CARD_HEIGHT : height,
    });
  }
  for (const node of document.nodes)
    if (owner.get(node.id) === node.id)
      items.push({ id: node.id, ...node.position, ...getNodeFlowNodeSize(node) });
  const outer = computeNodeFlowTidyLayout(
    items,
    document.edges.map((edge) => ({
      source: owner.get(edge.source)!,
      target: owner.get(edge.target)!,
    })),
  );
  let changed = false;
  const next = document.nodes.map((node) => {
    const base = outer.get(owner.get(node.id)!)!;
    const offset = inner.get(node.id) ?? { x: 0, y: 0 };
    const position = { x: base.x + offset.x, y: base.y + offset.y };
    if (position.x === node.position.x && position.y === node.position.y) return node;
    changed = true;
    return { ...node, position };
  });
  return changed ? { ...document, nodes: next } : document;
}
