import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type FlowAgentOperation,
  flowAgentGraphSchema,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode, editIdleNodeFlow } from "./node-flow";
import {
  commitFlowAgentEdit,
  getFlowAgentNodeRevision,
  snapshotFlowAgentGraph,
} from "./node-flow-agent-graph";
import { createNodeFlowHistory } from "./node-flow-history";

function createEditor(document: NodeFlowDocument) {
  const history = createNodeFlowHistory();
  const editor = {
    document,
    history,
    commit(update: (value: NodeFlowDocument) => NodeFlowDocument, group?: string) {
      const next = editIdleNodeFlow(editor.document, update);
      if (next === editor.document) return false;
      history.record(editor.document, next, group);
      editor.document = next;
      return true;
    },
  };
  return editor;
}

function storyboard() {
  const document = createNodeFlowDocument();
  for (const index of [1, 2, 3]) {
    document.nodes.push(
      createNodeFlowNode(
        "image",
        { x: 0, y: index * 300 },
        { id: `shot-${index}`, title: `Shot ${index}`, prompt: `Day, street ${index}` },
      ),
    );
  }
  return document;
}

const run = { group: "flow-agent:run-1" };

test("editing one shot leaves the others untouched", () => {
  const editor = createEditor(storyboard());
  const before = editor.document;
  const shot = before.nodes[2]!;
  const outcome = commitFlowAgentEdit(
    editor.commit,
    {
      operations: [{ type: "update_node", nodeId: shot.id, prompt: "Night, street 3" }],
      expectedRevisions: { [shot.id]: getFlowAgentNodeRevision(shot) },
    },
    run,
  );
  assert.deepEqual(outcome, { success: true, created: {} });
  assert.equal(editor.document.nodes[2]?.draft.prompt, "Night, street 3");
  assert.equal(editor.document.nodes[0], before.nodes[0]);
  assert.equal(editor.document.nodes[1], before.nodes[1]);
});

test("a node the user changed since the last read is never overwritten", () => {
  const editor = createEditor(storyboard());
  const read = getFlowAgentNodeRevision(editor.document.nodes[0]!);
  editor.commit((document) => ({
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === "shot-1" ? { ...node, draft: { ...node.draft, prompt: "User version" } } : node,
    ),
  }));
  const before = editor.document;
  const outcome = commitFlowAgentEdit(
    editor.commit,
    {
      operations: [
        { type: "add_node", refId: "note", nodeType: "text", text: "Extra" },
        { type: "update_node", nodeId: "shot-1", prompt: "Agent version" },
      ],
      expectedRevisions: { "shot-1": read },
    },
    run,
  );
  assert.equal(outcome.success, false);
  assert.match(outcome.success ? "" : outcome.error, /Shot 1/);
  assert.equal(editor.document, before);
});

test("moving a node is not a content change", () => {
  const node = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a", prompt: "Same" });
  assert.equal(
    getFlowAgentNodeRevision(node),
    getFlowAgentNodeRevision({ ...node, position: { x: 900, y: 40 } }),
  );
});

test("all edits of one turn undo in one step, after which a user edit starts a new one", () => {
  const editor = createEditor(storyboard());
  const original = editor.document.nodes;
  for (const refId of ["a", "b"]) {
    commitFlowAgentEdit(
      editor.commit,
      { operations: [{ type: "add_node", refId, nodeType: "text" }], expectedRevisions: {} },
      run,
    );
  }
  assert.equal(editor.document.nodes.length, 5);
  assert.equal(editor.history.currentGroup(), run.group);
  editor.document = editor.history.undo(editor.document);
  assert.deepEqual(editor.document.nodes, original);
  assert.equal(editor.history.currentGroup(), undefined);
});

test("references survive a rewrite and cannot be dropped, repeated or invented", () => {
  const document = storyboard();
  const target = document.nodes[1]!;
  document.edges.push({ id: "edge", source: "shot-1", target: "shot-2", order: 0 });
  target.draft.promptParts = [
    { type: "text", text: "Wearing the coat from " },
    { type: "reference", nodeId: "shot-1" },
    { type: "text", text: " by day" },
  ];
  const editor = createEditor(document);
  const snapshot = snapshotFlowAgentGraph(editor.document, []).nodes[1]!;
  assert.equal(snapshot.prompt, "Wearing the coat from [[1]] by day");
  const rewrite = (prompt: string) =>
    commitFlowAgentEdit(
      editor.commit,
      {
        operations: [{ type: "update_node", nodeId: "shot-2", prompt }],
        expectedRevisions: { "shot-2": snapshot.revision },
      },
      run,
    );
  for (const prompt of ["Night", "[[1]] and [[1]]", "[[1]] and [[2]]"])
    assert.equal(rewrite(prompt).success, false, prompt);
  assert.equal(rewrite("At night, the coat from [[1]]").success, true);
  assert.deepEqual(editor.document.nodes[1]?.draft.promptParts, [
    { type: "text", text: "At night, the coat from " },
    { type: "reference", nodeId: "shot-1" },
  ]);
});

test("the snapshot leaves out link signatures and drops stale selection", () => {
  const document = storyboard();
  document.nodes[0]!.media = { id: "media", url: "https://img.berryon.ai/a.png?signature=secret" };
  const snapshot = snapshotFlowAgentGraph(document, ["shot-2", "deleted"]);
  assert.equal(flowAgentGraphSchema.safeParse(snapshot).success, true);
  assert.equal(snapshot.nodes[0]?.mediaUrl, "https://img.berryon.ai/a.png");
  assert.deepEqual(snapshot.selectedNodeIds, ["shot-2"]);
  assert.equal(JSON.stringify(snapshot).includes("secret"), false);
});

test("any Agent edit applies completely or leaves the document identical, without loops", () => {
  const ref = fc.constantFrom("shot-1", "shot-2", "shot-3", "a", "b", "missing");
  const operation: fc.Arbitrary<FlowAgentOperation> = fc.oneof(
    fc.record({
      type: fc.constant("add_node" as const),
      refId: fc.constantFrom("a", "b"),
      nodeType: fc.constantFrom("text" as const, "image" as const, "video" as const),
    }),
    fc.record({ type: fc.constant("connect" as const), source: ref, target: ref }),
    fc.record({ type: fc.constant("disconnect" as const), source: ref, target: ref }),
    fc.record({ type: fc.constant("remove_node" as const), nodeId: ref }),
    fc.record({
      type: fc.constant("update_node" as const),
      nodeId: ref,
      prompt: fc.string({ maxLength: 20 }),
    }),
  );
  fc.assert(
    fc.property(
      fc.array(fc.array(operation, { minLength: 1, maxLength: 6 }), { minLength: 1, maxLength: 5 }),
      (batches) => {
        const editor = createEditor(storyboard());
        for (const operations of batches) {
          const before = editor.document;
          const outcome = commitFlowAgentEdit(
            editor.commit,
            { operations, expectedRevisions: {} },
            run,
          );
          if (!outcome.success) assert.equal(editor.document, before);
          assert.equal(nodeFlowDocumentSchema.safeParse(editor.document).success, true);
          const targets = new Map<string, string[]>();
          for (const { source, target } of editor.document.edges)
            targets.set(source, [...(targets.get(source) ?? []), target]);
          const reaches = (from: string, to: string): boolean =>
            (targets.get(from) ?? []).some((next) => next === to || reaches(next, to));
          for (const node of editor.document.nodes)
            assert.equal(reaches(node.id, node.id), false, "loop");
        }
      },
    ),
    { numRuns: 300 },
  );
});
