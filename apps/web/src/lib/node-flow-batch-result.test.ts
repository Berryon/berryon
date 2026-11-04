import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "@repo/shared";
import { applyNodeFlowTask, createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";

const projectId = "00000000-0000-4000-8000-000000000001";

function referenceDocument() {
  const doc = createNodeFlowDocument();
  doc.nodes = [
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "reference",
        media: { id: "asset", url: "https://img.berryon.art/reference.png" },
      },
    ),
    createNodeFlowNode(
      "image",
      { x: 400, y: 0 },
      {
        id: "image",
        prompt: "Create variations",
        count: 3,
      },
    ),
    createNodeFlowNode("video", { x: 800, y: 0 }, { id: "video", prompt: "Slow push-in" }),
  ];
  doc.edges = [{ id: "reference-image", source: "reference", target: "image" }];
  return doc;
}

function completedDocument() {
  const original = referenceDocument();
  const run = createNodeFlowRun(original, "image", projectId);
  const task = {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results: [0, 1, 2].map((i) => ({
      mediaId: crypto.randomUUID(),
      url: `https://img.berryon.art/variant-${i}.png`,
      mediaType: "image" as const,
    })),
  };
  return { doc: applyNodeFlowTask({ ...original, runs: [run] }, run.id, task), run, task };
}

test("batch result organization defaults to tiled nodes", () => {
  const { doc } = completedDocument();
  assert.equal(doc.stacks, undefined);
  assert.equal(doc.nodes.length, 5);
});

test("batch result stack mode groups the extra result nodes into a collapsed stack", () => {
  const original = referenceDocument();
  const run = createNodeFlowRun(original, "image", projectId);
  const results = [0, 1, 2].map((i) => ({
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/variant-${i}.png`,
    mediaType: "image" as const,
  }));
  const task = {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results,
  };
  const doc = applyNodeFlowTask({ ...original, runs: [run] }, run.id, task, {
    batchResultMode: "stack",
  });
  assert.equal(doc.nodes.length, 5);
  assert.equal(doc.stacks?.length, 1);
  const stack = doc.stacks?.[0];
  assert.equal(stack?.collapsed, true);
  assert.deepEqual(
    [...(stack?.nodeIds ?? [])].sort(),
    results
      .slice(1)
      .map((result) => `result-${result.mediaId}`)
      .sort(),
  );
  // The owner node stays independent; only the fresh extra result cards are stacked.
  assert.equal(stack?.nodeIds.includes("image"), false);
  assert.equal(nodeFlowDocumentSchema.safeParse(doc).success, true);
});

test("batch result stack mode falls back to tiling when there is only one extra result", () => {
  const original = referenceDocument();
  const run = createNodeFlowRun(original, "image", projectId);
  const results = [0, 1].map((i) => ({
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/variant-${i}.png`,
    mediaType: "image" as const,
  }));
  const task = {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results,
  };
  const doc = applyNodeFlowTask({ ...original, runs: [run] }, run.id, task, {
    batchResultMode: "stack",
  });
  assert.equal(doc.nodes.length, 4);
  assert.equal(doc.stacks, undefined);
});

test("unknown batch result modes keep the tiled layout", () => {
  const original = referenceDocument();
  const run = createNodeFlowRun(original, "image", projectId);
  const results = [0, 1, 2].map((i) => ({
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/variant-${i}.png`,
    mediaType: "image" as const,
  }));
  const task = {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results,
  };
  const doc = applyNodeFlowTask({ ...original, runs: [run] }, run.id, task, {
    batchResultMode: "flat" as never,
  });
  assert.equal(doc.nodes.length, 5);
  assert.equal(doc.stacks, undefined);
});

function stackedReferenceDocument(stackCount: number) {
  const doc = referenceDocument();
  const nodes = [];
  const stacks = [];
  for (let index = 0; index < stackCount; index += 1) {
    nodes.push(
      createNodeFlowNode("image", { x: index * 10, y: 0 }, { id: `extra-${index}-a` }),
      createNodeFlowNode("image", { x: index * 10 + 5, y: 0 }, { id: `extra-${index}-b` }),
    );
    stacks.push({ id: `extra-stack-${index}`, nodeIds: [`extra-${index}-a`, `extra-${index}-b`] });
  }
  doc.nodes = [...doc.nodes, ...nodes];
  doc.stacks = stacks;
  return doc;
}

function succeededTask(count: number) {
  return {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results: Array.from({ length: count }, (_, i) => ({
      mediaId: crypto.randomUUID(),
      url: `https://img.berryon.art/variant-${i}.png`,
      mediaType: "image" as const,
    })),
  };
}

test("batch result stack mode creates the 50th stack but falls back to tiling at the limit", () => {
  const below = stackedReferenceDocument(49);
  const belowRun = createNodeFlowRun(below, "image", projectId);
  const belowTask = succeededTask(3);
  const belowDoc = applyNodeFlowTask({ ...below, runs: [belowRun] }, belowRun.id, belowTask, {
    batchResultMode: "stack",
  });
  assert.equal(belowDoc.stacks?.length, 50);
  assert.deepEqual(
    [...(belowDoc.stacks?.[49]?.nodeIds ?? [])].sort(),
    belowTask.results
      .slice(1)
      .map((result) => `result-${result.mediaId}`)
      .sort(),
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(belowDoc).success, true);

  const atLimit = stackedReferenceDocument(50);
  const atLimitRun = createNodeFlowRun(atLimit, "image", projectId);
  const atLimitTask = succeededTask(3);
  const atLimitDoc = applyNodeFlowTask(
    { ...atLimit, runs: [atLimitRun] },
    atLimitRun.id,
    atLimitTask,
    {
      batchResultMode: "stack",
    },
  );
  assert.equal(atLimitDoc.stacks?.length, 50);
  assert.equal(atLimitDoc.nodes.length, atLimit.nodes.length + 2);
  assert.equal(nodeFlowDocumentSchema.safeParse(atLimitDoc).success, true);
});

test("applying a terminal batch twice keeps the first stack and node set", () => {
  const original = referenceDocument();
  const run = createNodeFlowRun(original, "image", projectId);
  const task = succeededTask(3);
  const doc = applyNodeFlowTask({ ...original, runs: [run] }, run.id, task, {
    batchResultMode: "stack",
  });
  assert.equal(applyNodeFlowTask(doc, run.id, task, { batchResultMode: "stack" }), doc);
});
