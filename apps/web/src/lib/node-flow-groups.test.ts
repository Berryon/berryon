import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowGroupColor,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  canGroupNodeFlowSelection,
  createNodeFlowGroup,
  getNodeFlowGroupBounds,
  getNodeFlowGroupForNode,
  getNodeFlowGroupFrames,
  groupableNodeFlowNodeIds,
  moveNodeFlowGroupMembers,
  pruneNodeFlowGroups,
  removeNodeFlowGroup,
  updateNodeFlowGroup,
} from "./node-flow-groups.ts";

function imageNode(
  id: string,
  x: number,
  y: number,
  extras: { width?: number; height?: number } = {},
) {
  return createNodeFlowNode(
    "image",
    { x, y },
    {
      id,
      title: `Node ${id}`,
      prompt: `Prompt ${id}`,
      ...(extras.width && extras.height
        ? { size: { width: extras.width, height: extras.height } }
        : {}),
    },
  );
}

function textNode(id: string, x: number, y: number) {
  return createNodeFlowNode("text", { x, y }, { id, title: `Text ${id}`, text: `Copy ${id}` });
}

function documentWith(nodes: ReturnType<typeof imageNode>[], groups?: NodeFlowGroup[]) {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  if (groups) document.groups = groups;
  return document;
}

function group(
  id: string,
  nodeIds: string[],
  title = `Group ${id}`,
  color: NodeFlowGroupColor = "blue",
): NodeFlowGroup {
  return { id, title, nodeIds, color };
}

test("create stores a validated group with defaults and leaves the input untouched", () => {
  const input = documentWith([
    imageNode("a", 0, 0),
    imageNode("b", 300, 0),
    imageNode("c", 600, 0),
  ]);
  const snapshot = structuredClone(input);
  const created = createNodeFlowGroup(input, ["a", "b"]);
  assert.ok(created);
  assert.match(created.group.id, /^[0-9a-f-]{36}$/);
  assert.equal(created.group.title, "Group 1");
  assert.equal(created.group.color, "blue");
  assert.deepEqual(created.group.nodeIds, ["a", "b"]);
  assert.deepEqual(created.document.groups, [created.group]);
  assert.equal(created.document.nodes.length, 3);
  assert.equal(nodeFlowDocumentSchema.safeParse(created.document).success, true);
  assert.deepEqual(input, snapshot);
});

test("create assigns the next unused color and sequential default titles", () => {
  let document = documentWith(
    ["a", "b", "c", "d", "e", "f"].map((id, index) => imageNode(id, index * 100, 0)),
  );
  const colors: NodeFlowGroupColor[] = [];
  for (const [ids, title] of [
    [["a", "b"], "Group 1"],
    [["c", "d"], "Group 2"],
    [["e", "f"], "Group 3"],
  ] as const) {
    const created = createNodeFlowGroup(document, ids);
    assert.ok(created);
    document = created.document;
    colors.push(created.group.color);
    assert.equal(created.group.title, title);
  }
  assert.deepEqual(colors, ["blue", "green", "amber"]);
});

test("create filters unknown and duplicate ids before validating the membership", () => {
  const input = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(input, ["a", "missing", "a", "b", "b"]);
  assert.ok(created);
  assert.deepEqual(created.group.nodeIds, ["a", "b"]);
});

test("create rejects invalid selections, grouped members and limit overflows", () => {
  const input = documentWith([
    imageNode("a", 0, 0),
    imageNode("b", 300, 0),
    imageNode("c", 600, 0),
  ]);
  assert.equal(createNodeFlowGroup(input, []), null);
  assert.equal(createNodeFlowGroup(input, ["a"]), null);
  assert.equal(createNodeFlowGroup(input, ["a", "missing"]), null);
  assert.equal(createNodeFlowGroup(input, ["a", "a"]), null);

  const first = createNodeFlowGroup(input, ["a", "b"]);
  assert.ok(first);
  assert.equal(createNodeFlowGroup(first.document, ["c", "a"]), null);

  const manyNodes = documentWith(
    Array.from({ length: 51 }, (_, index) => imageNode(`many-${index}`, index, 0)),
  );
  assert.equal(
    createNodeFlowGroup(
      manyNodes,
      manyNodes.nodes.map((node) => node.id),
    ),
    null,
  );

  const fiftyGroups: NodeFlowGroup[] = Array.from({ length: 50 }, (_, index) =>
    group(`group-${index}`, [`g${index}-a`, `g${index}-b`]),
  );
  const fullGroupDocument = documentWith(
    Array.from({ length: 100 }, (_, index) =>
      imageNode(`g${Math.floor(index / 2)}-${index % 2 === 0 ? "a" : "b"}`, index, 0),
    ),
    fiftyGroups,
  );
  assert.equal(
    createNodeFlowGroup(fullGroupDocument, [
      fullGroupDocument.nodes[0]!.id,
      fullGroupDocument.nodes[1]!.id,
    ]),
    null,
  );

  const duplicateId = createNodeFlowGroup(input, ["a", "b"], { id: "custom" });
  assert.ok(duplicateId);
  assert.equal(createNodeFlowGroup(duplicateId.document, ["b", "c"], { id: "custom" }), null);
});

test("create accepts explicit id, trimmed title and color but rejects blank or invalid values", () => {
  const input = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(input, ["a", "b"], {
    id: "team-group",
    title: "  Team A  ",
    color: "rose",
  });
  assert.ok(created);
  assert.equal(created.group.id, "team-group");
  assert.equal(created.group.title, "Team A");
  assert.equal(created.group.color, "rose");
  assert.deepEqual(created.document.groups?.[0], created.group);
  assert.equal(nodeFlowDocumentSchema.safeParse(created.document).success, true);

  assert.equal(createNodeFlowGroup(input, ["a", "b"], { title: "   " }), null);
  assert.equal(createNodeFlowGroup(input, ["a", "b"], { title: "x".repeat(121) }), null);
  assert.equal(
    createNodeFlowGroup(input, ["a", "b"], {
      color: "purple" as unknown as NodeFlowGroupColor,
    }),
    null,
  );
  assert.equal(createNodeFlowGroup(input, ["a", "b"], { id: "" }), null);
});

test("remove deletes one group, drops empty groups arrays and rejects unknown ids", () => {
  const input = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0), imageNode("c", 600, 0), imageNode("d", 900, 0)],
    [group("first", ["a", "b"], "First"), group("second", ["c", "d"], "Second", "green")],
  );
  const snapshot = structuredClone(input);
  const removed = removeNodeFlowGroup(input, "first");
  assert.ok(removed);
  assert.deepEqual(
    removed.groups?.map((item) => item.id),
    ["second"],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(removed).success, true);
  assert.equal(removeNodeFlowGroup(input, "missing"), null);
  assert.equal(removeNodeFlowGroup(documentWith([imageNode("a", 0, 0)]), "first"), null);

  const lastRemoved = removeNodeFlowGroup(removed, "second");
  assert.ok(lastRemoved);
  assert.equal("groups" in lastRemoved, false);
  assert.equal(nodeFlowDocumentSchema.safeParse(lastRemoved).success, true);
  assert.deepEqual(input, snapshot);
});

test("update trims the title, changes the color and validates the patch", () => {
  const input = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0), imageNode("c", 600, 0), imageNode("d", 900, 0)],
    [group("g", ["a", "b"], "Old", "blue"), group("other", ["c", "d"], "Other", "green")],
  );
  const snapshot = structuredClone(input);
  const updated = updateNodeFlowGroup(input, "g", { title: "  New title ", color: "violet" });
  assert.ok(updated);
  assert.deepEqual(updated.groups?.[0], {
    id: "g",
    title: "New title",
    nodeIds: ["a", "b"],
    color: "violet",
  });
  assert.equal(updateNodeFlowGroup(input, "missing", { title: "x" }), null);
  assert.equal(updateNodeFlowGroup(input, "g", { title: "   " }), null);
  assert.equal(updateNodeFlowGroup(input, "g", { title: "x".repeat(121) }), null);
  assert.equal(
    updateNodeFlowGroup(input, "g", { color: "pink" as unknown as NodeFlowGroupColor }),
    null,
  );
  const untouched = updateNodeFlowGroup(input, "g", {});
  assert.ok(untouched);
  assert.deepEqual(untouched.groups?.[0], input.groups?.[0]);
  assert.equal(untouched.groups?.[1], input.groups?.[1]);
  assert.deepEqual(input, snapshot);
});

test("move translates only the member nodes and rejects invalid deltas", () => {
  const input = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0), imageNode("c", 100, 100)],
    [group("g", ["a", "b"])],
  );
  const snapshot = structuredClone(input);
  const moved = moveNodeFlowGroupMembers(input, "g", 50, -20);
  assert.ok(moved);
  assert.deepEqual(
    moved.nodes.map((node) => [node.id, node.position.x, node.position.y]),
    [
      ["a", 50, -20],
      ["b", 350, -20],
      ["c", 100, 100],
    ],
  );
  assert.equal(moved.nodes[2], input.nodes[2]);
  assert.equal(nodeFlowDocumentSchema.safeParse(moved).success, true);
  assert.deepEqual(input, snapshot);

  assert.equal(moveNodeFlowGroupMembers(input, "missing", 1, 1), null);
  assert.equal(moveNodeFlowGroupMembers(input, "g", Number.NaN, 0), null);
  assert.equal(moveNodeFlowGroupMembers(input, "g", 0, Number.POSITIVE_INFINITY), null);
});

test("move clamps member positions to the document position bounds", () => {
  const input = documentWith(
    [imageNode("a", 999_999, -999_999), imageNode("b", 0, 0)],
    [group("g", ["a", "b"])],
  );
  const moved = moveNodeFlowGroupMembers(input, "g", 10, -10);
  assert.ok(moved);
  assert.deepEqual(moved.nodes[0]?.position, { x: 1_000_000, y: -1_000_000 });
  assert.equal(nodeFlowDocumentSchema.safeParse(moved).success, true);
});

test("prune drops missing members, duplicate members, orphan groups and claims members once", () => {
  const nodes = [imageNode("a", 0, 0), imageNode("b", 300, 0), imageNode("c", 600, 0)];
  const missingMember = documentWith(nodes, [group("gone", ["a", "missing"])]);
  assert.equal(pruneNodeFlowGroups(missingMember).groups, undefined);

  const duplicateMembers = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0)],
    [group("dupes", ["a", "a", "b"])],
  );
  const deduped = pruneNodeFlowGroups(duplicateMembers);
  assert.deepEqual(deduped.groups?.[0]?.nodeIds, ["a", "b"]);

  const orphan = documentWith(nodes, [group("orphan", ["x", "y"])]);
  assert.equal(pruneNodeFlowGroups(orphan).groups, undefined);

  const overlapping = documentWith(nodes, [
    group("first", ["a", "b"], "First", "blue"),
    group("second", ["b", "c"], "Second", "green"),
  ]);
  const prunedOverlap = pruneNodeFlowGroups(overlapping);
  assert.deepEqual(
    prunedOverlap.groups?.map((item) => item.id),
    ["first"],
  );

  const duplicateGroupId = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0)],
    [group("same", ["a", "b"], "First", "blue"), group("same", ["a", "b"], "Second", "green")],
  );
  assert.equal(pruneNodeFlowGroups(duplicateGroupId).groups?.length, 1);
});

test("prune returns the same reference when there is nothing to repair", () => {
  assert.equal(pruneNodeFlowGroups(documentWith([imageNode("a", 0, 0)])).groups, undefined);
  const valid = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0)],
    [group("g", ["a", "b"])],
  );
  assert.equal(pruneNodeFlowGroups(valid), valid);
});

test("bounds use explicit sizes, default node sizes and padding", () => {
  const sized = documentWith(
    [
      imageNode("a", 0, 0, { width: 100, height: 50 }),
      imageNode("b", 300, 100, { width: 200, height: 150 }),
    ],
    [group("g", ["a", "b"])],
  );
  assert.deepEqual(getNodeFlowGroupBounds(sized, sized.groups![0]!), {
    x: -24,
    y: -24,
    width: 548,
    height: 298,
  });
  assert.deepEqual(getNodeFlowGroupBounds(sized, sized.groups![0]!, { padding: 0 }), {
    x: 0,
    y: 0,
    width: 500,
    height: 250,
  });
  assert.deepEqual(getNodeFlowGroupBounds(sized, sized.groups![0]!, { padding: Number.NaN }), {
    x: -24,
    y: -24,
    width: 548,
    height: 298,
  });

  const defaults = documentWith(
    [textNode("t1", 0, 0), textNode("t2", 300, 0)],
    [group("g", ["t1", "t2"])],
  );
  assert.deepEqual(getNodeFlowGroupBounds(defaults, defaults.groups![0]!), {
    x: -24,
    y: -24,
    width: 598,
    height: 298,
  });

  const imageDefaults = documentWith(
    [
      createNodeFlowNode(
        "image",
        { x: 0, y: 0 },
        {
          id: "wide",
          media: {
            id: "media-wide",
            url: "https://img.berryon.art/wide.png",
            width: 1000,
            height: 500,
          },
        },
      ),
    ],
    [group("g", ["wide", "missing-member"])],
  );
  assert.deepEqual(getNodeFlowGroupBounds(imageDefaults, imageDefaults.groups![0]!), {
    x: -24,
    y: -24,
    width: 548,
    height: 298,
  });

  const empty = documentWith([imageNode("a", 0, 0)], [group("empty", ["x", "y"])]);
  assert.equal(getNodeFlowGroupBounds(empty, empty.groups![0]!), null);
});

test("frames preserve document order and skip groups without existing members", () => {
  const input = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0), imageNode("c", 600, 0), imageNode("d", 900, 0)],
    [
      group("second", ["c", "d"], "Second", "violet"),
      group("broken", ["missing-1", "missing-2"]),
      group("first", ["a", "b"], "First", "blue"),
    ],
  );
  const frames = getNodeFlowGroupFrames(input);
  assert.deepEqual(
    frames.map((frame) => frame.group.id),
    ["second", "first"],
  );
  assert.deepEqual(frames[1]?.bounds, { x: -24, y: -24, width: 598, height: 298 });
  assert.deepEqual(getNodeFlowGroupFrames(documentWith([imageNode("a", 0, 0)])), []);
});

test("getNodeFlowGroupForNode finds the first owning group", () => {
  const input = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0), imageNode("c", 600, 0)],
    [group("first", ["a", "b"]), group("second", ["c"])],
  );
  assert.equal(getNodeFlowGroupForNode(input, "a"), "first");
  assert.equal(getNodeFlowGroupForNode(input, "b"), "first");
  assert.equal(getNodeFlowGroupForNode(input, "missing"), null);
  assert.equal(getNodeFlowGroupForNode(input, ""), null);
  assert.equal(getNodeFlowGroupForNode(documentWith([imageNode("a", 0, 0)]), "a"), null);

  const anomalous = documentWith(
    [imageNode("a", 0, 0), imageNode("b", 300, 0)],
    [group("first", ["a", "b"]), group("second", ["a"])],
  );
  assert.equal(getNodeFlowGroupForNode(anomalous, "a"), "first");
});

test("creating a group keeps the original runs array so grouping stays undoable", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  assert.equal(created.document.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(created.document).success, true);
});

test("updating a group with unchanged title/color does not create a document change", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const group = created.group;
  assert.equal(updateNodeFlowGroup(created.document, group.id, {}), created.document);
  assert.equal(
    updateNodeFlowGroup(created.document, group.id, { title: `  ${group.title}  ` }),
    created.document,
  );
  assert.equal(
    updateNodeFlowGroup(created.document, group.id, { title: group.title, color: group.color }),
    created.document,
  );
  const changed = updateNodeFlowGroup(created.document, group.id, { title: "Renamed" });
  assert.ok(changed);
  assert.notEqual(changed, created.document);
});

test("groupable selection excludes unknown, duplicate and already grouped nodes", () => {
  const document = documentWith([
    imageNode("a", 0, 0),
    imageNode("b", 300, 0),
    imageNode("c", 600, 0),
    imageNode("d", 900, 0),
  ]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  assert.deepEqual(groupableNodeFlowNodeIds(created.document, ["a", "b"]), []);
  assert.deepEqual(groupableNodeFlowNodeIds(created.document, ["a", "c", "c", "d", "unknown"]), [
    "c",
    "d",
  ]);
  assert.equal(canGroupNodeFlowSelection(created.document, ["a", "b"]), false);
  assert.equal(canGroupNodeFlowSelection(created.document, ["a", "c"]), false);
  assert.equal(canGroupNodeFlowSelection(created.document, ["c", "d"]), true);
  assert.equal(canGroupNodeFlowSelection(created.document, ["a", "c", "d"]), true);
  assert.equal(canGroupNodeFlowSelection(created.document, ["c", "c"]), false);
});
