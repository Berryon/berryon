import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "@repo/shared";
import {
  parseNodeFlowClipboard,
  serializeNodeFlowClipboard,
} from "../pages/node-flow/node-flow-clipboard.ts";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
} from "./node-flow.ts";
import {
  copyNodeFlowSelection,
  moveNodeFlowNodes,
  removeNodeFlowSelection,
  resizeNodeFlowNodes,
} from "./node-flow-editor-actions.ts";
import { createNodeFlowHistory } from "./node-flow-history.ts";

function graph() {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "source", media: { id: "uploaded", url: "https://img.berryon.ai/reference.png" } },
    ),
    createNodeFlowNode("image", { x: 400, y: 0 }, { id: "output", prompt: "Create a variation" }),
  ];
  document.edges = [{ id: "source-output", source: "source", target: "output" }];
  return document;
}

test("undo restores deleted content and its connections without changing saved revision", () => {
  const document = graph();
  const history = createNodeFlowHistory();
  const removed = removeNodeFlowSelection(document, ["source"], []);
  history.record(document, removed);
  const restored = history.undo({ ...removed, revision: 17 });
  assert.deepEqual(restored.nodes, document.nodes);
  assert.deepEqual(restored.edges, document.edges);
  assert.equal(restored.revision, 17);
  assert.equal(restored.runs, document.runs);
  assert.equal(history.redo(restored).nodes.length, 1);
});

test("active run preserves recovery identity and running node while idle undo remains intact", () => {
  const document = graph();
  const history = createNodeFlowHistory();
  const edited = {
    ...document,
    nodes: document.nodes.map((node) => ({ ...node, position: { x: node.position.x + 50, y: 0 } })),
  };
  history.record(document, edited);
  const run = createNodeFlowRun(edited, "output", "00000000-0000-4000-8000-000000000001");
  const started = beginNodeFlowRun(edited, run);
  history.sync(started);
  assert.equal(history.canUndo(), true);
  const undone = history.undo(started);
  assert.equal(undone.runs[0].id, run.id);
  // Active running node stays frozen at x: 450 while idle source returns to x: 0.
  assert.deepEqual(undone.nodes.find((n) => n.id === "source")?.position, { x: 0, y: 0 });
  assert.deepEqual(undone.nodes.find((n) => n.id === "output")?.position, { x: 450, y: 0 });
  assert.equal(history.redo(undone).nodes.find((n) => n.id === "source")?.position.x, 50);
});

test("copying a generated branch keeps media provenance and remaps connections without copying execution ownership", () => {
  const document = graph();
  const run = createNodeFlowRun(document, "output", "00000000-0000-4000-8000-000000000001");
  const completed = applyNodeFlowTask(beginNodeFlowRun(document, run), run.id, {
    id: crypto.randomUUID(),
    projectId: run.request.input.projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      {
        mediaId: crypto.randomUUID(),
        mediaType: "image",
        url: "https://img.berryon.ai/result.png",
        width: 1536,
        height: 864,
      },
    ],
  });
  const copied = copyNodeFlowSelection(completed, completed, ["source", "output"]);
  assert.equal(copied.nodeIds.length, 2);
  assert.equal(new Set(copied.document.nodes.map((node) => node.id)).size, 4);
  assert.equal(copied.document.runs, completed.runs);
  assert.equal(copied.document.runs.length, 1);
  assert.deepEqual(copied.document.nodes[2].position, { x: 48, y: 48 });
  assert.deepEqual(copied.document.nodes[3].origin, completed.nodes[1].origin);
  assert.ok(completed.nodes[1].resultHistory);
  assert.equal(Object.hasOwn(copied.document.nodes[3], "resultHistory"), false);
  assert.deepEqual(copied.document.edges[1], {
    id: copied.document.edges[1].id,
    source: copied.nodeIds[0],
    target: copied.nodeIds[1],
  });
  assert.equal(nodeFlowDocumentSchema.safeParse(copied.document).success, true);
  const nextRun = createNodeFlowRun(
    copied.document,
    copied.nodeIds[1],
    run.request.input.projectId,
  );
  assert.notEqual(nextRun.id, run.id);
  assert.equal(nextRun.inputs[0].nodeId, copied.nodeIds[0]);
});

test("duplicate placement anchors selection bounds and preserves geometry and incident links", () => {
  const document = graph();
  document.nodes[1].position = { x: 400, y: 100 };
  document.nodes.push(
    createNodeFlowNode(
      "text",
      { x: 650, y: -50 },
      {
        id: "note",
        text: "Reference note",
        size: { width: 400, height: 300 },
      },
    ),
    createNodeFlowNode("audio", { x: 1000, y: 100 }, { id: "audio" }),
  );
  document.edges.push(
    { id: "internal", source: "output", target: "note" },
    { id: "outgoing", source: "note", target: "audio" },
  );
  const copied = copyNodeFlowSelection(document, document, ["output", "note"], { x: 720, y: 45 });
  const [output, note] = copied.document.nodes.slice(-2);
  assert.deepEqual(output.position, { x: 720, y: 195 });
  assert.deepEqual(note.position, { x: 970, y: 45 });
  assert.equal(note.text, "Reference note");
  assert.deepEqual(note.size, { width: 400, height: 300 });
  assert.deepEqual(
    copied.document.edges.slice(-3).map(({ source, target }) => ({ source, target })),
    [
      { source: "source", target: output.id },
      { source: output.id, target: note.id },
      { source: note.id, target: "audio" },
    ],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(copied.document).success, true);
  assert.equal(
    copyNodeFlowSelection(document, document, ["missing"], { x: 1, y: 1 }).document,
    document,
  );
});

test("duplicate and portable paste preserve external inputs alongside their internal selected graph", () => {
  const document = graph();
  document.nodes[1].media = { id: "result", url: "https://img.berryon.ai/result.png" };
  document.nodes.push(
    createNodeFlowNode("image", { x: 800, y: 0 }, { id: "downstream", prompt: "Continue" }),
  );
  document.edges.push({ id: "output-downstream", source: "output", target: "downstream" });
  const duplicate = copyNodeFlowSelection(document, document, ["output"]);
  const copiedId = duplicate.nodeIds[0];
  assert.deepEqual(
    duplicate.document.edges.slice(-2).map(({ source, target }) => ({ source, target })),
    [
      { source: "source", target: copiedId },
      { source: copiedId, target: "downstream" },
    ],
  );
  assert.equal(
    new Set(duplicate.document.edges.map((edge) => edge.id)).size,
    duplicate.document.edges.length,
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(duplicate.document).success, true);
  const text = serializeNodeFlowClipboard(document, ["output", "downstream"]);
  assert.ok(text);
  const portable = parseNodeFlowClipboard(text);
  assert.ok(portable);
  const pasted = copyNodeFlowSelection(
    document,
    portable.document,
    portable.ids,
    {
      x: 1000,
      y: 250,
    },
    portable.externalEdges,
  );
  assert.deepEqual(
    pasted.document.edges
      .slice(document.edges.length)
      .map(({ source, target }) => ({ source, target })),
    [
      { source: pasted.nodeIds[0], target: pasted.nodeIds[1] },
      { source: "source", target: pasted.nodeIds[0] },
    ],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(pasted.document).success, true);
  const run = createNodeFlowRun(document, "downstream", "00000000-0000-4000-8000-000000000001");
  const active = beginNodeFlowRun(document, run);
  assert.equal(
    editIdleNodeFlow(active, (value) => copyNodeFlowSelection(value, value, ["output"]).document),
    active,
  );
  const full = { ...document, nodes: [...document.nodes] };
  for (let index = full.nodes.length; index < 200; index++)
    full.nodes.push(createNodeFlowNode("text", { x: 0, y: index * 250 }));
  assert.throws(
    () =>
      editIdleNodeFlow(full, (value) => copyNodeFlowSelection(value, value, ["output"]).document),
    /flowLimitReached/,
  );
});

test("resizing and text edits persist through undo and redo without changing run ownership", () => {
  const document = graph();
  document.nodes.push(
    createNodeFlowNode("text", { x: 100, y: 200 }, { id: "note", text: "Before" }),
  );
  const history = createNodeFlowHistory();
  const update = [{ id: "note", size: { width: 600, height: 300 }, position: { x: 50, y: 150 } }];
  const resized = resizeNodeFlowNodes(document, update);
  history.record(document, resized);
  assert.equal(resizeNodeFlowNodes(resized, update), resized);
  assert.equal(resizeNodeFlowNodes(document, [{ ...update[0], id: "missing" }]), document);
  assert.deepEqual(resized.nodes[2].size, update[0].size);
  assert.deepEqual(resized.nodes[2].position, update[0].position);
  const edited = {
    ...resized,
    nodes: resized.nodes.map((node) => (node.id === "note" ? { ...node, text: "After" } : node)),
  };
  history.record(resized, edited);
  const undoneText = history.undo(edited);
  assert.equal(undoneText.nodes[2].text, "Before");
  assert.deepEqual(undoneText.nodes[2].size, update[0].size);
  const undoneResize = history.undo(undoneText);
  assert.deepEqual(undoneResize.nodes[2].size, document.nodes[2].size);
  assert.deepEqual(undoneResize.nodes[2].position, { x: 100, y: 200 });
  const redone = history.redo(history.redo(undoneResize));
  assert.equal(redone.nodes[2].text, "After");
  assert.deepEqual(redone.nodes[2].size, update[0].size);
  assert.equal(redone.runs, document.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(redone).success, true);
});

test("finished pointer and keyboard moves share persisted history and ignore duplicate drag-end events", () => {
  const document = graph();
  const history = createNodeFlowHistory();
  const moved = [{ id: "source", position: { x: 5, y: 0 } }];
  const next = moveNodeFlowNodes(document, moved);
  history.record(document, next);
  assert.deepEqual(next.nodes[0].position, moved[0].position);
  assert.equal(moveNodeFlowNodes(next, moved), next);
  assert.deepEqual(history.undo(next).nodes[0].position, document.nodes[0].position);
  assert.deepEqual(history.redo(document).nodes[0].position, moved[0].position);
});

test("deleting an edge removes all its chips in one undoable edit while preserving source and run history", () => {
  const document = graph();
  document.edges[0].order = 3;
  const run = createNodeFlowRun(document, "output", "00000000-0000-4000-8000-000000000001");
  document.runs = [{ ...run, status: "failed", error: "Previous attempt" }];
  document.nodes[1].draft.promptParts = [
    { type: "text", text: "Lead " },
    { type: "reference", nodeId: "source" },
    { type: "text", text: " " },
    { type: "reference", nodeId: "source" },
    { type: "text", text: " tail" },
  ];
  const history = createNodeFlowHistory();
  const removed = removeNodeFlowSelection(document, [], ["source-output"]);
  history.record(document, removed);
  assert.equal(removed.nodes.length, 2);
  assert.equal(removed.nodes[0], document.nodes[0]);
  assert.equal(removed.edges.length, 0);
  assert.equal(
    removed.nodes[1].draft.promptParts?.some((part) => part.type === "reference"),
    false,
  );
  assert.equal(removed.nodes[1].draft.prompt, "Lead tail");
  assert.equal(removed.runs, document.runs);
  const restored = history.undo(removed);
  assert.deepEqual(restored.nodes[1].draft.promptParts, document.nodes[1].draft.promptParts);
  assert.deepEqual(restored.edges, document.edges);
  assert.equal(restored.runs, document.runs);
  const deletedSource = removeNodeFlowSelection(document, ["source"], []);
  assert.equal(deletedSource.nodes[0].draft.prompt, "Lead tail");
  assert.equal(deletedSource.runs, document.runs);
});

test("same-project copy deep-clones rich drafts, remaps selected references and preserves external inputs and order", () => {
  const document = graph();
  document.edges[0].order = 7;
  document.nodes[1].draft.promptParts = [
    { type: "reference", nodeId: "source" },
    { type: "text", text: " then " },
    { type: "reference", nodeId: "source" },
  ];
  document.nodes[1].draft.image = {
    model: "midjourney-v8.2",
    imageSize: "1K",
    aspectRatio: "16:9",
    midjourneyOptions: { hd: false, raw: true, referenceStrength: 1 },
  };
  const both = copyNodeFlowSelection(document, document, ["source", "output"]);
  const copy = both.document.nodes.at(-1)!;
  assert.deepEqual(
    copy.draft.promptParts?.filter((part) => part.type === "reference").map((part) => part.nodeId),
    [both.nodeIds[0], both.nodeIds[0]],
  );
  assert.equal(both.document.edges.at(-1)?.order, 7);
  assert.notEqual(copy.draft, document.nodes[1].draft);
  assert.notEqual(copy.draft.promptParts, document.nodes[1].draft.promptParts);
  assert.notEqual(
    copy.draft.image?.midjourneyOptions,
    document.nodes[1].draft.image.midjourneyOptions,
  );
  copy.draft.image!.midjourneyOptions!.raw = false;
  assert.equal(document.nodes[1].draft.image.midjourneyOptions?.raw, true);
  assert.equal(both.document.runs, document.runs);
  const targetOnly = copyNodeFlowSelection(document, document, ["output"]);
  const copiedTarget = targetOnly.document.nodes.at(-1)!;
  assert.deepEqual(copiedTarget.draft.promptParts, document.nodes[1].draft.promptParts);
  assert.equal(targetOnly.document.edges.at(-1)?.source, "source");
  assert.equal(targetOnly.document.edges.at(-1)?.target, copiedTarget.id);
  assert.equal(targetOnly.document.edges.at(-1)?.order, 7);
  assert.equal(nodeFlowDocumentSchema.safeParse(targetOnly.document).success, true);
});

test("single-node context duplicate retains incoming order and appends its outgoing input after all target references", () => {
  const document = graph();
  const downstream = createNodeFlowNode(
    "image",
    { x: 800, y: 0 },
    { id: "downstream", prompt: "Continue" },
  );
  const other = createNodeFlowNode("image", { x: 0, y: 400 }, { id: "other" });
  document.nodes.push(downstream, other);
  document.edges[0].order = 9;
  document.edges.push(
    { id: "output-downstream", source: "output", target: "downstream", order: 8 },
    { id: "source-downstream", source: "source", target: "downstream", order: 1 },
    { id: "other-downstream", source: "other", target: "downstream" },
  );
  const before = structuredClone(document);
  const duplicate = copyNodeFlowSelection(document, document, ["output"], { x: 750, y: 0 });
  const copiedId = duplicate.nodeIds[0];
  assert.equal(duplicate.document.edges.find((edge) => edge.target === copiedId)?.order, 9);
  const downstreamEdges = duplicate.document.edges
    .filter((edge) => edge.target === "downstream")
    .sort((a, b) => a.order! - b.order!);
  assert.deepEqual(
    downstreamEdges.map((edge) => edge.source),
    ["source", "output", "other", copiedId],
  );
  assert.deepEqual(
    downstreamEdges.map((edge) => edge.order),
    [0, 1, 2, 3],
  );
  assert.deepEqual(document, before);
});

test("removing a slot's bound attachment removes repeated chips and one space, with complete undo", () => {
  const document = graph();
  document.nodes[1].draft.promptParts = [
    { type: "image-slot", number: 1 },
    { type: "text", text: " one " },
    { type: "image-slot", number: 1 },
    { type: "text", text: "  two " },
    { type: "image-slot", number: 14 },
  ];
  const history = createNodeFlowHistory();
  const removed = removeNodeFlowSelection(document, [], ["source-output"]);
  history.record(document, removed);
  assert.equal(removed.nodes[1].draft.prompt, "one  two {{Image 14}}");
  assert.deepEqual(
    removed.nodes[1].draft.promptParts?.filter((part) => part.type === "image-slot"),
    [{ type: "image-slot", number: 14 }],
  );
  const undone = history.undo(removed);
  assert.deepEqual(undone.nodes, document.nodes);
  assert.deepEqual(undone.edges, document.edges);
  assert.equal(undone.runs, document.runs);
});

test("normal and portable copies retain slot numbers without remapping or recreating old references", () => {
  const document = graph();
  document.edges = [];
  document.nodes[1].draft.promptParts = [
    { type: "image-slot", number: 1 },
    { type: "text", text: " then " },
    { type: "image-slot", number: 14 },
  ];
  document.nodes[1].draft.prompt = "{{Image 1}} then {{Image 14}}";
  const copied = copyNodeFlowSelection(document, document, ["output"]);
  const copy = copied.document.nodes.at(-1)!;
  assert.deepEqual(copy.draft.promptParts, document.nodes[1].draft.promptParts);
  assert.notEqual(copy.draft.promptParts, document.nodes[1].draft.promptParts);
  assert.deepEqual(copied.document.edges, []);
  const clipboard = serializeNodeFlowClipboard(copied.document, [copy.id]);
  assert.ok(clipboard);
  const parsed = parseNodeFlowClipboard(clipboard)!;
  assert.deepEqual(parsed.document.nodes[0].draft.promptParts, document.nodes[1].draft.promptParts);
  assert.deepEqual(parsed.document.edges, []);
  assert.deepEqual(parsed.document.runs, []);
});

test("grouping and ungrouping are undoable group-only steps", () => {
  const document = graph();
  const withGroup = {
    ...document,
    groups: [
      {
        id: "group-1",
        title: "Group 1",
        nodeIds: ["source", "output"],
        color: "blue" as const,
      },
    ],
  };
  const history = createNodeFlowHistory();
  history.record(document, withGroup);
  const undone = history.undo(withGroup);
  assert.equal(undone.groups, undefined);
  assert.deepEqual(history.redo(undone).groups, withGroup.groups);
});

test("undoing a member deletion restores both nodes and the pruned group", () => {
  const document = graph();
  const withGroup = {
    ...document,
    groups: [
      {
        id: "group-1",
        title: "Group 1",
        nodeIds: ["source", "output"],
        color: "blue" as const,
      },
    ],
  };
  const removed = removeNodeFlowSelection(withGroup, ["source"], []);
  const pruned = { ...removed, groups: undefined };
  const history = createNodeFlowHistory();
  history.record(withGroup, pruned);
  const undone = history.undo(pruned);
  assert.deepEqual(undone.nodes, withGroup.nodes);
  assert.deepEqual(undone.groups, withGroup.groups);
});

test("stack-only create is one undo step and redo restores the stack", () => {
  const document = graph();
  const withStack = {
    ...document,
    stacks: [{ id: "stack-1", nodeIds: ["source", "output"], collapsed: true }],
  };
  const history = createNodeFlowHistory();
  history.record(document, withStack);
  const undone = history.undo(withStack);
  assert.equal(undone.stacks, undefined);
  assert.deepEqual(history.redo(undone).stacks, withStack.stacks);
});

test("stack collapse toggle and membership changes are recorded without node edits", () => {
  const document = graph();
  const withStack = {
    ...document,
    stacks: [{ id: "stack-1", nodeIds: ["source", "output"], collapsed: true }],
  };
  const expanded = {
    ...withStack,
    stacks: [{ ...withStack.stacks[0], collapsed: false }],
  };
  const withMember = {
    ...document,
    nodes: [...document.nodes, createNodeFlowNode("text", { x: 800, y: 0 }, { id: "copy" })],
    edges: document.edges,
    stacks: [{ ...withStack.stacks[0], nodeIds: ["source", "output", "copy"] }],
  };
  const history = createNodeFlowHistory();
  history.record(withStack, expanded);
  history.record(expanded, withMember);
  const undoneMember = history.undo(withMember);
  assert.deepEqual(undoneMember.stacks, expanded.stacks);
  assert.equal(undoneMember.nodes.length, 2);
  assert.deepEqual(undoneMember.nodes, document.nodes);
  const undoneToggle = history.undo(undoneMember);
  assert.deepEqual(undoneToggle.stacks, withStack.stacks);
});

test("stack-only unstack is undoable while keeping the nodes", () => {
  const document = graph();
  const withStack = {
    ...document,
    stacks: [{ id: "stack-1", nodeIds: ["source", "output"] }],
  };
  const unstacked = { ...withStack, stacks: undefined };
  const history = createNodeFlowHistory();
  history.record(withStack, unstacked);
  const restored = history.undo(unstacked);
  assert.deepEqual(restored.stacks, withStack.stacks);
  assert.deepEqual(restored.nodes, withStack.nodes);
  assert.equal(history.redo(restored).stacks, undefined);
});

test("deleting a timeline shot prunes the timeline so the document stays valid", () => {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("video", { x: 0, y: 0 }, { id: "shot-a" }),
    createNodeFlowNode("video", { x: 0, y: 200 }, { id: "shot-b" }),
    createNodeFlowNode("image", { x: 0, y: 400 }, { id: "still" }),
  ];
  document.timeline = {
    shots: [{ nodeId: "shot-a", trimStart: 0.5 }, { nodeId: "shot-b" }],
    transition: "fade",
  };
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);

  // Deleting an unreferenced node keeps the timeline exactly as persisted.
  const withStill = removeNodeFlowSelection(document, ["still"], []);
  assert.deepEqual(withStill.timeline, document.timeline);
  assert.equal(nodeFlowDocumentSchema.safeParse(withStill).success, true);

  // Deleting a referenced shot must not leave a dangling timeline shot behind.
  const remaining = removeNodeFlowSelection(document, ["shot-a"], []);
  assert.equal(nodeFlowDocumentSchema.safeParse(remaining).success, true);
  assert.deepEqual(remaining.timeline, {
    shots: [{ nodeId: "shot-b" }],
    transition: "fade",
  });
  assert.equal(document.timeline?.shots.length, 2, "the input document is not mutated");

  // Deleting the final shot removes the timeline field instead of persisting an empty list.
  const emptied = removeNodeFlowSelection(remaining, ["shot-b"], []);
  assert.equal(nodeFlowDocumentSchema.safeParse(emptied).success, true);
  assert.equal("timeline" in emptied, false);
});

test("timeline undo/redo restores shots and preserves newer generated media across runs", () => {
  const doc = graph();
  doc.nodes.push(
    createNodeFlowNode("video", { x: 0, y: 300 }, { id: "shot-1" }),
    createNodeFlowNode("video", { x: 300, y: 300 }, { id: "shot-2" }),
  );
  const withTimeline: typeof doc = {
    ...doc,
    timeline: { shots: [{ nodeId: "shot-1" }], transition: "cut" },
  };
  const updatedTimeline: typeof doc = {
    ...withTimeline,
    timeline: { shots: [{ nodeId: "shot-1" }, { nodeId: "shot-2" }], transition: "fade" },
  };
  const history = createNodeFlowHistory();
  history.record(withTimeline, updatedTimeline);

  // Even after a later run generates media on `output`, undoing timeline restores timeline & preserves output media.
  const run = createNodeFlowRun(updatedTimeline, "output", "00000000-0000-4000-8000-000000000001");
  const completed = applyNodeFlowTask(beginNodeFlowRun(updatedTimeline, run), run.id, {
    id: crypto.randomUUID(),
    projectId: run.request.input.projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      {
        mediaId: crypto.randomUUID(),
        mediaType: "image",
        url: "https://img.berryon.ai/fresh.png",
        width: 1024,
        height: 1024,
      },
    ],
  });
  history.sync(completed);
  const undone = history.undo(completed);
  assert.deepEqual(undone.timeline, withTimeline.timeline);
  assert.equal(
    undone.nodes.find((n) => n.id === "output")?.media?.url,
    "https://img.berryon.ai/fresh.png",
  );
  const redone = history.redo(undone);
  assert.deepEqual(redone.timeline, updatedTimeline.timeline);
});

test("undoing a move during a two-image run retains both cards, connections and stack", () => {
  const doc = graph();
  doc.nodes[1].draft.count = 2;
  const script = createNodeFlowNode("text", { x: 0, y: 500 }, { id: "script" });
  script.text = "Soft light";
  doc.nodes.push(script);
  doc.edges.push({ id: "caption", source: "script", target: "output" });
  const run = createNodeFlowRun(doc, "output", "00000000-0000-4000-8000-000000000001");
  const started = beginNodeFlowRun(doc, run);
  const moved = structuredClone(started);
  moved.nodes[0].position.x += 42;
  const history = createNodeFlowHistory();
  history.record(started, moved);
  const completed = applyNodeFlowTask(
    moved,
    run.id,
    {
      id: crypto.randomUUID(),
      projectId: run.request.input.projectId,
      status: "succeeded",
      errorMessage: null,
      results: [1, 2].map((i) => ({
        mediaId: crypto.randomUUID(),
        mediaType: "image" as const,
        url: `https://img.berryon.ai/result-${i}.png`,
      })),
    },
    { batchResultMode: "stack" },
  );
  assert.equal(completed.stacks?.[0].nodeIds.length, 2);
  const undone = history.undo(completed);
  assert.equal(undone.nodes[0].position.x, 0);
  assert.equal(undone.nodes.length, 4);
  assert.equal(
    createNodeFlowRun(undone, undone.nodes[3].id, run.request.input.projectId).request.input.prompt,
    run.request.input.prompt,
  );
  assert.deepEqual(undone.edges, completed.edges);
  assert.deepEqual(undone.stacks, completed.stacks);
  assert.equal(undone.nodes[1].media?.id, completed.nodes[1].media?.id);
  assert.deepEqual(history.redo(undone).nodes, completed.nodes);
});

test("undo and redo keep an in-flight audio owner and retain the completed clip on both stacks", () => {
  const history = createNodeFlowHistory();
  const empty = createNodeFlowDocument();
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "a", title: "Audio" });
  const initial = { ...empty, nodes: [node] };
  history.record(empty, initial);
  history.setAudioPending("a", true);
  assert.equal(history.undo(initial), initial);
  const moved = { ...initial, nodes: [{ ...node, position: { x: 80, y: 0 } }] };
  history.record(initial, moved);
  const undone = history.undo(moved);
  assert.equal(undone.nodes[0].position.x, 0);
  const media = { id: "asset", url: "https://cdn.test/track.mp3" };
  const done = { ...undone, nodes: [{ ...node, title: "Track", media }] };
  history.record(undone, done, "audio-result:a");
  history.setAudioPending("a", false);
  const redone = history.redo(done);
  assert.equal(redone.nodes[0].position.x, 80);
  assert.deepEqual(redone.nodes[0].media, media);
  const back = history.undo(redone);
  assert.deepEqual(back.nodes[0].media, media);
  assert.equal(back.nodes[0].title, "Track");
});

test("undoing a new film take brings the old sound back and later undo steps keep the new one", () => {
  const history = createNodeFlowHistory();
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "a", title: "Voice" });
  const old = { id: "old", url: "https://cdn.test/old.mp3" };
  const media = { id: "new", url: "https://cdn.test/new.mp3" };
  const before = { ...createNodeFlowDocument(), nodes: [{ ...node, media: old }] };
  const approved = { ...before, nodes: [{ ...node, title: "Take 2", media: old }] };
  history.record(before, approved, "film-audio:one");
  const moved = {
    ...approved,
    nodes: [{ ...approved.nodes[0], position: { x: 80, y: 0 } }],
  };
  history.record(approved, moved);
  const done = { ...moved, nodes: [{ ...moved.nodes[0], media }] };
  history.absorbLayout(moved, done);
  const unmoved = history.undo(done);
  assert.equal(unmoved.nodes[0].position.x, 0);
  assert.equal(unmoved.nodes[0].media?.id, "new");
  const original = history.undo(unmoved);
  assert.equal(original.nodes[0].media?.id, "old");
  assert.equal(history.redo(original).nodes[0].media?.id, "new");
});

test("while audio is being made, undo cannot change what was approved or where it goes", () => {
  const history = createNodeFlowHistory();
  const clip = createNodeFlowNode("video", { x: 0, y: 0 }, { id: "clip" });
  const media = { id: "old", url: "https://cdn.test/old.mp3" };
  const voice = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "a", prompt: "Old", media });
  const bound = (voiceoverNodeId?: string) => ({
    shots: [{ nodeId: "clip", ...(voiceoverNodeId && { voiceoverNodeId }) }],
    transition: "cut" as const,
  });
  const before = { ...createNodeFlowDocument(), nodes: [clip, voice], timeline: bound() };
  const spoken = { ...before, timeline: bound("a") };
  history.record(before, spoken);
  const renewed = {
    ...spoken,
    nodes: [clip, { ...voice, draft: { ...voice.draft, prompt: "New" } }],
  };
  history.record(spoken, renewed, "film-audio:one");
  history.setAudioPending("a", true);
  assert.equal(history.undo(renewed), renewed);
  const moved = {
    ...renewed,
    nodes: [{ ...clip, position: { x: 40, y: 0 } }, renewed.nodes[1]],
  };
  history.record(renewed, moved);
  const unmoved = history.undo(moved);
  assert.equal(unmoved.nodes[0].position.x, 0);
  assert.equal(history.undo(unmoved), unmoved);
  history.setAudioPending("a", false);
  const old = history.undo(unmoved);
  assert.equal(old.nodes[1].draft.prompt, "Old");
  assert.deepEqual(history.undoSteps(), [undefined]);
  history.setAudioPending("a", true);
  assert.equal(history.undo(old), old);
});
