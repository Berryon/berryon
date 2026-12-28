import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import { getNodeFlowGroupBounds } from "./node-flow-groups.ts";
import { computeNodeFlowTidyLayout, tidyNodeFlowDocument } from "./node-flow-tidy.ts";

const item = (id: string, x: number, y: number, width = 250, height = 444) => ({
  id,
  x,
  y,
  width,
  height,
});
const link = (source: string, target: string) => ({ source, target });

test("a keyframe and its clip share a row, and an input sits next to its first use", () => {
  const placed = computeNodeFlowTidyLayout(
    [
      item("character", 40, 10),
      item("frame-2", 300, 700),
      item("frame-1", 310, 20),
      item("clip-1", 900, 900),
      item("clip-2", 905, 0),
      item("music", 0, 2000, 375, 120),
    ],
    [
      link("character", "frame-1"),
      link("character", "frame-2"),
      link("frame-1", "clip-1"),
      link("frame-2", "clip-2"),
      link("music", "clip-2"),
    ],
  );
  const at = (id: string) => placed.get(id)!;
  assert.deepEqual(at("character"), { x: 0, y: 0 });
  assert.equal(at("frame-1").y, at("character").y);
  assert.equal(at("clip-1").y, at("frame-1").y);
  assert.equal(at("clip-2").y, at("frame-2").y);
  assert.ok(at("frame-2").y >= at("frame-1").y + 444 + 90);
  assert.equal(at("music").x, at("frame-1").x);
});

test("connections that form a loop and links to missing nodes still give a layout", () => {
  const placed = computeNodeFlowTidyLayout(
    [item("a", 0, 0), item("b", 10, 10)],
    [link("a", "b"), link("b", "a"), link("a", "gone")],
  );
  assert.equal(placed.size, 2);
  assert.notEqual(placed.get("a")!.x, placed.get("b")!.x);
});

test("a group moves as one block and nothing lands inside its frame", () => {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a" }),
    createNodeFlowNode("image", { x: 40, y: 40 }, { id: "b" }),
    createNodeFlowNode("video", { x: 60, y: 60 }, { id: "c" }),
  ];
  document.groups = [{ id: "g", title: "Shots", color: "blue", nodeIds: ["a", "b"] }];
  document.edges = [{ id: "e", source: "b", target: "c" }];
  const tidy = tidyNodeFlowDocument(document);
  const bounds = getNodeFlowGroupBounds(tidy, tidy.groups![0]!)!;
  assert.ok(tidy.nodes[2]!.position.x >= bounds.x + bounds.width + 100);
  assert.equal(tidy.edges, document.edges);
});
