import { describe, expect, it } from "vitest";
import { generateImageSchema } from "./ai-image";
import {
  createNodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "./node-flow";

function fixture() {
  const document = createNodeFlowDocument();
  const run: NodeFlowRunRecord = {
    id: "11111111-1111-4111-8111-111111111111",
    nodeId: "owner",
    inputs: [],
    taskId: "22222222-2222-4222-8222-222222222222",
    status: "succeeded",
    error: null,
    request: {
      kind: "image",
      input: generateImageSchema.parse({
        projectId: "33333333-3333-4333-8333-333333333333",
        prompt: "Paid snapshot",
        numberOfImages: 2,
      }),
    },
    results: [1, 2].map((index) => ({
      mediaId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      url: `https://img.berryon.art/${index}.png`,
      mediaType: "image",
    })),
  };
  const node: NodeFlowNode = {
    id: "owner",
    type: "image",
    title: "",
    position: { x: 0, y: 0 },
    media: { id: run.results[0].mediaId, url: run.results[0].url },
    draft: { prompt: "Draft", count: 2 },
    origin: { runId: run.id, mediaId: run.results[0].mediaId },
  };
  document.nodes = [node];
  document.runs = [run];
  return { document, run, node };
}

describe("node result-history membership", () => {
  it("does not add history defaults to old v2 or mutate paid requests", () => {
    const { document } = fixture();
    const parsed = nodeFlowDocumentSchema.parse(document);
    expect(parsed).toEqual(document);
    expect(parsed.nodes[0]).not.toHaveProperty("resultHistory");
    expect(parsed.runs).toEqual(document.runs);
    document.nodes[0].resultHistory = [];
    expect(nodeFlowDocumentSchema.parse(document).nodes[0].resultHistory).toEqual([]);
  });

  it("allows a complete own batch or a single member of a foreign batch without copying media", () => {
    const { document, node, run } = fixture();
    node.resultHistory = [{ runId: run.id, mediaIds: run.results.map((result) => result.mediaId) }];
    const copy: NodeFlowNode = {
      ...node,
      id: "copy",
      resultHistory: [{ runId: run.id, mediaIds: [run.results[1].mediaId] }],
    };
    document.nodes.push(copy);
    expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document)))).toEqual(document);
    expect(copy.resultHistory?.[0]).not.toHaveProperty("media");
  });

  it("rejects duplicate batches, invalid IDs, duplicate or oversized members and unknown results", () => {
    const { document, node, run } = fixture();
    const entry = { runId: run.id, mediaIds: [run.results[0].mediaId] };
    for (const history of [
      [entry, entry],
      [{ ...entry, runId: "not-a-uuid" }],
      [{ ...entry, runId: "44444444-4444-4444-8444-444444444444" }],
      [{ ...entry, mediaIds: [] }],
      [{ ...entry, mediaIds: [entry.mediaIds[0], entry.mediaIds[0]] }],
      [{ ...entry, mediaIds: ["not-saved"] }],
      [{ ...entry, mediaIds: Array.from({ length: 5 }, () => entry.mediaIds[0]) }],
      Array.from({ length: 101 }, () => entry),
    ]) {
      node.resultHistory = history;
      expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
    }
  });

  it("rejects history on non-media nodes and references to a different media type", () => {
    const { document, node, run } = fixture();
    document.nodes.push({
      ...node,
      id: "text",
      type: "text",
      media: null,
      origin: null,
      resultHistory: [],
    });
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
    document.nodes.pop();
    document.nodes.push({
      ...node,
      id: "video",
      type: "video",
      media: null,
      origin: null,
      resultHistory: [{ runId: run.id, mediaIds: [run.results[0].mediaId] }],
    });
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
  });
});
