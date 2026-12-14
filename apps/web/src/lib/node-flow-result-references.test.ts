import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowPromptPart,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  restoreNodeFlowDocument,
} from "./node-flow.ts";
import { getNodeFlowReferences, projectNodeFlowImagePrompt } from "./node-flow-references.ts";
import {
  restoreNodeFlowAppliedResultDraft,
  restoreNodeFlowResultDraft,
  selectNodeFlowResult,
} from "./node-flow-results.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
const asset: NodeFlowPromptPart = {
  type: "asset",
  assetId: "00000000-0000-4000-8000-000000000002",
  title: "Personal image",
  media: { url: "https://img.berryon.ai/asset.png", width: 100, height: 80 },
};
function fixture(linked = false) {
  const doc = createNodeFlowDocument();
  const target = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "target", count: 2 });
  target.draft.promptParts = [asset, { type: "text", text: " in a studio " }];
  doc.nodes.push(target);
  if (linked) {
    doc.nodes.push(
      createNodeFlowNode(
        "image",
        { x: -400, y: 0 },
        { id: "source", media: { id: "linked", url: "https://img.berryon.ai/source.png" } },
      ),
    );
    doc.edges.push({ id: "edge", source: "source", target: "target" });
    target.draft.promptParts.unshift(
      { type: "reference", nodeId: "source" },
      { type: "text", text: " and " },
    );
  }
  const run = createNodeFlowRun(doc, "target", projectId);
  const done = applyNodeFlowTask(beginNodeFlowRun(doc, run), run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [0, 1].map((index) => ({
      mediaId: crypto.randomUUID(),
      mediaType: "image",
      url: `https://img.berryon.ai/result-${index}.png`,
    })),
  });
  return { doc: done, run };
}
const target = (doc: NodeFlowDocument) => doc.nodes.find((node) => node.id === "target")!;

test("asset-only and mixed result selection survive save/reload and freeze identical next request references", () => {
  for (const linked of [false, true]) {
    const { doc, run } = fixture(linked);
    target(doc).draft.promptParts = [{ type: "text", text: "Stale draft" }];
    const selected = selectNodeFlowResult(doc, "target", run.id, doc.runs[0].results[1].mediaId);
    const restored = restoreNodeFlowDocument(
      nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(selected))),
    );
    const next = createNodeFlowRun(restored, "target", projectId);
    assert.deepEqual(next.request, run.request);
    const parts = run.promptParts!.map((part) =>
      part.type === "reference" ? { type: "image-slot", number: 1 } : part,
    );
    assert.deepEqual(next.promptParts, parts);
    assert.notEqual(next.promptParts, run.promptParts);
    assert.equal(selected.runs, doc.runs);
    assert.deepEqual(target(selected).draft.promptParts, parts);
  }
});

test("history restores its own asset snapshot rather than newer draft or batch", () => {
  const first = fixture();
  const newer = structuredClone(first.doc);
  target(newer).draft.promptParts = [
    { ...asset, media: { url: "https://img.berryon.ai/newer.png" } } as NodeFlowPromptPart,
  ];
  const second = createNodeFlowRun(newer, "target", projectId);
  const selected = selectNodeFlowResult(
    newer,
    "target",
    first.run.id,
    newer.runs[0].results[0].mediaId,
  );
  assert.deepEqual(createNodeFlowRun(selected, "target", projectId).request, first.run.request);
  assert.notDeepEqual(second.request, first.run.request);
});

test("modern selection restores frozen parts against the current graph after source or edge changes", () => {
  const { doc, run } = fixture(true);
  for (const mutate of [
    (value: NodeFlowDocument) => {
      value.nodes[1].media!.id = "replacement";
    },
    (value: NodeFlowDocument) => {
      value.nodes[1].media!.url = "https://img.berryon.ai/changed.png";
    },
    (value: NodeFlowDocument) => {
      value.nodes.pop();
      value.edges = [];
    },
    (value: NodeFlowDocument) => {
      value.edges = [];
    },
  ]) {
    const changed = structuredClone(doc);
    mutate(changed);
    const before = JSON.stringify(changed);
    const selected = selectNodeFlowResult(
      changed,
      "target",
      run.id,
      changed.runs[0].results[1].mediaId,
    );
    assert.equal(selected.runs, changed.runs);
    assert.equal(selected.edges, changed.edges);
    assert.equal(target(selected).media?.id, changed.runs[0].results[1].mediaId);
    assert.deepEqual(target(selected).draft.promptParts?.[0], { type: "image-slot", number: 1 });
    const next = createNodeFlowRun(selected, "target", projectId);
    if (next.request.kind !== "image") throw new Error("Expected image run");
    const expected = ["https://img.berryon.ai/asset.png"];
    if (changed.edges.length) expected.unshift(changed.nodes[1].media!.url);
    assert.deepEqual(next.request.input.referenceImages, expected);
    assert.equal(JSON.stringify(changed), before);
  }
});

test("legacy records preserve provably equivalent asset chips, reject lost identity, and allow graph-only text fallback", () => {
  const { doc, run: submission } = fixture(true);
  doc.runs[0] = { ...submission, results: doc.runs[0].results, status: "succeeded" };
  delete doc.runs[0].promptParts;
  // Draft prompt text is cached separately; rich parts still compile the frozen body.
  const preserved = restoreNodeFlowResultDraft(doc, target(doc), doc.runs[0])!;
  assert.deepEqual(preserved.promptParts, target(doc).draft.promptParts);
  assert.notEqual(preserved.promptParts, target(doc).draft.promptParts);
  target(doc).draft.promptParts = [{ type: "text", text: submission.request.input.prompt }];
  assert.throws(
    () => restoreNodeFlowResultDraft(doc, target(doc), doc.runs[0]),
    /resultReferencesUnavailable/,
  );
  const graphOnly = fixture(true);
  const node = target(graphOnly.doc);
  node.draft.promptParts = [
    { type: "reference", nodeId: "source" },
    { type: "text", text: " generate" },
  ];
  const run = createNodeFlowRun(graphOnly.doc, "target", projectId);
  delete run.promptParts;
  node.draft.promptParts = [{ type: "text", text: "different" }];
  const plain = restoreNodeFlowResultDraft(graphOnly.doc, node, run)!;
  assert.equal(plain.promptParts, undefined);
  assert.equal(plain.prompt, run.request.input.prompt);
});

test("fresh snapshots are detached while unknown-key recovery neither backfills nor replaces snapshots", () => {
  const { doc, run } = fixture();
  const snapshot = structuredClone(run.promptParts);
  target(doc).draft.promptParts![1] = { type: "text", text: "edited" };
  assert.deepEqual(run.promptParts, snapshot);
  const unknown = { ...run, status: "unknown" as const };
  delete unknown.promptParts;
  const legacy = { ...doc, runs: [unknown] };
  const recovered = beginNodeFlowRun(restoreNodeFlowDocument(legacy), {
    ...unknown,
    promptParts: snapshot,
    status: "submitting",
  });
  assert.equal(recovered.runs[0].promptParts, undefined);
  assert.equal(recovered.runs[0].id, unknown.id);
  assert.deepEqual(recovered.runs[0].request, unknown.request);
  const modern = beginNodeFlowRun(
    { ...doc, runs: [run] },
    {
      ...run,
      promptParts: [{ type: "text", text: "wrong" }],
    },
  );
  assert.deepEqual(modern.runs[0].promptParts, snapshot);
});

test("snapshot bytes are included in pre-submit document capacity reservation", () => {
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "target", prompt: "x".repeat(12000), count: 1 },
    ),
  );
  for (let i = 0; i < 19; i++)
    doc.nodes.push(createNodeFlowNode("image", { x: i, y: 0 }, { prompt: "x".repeat(12000) }));
  assert.equal(nodeFlowDocumentSchema.safeParse(doc).success, true);
  assert.throws(() => createNodeFlowRun(doc, "target", projectId), /flowLimitReached/);
});

function plainGraphRun() {
  const { doc } = fixture(true);
  const node = target(doc);
  node.draft = {
    ...node.draft,
    prompt: "A plain studio scene",
    promptParts: [{ type: "text", text: "A plain studio scene" }],
  };
  return { doc, node, run: createNodeFlowRun(doc, "target", projectId) };
}

test("plain snapshot restoration for Apply and Select survives removed historical inputs", () => {
  const { doc, node, run } = plainGraphRun();
  const frozen = JSON.stringify(run);
  node.draft.promptParts = [asset];
  node.draft.prompt = "Unrelated current draft";
  doc.nodes[1].media!.url = "https://img.berryon.ai/replaced.png";
  doc.edges = [];
  const applied = restoreNodeFlowAppliedResultDraft(doc, node, run)!;
  assert.equal(applied.prompt, run.request.input.prompt);
  assert.deepEqual(applied.promptParts, run.promptParts);
  assert.notEqual(applied.promptParts, run.promptParts);
  const copy = createNodeFlowNode("image", { x: 1000, y: 0 }, { id: "copy" });
  copy.draft = applied;
  const next = createNodeFlowRun({ ...createNodeFlowDocument(), nodes: [copy] }, "copy", projectId);
  assert.equal(next.request.input.prompt, run.request.input.prompt);
  if (next.request.kind !== "image" || run.request.kind !== "image")
    throw new Error("Expected image run");
  assert.deepEqual(
    { ...next.request.input, referenceImages: run.request.input.referenceImages },
    run.request.input,
  );
  assert.deepEqual(next.request.input.referenceImages, []);
  assert.deepEqual(next.inputs, []);
  assert.equal(JSON.stringify(run), frozen);
  assert.deepEqual(restoreNodeFlowResultDraft(doc, node, run)!.promptParts, run.promptParts);
});

test("Apply preserves self-contained assets and turns frozen linked chips into unbound slots", () => {
  for (const linked of [false, true]) {
    const { doc, run } = fixture(linked);
    const frozen = JSON.stringify(run);
    target(doc).draft.promptParts = [{ type: "text", text: "Stale current draft" }];
    if (linked) doc.nodes.pop();
    doc.edges = [];
    const before = JSON.stringify(doc);
    const applied = restoreNodeFlowAppliedResultDraft(doc, target(doc), run)!;
    const expected = run.promptParts!.map((part) =>
      part.type === "reference" ? { type: "image-slot", number: 1 } : part,
    );
    assert.deepEqual(applied.promptParts, expected);
    assert.notEqual(applied.promptParts, run.promptParts);
    const projected = projectNodeFlowImagePrompt(applied, []);
    assert.equal(applied.prompt, projected.prompt);
    assert.deepEqual(projected.referenceImages, ["https://img.berryon.ai/asset.png"]);
    assert.equal(
      applied.prompt.includes("{{Image 2}}"),
      false,
      "asset must renumber after implicit graph input removal",
    );
    assert.equal(JSON.stringify(run), frozen);
    assert.equal(JSON.stringify(doc), before);
    const copy = createNodeFlowNode("image", { x: 1000, y: 0 }, { id: "copy" });
    copy.draft = applied;
    const copyDoc = nodeFlowDocumentSchema.parse(
      JSON.parse(JSON.stringify({ ...createNodeFlowDocument(), nodes: [copy] })),
    );
    const next = createNodeFlowRun(copyDoc, "copy", projectId);
    if (next.request.kind !== "image") throw new Error("Expected image run");
    assert.deepEqual(next.request.input.referenceImages, ["https://img.berryon.ai/asset.png"]);
    assert.deepEqual(next.inputs, []);
  }
});

test("Apply numbers frozen linked chips by deduplicated URL order rather than current source or raw index", () => {
  const { doc, node } = plainGraphRun();
  const second = createNodeFlowNode(
    "image",
    { x: -200, y: 0 },
    { id: "second", media: { id: "second-media", url: doc.nodes[1].media!.url } },
  );
  doc.nodes.push(second);
  doc.edges.push({ id: "second-edge", source: second.id, target: node.id });
  node.draft.promptParts = [
    { type: "reference", nodeId: "second" },
    { type: "text", text: " + " },
    { type: "reference", nodeId: "source" },
  ];
  const run = createNodeFlowRun(doc, node.id, projectId);
  doc.nodes[1].media!.url = "https://img.berryon.ai/new-source.png";
  doc.nodes[2].media!.url = "https://img.berryon.ai/new-second.png";
  const applied = restoreNodeFlowAppliedResultDraft(doc, node, run)!;
  assert.deepEqual(applied.promptParts, [
    { type: "image-slot", number: 1 },
    { type: "text", text: " + " },
    { type: "image-slot", number: 1 },
  ]);
  assert.deepEqual(projectNodeFlowImagePrompt(applied, []), {
    prompt: "{{Image 1}} + {{Image 1}}",
    referenceImages: [],
  });
});

test("Apply rejects corrupt or ambiguous saved snapshots against frozen inputs without current-source hydration", () => {
  const { doc, run } = fixture(true);
  for (const mutate of [
    (value: typeof run) => {
      value.promptParts = [{ type: "reference", nodeId: "unknown" }];
    },
    (value: typeof run) => {
      value.request.input.prompt = "Corrupted body";
    },
    (value: typeof run) => {
      value.inputs.push(structuredClone(value.inputs[0]));
    },
    (value: typeof run) => {
      value.inputs[0].media.url = "https://img.berryon.ai/wrong-input.png";
    },
  ]) {
    const corrupt = structuredClone({
      ...run,
      status: "succeeded" as const,
      results: doc.runs[0].results,
    });
    mutate(corrupt);
    assert.throws(
      () => restoreNodeFlowAppliedResultDraft(doc, target(doc), corrupt),
      /resultReferencesUnavailable/,
    );
    const changed = { ...doc, runs: [corrupt] };
    const before = JSON.stringify(changed);
    assert.throws(
      () => selectNodeFlowResult(changed, "target", corrupt.id, corrupt.results[0].mediaId),
      /resultReferencesUnavailable/,
    );
    assert.equal(JSON.stringify(changed), before);
  }
});

test("fresh unbound slots persist in paid snapshots without inferred URLs or copied edges", () => {
  const doc = createNodeFlowDocument();
  const node = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "slot-owner", count: 1 });
  node.draft.promptParts = [
    { type: "image-slot", number: 14 },
    { type: "text", text: " a scene" },
  ];
  doc.nodes.push(node);
  const run = createNodeFlowRun(doc, node.id, projectId);
  if (run.request.kind !== "image") throw new Error("Expected image run");
  assert.deepEqual(run.request.input.referenceImages, []);
  assert.equal(run.request.input.prompt, "{{Image 14}} a scene");
  const frozen = JSON.stringify(run);
  const applied = restoreNodeFlowAppliedResultDraft(doc, node, run)!;
  assert.deepEqual(applied.promptParts, node.draft.promptParts);
  assert.equal(applied.prompt, run.request.input.prompt);
  assert.equal(JSON.stringify(run), frozen);
});

test("legacy Apply requires equivalent plain graph context or a provably reference-free request", () => {
  const { doc, node, run } = plainGraphRun();
  delete run.promptParts;
  const applied = restoreNodeFlowAppliedResultDraft(doc, node, run)!;
  assert.equal(applied.prompt, run.request.input.prompt);
  node.draft.prompt = "different";
  node.draft.promptParts = [{ type: "text", text: "different" }];
  assert.throws(
    () => restoreNodeFlowAppliedResultDraft(doc, node, run),
    /resultReferencesUnavailable/,
  );
  node.draft.promptParts = [{ type: "reference", nodeId: "missing" }];
  assert.throws(
    () => restoreNodeFlowAppliedResultDraft(doc, node, run),
    /resultReferencesUnavailable/,
  );
  const assets = fixture();
  delete assets.run.promptParts;
  assert.throws(
    () => restoreNodeFlowAppliedResultDraft(assets.doc, target(assets.doc), assets.run),
    /resultReferencesUnavailable/,
  );
  const empty = createNodeFlowDocument();
  const plain = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "plain", prompt: "No inputs" });
  empty.nodes.push(plain);
  const unreferenced = createNodeFlowRun(empty, plain.id, projectId);
  delete unreferenced.promptParts;
  plain.draft.promptParts = [asset];
  assert.deepEqual(restoreNodeFlowAppliedResultDraft(empty, plain, unreferenced)!.promptParts, [
    { type: "text", text: "No inputs" },
  ]);
});

test("modern Select interprets frozen numbering against reordered current inputs and deduplicates their actual URLs", () => {
  const { doc, run } = fixture(true);
  const current = createNodeFlowNode(
    "image",
    { x: -500, y: 0 },
    { id: "current", media: { id: "current-media", url: "https://img.berryon.ai/current.png" } },
  );
  doc.nodes.push(current);
  doc.nodes[1].media = { id: "replacement", url: current.media!.url };
  doc.edges[0].order = 1;
  doc.edges.push({ id: "new-edge", source: current.id, target: "target", order: 0 });
  const before = JSON.stringify(doc);
  const selected = selectNodeFlowResult(doc, "target", run.id, doc.runs[0].results[0].mediaId);
  assert.equal(selected.runs, doc.runs);
  assert.equal(selected.edges, doc.edges);
  assert.deepEqual(target(selected).draft.promptParts?.[0], { type: "image-slot", number: 1 });
  const projected = projectNodeFlowImagePrompt(
    target(selected).draft,
    getNodeFlowReferences(selected, "target"),
  );
  assert.deepEqual(projected.referenceImages, [
    current.media!.url,
    "https://img.berryon.ai/asset.png",
  ]);
  assert.equal(projected.prompt, "{{Image 1}} and {{Image 2}} in a studio ");
  assert.equal(target(selected).draft.prompt, projected.prompt);
  assert.equal(JSON.stringify(doc), before);
  const restored = restoreNodeFlowDocument(
    nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(selected))),
  );
  const next = createNodeFlowRun(restored, "target", projectId);
  if (next.request.kind !== "image") throw new Error("Expected image run");
  assert.deepEqual(next.request.input.referenceImages, projected.referenceImages);
  assert.equal(
    next.request.input.referenceImages?.includes("https://img.berryon.ai/source.png"),
    false,
  );
  assert.equal(
    selectNodeFlowResult(selected, "target", run.id, doc.runs[0].results[0].mediaId),
    selected,
  );
});

test("legacy Select still refuses changed input bindings without guessing lost rich asset identity", () => {
  const { doc, run: submission } = fixture(true);
  doc.runs[0] = { ...submission, results: doc.runs[0].results, status: "succeeded" };
  delete doc.runs[0].promptParts;
  doc.edges = [];
  const before = JSON.stringify(doc);
  assert.throws(
    () => selectNodeFlowResult(doc, "target", doc.runs[0].id, doc.runs[0].results[0].mediaId),
    /resultReferencesUnavailable/,
  );
  assert.equal(JSON.stringify(doc), before);
});
