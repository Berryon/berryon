import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { getNodeFlowNodeSize } from "../../lib/node-flow";
import { getNodeFlowReferences } from "../../lib/node-flow-references";

const CLIPBOARD_FORMAT = "berryon-node-flow-selection";
const MAX_CLIPBOARD_BYTES = 256 * 1024;

export type NodeFlowClipboard = {
  document: NodeFlowDocument;
  ids: string[];
  externalEdges?: NodeFlowDocument["edges"];
};

export function parseNodeFlowClipboard(text: string): NodeFlowClipboard | null {
  if (
    text.length > MAX_CLIPBOARD_BYTES ||
    new TextEncoder().encode(text).byteLength > MAX_CLIPBOARD_BYTES
  )
    return null;
  try {
    const value = JSON.parse(text);
    if (value?.format !== CLIPBOARD_FORMAT || value.version !== 1) return null;
    const document = nodeFlowDocumentSchema.safeParse(value.document);
    if (
      !document.success ||
      !Array.isArray(value.ids) ||
      !value.ids.length ||
      value.ids.length > 200 ||
      new Set(value.ids).size !== value.ids.length ||
      value.ids.some(
        (id: unknown) =>
          typeof id !== "string" || !document.data.nodes.some((node) => node.id === id),
      )
    )
      return null;
    const external = nodeFlowDocumentSchema.shape.edges.safeParse(
      value.externalEdges === undefined ? [] : value.externalEdges,
    );
    if (!external.success) return null;
    const selected = new Set(value.ids);
    const edgeIds = new Set(document.data.edges.map((edge) => edge.id));
    const connections = new Set(
      document.data.edges.map((edge) => JSON.stringify([edge.source, edge.target])),
    );
    for (const edge of external.data) {
      const connection = JSON.stringify([edge.source, edge.target]);
      if (
        !selected.has(edge.target) ||
        selected.has(edge.source) ||
        edgeIds.has(edge.id) ||
        connections.has(connection)
      )
        return null;
      edgeIds.add(edge.id);
      connections.add(connection);
    }
    return {
      document: document.data,
      ids: value.ids,
      ...(value.externalEdges !== undefined && { externalEdges: external.data }),
    };
  } catch {
    return null;
  }
}

export function serializeNodeFlowClipboard(document: NodeFlowDocument, ids: string[]) {
  const selected = new Set(ids);
  const nodes = document.nodes
    .filter((node) => selected.has(node.id))
    .map((node) => {
      const {
        resultHistory: _resultHistory,
        resultPreview: _resultPreview,
        ...singleMediaNode
      } = node;
      return { ...singleMediaNode, origin: null };
    });
  const externalEdges = document.edges.filter(
    (edge) => selected.has(edge.target) && !selected.has(edge.source),
  );
  const internalEdges = document.edges.filter(
    (edge) => selected.has(edge.source) && selected.has(edge.target),
  );
  const mixedTargets = new Set(
    externalEdges
      .filter((edge) => internalEdges.some((internal) => internal.target === edge.target))
      .map((edge) => edge.target),
  );
  const ranks = new Map(
    [...mixedTargets].flatMap((target) =>
      getNodeFlowReferences(document, target).map(
        (reference, rank) => [reference.edgeId, rank] as const,
      ),
    ),
  );
  // Portable storage splits internal and external edges; explicit ranks retain their interleaving.
  const portableEdge = (edge: NodeFlowDocument["edges"][number]) =>
    ranks.has(edge.id) ? { ...edge, order: ranks.get(edge.id)! } : edge;
  const text = JSON.stringify({
    format: CLIPBOARD_FORMAT,
    version: 1,
    ids: nodes.map((node) => node.id),
    ...(externalEdges.length > 0 && { externalEdges: externalEdges.map(portableEdge) }),
    document: {
      ...createNodeFlowDocument(),
      nodes,
      edges: internalEdges.map(portableEdge),
    },
  });
  return parseNodeFlowClipboard(text) ? text : null;
}

export function snapNodeFlowPoint(point: { x: number; y: number }, enabled: boolean) {
  if (!enabled) return point;
  return { x: Math.round(point.x / 15) * 15, y: Math.round(point.y / 15) * 15 };
}

export function getNodeFlowPastePosition(
  screenPoint: { x: number; y: number } | null,
  screenToFlowPosition: (point: { x: number; y: number }) => { x: number; y: number },
  viewportCenter: () => { x: number; y: number },
  snapToGrid: boolean,
) {
  const position = screenPoint ? screenToFlowPosition(screenPoint) : viewportCenter();
  return snapNodeFlowPoint(position, snapToGrid);
}

export function createNodeFlowPasteSequence() {
  let iteration = 0;
  let lastPointer: { x: number; y: number } | null = null;
  const reset = () => {
    iteration = 0;
    lastPointer = null;
  };
  return {
    reset,
    checkpoint() {
      const priorIteration = iteration;
      const priorPointer = lastPointer;
      return () => {
        iteration = priorIteration;
        lastPointer = priorPointer;
      };
    },
    move(point: { x: number; y: number }) {
      if (lastPointer && Math.hypot(point.x - lastPointer.x, point.y - lastPointer.y) > 20) reset();
    },
    next(
      screenPoint: { x: number; y: number } | null,
      screenToFlowPosition: (point: { x: number; y: number }) => { x: number; y: number },
      viewportCenter: () => { x: number; y: number },
      snapToGrid: boolean,
      zoom: number,
    ) {
      const anchor = getNodeFlowPastePosition(
        screenPoint,
        screenToFlowPosition,
        viewportCenter,
        snapToGrid,
      );
      const offset = (iteration * 40) / zoom;
      iteration += 1;
      lastPointer = screenPoint && { ...screenPoint };
      return { x: anchor.x + offset, y: anchor.y + offset };
    },
  };
}

export function getNodeFlowDuplicatePosition(node: NodeFlowNode) {
  return {
    x: node.position.x + getNodeFlowNodeSize(node).width + 100,
    y: node.position.y,
  };
}

export function getNodeFlowMainAddPosition(
  bounds: { width: number; height: number },
  viewport: { x: number; y: number; zoom: number },
  randomX: number,
  randomY: number,
) {
  return {
    x: (bounds.width / 2 - viewport.x) / viewport.zoom - 125 + randomX * 100 - 50,
    y: (bounds.height / 2 - viewport.y) / viewport.zoom - 125 + randomY * 100 - 50,
  };
}
