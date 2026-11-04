import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
} from "./node-flow.ts";
import { getNodeFlowSaveTargets } from "./node-flow-save-targets.ts";

test("save targets freeze committed results, deduplicate copies and exclude unmatched media", () => {
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "image", prompt: "Photo", count: 2 }),
  );
  const projectId = crypto.randomUUID();
  const run = createNodeFlowRun(doc, "image", projectId);
  const results = [1, 2].map((i) => ({
    mediaId: crypto.randomUUID(),
    mediaType: "image" as const,
    url: `https://img.berryon.art/${i}.jpg`,
  }));
  const completed = applyNodeFlowTask(beginNodeFlowRun(doc, run), run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results,
  });
  const owner = completed.nodes[0];
  owner.resultPreview = { runId: run.id, mediaId: results[1].mediaId };
  completed.nodes.push(
    { ...owner, id: "copy" },
    {
      ...owner,
      id: "stale",
      media: { id: results[0].mediaId, url: "https://img.berryon.art/stale.jpg" },
    },
  );
  const targets = getNodeFlowSaveTargets(completed, ["image", "copy", "stale"]);
  assert.deepEqual(targets, [
    { mediaId: results[0].mediaId, type: "image", title: "", url: results[0].url },
  ]);
  owner.media!.url = "https://img.berryon.art/changed.jpg";
  assert.equal(targets[0].url, results[0].url);
  assert.deepEqual(getNodeFlowSaveTargets(completed, ["missing", "stale"]), []);
});
