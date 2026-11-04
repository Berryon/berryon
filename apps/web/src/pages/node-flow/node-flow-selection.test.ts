import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "../../lib/node-flow.ts";
import {
  copyNodeFlowSelection,
  removeNodeFlowSelection,
} from "../../lib/node-flow-editor-actions.ts";
import {
  createNodeFlowCommandEdge,
  createNodeFlowDeselectChanges,
  createNodeFlowPreviewEdges,
  createNodeFlowSelectionChanges,
  createNodeFlowSingleSelectionChanges,
  selectNodeFlowNodes,
  syncNodeFlowEdgeSelection,
} from "./node-flow-selection.ts";

test("deleting newly pasted nodes cannot delete the original selected connection", () => {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "image" }),
    createNodeFlowNode("text", { x: 300, y: 0 }, { id: "text", text: "A note" }),
  ];
  document.edges = [{ id: "original", source: "image", target: "text" }];
  const previouslySelectedEdges = [{ ...document.edges[0], selected: true }];
  const pasted = copyNodeFlowSelection(document, document, ["image", "text"], { x: 600, y: 0 });
  const cleared = syncNodeFlowEdgeSelection(previouslySelectedEdges, previouslySelectedEdges, true);
  const displayed = syncNodeFlowEdgeSelection(cleared, pasted.document.edges, false);
  const deleted = removeNodeFlowSelection(
    pasted.document,
    pasted.nodeIds,
    displayed.filter((edge) => edge.selected).map((edge) => edge.id),
  );
  assert.deepEqual(deleted.nodes, document.nodes);
  assert.deepEqual(deleted.edges, document.edges);
  assert.equal(previouslySelectedEdges[0].selected, true);
});

test("ordinary graph synchronization preserves local edge selection without persisting it", () => {
  const edge = { id: "connection", source: "image", target: "text" };
  const displayed = syncNodeFlowEdgeSelection([{ ...edge, selected: true }], [edge], false);
  assert.equal(displayed[0].selected, true);
  assert.equal(displayed[0].sourceHandle, "output");
  assert.equal(displayed[0].targetHandle, "input");
  assert.deepEqual(edge, { id: "connection", source: "image", target: "text" });
});

test("branch preview connections follow port direction and stay outside canonical selection", () => {
  const right = createNodeFlowCommandEdge("command-right", "source", "output");
  const left = createNodeFlowCommandEdge("command-left", "source", "input");
  assert.equal(right.source, "source");
  assert.equal(right.target, "command-right");
  assert.equal(left.source, "command-left");
  assert.equal(left.target, "source");
  for (const edge of [right, left]) {
    assert.equal(edge.sourceHandle, "output");
    assert.equal(edge.targetHandle, "input");
    assert.deepEqual(edge.data, { command: true });
    assert.equal(edge.deletable, false);
    assert.equal(edge.selectable, false);
    assert.equal(edge.selected, false);
  }
  const canonical = [{ id: "saved", source: "first", target: "second" }];
  assert.deepEqual(syncNodeFlowEdgeSelection([...canonical, right], canonical, false), [
    { ...canonical[0], sourceHandle: "output", targetHandle: "input", selected: false },
  ]);
});

test("multi-source branch previews one uniquely identified command edge per source", () => {
  const previews = createNodeFlowPreviewEdges("command-multi", {
    sourceIds: ["a", "b", "c"],
  });
  assert.equal(previews.length, 3);
  assert.deepEqual(
    previews.map((edge) => [edge.id, edge.source, edge.target, edge.data?.command]),
    [
      ["command-multi-edge", "a", "command-multi", true],
      ["command-multi-edge-1", "b", "command-multi", true],
      ["command-multi-edge-2", "c", "command-multi", true],
    ],
  );
  const input = createNodeFlowPreviewEdges("command-in", {
    sourceIds: ["a", "b"],
    variant: "input",
  });
  assert.deepEqual(
    input.map((edge) => [edge.source, edge.target]),
    [
      ["command-in", "a"],
      ["command-in", "b"],
    ],
  );
  const explicit = createNodeFlowPreviewEdges("command-explicit", {
    sourceIds: ["a"],
    direction: "output",
  });
  assert.deepEqual(
    explicit.map((edge) => [edge.source, edge.target]),
    [["a", "command-explicit"]],
  );
  assert.deepEqual(createNodeFlowPreviewEdges("command-empty", { sourceIds: [] }), []);
});

test("single selection changes deselect other nodes and select the target", () => {
  const nodes = [
    { id: "a", selected: true },
    { id: "b", selected: false },
    { id: "c", selected: true },
  ];
  assert.deepEqual(createNodeFlowSingleSelectionChanges(nodes, "b"), [
    { type: "select", id: "a", selected: false },
    { type: "select", id: "c", selected: false },
    { type: "select", id: "b", selected: true },
  ]);
  assert.deepEqual(createNodeFlowSingleSelectionChanges(nodes, "a"), [
    { type: "select", id: "c", selected: false },
    { type: "select", id: "a", selected: true },
  ]);
  assert.deepEqual(createNodeFlowSingleSelectionChanges(nodes, "missing"), []);
  assert.deepEqual(
    createNodeFlowSingleSelectionChanges([{ id: "a", selected: true }, { id: "b" }], "a"),
    [],
  );
});

test("deselect changes clear every provided edge selection", () => {
  assert.deepEqual(createNodeFlowDeselectChanges(["e1", "e2"]), [
    { type: "select", id: "e1", selected: false },
    { type: "select", id: "e2", selected: false },
  ]);
  assert.deepEqual(createNodeFlowDeselectChanges([]), []);
});
test("multi selection changes select the target set and clear the others", () => {
  const nodes = [
    { id: "a", selected: false },
    { id: "b", selected: true },
    { id: "c", selected: false },
    { id: "d", selected: true },
  ];
  assert.deepEqual(createNodeFlowSelectionChanges(nodes, ["a", "c"]), [
    { type: "select", id: "a", selected: true },
    { type: "select", id: "b", selected: false },
    { type: "select", id: "c", selected: true },
    { type: "select", id: "d", selected: false },
  ]);
  assert.deepEqual(createNodeFlowSelectionChanges(nodes, ["b", "d"]), []);
  assert.deepEqual(createNodeFlowSelectionChanges(nodes, ["missing"]), [
    { type: "select", id: "b", selected: false },
    { type: "select", id: "d", selected: false },
  ]);
  assert.deepEqual(createNodeFlowSelectionChanges(nodes, []), [
    { type: "select", id: "b", selected: false },
    { type: "select", id: "d", selected: false },
  ]);
});

test("selection applier updates nodes and clears edge selections only when needed", () => {
  const nodeChanges: unknown[] = [];
  const edgeChanges: unknown[] = [];
  const target = {
    nodes: [
      { id: "a", selected: false },
      { id: "b", selected: false },
    ],
    selectedEdges: ["e1"],
    onNodesChange: (changes: unknown[]) => nodeChanges.push(...changes),
    onEdgesChange: (changes: unknown[]) => edgeChanges.push(...changes),
  };
  selectNodeFlowNodes(target, ["a", "b"]);
  assert.deepEqual(nodeChanges, [
    { type: "select", id: "a", selected: true },
    { type: "select", id: "b", selected: true },
  ]);
  assert.deepEqual(edgeChanges, [{ type: "select", id: "e1", selected: false }]);

  const quiet = { ...target, selectedEdges: [] as string[] };
  selectNodeFlowNodes(quiet, ["a", "b"]);
  assert.equal(edgeChanges.length, 1);
});
