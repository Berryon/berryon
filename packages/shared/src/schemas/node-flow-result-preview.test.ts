import { expect, it } from "vitest";
import { generateImageSchema } from "./ai-image";
import {
  createNodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "./node-flow";

function fixture() {
  const run: NodeFlowRunRecord = {
    id: "11111111-1111-4111-8111-111111111111",
    nodeId: "owner",
    inputs: [],
    taskId: null,
    status: "succeeded",
    error: null,
    request: {
      kind: "image",
      input: generateImageSchema.parse({
        projectId: "22222222-2222-4222-8222-222222222222",
        prompt: "Saved",
      }),
    },
    results: [1, 2].map((index) => ({
      mediaId: `33333333-3333-4333-8333-${String(index).padStart(12, "0")}`,
      mediaType: "image",
      url: `https://img.berryon.art/${index}.png`,
    })),
  };
  const node: NodeFlowNode = {
    id: "owner",
    type: "image",
    title: "",
    position: { x: 1, y: 2 },
    media: { id: run.results[0].mediaId, url: run.results[0].url },
    origin: { runId: run.id, mediaId: run.results[0].mediaId },
    draft: { prompt: "Saved", count: 1 },
    resultHistory: [{ runId: run.id, mediaIds: run.results.map((result) => result.mediaId) }],
  };
  return { ...createNodeFlowDocument(), nodes: [node], runs: [run] };
}
it("keeps old documents unchanged and round trips a preview independently of committed media", () => {
  const doc = fixture();
  expect(nodeFlowDocumentSchema.parse(doc)).toEqual(doc);
  expect(nodeFlowDocumentSchema.parse(doc).nodes[0]).not.toHaveProperty("resultPreview");
  const original = structuredClone(doc);
  doc.nodes[0].resultPreview = { runId: doc.runs[0].id, mediaId: doc.runs[0].results[1].mediaId };
  const parsed = nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(doc)));
  expect(parsed).toEqual(doc);
  expect(parsed.nodes[0].media).toEqual(original.nodes[0].media);
  expect(parsed.runs).toEqual(original.runs);
});
it("rejects a foreign batch, a result outside this node's subset, missing results and inline preview URLs", () => {
  for (const mutate of [
    (doc: ReturnType<typeof fixture>) => {
      doc.nodes[0].resultHistory = [];
    },
    (doc: ReturnType<typeof fixture>) => {
      doc.nodes[0].resultHistory![0].mediaIds = [doc.runs[0].results[0].mediaId];
    },
    (doc: ReturnType<typeof fixture>) => {
      doc.nodes[0].resultPreview!.mediaId = "not-saved";
    },
    (doc: ReturnType<typeof fixture>) => {
      doc.nodes[0].resultPreview!.runId = "44444444-4444-4444-8444-444444444444";
    },
  ]) {
    const doc = fixture();
    doc.nodes[0].resultPreview = { runId: doc.runs[0].id, mediaId: doc.runs[0].results[1].mediaId };
    mutate(doc);
    expect(nodeFlowDocumentSchema.safeParse(doc).success).toBe(false);
  }
  const doc = fixture();
  expect(
    nodeFlowDocumentSchema.safeParse({
      ...doc,
      nodes: [
        {
          ...doc.nodes[0],
          resultPreview: {
            runId: doc.runs[0].id,
            mediaId: doc.runs[0].results[0].mediaId,
            url: "https://img.berryon.art/injected.png",
          },
        },
      ],
    }).success,
  ).toBe(false);
});
it("rejects preview on text/audio or a mismatched video result", () => {
  for (const type of ["text", "audio", "video"] as const) {
    const doc = fixture();
    doc.nodes.push({
      ...doc.nodes[0],
      id: "invalid",
      type,
      media: null,
      origin: null,
      resultHistory: undefined,
      resultPreview: { runId: doc.runs[0].id, mediaId: doc.runs[0].results[0].mediaId },
    });
    expect(nodeFlowDocumentSchema.safeParse(doc).success).toBe(false);
  }
});
