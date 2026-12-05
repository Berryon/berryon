import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowStack,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import {
  addNodesToNodeFlowStack,
  createNodeFlowStack,
  getNodeFlowCollapsedMemberIds,
  getNodeFlowStackBounds,
  getNodeFlowStackForNode,
  getNodeFlowStackFrames,
  pruneNodeFlowStacks,
  removeNodeFlowStack,
  removeNodesFromNodeFlowStack,
  updateNodeFlowStack,
} from "./node-flow-stacks.ts";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function node(id: string, x = 0, y = 0) {
  return createNodeFlowNode(
    "image",
    { x, y },
    {
      id,
      title: `Node ${id}`,
      prompt: `Prompt ${id}`,
    },
  );
}

function stack(
  id: string,
  nodeIds: string[],
  extra: { title?: string; collapsed?: boolean } = {},
): NodeFlowStack {
  return { id, nodeIds, ...extra };
}

function group(id: string, nodeIds: string[]): NodeFlowGroup {
  return { id, title: `Group ${id}`, nodeIds, color: "blue" };
}

function makeDocument({
  nodeIds,
  groups,
  stacks,
  runs = [],
}: {
  nodeIds: string[];
  groups?: NodeFlowGroup[];
  stacks?: NodeFlowStack[];
  runs?: NodeFlowDocument["runs"];
}): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodeIds.map((id, index) => node(id, index * 100, 0)));
  if (groups) document.groups = groups;
  if (stacks) document.stacks = stacks;
  document.runs.push(...runs);
  return document;
}

test("create builds a schema-valid stack with defaults and preserves references", () => {
  const input = makeDocument({ nodeIds: ["a", "b", "c"] });
  const snapshot = structuredClone(input);
  const created = createNodeFlowStack(input, ["a", "b"]);
  assert.ok(created);
  assert.match(created.stack.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(created.stack.nodeIds, ["a", "b"]);
  assert.equal("title" in created.stack, false);
  assert.equal("collapsed" in created.stack, false);
  assert.deepEqual(created.document.stacks, [created.stack]);
  assert.equal(created.document.nodes, input.nodes);
  assert.equal(created.document.edges, input.edges);
  assert.equal(created.document.runs, input.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(created.document).success, true);
  assert.deepEqual(input, snapshot);
});

test("create filters unknown, duplicate, grouped and already-stacked nodes", () => {
  const input = makeDocument({
    nodeIds: ["a", "b", "c", "d", "e", "f"],
    groups: [group("g", ["c", "d"])],
    stacks: [stack("s", ["e", "f"])],
  });
  const created = createNodeFlowStack(input, ["a", "b", "unknown", "a", "c", "e"]);
  assert.ok(created);
  assert.deepEqual(created.stack.nodeIds, ["a", "b"]);
});

test("create validates member count, stack count, ids and titles", () => {
  const input = makeDocument({ nodeIds: ["a", "b", "c"] });
  assert.equal(createNodeFlowStack(input, ["a"]), null);
  assert.equal(createNodeFlowStack(input, ["a", "missing"]), null);

  const manyNodes = makeDocument({
    nodeIds: Array.from({ length: 51 }, (_, index) => `many-${index}`),
  });
  assert.equal(
    createNodeFlowStack(
      manyNodes,
      manyNodes.nodes.map((item) => item.id),
    ),
    null,
  );

  const fiftyStacks = Array.from({ length: 50 }, (_, index) =>
    stack(`stack-${index}`, [`s${index}-a`, `s${index}-b`]),
  );
  const full = makeDocument({
    nodeIds: Array.from(
      { length: 100 },
      (_, index) => `s${Math.floor(index / 2)}-${index % 2 === 0 ? "a" : "b"}`,
    ),
    stacks: fiftyStacks,
  });
  assert.equal(createNodeFlowStack(full, [full.nodes[0]!.id, full.nodes[1]!.id]), null);

  const explicit = createNodeFlowStack(input, ["a", "b"], { id: "custom-stack" });
  assert.ok(explicit);
  assert.equal(explicit.stack.id, "custom-stack");
  assert.equal(createNodeFlowStack(explicit.document, ["c", "a"], { id: "custom-stack" }), null);
  assert.equal(createNodeFlowStack(input, ["a", "b"], { title: "x".repeat(121) }), null);
});

test("create trims titles, keeps blank titles absent and supports collapsed", () => {
  const input = makeDocument({ nodeIds: ["a", "b", "c"] });
  const titled = createNodeFlowStack(input, ["a", "b"], { title: "  My stack  " });
  assert.ok(titled);
  assert.equal(titled.stack.title, "My stack");
  assert.equal("collapsed" in titled.stack, false);

  const collapsed = createNodeFlowStack(input, ["a", "b"], { title: "  ", collapsed: false });
  assert.ok(collapsed);
  assert.equal("title" in collapsed.stack, false);
  assert.equal(collapsed.stack.collapsed, false);
  assert.deepEqual(collapsed.document.stacks, [collapsed.stack]);
});

test("remove deletes one stack and drops the key for the last stack", () => {
  const input = makeDocument({
    nodeIds: ["a", "b", "c", "d"],
    stacks: [stack("first", ["a", "b"], { title: "First" }), stack("second", ["c", "d"])],
  });
  const snapshot = structuredClone(input);
  const removed = removeNodeFlowStack(input, "first");
  assert.ok(removed);
  assert.deepEqual(
    removed.stacks?.map((item) => item.id),
    ["second"],
  );
  assert.equal(removeNodeFlowStack(input, "missing"), null);
  assert.equal(removeNodeFlowStack(makeDocument({ nodeIds: ["a", "b"] }), "first"), null);

  const lastRemoved = removeNodeFlowStack(removed, "second");
  assert.ok(lastRemoved);
  assert.equal("stacks" in lastRemoved, false);
  assert.equal(lastRemoved.nodes, input.nodes);
  assert.equal(nodeFlowDocumentSchema.safeParse(lastRemoved).success, true);
  assert.deepEqual(input, snapshot);
});

test("update edits title and collapsed, clears blank titles and skips unchanged patches", () => {
  const input = makeDocument({
    nodeIds: ["a", "b"],
    stacks: [stack("s", ["a", "b"], { title: "Old", collapsed: true })],
  });
  const snapshot = structuredClone(input);

  const renamed = updateNodeFlowStack(input, "s", { title: "  New title ", collapsed: false });
  assert.ok(renamed);
  assert.deepEqual(renamed.stacks?.[0], {
    id: "s",
    nodeIds: ["a", "b"],
    title: "New title",
    collapsed: false,
  });
  assert.equal(nodeFlowDocumentSchema.safeParse(renamed).success, true);

  const cleared = updateNodeFlowStack(input, "s", { title: null });
  assert.ok(cleared);
  assert.equal("title" in (cleared.stacks?.[0] ?? {}), false);
  assert.equal(cleared.stacks?.[0]?.collapsed, true);
  const blank = updateNodeFlowStack(input, "s", { title: "   " });
  assert.ok(blank);
  assert.equal("title" in (blank.stacks?.[0] ?? {}), false);

  assert.equal(updateNodeFlowStack(input, "s", {}), input);
  assert.equal(updateNodeFlowStack(input, "s", { title: "Old", collapsed: true }), input);
  assert.equal(updateNodeFlowStack(input, "missing", { title: "x" }), null);
  assert.equal(updateNodeFlowStack(input, "s", { title: "x".repeat(121) }), null);
  assert.equal(updateNodeFlowStack(makeDocument({ nodeIds: ["a", "b"] }), "s", {}), null);
  assert.deepEqual(input, snapshot);
});

test("add appends unstacked nodes with capacity-limited partial adds", () => {
  const input = makeDocument({
    nodeIds: ["a", "b", "c", "d", "e", "f"],
    groups: [group("g", ["e", "f"])],
    stacks: [stack("s", ["a", "b"])],
  });
  const snapshot = structuredClone(input);
  const added = addNodesToNodeFlowStack(input, "s", ["c", "d", "unknown", "c", "e", "a"]);
  assert.ok(added);
  assert.deepEqual(added.added, ["c", "d"]);
  assert.deepEqual(added.document.stacks?.[0]?.nodeIds, ["a", "b", "c", "d"]);
  assert.equal(added.document.nodes, input.nodes);
  assert.equal(added.document.runs, input.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(added.document).success, true);
  assert.deepEqual(input, snapshot);

  const existingMemberIds = Array.from({ length: 49 }, (_, index) => `member-${index}`);
  const full = makeDocument({
    nodeIds: [...existingMemberIds, "extra-1", "extra-2"],
    stacks: [stack("big", existingMemberIds)],
  });
  const capped = addNodesToNodeFlowStack(full, "big", ["extra-1", "extra-2"]);
  assert.ok(capped);
  assert.deepEqual(capped.added, ["extra-1"]);
  assert.equal(capped.document.stacks?.[0]?.nodeIds.length, 50);
  assert.equal(addNodesToNodeFlowStack(capped.document, "big", ["extra-2"]), null);
});

test("add returns null for empty results and unknown stacks", () => {
  const input = makeDocument({ nodeIds: ["a", "b", "c"], stacks: [stack("s", ["a", "b"])] });
  assert.equal(addNodesToNodeFlowStack(input, "s", []), null);
  assert.equal(addNodesToNodeFlowStack(input, "s", ["a", "b"]), null);
  assert.equal(addNodesToNodeFlowStack(input, "s", ["missing"]), null);
  assert.equal(addNodesToNodeFlowStack(input, "missing", ["c"]), null);
  assert.equal(addNodesToNodeFlowStack(makeDocument({ nodeIds: ["a", "b"] }), "s", ["a"]), null);
});

test("remove members updates or dissolves the stack", () => {
  const input = makeDocument({
    nodeIds: ["a", "b", "c", "d"],
    stacks: [stack("s", ["a", "b", "c", "d"])],
  });
  const snapshot = structuredClone(input);
  const partial = removeNodesFromNodeFlowStack(input, "s", ["b", "unknown", "d", "b"]);
  assert.ok(partial);
  assert.deepEqual(partial.removed, ["b", "d"]);
  assert.deepEqual(partial.document.stacks?.[0]?.nodeIds, ["a", "c"]);
  assert.equal(nodeFlowDocumentSchema.safeParse(partial.document).success, true);
  assert.deepEqual(input, snapshot);

  const dissolved = removeNodesFromNodeFlowStack(input, "s", ["a", "b", "c"]);
  assert.ok(dissolved);
  assert.equal("stacks" in dissolved.document, false);
  assert.equal(nodeFlowDocumentSchema.safeParse(dissolved.document).success, true);

  assert.equal(removeNodesFromNodeFlowStack(input, "s", []), null);
  assert.equal(removeNodesFromNodeFlowStack(input, "s", ["unknown"]), null);
  assert.equal(removeNodesFromNodeFlowStack(input, "missing", ["a"]), null);
});

test("prune repairs missing, duplicate and conflicting members or returns the same reference", () => {
  const missingMember = makeDocument({
    nodeIds: ["a", "b"],
    stacks: [stack("s", ["a", "missing"])],
  });
  assert.equal(pruneNodeFlowStacks(missingMember).stacks, undefined);

  const duplicateMembers = makeDocument({
    nodeIds: ["a", "b"],
    stacks: [stack("s", ["a", "a", "b"])],
  });
  assert.deepEqual(pruneNodeFlowStacks(duplicateMembers).stacks?.[0]?.nodeIds, ["a", "b"]);

  const groupConflict = makeDocument({
    nodeIds: ["a", "b"],
    groups: [group("g", ["a"])],
    stacks: [stack("s", ["a", "b"])],
  });
  assert.equal(pruneNodeFlowStacks(groupConflict).stacks, undefined);

  const overlapping = makeDocument({
    nodeIds: ["a", "b", "c"],
    stacks: [stack("first", ["a", "b"]), stack("second", ["b", "c"])],
  });
  assert.deepEqual(
    pruneNodeFlowStacks(overlapping).stacks?.map((item) => item.id),
    ["first"],
  );

  const duplicateIds = makeDocument({
    nodeIds: ["a", "b"],
    stacks: [stack("same", ["a", "b"]), stack("same", ["a", "b"])],
  });
  assert.equal(pruneNodeFlowStacks(duplicateIds).stacks?.length, 1);

  const valid = makeDocument({ nodeIds: ["a", "b"], stacks: [stack("s", ["a", "b"])] });
  assert.equal(pruneNodeFlowStacks(valid), valid);
  assert.equal(pruneNodeFlowStacks(makeDocument({ nodeIds: ["a", "b"] })).stacks, undefined);
});

test("getNodeFlowStackForNode finds the first owning stack", () => {
  const input = makeDocument({
    nodeIds: ["a", "b", "c"],
    stacks: [stack("first", ["a", "b"]), stack("second", ["c"])],
  });
  assert.equal(getNodeFlowStackForNode(input, "a"), "first");
  assert.equal(getNodeFlowStackForNode(input, "c"), "second");
  assert.equal(getNodeFlowStackForNode(input, "missing"), null);
  assert.equal(getNodeFlowStackForNode(input, ""), null);
  assert.equal(getNodeFlowStackForNode(makeDocument({ nodeIds: ["a"] }), "a"), null);
});

test("stack bounds use explicit sizes, defaults and padding", () => {
  const sized = makeDocument({
    nodeIds: ["a", "b"],
    stacks: [stack("s", ["a", "b"])],
  });
  sized.nodes[0] = {
    ...sized.nodes[0]!,
    position: { x: 0, y: 0 },
    size: { width: 100, height: 50 },
  };
  sized.nodes[1] = {
    ...sized.nodes[1]!,
    position: { x: 300, y: 100 },
    size: { width: 200, height: 150 },
  };
  assert.deepEqual(getNodeFlowStackBounds(sized, sized.stacks![0]!), {
    x: -24,
    y: -24,
    width: 548,
    height: 298,
  });
  assert.deepEqual(getNodeFlowStackBounds(sized, sized.stacks![0]!, { padding: 0 }), {
    x: 0,
    y: 0,
    width: 500,
    height: 250,
  });
  assert.deepEqual(getNodeFlowStackBounds(sized, sized.stacks![0]!, { padding: Number.NaN }), {
    x: -24,
    y: -24,
    width: 548,
    height: 298,
  });

  const defaults = makeDocument({ nodeIds: ["a", "b"], stacks: [stack("s", ["a", "b"])] });
  assert.deepEqual(getNodeFlowStackBounds(defaults, defaults.stacks![0]!), {
    x: -24,
    y: -24,
    width: 398,
    height: 298,
  });

  const empty = makeDocument({ nodeIds: ["a"], stacks: [stack("s", ["x", "y"])] });
  assert.equal(getNodeFlowStackBounds(empty, empty.stacks![0]!), null);
});

test("stack frames keep document order and skip stacks without existing members", () => {
  const input = makeDocument({
    nodeIds: ["a", "b", "c", "d"],
    stacks: [
      stack("second", ["c", "d"]),
      stack("broken", ["missing-1", "missing-2"]),
      stack("first", ["a", "b"]),
    ],
  });
  const frames = getNodeFlowStackFrames(input);
  assert.deepEqual(
    frames.map((frame) => frame.stack.id),
    ["second", "first"],
  );
  assert.deepEqual(frames[1]?.bounds, { x: -24, y: -24, width: 398, height: 298 });
  assert.deepEqual(getNodeFlowStackFrames(makeDocument({ nodeIds: ["a", "b"] })), []);
});

test("mutations preserve the runs reference for a document with a real run", () => {
  const document = makeDocument({
    nodeIds: ["a", "b", "c"],
    stacks: [stack("s", ["a", "b"])],
  });
  const run = createNodeFlowRun(document, "a", PROJECT_ID);
  document.runs.push(run);
  const added = addNodesToNodeFlowStack(document, "s", ["c"]);
  assert.ok(added);
  assert.equal(added.document.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(added.document).success, true);

  const removed = removeNodesFromNodeFlowStack(added.document, "s", ["c"]);
  assert.ok(removed);
  assert.equal(removed.document.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(removed.document).success, true);

  const updated = updateNodeFlowStack(removed.document, "s", { title: "Named" });
  assert.ok(updated);
  assert.equal(updated.runs, document.runs);
});

test("collects the members hidden by collapsed stacks only", () => {
  const document = makeDocument({
    nodeIds: ["a", "b", "c", "d"],
    stacks: [
      { id: "collapsed", nodeIds: ["a", "b"] },
      { id: "explicit-collapsed", nodeIds: ["c"], collapsed: true },
      { id: "expanded", nodeIds: ["d"], collapsed: false },
    ],
  });
  assert.deepEqual([...getNodeFlowCollapsedMemberIds(document)].sort(), ["a", "b", "c"]);
  assert.equal(getNodeFlowCollapsedMemberIds(makeDocument({ nodeIds: ["a"] })).size, 0);
});
