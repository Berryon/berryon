import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowStack } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  NODE_FLOW_STACK_CARD_HEIGHT,
  NODE_FLOW_STACK_CARD_WIDTH,
  type NodeFlowStackProxyEdge,
  type NodeFlowStackProxyRect,
  planNodeFlowStackProxyEdges,
} from "./node-flow-stack-proxy.ts";

const SIZE = { width: 100, height: 100 };

function imageNode(id: string, x: number, y: number): NodeFlowDocument["nodes"][number] {
  return createNodeFlowNode("image", { x, y }, { id, title: id, size: SIZE });
}

function stack(id: string, nodeIds: string[], collapsed = true): NodeFlowStack {
  return { id, nodeIds, collapsed };
}

function makeDocument({
  nodes,
  edges = [],
  stacks = [],
}: {
  nodes: NodeFlowDocument["nodes"];
  edges?: NodeFlowDocument["edges"];
  stacks?: NodeFlowStack[];
}): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.edges.push(...edges);
  if (stacks.length > 0) document.stacks = stacks;
  return document;
}

function rect(x: number, y: number): NodeFlowStackProxyRect {
  return { x, y, width: SIZE.width, height: SIZE.height };
}

interface ParsedPath {
  start: { x: number; y: number };
  control1: { x: number; y: number };
  control2: { x: number; y: number };
  end: { x: number; y: number };
}

function parsePath(path: string): ParsedPath {
  const numbers = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  assert.equal(numbers.length, 8, `unexpected path: ${path}`);
  const [sx, sy, c1x, c1y, c2x, c2y, ex, ey] = numbers as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return {
    start: { x: sx, y: sy },
    control1: { x: c1x, y: c1y },
    control2: { x: c2x, y: c2y },
    end: { x: ex, y: ey },
  };
}

function byEdgeId(proxies: readonly NodeFlowStackProxyEdge[], edgeId: string) {
  const proxy = proxies.find((item) => item.edgeId === edgeId);
  assert.ok(proxy, `missing proxy for ${edgeId}`);
  return proxy;
}

// Stack S bounds: union(0,0,100,100)+(200,0,300,100) = x 0..300, y 0..100, padded by 24 →
// x -24, y -24, w 348, h 148. Card rect x -24, y -24, 272×113, center (112, 32.5).
const STACK_S = [imageNode("a", 0, 0), imageNode("b", 200, 0)];

test("returns no proxies without collapsed members or stacks", () => {
  const plain = makeDocument({
    nodes: [imageNode("a", 0, 0), imageNode("b", 400, 0)],
    edges: [{ id: "ab", source: "a", target: "b" }],
  });
  assert.deepEqual(
    planNodeFlowStackProxyEdges(plain, { collapsedMemberIds: new Set(["a", "b"]) }),
    [],
  );

  const withExpandedStack = makeDocument({
    nodes: [...STACK_S, imageNode("c", -400, 0)],
    edges: [{ id: "ca", source: "c", target: "a" }],
    stacks: [stack("s", ["a", "b"], false)],
  });
  assert.deepEqual(
    planNodeFlowStackProxyEdges(withExpandedStack, { collapsedMemberIds: new Set(["a", "b"]) }),
    [],
  );
  assert.deepEqual(
    planNodeFlowStackProxyEdges(withExpandedStack, { collapsedMemberIds: new Set() }),
    [],
  );
});

test("draws one proxy per external edge and skips same-stack and visible-only edges", () => {
  const document = makeDocument({
    nodes: [
      ...STACK_S,
      imageNode("c", -400, 0),
      imageNode("d", 600, 0),
      imageNode("e", 0, 600),
      imageNode("f", 200, 600),
    ],
    edges: [
      { id: "internal", source: "a", target: "b" },
      { id: "c-to-a", source: "c", target: "a" },
      { id: "b-to-d", source: "b", target: "d" },
      { id: "outside", source: "e", target: "f" },
    ],
    stacks: [stack("s", ["a", "b"])],
  });
  const proxies = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b"]),
    nodeRects: new Map([
      ["c", rect(-400, 0)],
      ["d", rect(600, 0)],
      ["e", rect(0, 600)],
      ["f", rect(200, 600)],
    ]),
  });
  assert.deepEqual(
    proxies.map((proxy) => proxy.edgeId),
    ["c-to-a", "b-to-d"],
  );

  // External→hidden target: source keeps the right-handle midpoint, target lands on the card's
  // left edge (the card is right of c).
  const intoStack = parsePath(byEdgeId(proxies, "c-to-a").path);
  assert.deepEqual(intoStack.start, { x: -300, y: 50 });
  assert.deepEqual(intoStack.end, { x: -24, y: 32.5 });
  // Control points extend outwards from each anchor on their own side.
  assert.ok(intoStack.control1.x > intoStack.start.x);
  assert.ok(intoStack.control2.x < intoStack.end.x);

  // Hidden source→external target: source lands on the card's right edge and the target keeps the
  // left-handle midpoint.
  const outOfStack = parsePath(byEdgeId(proxies, "b-to-d").path);
  assert.deepEqual(outOfStack.start, { x: 248, y: 32.5 });
  assert.deepEqual(outOfStack.end, { x: 600, y: 50 });
  assert.ok(outOfStack.control1.x > outOfStack.start.x);
  assert.ok(outOfStack.control2.x < outOfStack.end.x);
});

test("connects two collapsed stacks card-to-card", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("e", 600, 0), imageNode("f", 800, 0)],
    edges: [
      { id: "internal-s", source: "a", target: "b" },
      { id: "a-to-e", source: "a", target: "e" },
      { id: "internal-t", source: "e", target: "f" },
    ],
    stacks: [stack("s", ["a", "b"]), stack("t", ["e", "f"])],
  });
  const proxies = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b", "e", "f"]),
  });
  assert.deepEqual(
    proxies.map((proxy) => proxy.edgeId),
    ["a-to-e"],
  );
  const path = parsePath(proxies[0]!.path);
  // S card right edge midpoint → T card left edge midpoint (T bounds x 576, y -24).
  assert.deepEqual(path.start, { x: 248, y: 32.5 });
  assert.deepEqual(path.end, { x: 576, y: 32.5 });
});

test("picks the card side facing the other endpoint", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("top", 100, -400), imageNode("bottom", 100, 500)],
    edges: [
      { id: "top-to-a", source: "top", target: "a" },
      { id: "b-to-bottom", source: "b", target: "bottom" },
    ],
    stacks: [stack("s", ["a", "b"])],
  });
  const proxies = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b"]),
    nodeRects: new Map([
      ["top", rect(100, -400)],
      ["bottom", rect(100, 500)],
    ]),
  });
  const top = parsePath(byEdgeId(proxies, "top-to-a").path);
  assert.deepEqual(top.end, { x: 112, y: -24 });
  const bottom = parsePath(byEdgeId(proxies, "b-to-bottom").path);
  assert.deepEqual(bottom.start, { x: 112, y: 89 });
});

test("falls back to document geometry when live node rects are missing", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("c", -400, 0)],
    edges: [{ id: "c-to-a", source: "c", target: "a" }],
    stacks: [stack("s", ["a", "b"])],
  });
  const proxies = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b"]),
  });
  const path = parsePath(proxies[0]!.path);
  // Document size fallback: c's right-handle midpoint at -400 + 100.
  assert.deepEqual(path.start, { x: -300, y: 50 });
});

test("defensively skips missing nodes and invalid rects", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("c", -400, 0)],
    edges: [
      { id: "missing-source", source: "ghost", target: "a" },
      { id: "invalid-rect", source: "c", target: "a" },
    ],
    stacks: [stack("s", ["a", "b"])],
  });
  assert.deepEqual(
    planNodeFlowStackProxyEdges(document, {
      collapsedMemberIds: new Set(["a", "b"]),
      nodeRects: new Map([["c", { x: Number.NaN, y: 0, width: 100, height: 100 }]]),
    }),
    [],
  );
});

test("is immutable and deterministic", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("c", -400, 0)],
    edges: [{ id: "c-to-a", source: "c", target: "a" }],
    stacks: [stack("s", ["a", "b"])],
  });
  const snapshot = structuredClone(document);
  const first = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b"]),
  });
  const second = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b"]),
  });
  assert.deepEqual(first, second);
  assert.deepEqual(document, snapshot);
});

test("connects vertically stacked cards through their facing edge midpoints", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("e", 0, 600), imageNode("f", 200, 600)],
    edges: [{ id: "a-to-e", source: "a", target: "e" }],
    stacks: [stack("s", ["a", "b"]), stack("t", ["e", "f"])],
  });
  const proxies = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "b", "e", "f"]),
  });
  const path = parsePath(proxies[0]!.path);
  // S card bottom edge midpoint (bounds y -24 + card height 113) -> T card top edge midpoint.
  assert.deepEqual(path.start, { x: 112, y: 89 });
  assert.deepEqual(path.end, { x: 112, y: 576 });
});

test("ignores collapsed ids that do not belong to a collapsed stack", () => {
  const document = makeDocument({
    nodes: [...STACK_S, imageNode("c", -400, 0), imageNode("d", 600, 0)],
    edges: [
      { id: "c-to-a", source: "c", target: "a" },
      { id: "b-to-d", source: "b", target: "d" },
    ],
    stacks: [stack("s", ["a", "b"])],
  });
  // "b" is not marked collapsed, so only a's edge is proxied; the stray "ghost" id is ignored.
  const proxies = planNodeFlowStackProxyEdges(document, {
    collapsedMemberIds: new Set(["a", "ghost"]),
    nodeRects: new Map([
      ["c", rect(-400, 0)],
      ["d", rect(600, 0)],
    ]),
  });
  assert.deepEqual(
    proxies.map((proxy) => proxy.edgeId),
    ["c-to-a"],
  );
});

test("keeps the geometry constants in sync with the stack card CSS", () => {
  const css = readFileSync(
    new URL("../components/node-flow/stack-cards.css", import.meta.url),
    "utf8",
  );
  const cardRule = css.match(/\.nf-stack-card\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(cardRule, new RegExp(`width:\\s*${NODE_FLOW_STACK_CARD_WIDTH}px`));
  assert.match(cardRule, new RegExp(`height:\\s*${NODE_FLOW_STACK_CARD_HEIGHT}px`));
});
