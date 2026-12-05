import type { NodeFlowNode } from "@repo/shared";
import type { Dimensions, Viewport, XYPosition } from "@xyflow/react";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import { NODE_FLOW_LAYOUT_DEFAULT_GAP } from "@/lib/node-flow-layout-types";
import { snapNodeFlowPoint } from "./node-flow-clipboard";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type Editor = ReturnType<typeof useNodeFlowEditor>;
type ViewportGraph = Pick<Editor["graph"], "getViewport" | "setViewport">;
type MenuEditor = Pick<Editor, "addNode" | "getNewNodeSize" | "menu" | "snapToGrid"> & {
  graph: ViewportGraph & Pick<Editor["graph"], "screenToFlowPosition">;
};

export const NODE_FLOW_MIN_ZOOM = 0.15;

function getFreeBranchY(position: XYPosition, size: Dimensions, nodes: readonly NodeFlowNode[]) {
  const obstacles = nodes
    .map((node) => ({ ...node.position, ...getNodeFlowNodeSize(node) }))
    .filter((node) => position.x < node.x + node.width && position.x + size.width > node.x)
    .sort((a, b) => a.y - b.y);
  let y = position.y;
  const gap = NODE_FLOW_LAYOUT_DEFAULT_GAP;
  for (const obstacle of obstacles) {
    const below = obstacle.y + obstacle.height + gap;
    if (y < below && y + size.height + gap > obstacle.y) y = below;
  }
  return y;
}

function revealOffset(start: number, end: number, extent: number, inset: number) {
  return Math.max(inset - start, Math.min(0, extent - inset - end));
}

function getCreatedNodeViewport(
  node: NodeFlowNode,
  viewport: Viewport,
  canvas: Dimensions,
  hasImageReference: boolean,
) {
  const size = getNodeFlowNodeSize(node);
  const hasComposer = node.type !== "audio" && node.type !== "playlist";
  const hasUpload = node.type === "video" || (node.type === "image" && !hasImageReference);
  // shortcut: reserve the initial toolbar footprint from nodes.css, measure it if controls become resizable
  const composerWidth = hasComposer ? Math.max(0, Math.min(680, canvas.width - 32)) : 0;
  const topPixels = hasUpload ? 38 : 18;
  const topUnits = hasUpload ? 24 : 26;
  const bottomPixels = hasComposer ? 208 : 0;
  const bottomUnits = hasComposer ? 8 : 0;
  const xInset = Math.min(72, (canvas.width - composerWidth) / 2);
  const yInset = Math.min(64, canvas.height / 8);
  const height = canvas.height - 2 * yInset;
  const fit = Math.min(
    (canvas.width - 2 * xInset) / size.width,
    (height - topPixels - bottomPixels) / (size.height + topUnits + bottomUnits),
  );
  const zoom = Math.min(viewport.zoom, Math.max(NODE_FLOW_MIN_ZOOM, fit));
  const scale = zoom / viewport.zoom;
  const x = canvas.width / 2 + (viewport.x - canvas.width / 2) * scale;
  const y = canvas.height / 2 + (viewport.y - canvas.height / 2) * scale;
  const centerX = x + (node.position.x + size.width / 2) * zoom;
  const halfWidth = Math.min(
    Math.max(size.width * zoom, composerWidth) / 2,
    canvas.width / 2 - xInset,
  );
  const bottom = y + (node.position.y + size.height + bottomUnits) * zoom + bottomPixels;
  const top = Math.max(y + (node.position.y - topUnits) * zoom - topPixels, bottom - height);
  const dx = revealOffset(centerX - halfWidth, centerX + halfWidth, canvas.width, xInset);
  const dy = revealOffset(top, bottom, canvas.height, yInset);
  return dx || dy || zoom !== viewport.zoom ? { x: x + dx, y: y + dy, zoom } : undefined;
}

function revealCreatedNode(
  graph: ViewportGraph,
  created: NodeFlowNode | undefined,
  hasImageReference = false,
) {
  if (!created) return;
  const canvas = window.document.querySelector(".react-flow")?.getBoundingClientRect();
  if (!canvas?.width || !canvas.height) return;
  const viewport = getCreatedNodeViewport(created, graph.getViewport(), canvas, hasImageReference);
  if (viewport)
    void graph.setViewport(viewport, {
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250,
      interpolate: "linear",
    });
}

export function createNodeFlowStarterNode(
  editor: Pick<MenuEditor, "addNode" | "graph">,
  type: "image" | "video",
) {
  revealCreatedNode(editor.graph, editor.addNode(type));
}

export function createNodeFlowMenuNode(
  editor: MenuEditor,
  nodes: readonly NodeFlowNode[],
  type: NodeFlowNode["type"],
) {
  const { graph, menu, snapToGrid } = editor;
  if (!menu) return;
  if (menu.variant === "rail") return editor.addNode(type);
  const anchor = snapNodeFlowPoint(
    menu.worldAnchor ?? graph.screenToFlowPosition(menu.point),
    snapToGrid,
  );
  const size = editor.getNewNodeSize(type);
  const position = {
    x: menu.fromPort && menu.direction === "input" ? anchor.x - size.width : anchor.x,
    y: anchor.y - size.height / 2,
  };
  if (menu.fromPort) position.y = getFreeBranchY(position, size, nodes);
  const created = editor.addNode(
    type,
    position,
    menu.sourceIds,
    undefined,
    undefined,
    menu.direction,
  );
  if (menu.fromPort) {
    const hasImageReference =
      type === "image" &&
      menu.direction !== "input" &&
      nodes.some((node) => node.type === "image" && node.media && menu.sourceIds.includes(node.id));
    revealCreatedNode(graph, created, hasImageReference);
  }
  return created;
}
