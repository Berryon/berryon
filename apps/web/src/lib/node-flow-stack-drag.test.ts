import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowStack,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  type NodeFlowStackDragPoint,
  resolveNodeFlowStackDragIn,
  resolveNodeFlowStackDragOut,
  resolveNodeFlowStackDropFeedback,
} from "./node-flow-stack-drag.ts";
import { addNodesToNodeFlowStack } from "./node-flow-stacks.ts";

function node(id: string, x: number, y: number, width = 100, height = 100) {
  return createNodeFlowNode(
    "image",
    { x, y },
    {
      id,
      title: `Node ${id}`,
      prompt: `Prompt ${id}`,
      size: { width, height },
    },
  );
}

function stack(id: string, nodeIds: string[]): NodeFlowStack {
  return { id, nodeIds };
}

function makeDocument({
  nodes,
  stacks,
  groups,
}: {
  nodes: ReturnType<typeof node>[];
  stacks?: NodeFlowStack[];
  groups?: NodeFlowGroup[];
}): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  if (stacks) document.stacks = stacks;
  if (groups) document.groups = groups;
  return document;
}

function point(id: string, x: number, y: number): NodeFlowStackDragPoint {
  return { id, center: { x, y } };
}

/**
 * Base fixture:
 * - stack `s1` (members a, b): bounds { x: -24, y: -24, width: 348, height: 148 }.
 * - stack `s2` (members c, d, smaller 20x20 nodes): bounds { x: 76, y: -24, width: 118, height: 68 }.
 * - nodes e/f exist but are not grouped or stacked.
 */
function baseDocument() {
  return makeDocument({
    nodes: [
      node("a", 0, 0),
      node("b", 200, 0),
      node("c", 100, 0, 20, 20),
      node("d", 150, 0, 20, 20),
      node("e", -10, 0),
      node("f", 0, 0),
    ],
    stacks: [stack("s1", ["a", "b"]), stack("s2", ["c", "d"])],
  });
}

test("drag in accepts free nodes whose centers are inside one stack", () => {
  const document = baseDocument();
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", 0, 0)]), {
    stackId: "s1",
    nodeIds: ["e"],
  });
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", -10, 0), point("f", 0, 0)]), {
    stackId: "s1",
    nodeIds: ["e", "f"],
  });
  assert.equal(resolveNodeFlowStackDragIn(document, [point("e", 400, 400)]), null);
  assert.deepEqual(resolveNodeFlowStackDragIn(document, []), null);
  assert.equal(
    resolveNodeFlowStackDragIn(document, null as unknown as NodeFlowStackDragPoint[]),
    null,
  );
});

test("drag in treats the stack bounds as inclusive and respects padding", () => {
  const document = baseDocument();
  // s1 bounds start at (-24, -24): the exact corner is inside, just outside is not.
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", -24, -24)]), {
    stackId: "s1",
    nodeIds: ["e"],
  });
  assert.equal(resolveNodeFlowStackDragIn(document, [point("e", -24.5, -24)]), null);
  // s2 has 24px padding: y=60 is outside s2's padded frame but inside s1.
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", 100, 60)]), {
    stackId: "s1",
    nodeIds: ["e"],
  });
  // The s2 border itself is inside the smaller (padding included) frame.
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", 76, 44)]), {
    stackId: "s2",
    nodeIds: ["e"],
  });
});

test("drag in ignores unknown ids and deduplicates by point id", () => {
  const document = baseDocument();
  assert.equal(resolveNodeFlowStackDragIn(document, [point("missing", 0, 0)]), null);
  assert.deepEqual(
    resolveNodeFlowStackDragIn(document, [
      point("e", 0, 0),
      point("e", 5000, 5000),
      point("e", 0, 0),
    ]),
    { stackId: "s1", nodeIds: ["e"] },
  );
  // First occurrence wins: an outside first point is not rescued by a later inside duplicate.
  assert.equal(
    resolveNodeFlowStackDragIn(document, [point("e", 5000, 5000), point("e", 0, 0)]),
    null,
  );
});

test("drag in rejects nodes that already belong to a group or another stack", () => {
  const grouped = makeDocument({
    nodes: [node("a", 0, 0), node("b", 200, 0), node("e", -10, 0), node("f", 0, 0)],
    stacks: [stack("s1", ["a", "b"])],
    groups: [{ id: "g", title: "Group", nodeIds: ["e", "f"], color: "blue" }],
  });
  assert.equal(resolveNodeFlowStackDragIn(grouped, [point("e", 0, 0)]), null);

  const stacked = makeDocument({
    nodes: [node("a", 0, 0), node("b", 200, 0), node("e", -10, 0), node("f", 0, 0)],
    stacks: [stack("s1", ["a", "b"]), stack("s2", ["e", "f"])],
  });
  assert.equal(resolveNodeFlowStackDragIn(stacked, [point("e", 0, 0)]), null);
  assert.equal(resolveNodeFlowStackDragIn(stacked, [point("a", 0, 0)]), null);
});

test("drag in requires every eligible center inside the same stack", () => {
  const document = baseDocument();
  assert.equal(
    resolveNodeFlowStackDragIn(document, [point("e", 0, 0), point("f", 5000, 5000)]),
    null,
  );
});

test("drag in picks the smallest overlapping stack", () => {
  const document = baseDocument();
  // (100, 0) is inside both s1 and s2; s2 has the smaller area.
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", 100, 0)]), {
    stackId: "s2",
    nodeIds: ["e"],
  });
});

test("drag in keeps document order when candidate areas tie", () => {
  const document = makeDocument({
    nodes: [
      node("t1a", 0, 0, 20, 20),
      node("t1b", 50, 0, 20, 20),
      node("t2a", 10, 0, 20, 20),
      node("t2b", 60, 0, 20, 20),
      node("e", 0, 0),
    ],
    stacks: [stack("t1", ["t1a", "t1b"]), stack("t2", ["t2a", "t2b"])],
  });
  assert.deepEqual(resolveNodeFlowStackDragIn(document, [point("e", 0, 0)]), {
    stackId: "t1",
    nodeIds: ["e"],
  });
});

test("drag out reports members whose centers left the expanded stack bounds", () => {
  const document = baseDocument();
  assert.deepEqual(
    resolveNodeFlowStackDragOut(document, [
      point("a", 1000, 1000),
      point("b", 50, 50),
      point("e", 5000, 5000),
      point("missing", 9000, 9000),
      point("a", 9000, 9000),
    ]),
    [{ stackId: "s1", nodeIds: ["a"] }],
  );
  assert.deepEqual(resolveNodeFlowStackDragOut(document, []), []);
  assert.equal(
    resolveNodeFlowStackDragOut(document, null as unknown as NodeFlowStackDragPoint[]).length,
    0,
  );
});

test("drag out keeps centers on the expanded boundary inside", () => {
  const document = baseDocument();
  // s1 expanded by the default 24px margin: x/y from -48 to 372/172.
  assert.deepEqual(resolveNodeFlowStackDragOut(document, [point("a", -48, -48)]), []);
  assert.deepEqual(resolveNodeFlowStackDragOut(document, [point("a", -48.5, 0)]), [
    { stackId: "s1", nodeIds: ["a"] },
  ]);
});

test("drag out normalizes the margin", () => {
  const document = baseDocument();
  // (-40, -40) is inside the default expanded frame but outside the raw bounds.
  assert.deepEqual(resolveNodeFlowStackDragOut(document, [point("a", -40, -40)]), []);
  assert.deepEqual(resolveNodeFlowStackDragOut(document, [point("a", -40, -40)], { margin: 0 }), [
    { stackId: "s1", nodeIds: ["a"] },
  ]);
  assert.deepEqual(
    resolveNodeFlowStackDragOut(document, [point("a", -40, -40)], { margin: Number.NaN }),
    [],
  );
  assert.deepEqual(
    resolveNodeFlowStackDragOut(document, [point("a", -40, -40)], { margin: -100 }),
    [{ stackId: "s1", nodeIds: ["a"] }],
  );
});

test("drag out handles several stacks without merging them", () => {
  const document = baseDocument();
  assert.deepEqual(
    resolveNodeFlowStackDragOut(document, [
      point("a", 5000, 5000),
      point("c", 5000, 5000),
      point("b", 50, 50),
      point("d", 100, 0),
    ]),
    [
      { stackId: "s1", nodeIds: ["a"] },
      { stackId: "s2", nodeIds: ["c"] },
    ],
  );
});

test("drag out skips stacks without existing member bounds", () => {
  const document = makeDocument({
    nodes: [node("a", 0, 0), node("b", 200, 0)],
    stacks: [stack("s1", ["a", "b"]), stack("ghost", ["x", "y"])],
  });
  assert.deepEqual(resolveNodeFlowStackDragOut(document, [point("a", 5000, 5000)]), [
    { stackId: "s1", nodeIds: ["a"] },
  ]);
});

test("neither resolver mutates the document or points", () => {
  const document = baseDocument();
  const points = [point("a", 5000, 5000), point("e", 0, 0)];
  const documentSnapshot = structuredClone(document);
  const pointsSnapshot = structuredClone(points);
  resolveNodeFlowStackDragIn(document, points);
  resolveNodeFlowStackDragOut(document, points);
  assert.deepEqual(document, documentSnapshot);
  assert.deepEqual(points, pointsSnapshot);
});

test("reports no feedback without points, inside candidates or known nodes", () => {
  const document = baseDocument();
  assert.equal(resolveNodeFlowStackDropFeedback(document, []), null);
  assert.equal(resolveNodeFlowStackDropFeedback(document, null), null);
  assert.equal(resolveNodeFlowStackDropFeedback(document, [point("e", 2_000, 2_000)]), null);
  assert.equal(resolveNodeFlowStackDropFeedback(document, [point("ghost", 100, 100)]), null);
});

test("marks a free node inside a stack as an eligible drop", () => {
  // (0, 0) is inside s1 only; s2 sits at x 76..194.
  const result = resolveNodeFlowStackDropFeedback(baseDocument(), [point("e", 0, 0)]);
  assert.deepEqual(result, { stackId: "s1", eligible: true, reason: null, acceptedCount: 1 });
});

test("mixed free + stacked selection follows the free nodes, matching drag stop", () => {
  const document = baseDocument();
  // a already belongs to s1, e is free; both centers are over s1, so the release adds only e.
  const points = [point("a", 0, 0), point("e", 0, 0)];
  assert.deepEqual(resolveNodeFlowStackDropFeedback(document, points), {
    stackId: "s1",
    eligible: true,
    reason: null,
    acceptedCount: 1,
  });
  assert.deepEqual(resolveNodeFlowStackDragIn(document, points), {
    stackId: "s1",
    nodeIds: ["e"],
  });
});

test("targets the stack under the free nodes when a stacked node sits over another", () => {
  const document = baseDocument();
  // Free e is over s1 (0, 0); stacked a is over s2 (100, 40). The free nodes pick s1.
  const points = [point("e", 0, 0), point("a", 100, 40)];
  assert.deepEqual(resolveNodeFlowStackDropFeedback(document, points), {
    stackId: "s1",
    eligible: true,
    reason: null,
    acceptedCount: 1,
  });
  assert.deepEqual(resolveNodeFlowStackDragIn(document, points), {
    stackId: "s1",
    nodeIds: ["e"],
  });
});

test("blocks a partial multi-drag where some free centers are outside the target", () => {
  const result = resolveNodeFlowStackDropFeedback(baseDocument(), [
    point("e", 0, 0),
    point("f", 2_000, 2_000),
  ]);
  assert.deepEqual(result, { stackId: "s1", eligible: false, reason: "outside", acceptedCount: 0 });
});

test("blocks a node that already belongs to a group or another stack", () => {
  const grouped = makeDocument({
    nodes: [node("a", 0, 0), node("b", 200, 0), node("f", 100, 40)],
    stacks: [stack("s1", ["a", "b"])],
    groups: [{ id: "g1", title: "Group", nodeIds: ["f"], color: "blue" }],
  });
  assert.deepEqual(resolveNodeFlowStackDropFeedback(grouped, [point("f", 0, 0)]), {
    stackId: "s1",
    eligible: false,
    reason: "grouped",
    acceptedCount: 0,
  });

  const stacked = baseDocument();
  assert.deepEqual(resolveNodeFlowStackDropFeedback(stacked, [point("a", 0, 0)]), {
    stackId: "s1",
    eligible: false,
    reason: "stacked",
    acceptedCount: 0,
  });
});

test("blocks a drop that would exceed the stack member limit", () => {
  const members = Array.from({ length: 50 }, (_, index) => node(`m${index}`, 0, 0, 20, 20));
  const document = makeDocument({
    nodes: [...members, node("free", 500, 500)],
    stacks: [
      stack(
        "full",
        members.map((item) => item.id),
      ),
    ],
  });
  assert.deepEqual(resolveNodeFlowStackDropFeedback(document, [point("free", 10, 10)]), {
    stackId: "full",
    eligible: false,
    reason: "full",
    acceptedCount: 0,
  });
});

test("capacity-truncates a valid drop exactly like the add helper", () => {
  // 49/50 members plus two free nodes: the add helper accepts one, so the feedback stays valid.
  const members = Array.from({ length: 49 }, (_, index) => node(`m${index}`, 0, 0, 20, 20));
  const document = makeDocument({
    nodes: [...members, node("f1", 500, 500), node("f2", 520, 500)],
    stacks: [
      stack(
        "s",
        members.map((item) => item.id),
      ),
    ],
  });
  const points = [point("f1", 10, 10), point("f2", 10, 10)];
  assert.deepEqual(resolveNodeFlowStackDropFeedback(document, points), {
    stackId: "s",
    eligible: true,
    reason: null,
    acceptedCount: 1,
  });
  const dragIn = resolveNodeFlowStackDragIn(document, points);
  assert.deepEqual(dragIn, { stackId: "s", nodeIds: ["f1"] });
  assert.deepEqual(addNodesToNodeFlowStack(document, "s", dragIn?.nodeIds ?? [])?.added, ["f1"]);
});

test("prefers the smaller overlapping stack frame on equal center counts", () => {
  const document = makeDocument({
    nodes: [
      node("a", 0, 0),
      node("b", 400, 0),
      node("c", 0, 0, 20, 20),
      node("d", 40, 0, 20, 20),
      node("e", 100, 40),
    ],
    stacks: [stack("big", ["a", "b"]), stack("small", ["c", "d"])],
  });
  assert.deepEqual(resolveNodeFlowStackDropFeedback(document, [point("e", 10, 10)]), {
    stackId: "small",
    eligible: true,
    reason: null,
    acceptedCount: 1,
  });
});

test("is deterministic and never mutates its input", () => {
  const document = baseDocument();
  const snapshot = structuredClone(document);
  const points = [point("e", 0, 0)];
  assert.deepEqual(
    resolveNodeFlowStackDropFeedback(document, points),
    resolveNodeFlowStackDropFeedback(document, points),
  );
  assert.deepEqual(document, snapshot);
});
