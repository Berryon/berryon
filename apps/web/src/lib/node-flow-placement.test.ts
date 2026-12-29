import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow.ts";
import { createNodeFlowHistory } from "./node-flow-history.ts";
import {
  layoutNodeFlowGrid,
  openNodeFlowDocument,
  placeBesideNodeFlowNode,
  settleNodeFlowLayout,
} from "./node-flow-placement.ts";

const portrait = { width: 720, height: 1280 };

function document(nodes: NodeFlowNode[]): NodeFlowDocument {
  return { ...createNodeFlowDocument(), nodes };
}
function image(id: string, x: number, y: number, extra: Partial<NodeFlowNode> = {}): NodeFlowNode {
  return { ...createNodeFlowNode("image", { x, y }, { id }), ...extra };
}
function withMedia(value: NodeFlowDocument, id: string, size: { width: number; height: number }) {
  return {
    ...value,
    nodes: value.nodes.map((node) =>
      node.id === id
        ? { ...node, media: { id: `${id}-media`, url: `https://img.berryon.ai/${id}`, ...size } }
        : node,
    ),
  };
}
const positions = (value: NodeFlowDocument) =>
  Object.fromEntries(value.nodes.map((node) => [node.id, node.position]));

test("grid tracks fit their largest frame and unused tracks take no space", () => {
  const placed = layoutNodeFlowGrid(
    [
      { id: "wide", column: 0, row: 0, width: 444, height: 250 },
      { id: "tall", column: 3, row: 0, width: 250, height: 444 },
      { id: "below", column: 3, row: 5, width: 250, height: 250 },
    ],
    { x: 120, y: 120 },
  );
  assert.deepEqual(placed.get("wide"), { x: 120, y: 120 });
  assert.deepEqual(placed.get("tall"), { x: 690, y: 120 });
  assert.deepEqual(placed.get("below"), { x: 690, y: 660 });
});

test("a taller result moves only the nodes below it and keeps the space the user left", () => {
  const before = document([
    image("a", 0, 0),
    image("close", 0, 280),
    image("far", 0, 1200),
    image("beside", 400, 300),
  ]);
  const after = settleNodeFlowLayout(before, withMedia(before, "a", portrait));
  assert.deepEqual(positions(after), {
    a: { x: 0, y: 0 },
    close: { x: 0, y: 474 },
    far: { x: 0, y: 1200 },
    beside: { x: 400, y: 300 },
  });
});

test("nodes the user stacked on purpose and dragged frames stay put", () => {
  const before = document([image("a", 0, 0), image("over", 20, 100)]);
  const result = withMedia(before, "a", portrait);
  assert.equal(settleNodeFlowLayout(before, result), result);
  const dragged = {
    ...before,
    nodes: before.nodes.map((node) =>
      node.id === "a" ? { ...node, position: { x: 0, y: -200 } } : node,
    ),
  };
  assert.equal(settleNodeFlowLayout(before, dragged), dragged);
});

test("a wider result takes its full frame only when the space is free", () => {
  const landscape = { width: 1920, height: 1080 };
  const alone = document([image("a", 0, 0)]);
  const free = settleNodeFlowLayout(alone, withMedia(alone, "a", landscape));
  assert.deepEqual(getNodeFlowNodeSize(free.nodes[0]!), { width: 444, height: 250 });
  const crowded = document([image("a", 0, 0), image("next", 370, 0)]);
  const fitted = settleNodeFlowLayout(crowded, withMedia(crowded, "a", landscape));
  assert.deepEqual(getNodeFlowNodeSize(fitted.nodes[0]!), { width: 250, height: 141 });
  assert.deepEqual(fitted.nodes[1]!.position, { x: 370, y: 0 });
});

test("undo and redo keep the room made for a result", () => {
  const history = createNodeFlowHistory();
  const start = document([image("a", 0, 0), image("b", 0, 300)]);
  const renamed = {
    ...start,
    nodes: start.nodes.map((node) => (node.id === "b" ? { ...node, title: "Shot 2" } : node)),
  };
  history.record(start, renamed);
  const settled = settleNodeFlowLayout(renamed, withMedia(renamed, "a", portrait));
  history.absorbLayout(renamed, settled);
  const undone = history.undo(settled);
  assert.equal(undone.nodes[1]!.title, "");
  assert.deepEqual(undone.nodes[1]!.position, { x: 0, y: 494 });
  assert.equal(history.canUndo(), false);
  assert.deepEqual(history.redo(undone).nodes[1]!.position, { x: 0, y: 494 });
});

test("opening an old Agent build separates its fixed rows once and leaves other nodes alone", () => {
  const saved = { size: { width: 250, height: 444 } };
  const clip = (id: string, y: number) =>
    createNodeFlowNode(
      "video",
      { x: 500, y },
      { id, media: { id, url: `https://img.berryon.ai/${id}`, ...portrait } },
    );
  const old = document([
    image("one", 0, 120, saved),
    image("two", 0, 460, saved),
    image("three", 0, 800, saved),
    clip("clip-one", 120),
    clip("clip-two", 460),
    image("hand", 1000, 77, saved),
    image("hand-over", 1010, 300, saved),
  ]);
  const opened = openNodeFlowDocument(old);
  assert.deepEqual(
    opened.nodes.map((node) => node.position.y),
    [120, 654, 1188, 120, 654, 77, 300],
  );
  assert.equal(openNodeFlowDocument(opened), opened);
});

test("a new node beside its source avoids what is already there", () => {
  const source = image("source", 0, 0);
  const taken = image("taken", 370, 0);
  assert.deepEqual(placeBesideNodeFlowNode([source], source, { width: 250, height: 250 }), {
    x: 370,
    y: 0,
  });
  assert.deepEqual(placeBesideNodeFlowNode([source, taken], source, { width: 250, height: 250 }), {
    x: 370,
    y: 340,
  });
});
