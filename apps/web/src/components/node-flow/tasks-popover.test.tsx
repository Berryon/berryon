import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { getNodeFlowActiveTasks, taskThumbnail } from "./tasks-popover";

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

test("failed tasks use an input frame and partial tasks show delivered media first", () => {
  const doc = createNodeFlowDocument();
  const media = { id: crypto.randomUUID(), url: "https://img.berryon.ai/source.png" };
  doc.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "source", media }),
    createNodeFlowNode("image", { x: 400, y: 0 }, { id: "result", prompt: "portrait", count: 4 }),
  ];
  doc.edges = [{ id: "edge", source: "source", target: "result" }];
  const run = createNodeFlowRun(doc, "result", crypto.randomUUID());
  doc.runs = [{ ...run, status: "failed", inputs: [] }];
  assert.equal(taskThumbnail(doc, getNodeFlowActiveTasks(doc, true)[0])?.src, media.url);
  const results = [1, 2].map((i) => ({
    mediaId: crypto.randomUUID(),
    mediaType: "image" as const,
    url: `https://img.berryon.ai/result-${i}.png`,
  }));
  doc.runs = [{ ...run, status: "succeeded", results }];
  const [partial] = getNodeFlowActiveTasks(doc, true);
  assert.equal(partial.lifecycle.kind, "partial");
  assert.equal(partial.lifecycle.resultCount, 2);
  assert.equal(partial.lifecycle.requestedCount, 4);
  assert.equal(taskThumbnail(doc, partial)?.src, results[0].url);
});
