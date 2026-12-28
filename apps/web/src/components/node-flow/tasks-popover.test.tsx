import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { getNodeFlowActiveTasks } from "./tasks-popover";

test("include the latest failed run until it is replaced and hide a cancelled retry", () => {
  const doc = createNodeFlowDocument();
  const id = crypto.randomUUID();
  doc.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id, prompt: "coffee" }));
  const run = createNodeFlowRun(doc, id, crypto.randomUUID());
  doc.runs.push({ ...run, status: "failed" });
  assert.deepEqual(
    getNodeFlowActiveTasks(doc, true).map((t) => t.lifecycle.kind),
    ["failed"],
  );
  doc.runs.push({ ...run, id: crypto.randomUUID(), status: "running" });
  assert.deepEqual(
    getNodeFlowActiveTasks(doc, true).map((t) => t.lifecycle.kind),
    ["running"],
  );
  doc.runs.push({ ...run, id: crypto.randomUUID(), status: "cancelled" });
  assert.equal(getNodeFlowActiveTasks(doc, true).length, 0);
});
