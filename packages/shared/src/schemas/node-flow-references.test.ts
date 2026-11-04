import { describe, expect, it } from "vitest";
import { generateImageSchema } from "./ai-image";
import {
  createNodeFlowDocument,
  type NodeFlowNode,
  nodeFlowDocumentSchema,
  nodeFlowPromptPartSchema,
} from "./node-flow";

function document() {
  const value = createNodeFlowDocument();
  const source: NodeFlowNode = {
    id: "source",
    type: "image",
    position: { x: 0, y: 0 },
    title: "Source",
    media: null,
    draft: { prompt: "Plain old draft", count: 1 },
    origin: null,
  };
  value.nodes = [source, { ...source, id: "target", draft: { ...source.draft } }];
  value.edges = [{ id: "edge", source: "source", target: "target" }];
  return value;
}

describe("node flow ordered references and linked prompt parts", () => {
  it("round trips old v2 without introducing order or promptParts defaults", () => {
    const original = document();
    const parsed = nodeFlowDocumentSchema.parse(original);
    expect(parsed).toEqual(original);
    expect(parsed.edges[0]).not.toHaveProperty("order");
    expect(parsed.nodes[1].draft).not.toHaveProperty("promptParts");
  });

  it("preserves repeated reference identities, literal text and frozen unknown runs", () => {
    const original = document();
    original.edges[0].order = 0;
    original.nodes[1].draft.promptParts = [
      { type: "text", text: "<b>中文</b>\n" },
      { type: "reference", nodeId: "source" },
      { type: "reference", nodeId: "source" },
    ];
    original.runs = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        nodeId: "target",
        inputs: [
          { nodeId: "source", media: { id: "old", url: "https://img.berryon.art/frozen.png" } },
        ],
        taskId: null,
        status: "unknown",
        results: [],
        error: null,
        request: {
          kind: "image",
          input: generateImageSchema.parse({
            projectId: "22222222-2222-4222-8222-222222222222",
            prompt: "Original paid prompt",
          }),
        },
      },
    ];
    const parsed = nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(original)));
    expect(parsed).toEqual(original);
    expect(parsed.runs).toEqual(original.runs);
  });

  it("round trips independent image assets without adding defaults, nodes or edges", () => {
    const original = document();
    const asset = {
      type: "asset" as const,
      assetId: "33333333-3333-4333-8333-333333333333",
      title: "素材 <b>title</b>",
      media: { url: "https://img.berryon.art/asset.png", width: 1200, height: 800 },
      previewUrl: "https://img.berryon.art/preview.webp",
    };
    original.nodes[1].draft.promptParts = [asset];
    expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(original)))).toEqual(original);
    const minimal = { ...asset, media: { url: asset.media.url } };
    const { previewUrl: _preview, ...withoutPreview } = minimal;
    expect(nodeFlowPromptPartSchema.parse(withoutPreview)).toEqual(withoutPreview);
  });

  it("rejects invalid asset identities, media, title length and unknown fields", () => {
    const asset = {
      type: "asset",
      assetId: "33333333-3333-4333-8333-333333333333",
      title: "x".repeat(255),
      media: { url: "https://img.berryon.art/asset.png" },
    };
    expect(nodeFlowPromptPartSchema.parse(asset)).toEqual(asset);
    for (const patch of [
      { assetId: "not-a-uuid" },
      { title: "x".repeat(256) },
      { extra: true },
      { media: { ...asset.media, extra: true } },
      { media: { ...asset.media, width: 0 } },
      { media: { ...asset.media, height: 1.5 } },
      { media: {} },
      { previewUrl: null },
    ])
      expect(nodeFlowPromptPartSchema.safeParse({ ...asset, ...patch }).success).toBe(false);
    for (const url of [
      "http://img.berryon.art/asset.png",
      "data:image/png;base64,AAAA",
      "blob:https://example.com/local",
      "https://user:secret@example.com/image",
    ]) {
      expect(nodeFlowPromptPartSchema.safeParse({ ...asset, media: { url } }).success).toBe(false);
      expect(nodeFlowPromptPartSchema.safeParse({ ...asset, previewUrl: url }).success).toBe(false);
    }
  });

  it("bounds explicit order and structured parts without rejecting unresolved identities", () => {
    const original = document();
    for (const order of [-1, 0.5, Infinity, NaN, 1_000_001]) {
      expect(
        nodeFlowDocumentSchema.safeParse({ ...original, edges: [{ ...original.edges[0], order }] })
          .success,
      ).toBe(false);
    }
    original.edges[0].order = 1_000_000;
    original.nodes[1].draft.promptParts = [{ type: "reference", nodeId: "not-linked-yet" }];
    expect(nodeFlowDocumentSchema.safeParse(original).success).toBe(true);
    for (const promptParts of [
      [{ type: "reference", nodeId: "" }],
      [{ type: "reference", nodeId: "x".repeat(129) }],
      [{ type: "asset", mediaId: "future-scope" }],
      [{ type: "text", text: "x".repeat(12_001) }],
      [
        { type: "text", text: "x".repeat(7_000) },
        { type: "text", text: "y".repeat(6_000) },
      ],
      Array.from({ length: 1_001 }, () => ({ type: "reference", nodeId: "source" })),
    ]) {
      expect(
        nodeFlowDocumentSchema.safeParse({
          ...original,
          nodes: [
            original.nodes[0],
            { ...original.nodes[1], draft: { ...original.nodes[1].draft, promptParts } },
          ],
        }).success,
      ).toBe(false);
    }
  });

  it("preserves bounded image slots without media identity or defaults", () => {
    const original = document();
    original.nodes[1].draft.promptParts = [
      { type: "image-slot", number: 1 },
      { type: "image-slot", number: 14 },
    ];
    expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(original)))).toEqual(original);
    for (const number of [0, -1, 1.5, 15, Infinity, NaN])
      expect(nodeFlowPromptPartSchema.safeParse({ type: "image-slot", number }).success).toBe(
        false,
      );
    for (const extra of [
      { nodeId: "source" },
      { media: { url: "https://img.berryon.art/source.png" } },
      { runId: "11111111-1111-4111-8111-111111111111" },
    ])
      expect(
        nodeFlowPromptPartSchema.safeParse({ type: "image-slot", number: 1, ...extra }).success,
      ).toBe(false);
  });

  it("continues enforcing the document byte limit with structured prompt parts", () => {
    const original = document();
    const node = original.nodes[0];
    original.nodes = Array.from({ length: 15 }, (_, index) => ({
      ...node,
      id: `node-${index}`,
      draft: {
        ...node.draft,
        prompt: "文".repeat(6_000),
        promptParts: [{ type: "text", text: "文".repeat(6_000) }],
      },
    }));
    original.edges = [];
    expect(nodeFlowDocumentSchema.safeParse(original).success).toBe(false);
  });
});
