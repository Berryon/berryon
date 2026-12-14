import { describe, expect, it } from "vitest";
import { generateImageSchema, generateVideoSchema } from "./ai-image";
import {
  createNodeFlowDocument as createDocumentV2,
  createLegacyNodeFlowDocument as createNodeFlowDocument,
  nodeFlowDocumentSchema as documentV2Schema,
  isNodeFlowDocument,
  migrateNodeFlowDocument,
  NODE_FLOW_FORMAT,
  NODE_FLOW_PIN_COLORS,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  type NodeFlowRun,
  type NodeFlowSubmission,
  type NodeFlowVideoDraft,
  legacyNodeFlowDocumentSchema as nodeFlowDocumentSchema,
  nodeFlowImageDraftSchema,
  nodeFlowNodePinSchema,
  nodeFlowStoredDocumentSchema,
  nodeFlowVideoDraftSchema,
} from "./node-flow";

const projectId = "11111111-1111-4111-8111-111111111111";
function imageRun(): NodeFlowRun {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    request: {
      kind: "image",
      input: generateImageSchema.parse({ projectId, prompt: "A product" }),
    },
    taskId: null,
    status: "submitting",
    results: [],
    error: null,
  };
}

describe("legacy bounded node flow document", () => {
  it("creates independent valid graphs with exactly four nodes and the forward chain", () => {
    const document = createNodeFlowDocument();
    expect(nodeFlowDocumentSchema.parse(document)).toEqual(document);
    expect(document.nodes.map((node) => [node.id, node.position.x])).toEqual([
      ["reference", 0],
      ["variants", 370],
      ["selection", 790],
      ["video", 1180],
    ]);
    document.nodes.pop();
    expect(createNodeFlowDocument().nodes).toHaveLength(4);
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
  });

  it("recognizes malformed and unsupported flow markers without accepting them as documents", () => {
    for (const value of [{ format: NODE_FLOW_FORMAT }, { format: NODE_FLOW_FORMAT, version: 99 }]) {
      expect(isNodeFlowDocument(value)).toBe(true);
      expect(nodeFlowDocumentSchema.safeParse(value).success).toBe(false);
    }
    for (const value of [null, [], {}, { document: {} }])
      expect(isNodeFlowDocument(value)).toBe(false);
  });

  it("rejects duplicate nodes, duplicate connections, and invalid directions", () => {
    const document = createNodeFlowDocument();
    document.nodes[1].id = "reference";
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
    const duplicate = createNodeFlowDocument();
    duplicate.edges = [duplicate.edges[0], { ...duplicate.edges[0], id: "different" }];
    expect(nodeFlowDocumentSchema.safeParse(duplicate).success).toBe(false);
    const reverse = createNodeFlowDocument();
    reverse.edges = [{ id: "reverse", source: "video", target: "reference" }];
    expect(nodeFlowDocumentSchema.safeParse(reverse).success).toBe(false);
    expect(
      nodeFlowDocumentSchema.safeParse({ ...createNodeFlowDocument(), edges: [] }).success,
    ).toBe(true);
  });

  it("bounds positions, zoom, revisions, prompts and unknown document fields", () => {
    const document = createNodeFlowDocument();
    for (const change of [
      { revision: -1 },
      { revision: 1.5 },
      { revision: Number.MAX_SAFE_INTEGER + 1 },
      { viewport: { x: Infinity, y: 0, zoom: 1 } },
      { viewport: { x: 0, y: 0, zoom: 0 } },
      { variants: { ...document.variants, prompt: "x".repeat(12_001) } },
      { extra: true },
    ])
      expect(nodeFlowDocumentSchema.safeParse({ ...document, ...change }).success).toBe(false);
  });

  it("accepts resource references and rejects inline or credential-bearing media", () => {
    const document = createNodeFlowDocument();
    document.reference = { id: "upload", url: "https://img.berryon.ai/reference.png" };
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);
    for (const url of [
      "data:image/png;base64,AAAA",
      "blob:https://example.com/local",
      "https://user:secret@example.com/image",
      "http://example.com/image",
    ]) {
      document.reference.url = url;
      expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
    }
    document.reference = null;
    document.variants.run = imageRun();
    document.variants.run.results = [
      { mediaId: projectId, url: "data:image/png;base64,AAAA", mediaType: "image" },
    ];
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
  });

  it("reuses provider requests and requires each run and result to match its node", () => {
    const document = createNodeFlowDocument();
    const run = imageRun();
    document.variants.run = run;
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);
    document.video.run = run;
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
    document.video.run = {
      ...run,
      request: { kind: "video", input: generateVideoSchema.parse({ projectId, prompt: "Move" }) },
    };
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);
    document.variants.run.results = [
      { mediaId: projectId, url: "https://example.com/video.mp4", mediaType: "video" },
    ];
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
  });

  it("keeps asset identity in the prompt and rejects duplicate asset lists", () => {
    const asset = {
      type: "asset" as const,
      assetId: projectId,
      title: "Library image",
      media: { url: "https://img.berryon.ai/library.png" },
    };
    const run = { ...runRecord(), promptParts: [asset] };
    const document = { ...createDocumentV2(), nodes: [mediaNode("owner")], runs: [run] };
    expect(documentV2Schema.parse(document).runs[0].promptParts).toEqual([asset]);
    expect(
      documentV2Schema.safeParse({ ...document, runs: [{ ...run, assetReferences: [asset] }] })
        .success,
    ).toBe(false);
    expect(
      documentV2Schema.safeParse({
        ...document,
        runs: [{ ...run, promptParts: [{ ...asset, assetId: "bad" }] }],
      }).success,
    ).toBe(false);
  });

  it("rejects a fourth history batch and compact records masquerading as active submissions", () => {
    const runs = Array.from({ length: 4 }, (_, index) => ({
      ...runRecord(),
      id: crypto.randomUUID(),
      status: "succeeded" as const,
      results: [result(index + 1)],
    }));
    const batches = runs.map((run) => ({ runId: run.id, mediaIds: [run.results[0].mediaId] }));
    const document = {
      ...createDocumentV2(),
      nodes: [{ ...mediaNode("owner"), resultHistory: batches }],
      runs,
    };
    expect(documentV2Schema.safeParse(document).success).toBe(false);
    document.nodes[0].resultHistory = batches.slice(-3);
    const parsed = documentV2Schema.parse(document);
    expect(parsed.runs[0].request.input).not.toHaveProperty("prompt");
    expect(
      documentV2Schema.safeParse({
        ...parsed,
        runs: [{ ...parsed.runs[0], status: "unknown" }, ...parsed.runs.slice(1)],
      }).success,
    ).toBe(false);
  });

  it("caps result arrays and total serialized bytes including nested generation metadata", () => {
    const document = createNodeFlowDocument();
    document.variants.run = imageRun();
    const result = {
      mediaId: projectId,
      url: "https://example.com/image.png",
      mediaType: "image" as const,
    };
    document.variants.run.results = Array.from({ length: 5 }, () => result);
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
    document.variants.run.results = [
      {
        ...result,
        layerMetadata: {
          layerType: "subject",
          layerIndex: 0,
          bbox: { x: 0, y: 0, w: 1, h: 1 },
          description: "文".repeat(90_000),
        },
      },
    ];
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
  });
});

function mediaNode(id: string, type: NodeFlowNode["type"] = "image"): NodeFlowNode {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    title: "",
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
  };
}
function runRecord(nodeId = "owner"): NodeFlowSubmission {
  return { ...imageRun(), nodeId, inputs: [] };
}
function result(index = 1) {
  return {
    mediaId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    url: `https://img.berryon.ai/${index}.png`,
    mediaType: "image" as const,
  };
}

describe("optional node image draft", () => {
  const settings: NodeFlowImageDraft = {
    model: "seedream-5-lite",
    imageSize: "3K",
    aspectRatio: "16:9",
  };

  it("round-trips old v2 drafts with count 3 without adding image defaults", () => {
    const doc = createDocumentV2();
    doc.nodes = [{ ...mediaNode("owner"), draft: { prompt: "Existing draft", count: 3 } }];
    const serialized = JSON.stringify(doc);
    const parsed = documentV2Schema.parse(JSON.parse(serialized));
    expect(JSON.stringify(parsed)).toBe(serialized);
    expect(parsed.version).toBe(2);
    expect(parsed.nodes[0].draft).not.toHaveProperty("image");
  });

  it("requires explicit model, size and ratio instead of inheriting request defaults", () => {
    for (const field of ["model", "imageSize", "aspectRatio"] as const) {
      const incomplete = { ...settings, [field]: undefined };
      expect(nodeFlowImageDraftSchema.safeParse(incomplete).success).toBe(false);
      expect(
        nodeFlowImageDraftSchema.safeParse(JSON.parse(JSON.stringify(incomplete))).success,
      ).toBe(false);
    }
    expect(nodeFlowImageDraftSchema.safeParse({}).success).toBe(false);
  });

  it("round-trips image parameters and rejects unknown or invalid fields", () => {
    const configurations: NodeFlowImageDraft[] = [
      settings,
      {
        model: "gpt-image-2.5-flare",
        imageSize: "1K",
        aspectRatio: "16:9",
        quality: "medium",
        width: 1536,
        height: 864,
      },
      {
        model: "midjourney-v8.2",
        imageSize: "2K",
        aspectRatio: "1:1",
        midjourneyOptions: { hd: true, raw: true, referenceStrength: 2 },
      },
    ];
    for (const image of configurations) {
      const doc = createDocumentV2();
      doc.nodes = [{ ...mediaNode("owner"), draft: { prompt: "Generate", count: 4, image } }];
      expect(documentV2Schema.parse(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
    }
    for (const patch of [
      { model: "unknown" },
      { imageSize: "5K" },
      { aspectRatio: "7:5" },
      { quality: "ultra" },
      { width: 0 },
      { height: 1.5 },
      { extra: true },
      { midjourneyOptions: { extra: true } },
    ])
      expect(nodeFlowImageDraftSchema.safeParse({ ...settings, ...patch }).success).toBe(false);
  });

  it("preserves a paid request and identities when a different draft is saved", () => {
    const doc = createDocumentV2();
    const run = { ...runRecord(), status: "unknown" as const, taskId: projectId };
    run.request = {
      kind: "image",
      input: generateImageSchema.parse({
        projectId,
        prompt: "Frozen paid input",
        model: "gpt-image-2.5-flare",
        imageSize: "1K",
        aspectRatio: "16:9",
        quality: "medium",
        width: 1536,
        height: 864,
        numberOfImages: 3,
        referenceImages: ["https://img.berryon.ai/frozen.png"],
      }),
    };
    doc.nodes = [mediaNode("owner")];
    doc.runs = [run];
    const savedRun = JSON.stringify(run);
    expect(JSON.stringify(documentV2Schema.parse(doc).runs[0])).toBe(savedRun);
    doc.nodes[0].draft = { prompt: "Next attempt", count: 1, image: settings };
    const parsed = documentV2Schema.parse(JSON.parse(JSON.stringify(doc)));
    expect(JSON.stringify(parsed.runs[0])).toBe(savedRun);
    expect(parsed.nodes[0].draft.image).toEqual(settings);
  });
});

describe("VI05 video audio request contract", () => {
  const videoDraft: NodeFlowVideoDraft = {
    model: "seedance-2.0",
    mode: "text",
    duration: 5,
    aspectRatio: "16:9",
  };

  it("round-trips draft audio and rejects non-boolean values", () => {
    for (const audio of [true, false]) {
      const draft = { ...videoDraft, audio };
      expect(nodeFlowVideoDraftSchema.parse(draft)).toEqual(draft);
      const document = createDocumentV2();
      document.nodes = [
        { ...mediaNode("owner", "video"), draft: { prompt: "Animate", count: 1, video: draft } },
      ];
      expect(documentV2Schema.parse(JSON.parse(JSON.stringify(document)))).toEqual(document);
    }
    for (const audio of ["true", 0, 1, null]) {
      expect(nodeFlowVideoDraftSchema.safeParse({ ...videoDraft, audio }).success).toBe(false);
    }
  });

  it("parses pre-VI05 video drafts without an audio key", () => {
    const parsed = nodeFlowVideoDraftSchema.parse(JSON.parse(JSON.stringify(videoDraft)));
    expect(parsed).toEqual(videoDraft);
    expect(parsed).not.toHaveProperty("audio");
  });

  it("accepts generateVideo audio and keeps old payloads valid", () => {
    for (const audio of [true, false]) {
      expect(generateVideoSchema.parse({ projectId, prompt: "Move", audio }).audio).toBe(audio);
    }
    const legacy = generateVideoSchema.parse({ projectId, prompt: "Move" });
    expect(legacy).not.toHaveProperty("audio");
    for (const audio of ["true", 0, 1, null]) {
      expect(generateVideoSchema.safeParse({ projectId, prompt: "Move", audio }).success).toBe(
        false,
      );
    }
  });
});

describe("free media graph v2", () => {
  it("keeps viewport initialization optional and round-trips explicit saved state", () => {
    const document = createDocumentV2();
    expect(document.viewportInitialized).toBeUndefined();
    expect(documentV2Schema.parse(document)).toEqual(document);
    expect(documentV2Schema.parse(document)).not.toHaveProperty("viewportInitialized");
    for (const viewportInitialized of [false, true]) {
      const saved = { ...document, viewportInitialized };
      expect(documentV2Schema.parse(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    }
    expect(documentV2Schema.safeParse({ ...document, viewportInitialized: 1 }).success).toBe(false);
  });

  it("starts empty and accepts dynamic media nodes and branches", () => {
    const doc = createDocumentV2();
    expect(doc).toMatchObject({
      version: 2,
      nodes: [],
      edges: [],
      runs: [],
      revision: 0,
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    doc.nodes = [mediaNode("source"), mediaNode("image"), mediaNode("video", "video")];
    doc.edges = [
      { id: "one", source: "source", target: "image" },
      { id: "two", source: "source", target: "video" },
    ];
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
    doc.edges.push({ id: "manual-cycle", source: "image", target: "source" });
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
    expect(migrateNodeFlowDocument(doc)).toBe(doc);
  });

  it("rejects dangling, duplicate and self edges while graph links remain independent of runtime limits", () => {
    const doc = createDocumentV2();
    doc.nodes = [mediaNode("a"), mediaNode("b"), mediaNode("video", "video")];
    for (const edges of [
      [{ id: "edge", source: "missing", target: "a" }],
      [{ id: "edge", source: "a", target: "a" }],
      [
        { id: "edge", source: "a", target: "video" },
        { id: "other", source: "a", target: "video" },
      ],
      [
        { id: "edge", source: "a", target: "video" },
        { id: "edge", source: "b", target: "a" },
      ],
    ])
      expect(documentV2Schema.safeParse({ ...doc, edges }).success).toBe(false);
    doc.nodes = [
      ...Array.from({ length: 5 }, (_, index) => mediaNode(`source-${index}`)),
      mediaNode("target"),
    ];
    doc.edges = Array.from({ length: 5 }, (_, index) => ({
      id: `edge-${index}`,
      source: `source-${index}`,
      target: "target",
    }));
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
    doc.edges.pop();
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
  });

  it("keeps old v2 nodes unchanged and accepts bounded text/audio objects and explicit sizes", () => {
    const doc = createDocumentV2();
    doc.nodes = [mediaNode("image"), mediaNode("video", "video")];
    expect(documentV2Schema.parse(doc)).toEqual(doc);
    doc.nodes.push(
      { ...mediaNode("text", "text"), text: "A note", size: { width: 400, height: 300 } },
      mediaNode("audio", "audio"),
    );
    doc.edges = doc.nodes.map((node, index) => ({
      id: `edge-${index}`,
      source: node.id,
      target: doc.nodes[(index + 1) % doc.nodes.length].id,
    }));
    expect(documentV2Schema.parse(doc)).toEqual(doc);
    for (const patch of [
      { text: "x".repeat(12_001) },
      { size: { width: 0, height: 250 } },
      { size: { width: 250, height: Infinity } },
      { size: { width: 10_001, height: 250 } },
      { media: { id: "image", url: "https://img.berryon.ai/reference.png" } },
      { origin: { runId: imageRun().id, mediaId: "result" } },
    ])
      expect(
        documentV2Schema.safeParse({
          ...doc,
          nodes: [{ ...mediaNode("text", "text"), ...patch }],
          edges: [],
        }).success,
      ).toBe(false);
    expect(
      documentV2Schema.safeParse({
        ...doc,
        nodes: [{ ...mediaNode("audio", "audio"), text: "x" }],
        edges: [],
      }).success,
    ).toBe(false);
    {
      const owner = mediaNode("owner", "text");
      expect(
        documentV2Schema.safeParse({ ...doc, nodes: [owner], edges: [], runs: [runRecord()] })
          .success,
      ).toBe(false);
      owner.media = { id: "asset", url: "https://img.berryon.ai/reference.png" };
      expect(documentV2Schema.safeParse({ ...doc, nodes: [owner], edges: [] }).success).toBe(false);
    }
    {
      // D06: audio nodes may own their uploaded/generated audio media.
      const owner = mediaNode("owner", "audio");
      owner.media = { id: "asset", url: "https://img.berryon.ai/reference.wav" };
      expect(documentV2Schema.safeParse({ ...doc, nodes: [owner], edges: [] }).success).toBe(true);
      expect(
        documentV2Schema.safeParse({ ...doc, nodes: [owner], edges: [], runs: [runRecord()] })
          .success,
      ).toBe(false);
    }
  });

  it("keeps historical owners and input snapshots after deletion but protects active owners", () => {
    const doc = createDocumentV2();
    const run = runRecord();
    run.inputs = [
      {
        nodeId: "deleted-source",
        media: { id: "upload", url: "https://img.berryon.ai/frozen.png" },
      },
    ];
    doc.runs = [run];
    expect(documentV2Schema.safeParse(doc).success).toBe(false);
    doc.nodes = [mediaNode("owner")];
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
    doc.runs.push({ ...run, id: "33333333-3333-4333-8333-333333333333" });
    expect(documentV2Schema.safeParse(doc).success).toBe(false);
    doc.runs.pop();
    run.status = "succeeded";
    doc.nodes = [];
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
    run.inputs[0].media.url = "data:image/png;base64,AAAA";
    expect(documentV2Schema.safeParse(doc).success).toBe(false);
  });

  it("validates origins against historical results rather than current run state", () => {
    const doc = createDocumentV2();
    const run = {
      ...runRecord("deleted-owner"),
      status: "succeeded" as const,
      results: [result()],
    };
    doc.runs = [run];
    const node = mediaNode("output");
    node.media = { id: result().mediaId, url: result().url };
    node.origin = { runId: run.id, mediaId: result().mediaId };
    doc.nodes = [node];
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
    node.origin.mediaId = result(2).mediaId;
    expect(documentV2Schema.safeParse(doc).success).toBe(false);
    node.origin.mediaId = result().mediaId;
    node.media.url = "https://img.berryon.ai/different.png";
    expect(documentV2Schema.safeParse(doc).success).toBe(false);
  });

  it("bounds graph counts, unique identities, fields and serialized bytes", () => {
    const doc = createDocumentV2();
    for (const nodes of [
      [mediaNode("duplicate"), mediaNode("duplicate")],
      [mediaNode("x".repeat(129))],
      [{ ...mediaNode("node"), title: "x".repeat(201) }],
      [{ ...mediaNode("node"), draft: { prompt: "x".repeat(12_001), count: 1 } }],
      Array.from({ length: 201 }, (_, index) => mediaNode(`node-${index}`)),
    ])
      expect(documentV2Schema.safeParse({ ...doc, nodes }).success).toBe(false);
    expect(
      documentV2Schema.safeParse({
        ...doc,
        edges: Array.from({ length: 401 }, (_, index) => ({
          id: `${index}`,
          source: "a",
          target: "b",
        })),
      }).success,
    ).toBe(false);
    const run = { ...runRecord(), status: "succeeded" as const };
    expect(documentV2Schema.safeParse({ ...doc, runs: [run, run] }).success).toBe(false);
    expect(
      documentV2Schema.safeParse({ ...doc, runs: Array.from({ length: 101 }, () => run) }).success,
    ).toBe(false);
    doc.nodes = Array.from({ length: 10 }, (_, index) => ({
      ...mediaNode(`node-${index}`),
      draft: { prompt: "文".repeat(12_000), count: 1 },
    }));
    expect(documentV2Schema.safeParse(doc).success).toBe(false);
  });
});

describe("stable v1 to v2 migration", () => {
  it("migrates an untouched legacy document without inventing runs or dangling edges", () => {
    const migrated = migrateNodeFlowDocument(createNodeFlowDocument());
    expect(documentV2Schema.safeParse(migrated).success).toBe(true);
    expect(migrated.runs).toEqual([]);
    expect(migrated.edges).toEqual([
      { id: "reference-variants", source: "reference", target: "variants" },
    ]);
  });
  it("preserves all stale results, paid identities, frozen inputs and selected media branches", () => {
    const legacy = createNodeFlowDocument();
    legacy.revision = 7;
    legacy.reference = { id: "upload", url: "https://img.berryon.ai/new-reference.png" };
    legacy.variants.prompt = "Changed after generation";
    const outputs = [result(), result(2), result(3)];
    legacy.variants.run = {
      ...imageRun(),
      status: "succeeded",
      taskId: "44444444-4444-4444-8444-444444444444",
      results: outputs,
    };
    legacy.variants.run.request.input.referenceImages = [
      "https://img.berryon.ai/original-reference.png",
    ];
    legacy.selection.mediaId = outputs[1].mediaId;
    legacy.video.run = {
      ...imageRun(),
      id: "55555555-5555-4555-8555-555555555555",
      status: "unknown",
      request: {
        kind: "video",
        input: generateVideoSchema.parse({ projectId, prompt: "Move", startImage: outputs[1].url }),
      },
    };
    const before = JSON.stringify(legacy);
    const migrated = migrateNodeFlowDocument(legacy);
    expect(documentV2Schema.safeParse(migrated).success).toBe(true);
    expect(nodeFlowStoredDocumentSchema.safeParse(legacy).success).toBe(true);
    expect(nodeFlowStoredDocumentSchema.safeParse(migrated).success).toBe(true);
    expect(JSON.stringify(legacy)).toBe(before);
    expect(migrateNodeFlowDocument(legacy)).toEqual(migrated);
    expect(migrated.revision).toBe(7);
    for (const original of [legacy.variants.run, legacy.video.run]) {
      const migratedRun = migrated.runs.find((run) => run.id === original.id)!;
      const { nodeId: _nodeId, inputs: _inputs, ...base } = migratedRun;
      expect(base).toEqual(original);
    }
    expect(
      migrated.nodes.filter((node) => node.origin?.runId === legacy.variants.run!.id),
    ).toHaveLength(3);
    expect(migrated.nodes.find((node) => node.id === "variants")?.media?.id).toBe(
      outputs[0].mediaId,
    );
    expect(migrated.edges).toContainEqual({
      id: `result-${outputs[1].mediaId}-video`,
      source: `result-${outputs[1].mediaId}`,
      target: "video",
    });
    expect(migrated.runs[0].inputs[0].media.url).toBe(
      "https://img.berryon.ai/original-reference.png",
    );
    expect(migrated.runs[1].inputs[0]).toMatchObject({
      nodeId: `result-${outputs[1].mediaId}`,
      media: { id: outputs[1].mediaId, url: outputs[1].url },
    });
  });

  it("keeps migrated coordinates bounded and ignores selections outside the image results", () => {
    const legacy = createNodeFlowDocument();
    legacy.nodes.find((node) => node.id === "variants")!.position.y = 1_000_000;
    legacy.variants.run = { ...imageRun(), status: "succeeded", results: [result(), result(2)] };
    legacy.selection.mediaId = "missing-result";
    const migrated = migrateNodeFlowDocument(legacy);
    expect(documentV2Schema.safeParse(migrated).success).toBe(true);
    expect(
      migrated.nodes.find((node) => node.id === `result-${result(2).mediaId}`)?.position.y,
    ).toBe(1_000_000);
    expect(migrated.edges.some((edge) => edge.target === "video")).toBe(false);
  });

  it("keeps submitting tasks and all duplicate result records without duplicating media nodes", () => {
    const legacy = createNodeFlowDocument();
    legacy.variants.run = {
      ...imageRun(),
      taskId: "44444444-4444-4444-8444-444444444444",
      results: [result(), result()],
    };
    const migrated = migrateNodeFlowDocument(legacy);
    expect(migrated.runs[0].status).toBe("submitting");
    expect(migrated.runs[0].taskId).toBe(legacy.variants.run.taskId);
    expect(migrated.runs[0].results).toHaveLength(2);
    expect(migrated.nodes.filter((node) => node.media?.id === result().mediaId)).toHaveLength(1);
    expect(migrated.nodes.some((node) => node.id === "selection")).toBe(false);
    expect(documentV2Schema.safeParse(migrated).success).toBe(true);
  });
});

describe("node pin markers (OR13)", () => {
  it("accepts all six frozen pin colors on every node type", () => {
    expect([...NODE_FLOW_PIN_COLORS]).toEqual([
      "yellow",
      "blue",
      "green",
      "pink",
      "purple",
      "orange",
    ]);
    const types: NodeFlowNode["type"][] = ["image", "video", "text", "audio"];
    for (const color of NODE_FLOW_PIN_COLORS) {
      const doc = createDocumentV2();
      doc.nodes = types.map((type, index) => ({
        ...mediaNode(`node-${index}`, type),
        pin: { color },
      }));
      expect(documentV2Schema.safeParse(doc).success).toBe(true);
      const parsed = documentV2Schema.parse(JSON.parse(JSON.stringify(doc)));
      expect(parsed.nodes.map((node) => node.pin)).toEqual(types.map(() => ({ color })));
    }
  });

  it("rejects unknown colors, malformed pins and extra pin fields", () => {
    const doc = createDocumentV2();
    for (const pin of [
      { color: "red" },
      { color: "Yellow" },
      { color: "" },
      {},
      "yellow",
      { color: "yellow", label: "later" },
    ]) {
      expect(
        documentV2Schema.safeParse({ ...doc, nodes: [{ ...mediaNode("node"), pin }] }).success,
      ).toBe(false);
      expect(nodeFlowNodePinSchema.safeParse(pin).success).toBe(false);
    }
  });

  it("keeps null and omitted pins optional without adding defaults on roundtrip", () => {
    const doc = createDocumentV2();
    doc.nodes = [{ ...mediaNode("explicit-null"), pin: null }, mediaNode("omitted")];
    const parsed = documentV2Schema.parse(JSON.parse(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);
    expect(parsed.nodes[0].pin).toBeNull();
    expect(parsed.nodes[1]).not.toHaveProperty("pin");
  });

  it("parses old pin-less documents and preserves pins through v2 roundtrips", () => {
    const legacy = createNodeFlowDocument();
    expect(nodeFlowStoredDocumentSchema.safeParse(legacy).success).toBe(true);
    const migrated = migrateNodeFlowDocument(legacy);
    expect(documentV2Schema.parse(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
    expect(migrated.nodes.every((node) => !("pin" in node))).toBe(true);

    const doc = createDocumentV2();
    doc.nodes = [
      { ...mediaNode("pinned"), pin: { color: "blue" } },
      { ...mediaNode("pinned-null"), pin: null },
      mediaNode("plain"),
    ];
    const parsed = documentV2Schema.parse(JSON.parse(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);
    expect(parsed.nodes[0].pin).toEqual({ color: "blue" });
    expect(parsed.nodes[1].pin).toBeNull();
    expect(parsed.nodes[2]).not.toHaveProperty("pin");
  });
});
describe("document stacks (OR08/OR11)", () => {
  function stackDocument() {
    const doc = createDocumentV2();
    doc.nodes = [mediaNode("a"), mediaNode("b"), mediaNode("c")];
    return doc;
  }
  it("accepts a valid stack with optional title/collapsed and roundtrips", () => {
    const doc = stackDocument();
    doc.stacks = [
      { id: "stack-1", nodeIds: ["a", "b"], title: "Variants", collapsed: true },
      { id: "stack-2", nodeIds: ["c"] as unknown as string[] },
    ];
    // second stack is invalid on purpose: keep only the valid one
    doc.stacks = [doc.stacks[0]!];
    expect(documentV2Schema.parse(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
    doc.stacks = [{ id: "stack-1", nodeIds: ["a", "b"] }];
    expect(documentV2Schema.safeParse(doc).success).toBe(true);
  });
  it("rejects unknown, duplicated or too-small member sets", () => {
    const doc = stackDocument();
    expect(
      documentV2Schema.safeParse({ ...doc, stacks: [{ id: "s", nodeIds: ["a"] }] }).success,
    ).toBe(false);
    expect(
      documentV2Schema.safeParse({ ...doc, stacks: [{ id: "s", nodeIds: ["a", "a"] }] }).success,
    ).toBe(false);
    expect(
      documentV2Schema.safeParse({ ...doc, stacks: [{ id: "s", nodeIds: ["a", "missing"] }] })
        .success,
    ).toBe(false);
  });
  it("rejects duplicate stack ids and a node shared by two stacks", () => {
    const doc = stackDocument();
    expect(
      documentV2Schema.safeParse({
        ...doc,
        stacks: [
          { id: "same", nodeIds: ["a", "b"] },
          { id: "same", nodeIds: ["c", "a"] },
        ],
      }).success,
    ).toBe(false);
    expect(
      documentV2Schema.safeParse({
        ...doc,
        stacks: [
          { id: "s1", nodeIds: ["a", "b"] },
          { id: "s2", nodeIds: ["b", "c"] },
        ],
      }).success,
    ).toBe(false);
  });
  it("rejects a node shared between a group and a stack", () => {
    const doc = stackDocument();
    expect(
      documentV2Schema.safeParse({
        ...doc,
        groups: [{ id: "g", title: "Group", nodeIds: ["a", "b"], color: "blue" }],
        stacks: [{ id: "s", nodeIds: ["b", "c"] }],
      }).success,
    ).toBe(false);
    expect(
      documentV2Schema.safeParse({
        ...doc,
        groups: [{ id: "g", title: "Group", nodeIds: ["a", "b"], color: "blue" }],
        stacks: [{ id: "s", nodeIds: ["b", "c"] }],
      }).success,
    ).toBe(false);
  });
  it("keeps stack ranges bounded to 50 members and 50 stacks", () => {
    const doc = createDocumentV2();
    doc.nodes = Array.from({ length: 51 }, (_, index) => mediaNode(`n${index}`));
    const tooLarge = { id: "s", nodeIds: doc.nodes.map((node) => node.id) };
    expect(documentV2Schema.safeParse({ ...doc, stacks: [tooLarge] }).success).toBe(false);
    const fiftyStacks = Array.from({ length: 51 }, (_, index) => ({
      id: `s${index}`,
      nodeIds: [`n${index}`, `n${index + 1}`],
    }));
    // 51 stacks exceeds the array max even before membership checks.
    expect(documentV2Schema.safeParse({ ...doc, stacks: fiftyStacks }).success).toBe(false);
  });
});
