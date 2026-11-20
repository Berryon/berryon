import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { type AgentContextInput, publicMediaAssets } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { projects } from "../../db/schema";

export const projectImageUrls = [
  publicMediaAssets["/background-remover/portrait-original.webp"].url,
  publicMediaAssets["/background-remover/product-cutout.webp"].url,
  publicMediaAssets["/cyanotype/portrait-original.webp"].url,
];
export const imageIds = ["shape:original", "shape:revision"];
export const emptyCanvas: AgentContextInput = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
};

export function imageCanvas(urls = projectImageUrls): AgentContextInput {
  return {
    ...emptyCanvas,
    shapes: imageIds.map((id, index) => ({
      id,
      type: "image",
      x: index * 500,
      y: 0,
      w: 400,
      h: 300,
      props: { assetUrl: urls[index] },
    })),
  };
}

export function saveCanvas(projectId: string, canvas: AgentContextInput) {
  const store = Object.fromEntries(
    canvas.shapes.flatMap((image) => {
      const assetId = `asset:${image.id.slice("shape:".length)}`;
      return [
        [image.id, { ...image, typeName: "shape", props: { assetId, w: image.w, h: image.h } }],
        [
          assetId,
          {
            id: assetId,
            typeName: "asset",
            type: "image",
            props: { src: image.props?.assetUrl, w: image.w, h: image.h },
          },
        ],
      ];
    }),
  );
  return db
    .update(projects)
    .set({
      canvasData: { document: { store } },
      reviewRevision: sql`${projects.reviewRevision} + 1`,
    })
    .where(eq(projects.id, projectId));
}

export type ModelToolCall = { id: string; name: string; input: Record<string, unknown> };

export function createScriptedModel(respond: (step: number, prompt: string) => ModelToolCall) {
  let step = 0;
  return new MastraLanguageModelV2Mock({
    doStream: async ({ prompt }) => {
      const call = respond(step++, JSON.stringify(prompt));
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            controller.enqueue({ type: "tool-input-start", id: call.id, toolName: call.name });
            controller.enqueue({
              type: "tool-input-delta",
              id: call.id,
              delta: JSON.stringify(call.input),
            });
            controller.enqueue({ type: "tool-input-end", id: call.id });
            controller.enqueue({
              type: "finish",
              finishReason: "tool-calls",
              usage: { inputTokens: 12, outputTokens: 6, totalTokens: 18 },
            });
            controller.close();
          },
        }),
      };
    },
  });
}
