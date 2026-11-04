import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateImageSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyNodeFlowImageLoad,
  getNodeFlowImageDisplayPreset,
} from "./node-flow-image-display.ts";
import { previewNodeFlowResult } from "./node-flow-result-preview.ts";

function fixture(): NodeFlowDocument {
  const run: NodeFlowRunRecord = {
    id: crypto.randomUUID(),
    nodeId: "image",
    inputs: [],
    taskId: null,
    status: "succeeded",
    error: null,
    request: {
      kind: "image",
      input: generateImageSchema.parse({
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: "Canonical",
        numberOfImages: 2,
      }),
    },
    results: [0, 1].map((index) => ({
      mediaId: crypto.randomUUID(),
      mediaType: "image",
      url: `https://img.berryon.art/${index}.png`,
      width: 1600,
      height: 900,
    })),
  };
  const media = run.results[0];
  const node: NodeFlowNode = {
    id: "image",
    type: "image",
    title: "",
    position: { x: 1015, y: 340 },
    size: { width: 444, height: 250 },
    media: { id: media.mediaId, url: media.url, width: media.width, height: media.height },
    origin: { runId: run.id, mediaId: media.mediaId },
    draft: { prompt: "Canonical", count: 1 },
    resultHistory: [{ runId: run.id, mediaIds: run.results.map((result) => result.mediaId) }],
  };
  return { ...createNodeFlowDocument(), nodes: [node], runs: [run] };
}

test("effective committed variant loads calibrate only size/cache and preserve position plus canonical paid data", () => {
  const doc = fixture();
  const before = JSON.stringify(doc);
  const media = doc.nodes[0].media!;
  const thumbnail = applyNodeFlowImageLoad(doc, "image", media, { width: 200, height: 113 });
  assert.deepEqual(thumbnail.nodes[0].size, { width: 442, height: 250 });
  assert.equal(thumbnail.nodes[0].position, doc.nodes[0].position);
  assert.deepEqual(thumbnail.nodes[0].imageDisplayMetadata, {
    url: media.url,
    width: 200,
    height: 113,
  });
  assert.equal(thumbnail.nodes[0].media, media);
  assert.equal(thumbnail.nodes[0].origin, doc.nodes[0].origin);
  assert.equal(thumbnail.nodes[0].draft, doc.nodes[0].draft);
  assert.equal(thumbnail.runs, doc.runs);
  const small = applyNodeFlowImageLoad(thumbnail, "image", media, { width: 640, height: 360 });
  assert.deepEqual(small.nodes[0].size, { width: 444, height: 250 });
  assert.equal(small.nodes[0].position, doc.nodes[0].position);
  const back = applyNodeFlowImageLoad(small, "image", media, { width: 200, height: 113 });
  assert.deepEqual(back.nodes[0].size, { width: 442, height: 250 });
  assert.equal(back.nodes[0].position, doc.nodes[0].position);
  assert.deepEqual(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(back))), back);
  assert.equal(JSON.stringify(doc), before);
});

test("late media identity, preview resource, missing node and locked owner loads are ignored", () => {
  const doc = fixture();
  const media = doc.nodes[0].media!;
  const dims = { width: 200, height: 113 };
  assert.equal(applyNodeFlowImageLoad(doc, "missing", media, dims), doc);
  assert.equal(applyNodeFlowImageLoad(doc, "image", { ...media, id: "old" }, dims), doc);
  assert.equal(
    applyNodeFlowImageLoad(
      doc,
      "image",
      { ...media, url: "https://img.berryon.art/old.png" },
      dims,
    ),
    doc,
  );
  const preview = previewNodeFlowResult(
    doc,
    "image",
    doc.runs[0].id,
    doc.runs[0].results[1].mediaId,
  );
  assert.equal(applyNodeFlowImageLoad(preview, "image", media, dims), preview);
  for (const status of ["submitting", "unknown", "queued", "running"] as const) {
    const locked = { ...doc, runs: [{ ...doc.runs[0], status }] };
    assert.equal(applyNodeFlowImageLoad(locked, "image", media, dims), locked);
  }
  for (const type of ["video", "text", "audio"] as const) {
    const nonimage = {
      ...doc,
      nodes: [
        ...doc.nodes,
        { ...doc.nodes[0], id: "other", type, origin: null, resultHistory: undefined },
      ],
    };
    assert.equal(applyNodeFlowImageLoad(nonimage, "other", media, dims), nonimage);
  }
});

test("invalid dimensions or excessive geometry never partially update metadata", () => {
  const doc = fixture();
  const before = JSON.stringify(doc);
  for (const dimensions of [
    { width: 0, height: 2 },
    { width: 1.5, height: 2 },
    { width: 1, height: -1 },
    { width: Infinity, height: 1 },
    { width: NaN, height: 1 },
    { width: 100001, height: 1 },
    { width: 100000, height: 1 },
  ])
    assert.equal(applyNodeFlowImageLoad(doc, "image", doc.nodes[0].media!, dimensions), doc);
  assert.equal(JSON.stringify(doc), before);
});

test("same URL metadata deduplicates within one pixel but stale URL cache never suppresses a load", () => {
  const doc = fixture();
  const media = doc.nodes[0].media!;
  doc.nodes[0].size = { width: 443, height: 251 };
  doc.nodes[0].imageDisplayMetadata = { url: media.url, width: 640, height: 360 };
  assert.equal(applyNodeFlowImageLoad(doc, "image", media, { width: 200, height: 113 }), doc);
  doc.nodes[0].imageDisplayMetadata.url = "https://img.berryon.art/stale.png";
  const updated = applyNodeFlowImageLoad(doc, "image", media, { width: 200, height: 113 });
  assert.notEqual(updated, doc);
  assert.deepEqual(updated.nodes[0].size, { width: 442, height: 250 });
  assert.equal(updated.nodes[0].imageDisplayMetadata?.url, media.url);
});

test("display presets honor measured thresholds and non-finite fallback", () => {
  for (const zoom of [-1, 0, 0.769999, NaN, Infinity, -Infinity])
    assert.equal(getNodeFlowImageDisplayPreset(zoom), "previewThumb");
  for (const zoom of [0.77, 1, 1.379999])
    assert.equal(getNodeFlowImageDisplayPreset(zoom), "previewCard");
  for (const zoom of [1.38, 2, 10]) assert.equal(getNodeFlowImageDisplayPreset(zoom), "preview");
});
