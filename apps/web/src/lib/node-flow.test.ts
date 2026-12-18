import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowImageDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  canConnectNodeFlow,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
  failNodeFlowSubmission,
  getNodeFlowInputs,
  getNodeFlowNodeSize,
  getNodeFlowRun,
  isNodeFlowNodeLocked,
  restoreNodeFlowDocument,
} from "./node-flow.ts";
import {
  resolveNodeFlowImageGeneration,
  uniqueNodeFlowImageReferenceUrls,
} from "./node-flow-image-settings.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
function referenceDocument() {
  const doc = createNodeFlowDocument();
  doc.nodes = [
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "reference",
        media: { id: "asset", url: "https://img.berryon.ai/reference.png" },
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
      url: `https://img.berryon.ai/variant-${i}.png`,
      mediaType: "image" as const,
    })),
  };
  return { doc: applyNodeFlowTask({ ...original, runs: [run] }, run.id, task), run, task };
}

test("keeps asset provenance only in editable prompt parts", () => {
  const doc = referenceDocument();
  const image = doc.nodes.find((node) => node.id === "image")!;
  image.draft = {
    ...image.draft,
    prompt: "Use the library image",
    promptParts: [
      { type: "text", text: "Use the library image" },
      {
        type: "asset",
        assetId: "44444444-4444-4444-8444-444444444444",
        title: "Library image",
        media: { url: "https://img.berryon.ai/library.png" },
        previewUrl: "https://img.berryon.ai/library-preview.webp",
      },
    ],
  };
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal(run.inputs.length, 1);
  assert.equal("assetReferences" in run, false);
  assert.deepEqual(run.promptParts, image.draft.promptParts);
  assert.deepEqual(run.request.input.referenceImages, [
    "https://img.berryon.ai/reference.png",
    "https://img.berryon.ai/library.png",
  ]);
});

test("does not duplicate a prompt asset that matches an edge input", () => {
  const doc = referenceDocument();
  const image = doc.nodes.find((node) => node.id === "image")!;
  image.draft = {
    ...image.draft,
    promptParts: [
      { type: "text", text: "Use the reference" },
      {
        type: "asset",
        assetId: "44444444-4444-4444-8444-444444444444",
        title: "Same image",
        media: { url: "https://img.berryon.ai/reference.png" },
      },
    ],
  };
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal("assetReferences" in run, false);
  assert.deepEqual(run.request.input.referenceImages, ["https://img.berryon.ai/reference.png"]);
});

test("legacy batch completion keeps split results once and snapshots the selected video input", () => {
  const { doc, run, task } = completedDocument();
  assert.equal(doc.nodes.length, 5);
  assert.equal(doc.nodes.find((node) => node.id === "image")?.media?.id, task.results[0].mediaId);
  const selectedId = `result-${task.results[1].mediaId}`;
  assert.equal(doc.nodes.find((node) => node.id === selectedId)?.origin?.runId, run.id);
  assert.equal(applyNodeFlowTask(doc, run.id, task), doc);
  doc.edges.push({ id: "selected-video", source: selectedId, target: "video" });
  const video = createNodeFlowRun(doc, "video", projectId);
  assert.equal(video.request.kind, "video");
  if (video.request.kind !== "video") throw new Error("wrong kind");
  assert.equal(video.request.input.startImage, task.results[1].url);
  assert.equal(video.request.input.duration, 4);
  assert.equal(getNodeFlowRun(doc, "video"), undefined);
  assert.equal(nodeFlowDocumentSchema.safeParse(beginNodeFlowRun(doc, video)).success, true);
});

test("upstream edits preserve prior results and independent branch attempts use independent keys", () => {
  const { doc, run, task } = completedDocument();
  doc.nodes[0].media = { id: "new", url: "https://img.berryon.ai/new.png" };
  doc.nodes[1].draft.prompt = "Changed prompt";
  assert.equal(doc.nodes[1].media?.id, task.results[0].mediaId);
  assert.equal(run.inputs[0].media.url, "https://img.berryon.ai/reference.png");
  const left = createNodeFlowRun(doc, "image", projectId);
  const right = createNodeFlowRun(doc, `result-${task.results[1].mediaId}`, projectId);
  assert.notEqual(left.id, right.id);
  assert.deepEqual(left.inputs[0].media, doc.nodes[0].media);
  const rerun = beginNodeFlowRun(doc, left);
  assert.equal(rerun.nodes.length, doc.nodes.length);
  assert.deepEqual(rerun.nodes.find((node) => node.id === "image")?.resultHistory, [
    { runId: run.id, mediaIds: task.results.map((result) => result.mediaId) },
  ]);
  assert.equal(rerun.runs.length, 2);
});

test("refresh preserves request and UUID and requires explicit unknown recovery", () => {
  const doc = referenceDocument();
  const run = createNodeFlowRun(doc, "image", projectId);
  const restored = restoreNodeFlowDocument(beginNodeFlowRun(doc, run));
  assert.equal(restored.runs[0].status, "unknown");
  assert.equal(restored.runs[0].id, run.id);
  assert.deepEqual(restored.runs[0].request, run.request);
  assert.equal(restoreNodeFlowDocument(restored), restored);
});

test("late callbacks cannot overwrite terminal results, other projects, or tasks", () => {
  const { doc, run, task } = completedDocument();
  assert.equal(applyNodeFlowTask(doc, crypto.randomUUID(), task), doc);
  assert.equal(applyNodeFlowTask(doc, run.id, { ...task, projectId: crypto.randomUUID() }), doc);
  assert.equal(applyNodeFlowTask(doc, run.id, { ...task, id: crypto.randomUUID() }), doc);
  assert.equal(applyNodeFlowTask(doc, run.id, { ...task, status: "running" }), doc);
  assert.equal(applyNodeFlowTask(doc, run.id, { ...task, status: "failed" }), doc);
  doc.nodes = doc.nodes.filter((node) => node.id !== `result-${task.results[1].mediaId}`);
  assert.equal(applyNodeFlowTask(doc, run.id, task), doc, "Deleted result stays deleted");
});

test("rejected recovery retains the paid key while a rejected first submission fails", () => {
  const run = createNodeFlowRun(referenceDocument(), "image", projectId);
  const failed = failNodeFlowSubmission(run, true, true, "rate limited");
  assert.equal(failed.status, "unknown");
  assert.equal(failed.id, run.id);
  assert.equal(failNodeFlowSubmission(run, true, false, "rejected").status, "failed");
});

test("active owner protects content and incoming edges while unrelated graph edits remain available", () => {
  const initial = referenceDocument();
  const doc = beginNodeFlowRun(initial, createNodeFlowRun(initial, "image", projectId));
  assert.equal(isNodeFlowNodeLocked(doc, "image"), true);
  assert.equal(isNodeFlowNodeLocked(doc, "reference"), false);
  assert.equal(
    editIdleNodeFlow(doc, (value) => ({
      ...value,
      nodes: value.nodes.filter((node) => node.id !== "image"),
    })),
    doc,
  );
  assert.equal(
    editIdleNodeFlow(doc, (value) => ({
      ...value,
      nodes: value.nodes.map((node) =>
        node.id === "image" ? { ...node, draft: { ...node.draft, prompt: "Changed" } } : node,
      ),
    })),
    doc,
  );
  assert.equal(
    editIdleNodeFlow(doc, (value) => ({ ...value, edges: [] })),
    doc,
  );
  const next = editIdleNodeFlow(doc, (value) => ({
    ...value,
    nodes: [
      ...value.nodes.map((node) =>
        node.id === "image"
          ? {
              ...node,
              title: "Renamed",
              position: { x: 450, y: 40 },
              size: { width: 500, height: 300 },
            }
          : node,
      ),
      createNodeFlowNode("image", { x: 0, y: 800 }),
    ],
  }));
  assert.equal(next.nodes.length, doc.nodes.length + 1);
});

test("connections support generic graph cycles while duplicate, self and active checks remain", () => {
  const doc = referenceDocument();
  assert.equal(canConnectNodeFlow(doc, { source: "image", target: "reference" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "reference", target: "image" }), false);
  assert.equal(canConnectNodeFlow(doc, { source: "image", target: "image" }), false);
  assert.equal(canConnectNodeFlow(doc, { source: "video", target: "image" }), false);
  assert.equal(canConnectNodeFlow(doc, { source: "image", target: "video" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "missing", target: "image" }), false);
  doc.edges.push({ id: "image-video", source: "image", target: "video" });
  const peer = createNodeFlowNode("image", { x: 0, y: 300 }, { id: "peer" });
  const withPeer = {
    ...doc,
    nodes: [...doc.nodes, peer],
    edges: [...doc.edges, { id: "image-peer", source: "image", target: "peer" }],
  };
  assert.equal(canConnectNodeFlow(withPeer, { source: "peer", target: "image" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "reference", target: "video" }), true);
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal(
    canConnectNodeFlow(beginNodeFlowRun(doc, run), { source: "peer", target: "image" }),
    false,
  );
  assert.equal(
    canConnectNodeFlow(beginNodeFlowRun(withPeer, run), { source: "peer", target: "image" }),
    false,
  );
  assert.deepEqual(getNodeFlowInputs(doc, "video"), [], "Unfinished content is not a media input");
  assert.throws(() => createNodeFlowRun(doc, "video", projectId), /missingReference/);
});

test("text feeds image/video while non-runnable nodes reject direct execution and illegal connections stay blocked", () => {
  const doc = referenceDocument();
  const txt = createNodeFlowNode(
    "text",
    { x: 0, y: 500 },
    { id: "text", text: "Neon rain street" },
  );
  const aud = createNodeFlowNode(
    "audio",
    { x: 0, y: 700 },
    { id: "audio", media: { id: "aud-1", url: "https://img.berryon.ai/bgm.mp3" } },
  );
  const vidSource = createNodeFlowNode(
    "video",
    { x: 0, y: 900 },
    { id: "vid-source", media: { id: "vid-1", url: "https://img.berryon.ai/clip.mp4" } },
  );
  assert.equal(txt.media, null);
  assert.equal(txt.origin, null);
  doc.nodes.push(txt, aud, vidSource);

  assert.equal(canConnectNodeFlow(doc, { source: "text", target: "image" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "text", target: "video" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "audio", target: "video" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "vid-source", target: "video" }), true);
  assert.equal(canConnectNodeFlow(doc, { source: "audio", target: "image" }), false);
  assert.equal(canConnectNodeFlow(doc, { source: "vid-source", target: "image" }), false);
  assert.throws(() => createNodeFlowRun(doc, "text", projectId), /unsupportedNodeType/);
  assert.throws(() => createNodeFlowRun(doc, "audio", projectId), /unsupportedNodeType/);

  const textToImage = { ...doc, edges: [{ id: "t-img", source: "text", target: "image" }] };
  const imgRun = createNodeFlowRun(textToImage, "image", projectId);
  assert.equal(imgRun.request.kind, "image");
  assert.equal(imgRun.request.input.prompt, "Neon rain street\n\nCreate variations");
  assert.deepEqual(imgRun.textInputs, [{ nodeId: "text", text: "Neon rain street" }]);

  for (const source of ["audio", "vid-source"] as const) {
    const linked = { ...doc, edges: [{ id: "bad", source, target: "image" }] };
    assert.throws(() => createNodeFlowRun(linked, "image", projectId), /unsupportedInputType/);
  }
});

test("generation checks image reference limits independently from graph links", () => {
  const doc = referenceDocument();
  for (let i = 0; i < 14; i++) {
    const source = createNodeFlowNode(
      "image",
      { x: 0, y: i * 250 },
      {
        id: `source-${i}`,
        media: { id: `asset-${i}`, url: `https://img.berryon.ai/${i}.png` },
      },
    );
    doc.nodes.push(source);
    doc.edges.push({ id: `input-${i}`, source: source.id, target: "image" });
  }
  assert.equal(nodeFlowDocumentSchema.safeParse(doc).success, true);
  assert.throws(() => createNodeFlowRun(doc, "image", projectId), /tooManyInputs/);
  doc.edges.pop();
  assert.equal(createNodeFlowRun(doc, "image", projectId).inputs.length, 14);
  doc.edges = [
    { id: "first", source: "reference", target: "video" },
    { id: "second", source: "source-0", target: "video" },
  ];
  assert.equal(nodeFlowDocumentSchema.safeParse(doc).success, true);
  // first-frame mode now reports too-many-frames for a second input (VI04 cardinality).
  assert.throws(() => createNodeFlowRun(doc, "video", projectId), /videoTooManyFrames/);
});

test("node sizing uses explicit dimensions and fixed empty defaults", () => {
  for (const type of ["image", "text", "video", "audio"] as const) {
    const node = createNodeFlowNode(type, { x: 0, y: 0 });
    assert.deepEqual(getNodeFlowNodeSize(node), {
      width: type === "video" || type === "audio" ? 444 : 250,
      height: 250,
    });
    assert.deepEqual(getNodeFlowNodeSize({ ...node, size: { width: 600, height: 400 } }), {
      width: 600,
      height: 400,
    });
  }
  const image = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      media: {
        id: "uploaded",
        url: "https://img.berryon.ai/reference.png",
        width: 1200,
        height: 630,
      },
    },
  );
  assert.deepEqual(getNodeFlowNodeSize(image), { width: 476, height: 250 });
  assert.deepEqual(
    getNodeFlowNodeSize({ ...image, media: { ...image.media!, width: 1_000_000, height: 1 } }),
    {
      width: 10_000,
      height: 250,
    },
  );
  assert.deepEqual(
    getNodeFlowNodeSize({ ...image, media: { ...image.media!, width: 1, height: 1_000_000 } }),
    {
      width: 1,
      height: 250,
    },
  );
  assert.deepEqual(getNodeFlowNodeSize({ ...image, size: { width: 600, height: 400 } }), {
    width: 600,
    height: 400,
  });
});

test("beginNodeFlowRun prunes superseded failures immediately while active capacity still rejects overflow", () => {
  const doc = referenceDocument();
  for (let i = doc.nodes.length; i < 200; i++)
    doc.nodes.push(createNodeFlowNode("image", { x: 0, y: i * 5 }));
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal(beginNodeFlowRun(doc, run).nodes.length, 200);
  doc.runs = Array.from({ length: 100 }, () => ({
    ...run,
    id: crypto.randomUUID(),
    status: "failed" as const,
  }));
  const pruned = beginNodeFlowRun(doc, { ...run, id: crypto.randomUUID() });
  assert.equal(pruned.runs.length, 1);

  doc.runs = Array.from({ length: 100 }, (_, i) => ({
    ...run,
    id: crypto.randomUUID(),
    nodeId: doc.nodes[i].id,
    status: "running" as const,
  }));
  assert.throws(() => createNodeFlowRun(doc, "image", projectId), /flowLimitReached/);
});

test("stack mode keeps extra results in history instead of overflowing a full canvas", () => {
  const doc = referenceDocument();
  for (let i = doc.nodes.length; i < 200; i++)
    doc.nodes.push(createNodeFlowNode("image", { x: 0, y: i * 5 }));
  const run = createNodeFlowRun(doc, "image", projectId);
  const begun = beginNodeFlowRun(doc, run);
  const results = Array.from({ length: 3 }, () => ({
    mediaId: crypto.randomUUID(),
    mediaType: "image" as const,
    url: `https://img.berryon.ai/${crypto.randomUUID()}.png`,
  }));
  const done = applyNodeFlowTask(
    begun,
    run.id,
    { id: crypto.randomUUID(), projectId, status: "succeeded", errorMessage: null, results },
    { batchResultMode: "stack" },
  );
  const parsed = nodeFlowDocumentSchema.safeParse(done);
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues));
  assert.equal(done.nodes.length, 200);
  const owner = done.nodes.find((node) => node.id === "image");
  assert.equal(owner?.media?.id, results[0]?.mediaId);
  assert.deepEqual(
    owner?.resultHistory?.at(-1)?.mediaIds,
    results.map((item) => item.mediaId),
  );
});

test("rerunning a legacy split card keeps its one foreign result without an archive node", () => {
  const { doc, task } = completedDocument();
  const mediaId = task.results[1].mediaId;
  const nodeId = `result-${mediaId}`;
  const attempt = createNodeFlowRun(doc, nodeId, projectId);
  const next = beginNodeFlowRun(doc, attempt);
  assert.equal(next.nodes.length, doc.nodes.length);
  assert.deepEqual(next.nodes.find((node) => node.id === nodeId)?.resultHistory, [
    { runId: doc.runs[0].id, mediaIds: [mediaId] },
  ]);
  assert.equal(next.runs.at(-1)?.nodeId, nodeId);
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
  const copy = createNodeFlowNode(
    "image",
    { x: 0, y: 1000 },
    {
      id: "copy",
      media: doc.nodes.find((node) => node.id === nodeId)!.media!,
    },
  );
  const withCopy = { ...doc, nodes: [...doc.nodes, copy] };
  assert.equal(beginNodeFlowRun(withCopy, attempt).nodes.length, withCopy.nodes.length);
});

test("legacy active runs retain split-result capacity when unrelated nodes are added", () => {
  const initial = referenceDocument();
  const doc = { ...initial, runs: [createNodeFlowRun(initial, "image", projectId)] };
  assert.throws(
    () =>
      editIdleNodeFlow(doc, (value) => {
        const nodes = [...value.nodes];
        for (let i = nodes.length; i < 199; i++)
          nodes.push(createNodeFlowNode("image", { x: 0, y: i * 5 }));
        return { ...value, nodes };
      }),
    /flowLimitReached/,
  );
});

test("paid tasks reserve serialized output space before result URLs arrive", () => {
  const doc = referenceDocument();
  for (let i = 0; i < 21; i++)
    doc.nodes.push(createNodeFlowNode("image", { x: 0, y: i * 5 }, { prompt: "x".repeat(12000) }));
  assert.equal(nodeFlowDocumentSchema.safeParse(doc).success, true);
  assert.throws(() => createNodeFlowRun(doc, "image", projectId), /flowLimitReached/);
});

test("image runs freeze exactly the resolver parameters and requested reference URLs", () => {
  const examples: NodeFlowImageDraft[] = [
    { model: "seedream-5-lite", imageSize: "3K", aspectRatio: "4:3" },
    { model: "gpt-image-2", imageSize: "1K", aspectRatio: "auto", quality: "high" },
    {
      model: "gpt-image-2.5-sunburst",
      imageSize: "1K",
      aspectRatio: "16:9",
      quality: "low",
      width: 1920,
      height: 1088,
    },
    {
      model: "midjourney-v8.2",
      imageSize: "2K",
      aspectRatio: "16:9",
      midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.5 },
    },
  ];
  for (const image of examples) {
    const doc = referenceDocument();
    doc.nodes[1].draft = { prompt: "Configured request", count: 2, image };
    const resolved = resolveNodeFlowImageGeneration(doc.nodes[1], 1);
    const run = createNodeFlowRun(doc, "image", projectId);
    assert.deepEqual(run.request, {
      kind: "image",
      input: {
        ...resolved.input,
        projectId,
        prompt: "Configured request",
        referenceImages: [doc.nodes[0].media!.url],
      },
    });
    assert.equal(nodeFlowDocumentSchema.safeParse(beginNodeFlowRun(doc, run)).success, true);
    assert.equal(doc.runs.length, 0);
  }
});

test("legacy v2 runs retain the exact original request without writing image defaults", () => {
  const doc = referenceDocument();
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.deepEqual(run.request, {
    kind: "image",
    input: {
      projectId,
      model: "gpt-image-2.5-flare",
      prompt: "Create variations",
      referenceImages: ["https://img.berryon.ai/reference.png"],
      numberOfImages: 3,
      aspectRatio: "16:9",
      imageSize: "1K",
      quality: "medium",
      width: 1536,
      height: 864,
    },
  });
  assert.equal(doc.nodes[1].draft.image, undefined);
});

test("model-specific reference caps reject paid run creation without changing the graph", () => {
  const doc = referenceDocument();
  doc.nodes[1].draft = {
    prompt: "Reference test",
    count: 1,
    image: { model: "ideogram-4.5", imageSize: "1K", aspectRatio: "auto", quality: "medium" },
  };
  for (let i = 0; i < 5; i++) {
    const source = createNodeFlowNode(
      "image",
      { x: 0, y: i * 250 },
      {
        id: `extra-${i}`,
        media: { id: `asset-${i}`, url: `https://img.berryon.ai/${i}.png` },
      },
    );
    doc.nodes.push(source);
    doc.edges.push({ id: `input-${i}`, source: source.id, target: "image" });
  }
  const before = structuredClone(doc);
  assert.throws(() => createNodeFlowRun(doc, "image", projectId), /tooManyInputs/);
  assert.deepEqual(doc, before);
  doc.edges.pop();
  assert.equal(createNodeFlowRun(doc, "image", projectId).inputs.length, 5);
});

test("copied media keeps both source snapshots while image request and quote use one URL", () => {
  const doc = referenceDocument();
  const source = doc.nodes[0];
  doc.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 400 }, { id: "copy", media: source.media! }),
  );
  doc.edges.push({ id: "copy-input", source: "copy", target: "image" });
  doc.nodes[1].draft = {
    prompt: "Use copied references",
    count: 1,
    image: { model: "nano-banana-2.1", imageSize: "1K", aspectRatio: "auto" },
  };
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal(run.inputs.length, 2);
  assert.deepEqual(
    run.inputs.map((input) => input.nodeId),
    ["reference", "copy"],
  );
  assert.equal(run.request.kind, "image");
  if (run.request.kind !== "image") throw new Error("Expected image");
  assert.deepEqual(run.request.input.referenceImages, [source.media!.url]);
  const unique = uniqueNodeFlowImageReferenceUrls(run.inputs.map((input) => input.media.url));
  const preview = resolveNodeFlowImageGeneration(doc.nodes[1], unique.length);
  assert.equal(preview.microUsd, resolveNodeFlowImageGeneration(doc.nodes[1], 1).microUsd);
  assert.equal(preview.microUsd, 74_400);

  // Persisted paid attempts may predate URL deduplication; restore must retain their exact request.
  run.request.input.referenceImages = [source.media!.url, source.media!.url];
  const restored = restoreNodeFlowDocument(beginNodeFlowRun(doc, run));
  assert.equal(restored.runs[0].status, "unknown");
  assert.equal(restored.runs[0].id, run.id);
  assert.deepEqual(restored.runs[0].request, run.request);
});

test("image reference caps count unique request URLs while preserving incoming source order", () => {
  const doc = referenceDocument();
  doc.nodes[1].draft = {
    prompt: "Reference cap",
    count: 1,
    image: { model: "ideogram-4.5", imageSize: "1K", aspectRatio: "auto", quality: "medium" },
  };
  for (let i = 0; i < 5; i++) {
    const url = i === 1 ? doc.nodes[0].media!.url : `https://img.berryon.ai/input-${i}.png`;
    const source = createNodeFlowNode(
      "image",
      { x: 0, y: (i + 1) * 200 },
      {
        id: `duplicate-input-${i}`,
        media: { id: `input-media-${i}`, url },
      },
    );
    doc.nodes.push(source);
    doc.edges.push({ id: `ordered-${i}`, source: source.id, target: "image" });
  }
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal(run.inputs.length, 6);
  if (run.request.kind !== "image") throw new Error("Expected image");
  assert.deepEqual(run.request.input.referenceImages, [
    doc.nodes[0].media!.url,
    "https://img.berryon.ai/input-0.png",
    "https://img.berryon.ai/input-2.png",
    "https://img.berryon.ai/input-3.png",
    "https://img.berryon.ai/input-4.png",
  ]);
  const duplicatedSource = doc.nodes.find((node) => node.id === "duplicate-input-1")!;
  duplicatedSource.media = { id: "sixth", url: "https://img.berryon.ai/sixth.png" };
  assert.throws(() => createNodeFlowRun(doc, "image", projectId), /tooManyInputs/);
});

test("ordered inputs freeze prompt numbers, URL order and repeat mentions from the same snapshot", () => {
  const doc = referenceDocument();
  for (const [id, order] of [
    ["first", 0],
    ["second", 1],
  ] as const) {
    doc.nodes.push(
      createNodeFlowNode(
        "image",
        { x: 0, y: 0 },
        {
          id,
          media: { id, url: `https://img.berryon.ai/${id}.png` },
        },
      ),
    );
    doc.edges.push({ id: `${id}-input`, source: id, target: "image", order });
  }
  doc.edges[0].order = 2;
  doc.nodes[1].draft.prompt = "Old cached text must not be submitted";
  doc.nodes[1].draft.promptParts = [
    { type: "reference", nodeId: "reference" },
    { type: "text", text: " / " },
    { type: "reference", nodeId: "first" },
    { type: "text", text: " / " },
    { type: "reference", nodeId: "reference" },
  ];
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.deepEqual(
    run.inputs.map((input) => input.nodeId),
    ["first", "second", "reference"],
  );
  assert.equal(run.request.input.prompt, "{{Image 3}} / {{Image 1}} / {{Image 3}}");
  assert.deepEqual(
    run.request.input.referenceImages,
    run.inputs.map((input) => input.media.url),
  );
  const frozen = run.inputs[0].media.url;
  doc.nodes.find((node) => node.id === "first")!.media!.url = "https://img.berryon.ai/changed.png";
  assert.equal(run.inputs[0].media.url, frozen);
});

test("rich references to different nodes sharing a URL map to one final image index", () => {
  const doc = referenceDocument();
  doc.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "copy", media: { ...doc.nodes[0].media! } }),
  );
  doc.edges[0].order = 1;
  doc.edges.push({ id: "copy-first", source: "copy", target: "image", order: 0 });
  doc.nodes[1].draft.promptParts = [
    { type: "reference", nodeId: "reference" },
    { type: "text", text: " with " },
    { type: "reference", nodeId: "copy" },
  ];
  const run = createNodeFlowRun(doc, "image", projectId);
  assert.equal(run.inputs.length, 2);
  assert.equal(run.request.input.prompt, "{{Image 1}} with {{Image 1}}");
  assert.deepEqual(run.request.input.referenceImages, [doc.nodes[0].media!.url]);
  doc.nodes[0].media = null;
  assert.throws(() => createNodeFlowRun(doc, "image", projectId), /missingReference/);
});

test("video rich references use the single frozen start-frame input without changing plain prompts", () => {
  const doc = referenceDocument();
  doc.edges.push({ id: "start-frame", source: "reference", target: "video", order: 4 });
  doc.nodes[2].draft.promptParts = [
    { type: "text", text: "Move " },
    { type: "reference", nodeId: "reference" },
  ];
  const video = createNodeFlowRun(doc, "video", projectId);
  assert.equal(video.request.input.prompt, "Move {{Image 1}}");
  delete doc.nodes[2].draft.promptParts;
  doc.nodes[2].draft.prompt = "Original plain prompt";
  assert.equal(
    createNodeFlowRun(doc, "video", projectId).request.input.prompt,
    "Original plain prompt",
  );
});

test("active owner cannot change rich parameters or ordered incoming edges", () => {
  const doc = referenceDocument();
  doc.nodes[1].draft.promptParts = [{ type: "reference", nodeId: "reference" }];
  const active = beginNodeFlowRun(doc, createNodeFlowRun(doc, "image", projectId));
  assert.equal(
    editIdleNodeFlow(active, (value) => ({
      ...value,
      nodes: value.nodes.map((node) =>
        node.id === "image" ? { ...node, draft: { ...node.draft, promptParts: [] } } : node,
      ),
    })),
    active,
  );
  assert.equal(
    editIdleNodeFlow(active, (value) => ({
      ...value,
      edges: value.edges.map((edge) => ({ ...edge, order: 1 })),
    })),
    active,
  );
});

test("legacy split cards keep rich identities; fresh reruns preserve the batch in history", () => {
  const doc = referenceDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "first",
        media: { id: "first", url: "https://img.berryon.ai/first.png" },
      },
    ),
  );
  doc.edges[0].order = 1;
  doc.edges.push({ id: "first-input", source: "first", target: "image", order: 0 });
  doc.nodes[1].draft.promptParts = [
    { type: "reference", nodeId: "reference" },
    { type: "text", text: " then " },
    { type: "reference", nodeId: "first" },
  ];
  const run = createNodeFlowRun(doc, "image", projectId);
  const results = [0, 1].map((i) => ({
    mediaId: crypto.randomUUID(),
    mediaType: "image" as const,
    url: `https://img.berryon.ai/output-${i}.png`,
  }));
  const completed = applyNodeFlowTask({ ...doc, runs: [run] }, run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    results,
    errorMessage: null,
  });
  const extra = completed.nodes.find((node) => node.id === `result-${results[1].mediaId}`)!;
  assert.deepEqual(extra.draft.promptParts, doc.nodes[1].draft.promptParts);
  assert.notEqual(extra.draft.promptParts, doc.nodes[1].draft.promptParts);
  assert.deepEqual(
    getNodeFlowInputs(completed, extra.id).map((input) => input.nodeId),
    ["first", "reference"],
  );
  assert.equal(
    createNodeFlowRun(completed, extra.id, projectId).request.input.prompt,
    run.request.input.prompt,
  );
  completed.nodes[1].draft.promptParts = [{ type: "text", text: "Different draft now" }];
  const restart = beginNodeFlowRun(completed, createNodeFlowRun(completed, "image", projectId));
  assert.equal(restart.nodes.length, completed.nodes.length);
  assert.deepEqual(restart.nodes[1].resultHistory, [
    { runId: run.id, mediaIds: results.map((result) => result.mediaId) },
  ]);
  assert.equal("prompt" in restart.runs[0].request.input, false);
  assert.deepEqual(restart.runs[0].promptParts, [
    { type: "image-slot", number: 2 },
    { type: "text", text: " then " },
    { type: "image-slot", number: 1 },
  ]);
  assert.deepEqual(restart.runs[0], completed.runs[0]);
});

test("negative prompt reaches the image run payload and is absent when unset", () => {
  const withNegative = createNodeFlowDocument();
  withNegative.nodes = [
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "image",
        prompt: "p",
        count: 1,
        image: {
          model: "nano-banana-2",
          imageSize: "1K",
          aspectRatio: "1:1",
          negativePrompt: "blurry, watermark",
        } satisfies NodeFlowImageDraft,
      },
    ),
  ];
  const run = createNodeFlowRun(withNegative, "image", projectId);
  assert.equal(run.request.kind, "image");
  if (run.request.kind !== "image") return;
  assert.equal(run.request.input.negativePrompt, "blurry, watermark");

  const withoutNegative = createNodeFlowDocument();
  withoutNegative.nodes = [
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "image",
        prompt: "p",
        count: 1,
        image: { model: "nano-banana-2", imageSize: "1K", aspectRatio: "1:1" },
      },
    ),
  ];
  const cleared = createNodeFlowRun(withoutNegative, "image", projectId);
  assert.equal(cleared.request.kind, "image");
  if (cleared.request.kind !== "image") return;
  assert.equal("negativePrompt" in cleared.request.input, false);
});

test("GN10: terminal updates clear cancel markers and keep earlier owner results", () => {
  const { doc, task } = completedDocument();
  const owner = doc.nodes.find((node) => node.id === "image")!;
  const run = createNodeFlowRun(doc, "image", projectId);
  const started = beginNodeFlowRun(doc, run);
  started.runs[1].cancelRequestedAt = "2026-10-21T00:00:01.000Z";
  const queuedTask = { ...task, status: "queued" as const, results: null };
  const queued = applyNodeFlowTask(started, run.id, queuedTask);
  assert.equal(getNodeFlowRun(queued, "image")?.cancelRequestedAt, "2026-10-21T00:00:01.000Z");
  assert.equal(applyNodeFlowTask(queued, run.id, queuedTask), queued);
  const failed = applyNodeFlowTask(queued, run.id, {
    ...queuedTask,
    status: "failed",
    errorMessage: "raw upstream: 仅收输入费 timeout",
    errorCode: "provider_timeout",
  });
  const failedRun = getNodeFlowRun(failed, "image")!;
  assert.equal(failedRun.error, "The request timed out. Please try again later.");
  assert.doesNotMatch(failedRun.error ?? "", /仅收输入费/);
  assert.equal(failedRun.errorCode, "provider_timeout");
  assert.equal("cancelRequestedAt" in failedRun, false);
  const failedPolicy = applyNodeFlowTask(queued, run.id, {
    ...queuedTask,
    status: "failed",
    errorMessage:
      "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。（上游收取已审核输入费用、本次仅收输入费不收输出费）",
    errorCode: "PROVIDER_CONTENT_POLICY",
  });
  assert.equal(
    getNodeFlowRun(failedPolicy, "image")?.error,
    "The model service declined this request during content review. Check the description and reference images.",
  );
  const failedOpaque = applyNodeFlowTask(queued, run.id, {
    ...queuedTask,
    status: "failed",
    errorMessage: "APIMart internal stack trace",
    errorCode: "provider_failed",
  });
  assert.equal(
    getNodeFlowRun(failedOpaque, "image")?.error,
    "Generation failed. Please try again later.",
  );
  const failedOwner = failed.nodes.find((node) => node.id === "image")!;
  assert.deepEqual([failedOwner.media, failedOwner.origin], [owner.media, owner.origin]);
  assert.equal(nodeFlowDocumentSchema.safeParse(failed).success, true);
});

test("GN10: a 3-of-4 success materializes exactly the returned results", () => {
  const { task } = completedDocument();
  const doc = referenceDocument();
  doc.nodes[1].draft.count = 4;
  const run = createNodeFlowRun(doc, "image", projectId);
  const done = applyNodeFlowTask(beginNodeFlowRun(doc, run), run.id, task);
  const owner = done.nodes.find((node) => node.id === "image")!;
  assert.equal(owner.media?.id, task.results[0].mediaId);
  assert.deepEqual(owner.resultHistory, [
    { runId: run.id, mediaIds: task.results.map((item) => item.mediaId) },
  ]);
  assert.equal(done.nodes.length, doc.nodes.length);
});

test("Phase 1: stack batch mode, monotonic stateVersion, and text/asset -> video runs work end-to-end", () => {
  const { task } = completedDocument();
  const doc = referenceDocument();
  doc.nodes[1].draft.count = 3;
  const run = createNodeFlowRun(doc, "image", projectId);
  const stacked = applyNodeFlowTask(
    beginNodeFlowRun(doc, run),
    run.id,
    {
      ...task,
      results: task.results.slice(0, 3),
      stateVersion: 5,
    },
    { batchResultMode: "stack" },
  );
  assert.equal(stacked.stacks?.length, 1);
  assert.equal(stacked.nodes.length, doc.nodes.length + 2);
  assert.equal(stacked.runs[0]?.stateVersion, 5);
  assert.equal(
    applyNodeFlowTask(stacked, run.id, {
      ...task,
      status: "running",
      results: null,
      stateVersion: 3,
    }),
    stacked,
  );

  const videoDoc = referenceDocument();
  const textNode = createNodeFlowNode("text", { x: -400, y: 0 }, { id: "txt", text: "Slow pan" });
  videoDoc.nodes.push(textNode);
  videoDoc.edges = [{ id: "txt-vid", source: "txt", target: "video" }];
  const videoNode = videoDoc.nodes.find((node) => node.id === "video")!;
  videoNode.draft.prompt = "";
  videoNode.draft.promptParts = [
    {
      type: "asset",
      assetId: crypto.randomUUID(),
      title: "Hero",
      media: { url: "https://img.berryon.ai/hero.png" },
    },
  ];
  const vidRun = createNodeFlowRun(videoDoc, "video", projectId);
  assert.equal(vidRun.request.kind, "video");
  if (vidRun.request.kind !== "video") throw new Error("Expected video request");
  assert.equal(vidRun.request.input.startImage, "https://img.berryon.ai/hero.png");
  assert.match(vidRun.request.input.prompt, /^Slow pan/);
  assert.deepEqual(vidRun.textInputs, [{ nodeId: "txt", text: "Slow pan" }]);
});
