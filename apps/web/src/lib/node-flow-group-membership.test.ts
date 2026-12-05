import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowGroupColor,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import {
  addNodesToNodeFlowGroup,
  removeNodesFromNodeFlowGroup,
} from "./node-flow-group-membership.ts";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function node(id: string) {
  return createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id,
      title: `Node ${id}`,
      prompt: `Prompt ${id}`,
    },
  );
}

function group(id: string, nodeIds: string[], color: NodeFlowGroupColor = "blue"): NodeFlowGroup {
  return { id, title: `Group ${id}`, nodeIds, color };
}

function makeDocument(
  nodeIds: string[],
  groups: NodeFlowGroup[] = [],
  runs: NodeFlowDocument["runs"] = [],
): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodeIds.map(node));
  if (groups.length > 0) document.groups = groups;
  document.runs.push(...runs);
  return document;
}

test("add appends ungrouped nodes while keeping unrelated document references", () => {
  const document = makeDocument(
    ["a", "b", "c", "d", "e"],
    [group("first", ["a", "b"]), group("second", ["c", "d"], "green")],
  );
  const snapshot = structuredClone(document);
  const result = addNodesToNodeFlowGroup(document, "first", ["e"]);
  assert.ok(result);
  assert.deepEqual(result.added, ["e"]);
  assert.deepEqual(result.document.groups?.[0]?.nodeIds, ["a", "b", "e"]);
  assert.equal(result.document.groups?.[1], document.groups?.[1]);
  assert.notEqual(result.document.groups, document.groups);
  assert.notEqual(result.document.groups?.[0], document.groups?.[0]);
  assert.equal(result.document.nodes, document.nodes);
  assert.equal(result.document.edges, document.edges);
  assert.equal(result.document.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(result.document).success, true);
  assert.deepEqual(document, snapshot);
});

test("add filters unknown, duplicate, target and other-group members", () => {
  const document = makeDocument(
    ["a", "b", "c", "d", "e"],
    [group("first", ["a", "b"]), group("second", ["c", "d"], "green")],
  );
  const result = addNodesToNodeFlowGroup(document, "first", ["d", "unknown", "a", "e", "e", "c"]);
  assert.ok(result);
  assert.deepEqual(result.added, ["e"]);
  assert.deepEqual(result.document.groups?.[0]?.nodeIds, ["a", "b", "e"]);
});

test("add caps the group at the 50 member limit", () => {
  const existingMemberIds = Array.from({ length: 49 }, (_, index) => `member-${index}`);
  const document = makeDocument(
    [...existingMemberIds, "extra-1", "extra-2", "extra-3"],
    [group("big", existingMemberIds)],
  );
  const result = addNodesToNodeFlowGroup(document, "big", ["extra-1", "extra-2", "extra-3"]);
  assert.ok(result);
  assert.deepEqual(result.added, ["extra-1"]);
  assert.equal(result.document.groups?.[0]?.nodeIds.length, 50);
  assert.equal(nodeFlowDocumentSchema.safeParse(result.document).success, true);

  const full = addNodesToNodeFlowGroup(result.document, "big", ["extra-2"]);
  assert.equal(full, null);
});

test("add returns null for empty results and unknown groups", () => {
  const document = makeDocument(["a", "b", "c"], [group("first", ["a", "b"])]);
  assert.equal(addNodesToNodeFlowGroup(document, "first", []), null);
  assert.equal(addNodesToNodeFlowGroup(document, "first", ["a", "b"]), null);
  assert.equal(addNodesToNodeFlowGroup(document, "first", ["missing"]), null);
  assert.equal(addNodesToNodeFlowGroup(document, "missing", ["c"]), null);
  assert.equal(addNodesToNodeFlowGroup(makeDocument(["a", "b"]), "first", ["a"]), null);
});

test("add rejects documents that would stay schema-invalid", () => {
  const invalid = makeDocument(
    ["a", "b", "c"],
    [group("first", ["a", "b"]), group("second", ["b", "c"], "green")],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(invalid).success, false);
  assert.equal(addNodesToNodeFlowGroup(invalid, "first", ["c"]), null);
});

test("add preserves the runs reference for generated nodes", () => {
  const document = makeDocument(["a", "b", "c"], [group("first", ["a", "b"])]);
  const run = createNodeFlowRun(document, "a", PROJECT_ID);
  document.runs.push(run);
  const result = addNodesToNodeFlowGroup(document, "first", ["c"]);
  assert.ok(result);
  assert.deepEqual(result.added, ["c"]);
  assert.equal(result.document.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(result.document).success, true);
});

test("remove deletes selected members and keeps the group when two remain", () => {
  const document = makeDocument(["a", "b", "c", "d"], [group("first", ["a", "b", "c", "d"])]);
  const snapshot = structuredClone(document);
  const result = removeNodesFromNodeFlowGroup(document, "first", ["b"]);
  assert.ok(result);
  assert.deepEqual(result.removed, ["b"]);
  assert.deepEqual(result.document.groups?.[0]?.nodeIds, ["a", "c", "d"]);
  assert.equal(result.document.nodes, document.nodes);
  assert.equal(result.document.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(result.document).success, true);
  assert.deepEqual(document, snapshot);
});

test("remove intersects the input with members, deduplicates and keeps input order", () => {
  const document = makeDocument(["a", "b", "c", "d"], [group("first", ["a", "b", "c", "d"])]);
  const result = removeNodesFromNodeFlowGroup(document, "first", ["d", "unknown", "b", "d"]);
  assert.ok(result);
  assert.deepEqual(result.removed, ["d", "b"]);
  assert.deepEqual(result.document.groups?.[0]?.nodeIds, ["a", "c"]);
});

test("remove dissolves a group that would drop below two members", () => {
  const only = makeDocument(["a", "b"], [group("solo", ["a", "b"])]);
  const dissolved = removeNodesFromNodeFlowGroup(only, "solo", ["a"]);
  assert.ok(dissolved);
  assert.deepEqual(dissolved.removed, ["a"]);
  assert.equal("groups" in dissolved.document, false);
  assert.equal(nodeFlowDocumentSchema.safeParse(dissolved.document).success, true);

  const other = group("other", ["c", "d"], "green");
  const multi = makeDocument(["a", "b", "c", "d"], [group("first", ["a", "b"]), other]);
  const oneGone = removeNodesFromNodeFlowGroup(multi, "first", ["a"]);
  assert.ok(oneGone);
  assert.deepEqual(
    oneGone.document.groups?.map((item) => item.id),
    ["other"],
  );
  assert.equal(oneGone.document.groups?.[0], other);
  assert.equal(nodeFlowDocumentSchema.safeParse(oneGone.document).success, true);
  assert.equal(multi.groups?.length, 2);
});

test("remove returns null without a group or member intersection", () => {
  const document = makeDocument(["a", "b", "c"], [group("first", ["a", "b"])]);
  assert.equal(removeNodesFromNodeFlowGroup(document, "first", []), null);
  assert.equal(removeNodesFromNodeFlowGroup(document, "first", ["c"]), null);
  assert.equal(removeNodesFromNodeFlowGroup(document, "first", ["missing"]), null);
  assert.equal(removeNodesFromNodeFlowGroup(document, "missing", ["a"]), null);
  assert.equal(removeNodesFromNodeFlowGroup(makeDocument(["a", "b"]), "first", ["a"]), null);
});

test("remove refuses documents that would stay schema-invalid", () => {
  const invalid = makeDocument(
    ["a", "b", "c"],
    [group("first", ["a", "b"]), group("broken", ["c", "missing-member"], "green")],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(invalid).success, false);
  // Dissolving `first` leaves the invalid `broken` group in place, so the edit is rejected.
  assert.equal(removeNodesFromNodeFlowGroup(invalid, "first", ["a"]), null);
});
