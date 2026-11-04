import { expect, it } from "vitest";
import { generateImageSchema } from "./ai-image";
import { nodeFlowRunRecordSchema } from "./node-flow";

const run = {
  id: "11111111-1111-4111-8111-111111111111",
  nodeId: "image",
  inputs: [],
  taskId: null,
  status: "unknown",
  results: [],
  error: null,
  request: {
    kind: "image",
    input: generateImageSchema.parse({
      projectId: "22222222-2222-4222-8222-222222222222",
      prompt: "Generate",
    }),
  },
};
it("keeps old run metadata absent and accepts bounded rich prompt snapshots without changing paid requests", () => {
  expect(nodeFlowRunRecordSchema.parse(run)).toEqual(run);
  const modern = { ...run, promptParts: [{ type: "text", text: "Generate" }] };
  expect(nodeFlowRunRecordSchema.parse(modern)).toEqual(modern);
  expect(
    nodeFlowRunRecordSchema.safeParse({
      ...run,
      promptParts: [{ type: "text", text: "x".repeat(12001) }],
    }).success,
  ).toBe(false);
  expect(
    nodeFlowRunRecordSchema.safeParse({
      ...run,
      promptParts: Array.from({ length: 1001 }, () => ({ type: "text", text: "" })),
    }).success,
  ).toBe(false);
  expect(
    nodeFlowRunRecordSchema.safeParse({
      ...run,
      promptParts: [
        {
          type: "asset",
          assetId: crypto.randomUUID(),
          title: "Invalid",
          media: { url: "data:image/png;base64,a" },
        },
      ],
    }).success,
  ).toBe(false);
});

it("round trips image slots in frozen unknown run metadata with no URL identity", () => {
  const modern = { ...run, promptParts: [{ type: "image-slot", number: 14 }] };
  expect(nodeFlowRunRecordSchema.parse(JSON.parse(JSON.stringify(modern)))).toEqual(modern);
});
