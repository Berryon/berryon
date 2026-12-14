import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "@repo/shared";
import { createNodeFlowNode, editIdleNodeFlow } from "./node-flow.ts";
import {
  removeNodeFlowSelection,
  removeNodeFlowSelectionPruned,
} from "./node-flow-editor-actions.ts";
import { createNodeFlowGroup } from "./node-flow-groups.ts";
import { createNodeFlowStack } from "./node-flow-stacks.ts";

function stackedDocument() {
  const document = createNodeFlowDocument();
  for (const id of ["a", "b", "c", "d", "e"]) {
    document.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id, prompt: id }));
  }
  const stacked = createNodeFlowStack(document, ["a", "b", "c"])?.document ?? document;
  return createNodeFlowGroup(stacked, ["d", "e"])?.document ?? stacked;
}

test("deleting a stacked node leaves the plain removal schema-invalid but the pruned one valid", () => {
  const document = stackedDocument();
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
  const plain = removeNodeFlowSelection(document, ["a"], []);
  assert.equal(nodeFlowDocumentSchema.safeParse(plain).success, false);
  const pruned = removeNodeFlowSelectionPruned(document, ["a"], []);
  assert.equal(nodeFlowDocumentSchema.safeParse(pruned).success, true);
  assert.deepEqual(pruned.stacks?.[0]?.nodeIds, ["b", "c"]);
});

test("the idle-edit guard accepts deleting a stack or group member after pruning", () => {
  const document = stackedDocument();
  assert.throws(
    () => editIdleNodeFlow(document, (value) => removeNodeFlowSelection(value, ["a"], [])),
    /flowLimitReached/,
  );
  const afterStack = editIdleNodeFlow(document, (value) =>
    removeNodeFlowSelectionPruned(value, ["a", "b"], []),
  );
  assert.equal(afterStack.stacks, undefined);
  const afterGroup = editIdleNodeFlow(document, (value) =>
    removeNodeFlowSelectionPruned(value, ["d"], []),
  );
  assert.equal(afterGroup.groups, undefined);
  assert.equal(
    afterGroup.nodes.some((node) => node.id === "d"),
    false,
  );
});
