import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { NodeFlowNode } from "@repo/shared";
import type { Viewport } from "@xyflow/react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, getNodeFlowNodeSize } from "@/lib/node-flow";
import { getNodeFlowMainAddPosition } from "./node-flow-clipboard.ts";
import { createNodeFlowMenuNode, createNodeFlowStarterNode } from "./node-flow-menu-create.ts";

const dom = installDomTestGlobals();
after(() => dom.restore());
const canvas = dom.window.document.createElement("div");
canvas.className = "react-flow";
canvas.getBoundingClientRect = () => new dom.window.DOMRect(0, 0, 1511, 1021);
dom.window.document.body.append(canvas);

const initialView = { x: 60, y: 25, zoom: 1.3 };
const anchor = {
  x: (1090.36 - initialView.x) / initialView.zoom,
  y: (355.31 - initialView.y) / initialView.zoom + 125,
};

function setup({
  reject = false,
  viewport = initialView,
  size = { width: 444, height: 250 },
} = {}) {
  const source = createNodeFlowNode(
    "image",
    { x: anchor.x - size.width - 40, y: anchor.y - 125 },
    { id: "source", size },
  );
  const nodes = [source];
  const pans: Array<{ viewport: Viewport; duration?: number; interpolate?: string }> = [];
  const connections: Array<{ sourceIds: string[]; direction?: "input" | "output" }> = [];
  const getViewport = () => pans.at(-1)?.viewport ?? viewport;
  const editor: Parameters<typeof createNodeFlowMenuNode>[0] = {
    menu: {
      point: { x: 1090.36, y: 517.81 },
      worldAnchor: anchor,
      sourceIds: [source.id],
      kind: "add",
      variant: "output",
      direction: "output",
      fromPort: true,
    },
    snapToGrid: false,
    getNewNodeSize: () => size,
    graph: {
      getViewport,
      screenToFlowPosition: () => assert.fail("expected a persisted world anchor"),
      setViewport: async (viewport, options) => {
        pans.push({ viewport, duration: options?.duration, interpolate: options?.interpolate });
        return true;
      },
    },
    addNode: (type, position, sourceIds = [], _media, _title, direction) => {
      if (reject) return undefined;
      const point =
        position ??
        getNodeFlowMainAddPosition(canvas.getBoundingClientRect(), getViewport(), 0.5, 0.5);
      const node = createNodeFlowNode(type, point, { size });
      nodes.push(node);
      connections.push({ sourceIds, direction });
      return node;
    },
  };
  return { editor, nodes, pans, connections };
}

function assertComposerFits(node: NodeFlowNode, viewport: Viewport) {
  const size = getNodeFlowNodeSize(node);
  const center = viewport.x + (node.position.x + size.width / 2) * viewport.zoom;
  const composerBottom = viewport.y + (node.position.y + size.height + 8) * viewport.zoom + 208;
  assert.ok(center - 340 >= 0 && center + 340 <= 1511);
  assert.ok(composerBottom <= 1021);
}

test("port-created video and image siblings occupy distinct footprints and reveal their composers", () => {
  const { editor, nodes, pans, connections } = setup();
  const sourcePosition = { ...nodes[0].position };
  const video = createNodeFlowMenuNode(editor, nodes, "video");
  assert.ok(video);
  assert.equal(video.position.x * initialView.zoom + initialView.x, 1090.36);
  assert.equal(pans.length, 1);
  assert.equal(pans[0].viewport.zoom, initialView.zoom);
  assert.equal(pans[0].interpolate, "linear");
  assertComposerFits(video, pans[0].viewport);

  const image = createNodeFlowMenuNode(editor, nodes, "image");
  assert.ok(image);
  assert.equal(image.position.x, video.position.x);
  assert.ok(image.position.y >= video.position.y + getNodeFlowNodeSize(video).height);
  assert.equal(pans.length, 2);
  assert.equal(pans[1].viewport.zoom, initialView.zoom);
  assertComposerFits(image, pans[1].viewport);
  assert.deepEqual(nodes[0].position, sourcePosition);
  assert.deepEqual(connections, [
    { sourceIds: ["source"], direction: "output" },
    { sourceIds: ["source"], direction: "output" },
  ]);
});

test("dragging an edge to the canvas keeps its world anchor and viewport", () => {
  const { editor, nodes, pans } = setup();
  assert.ok(editor.menu);
  editor.menu = { ...editor.menu, fromPort: false };
  const video = createNodeFlowMenuNode(editor, nodes, "video");
  const image = createNodeFlowMenuNode(editor, nodes, "image");
  assert.ok(video && image);
  assert.deepEqual(video.position, { x: anchor.x, y: anchor.y - 125 });
  assert.deepEqual(image.position, video.position);
  assert.deepEqual(pans, []);
});

test("input port creation keeps the branch to the left and honors reduced motion", (context) => {
  const { editor, nodes, pans, connections } = setup();
  assert.ok(editor.menu);
  const inputAnchor = { x: nodes[0].position.x - 40, y: anchor.y };
  editor.menu = { ...editor.menu, worldAnchor: inputAnchor, variant: "input", direction: "input" };
  context.mock.method(dom.window, "matchMedia", () => ({ matches: true }));
  const input = createNodeFlowMenuNode(editor, nodes, "image");
  assert.ok(input);
  assert.equal(input.position.x + getNodeFlowNodeSize(input).width, inputAnchor.x);
  assert.deepEqual(connections, [{ sourceIds: ["source"], direction: "input" }]);
  assert.equal(pans[0]?.duration, 0);
  assertComposerFits(input, pans[0].viewport);
});

test("a rejected port creation leaves the viewport alone", () => {
  const { editor, nodes, pans } = setup({ reject: true });
  assert.equal(createNodeFlowMenuNode(editor, nodes, "video"), undefined);
  assert.deepEqual(pans, []);
});

for (const [type, width, height, zoom, size, shouldZoomOut] of [
  ["video", 390, 844, 1, { width: 444, height: 250 }, true],
  ["image", 1511, 720, 2, { width: 250, height: 444 }, true],
  ["image", 1511, 1021, 1.3, { width: 250, height: 444 }, false],
] as const) {
  test(`a blank-canvas ${type} keeps upload and Run in view at ${width}×${height}`, (context) => {
    context.mock.method(
      canvas,
      "getBoundingClientRect",
      () => new dom.window.DOMRect(0, 0, width, height),
    );
    const initial = { x: 0, y: 0, zoom };
    const { editor, nodes, pans, connections } = setup({ viewport: initial, size });
    editor.menu = null;
    nodes.length = 0;
    createNodeFlowStarterNode(editor, type);
    assert.deepEqual(connections, [{ sourceIds: [], direction: undefined }]);
    const [node] = nodes;
    const [{ viewport }] = pans;
    assert.equal(viewport.zoom < zoom, shouldZoomOut);
    const uploadTop = viewport.y + (node.position.y - 24) * viewport.zoom - 38;
    const composerBottom = viewport.y + (node.position.y + size.height + 8) * viewport.zoom + 208;
    const centerX = viewport.x + (node.position.x + size.width / 2) * viewport.zoom;
    const halfWidth = Math.min(680, width - 32) / 2;
    assert.ok(uploadTop >= 0 && composerBottom <= height);
    assert.ok(centerX - halfWidth >= 0 && centerX + halfWidth <= width);
  });
}
