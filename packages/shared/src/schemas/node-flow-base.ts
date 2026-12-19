import { z } from "zod";
import { generateImageSchema, storedGenerateVideoSchema } from "./ai-image";
import { generationTaskResultSchema } from "./generation-task";
import { mediaReferenceSchema } from "./media-reference";

export const NODE_FLOW_FORMAT = "berryon-node-flow";
export const MAX_NODE_FLOW_PROMPT_LENGTH = 12_000;

export const nodeFlowMediaSchema = z.strictObject({
  id: z.string().min(1).max(256),
  url: mediaReferenceSchema,
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  /** Exact media duration in seconds (e.g. a locally exported playlist/smart-cut clip). */
  duration: z.number().finite().positive().max(100_000).optional(),
});
export type NodeFlowMedia = z.infer<typeof nodeFlowMediaSchema>;

export const nodeFlowRunSchema = z.strictObject({
  id: z.uuid(),
  request: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("image"),
      input: generateImageSchema.safeExtend({
        prompt: z.string().min(1).max(MAX_NODE_FLOW_PROMPT_LENGTH),
        negativePrompt: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH).optional(),
      }),
    }),
    z.strictObject({
      kind: z.literal("video"),
      input: storedGenerateVideoSchema.refine(
        (input) => input.prompt.length <= MAX_NODE_FLOW_PROMPT_LENGTH,
        {
          message: "Prompt is too long",
          path: ["prompt"],
        },
      ),
    }),
  ]),
  taskId: z.uuid().nullable(),
  status: z.enum([
    "submitting",
    "unknown",
    "queued",
    "running",
    "succeeded",
    "failed",
    "cancelled",
  ]),
  results: z.array(generationTaskResultSchema.extend({ url: mediaReferenceSchema })).max(4),
  error: z.string().max(4_000).nullable(),
  /**
   * GN10: provider/domain error code kept next to the human-readable message so a reopened canvas
   * can show the same failure classification. Optional so documents written before this contract
   * still parse.
   */
  errorCode: z.string().min(1).max(128).optional(),
  /**
   * GN11: the server confirmed a cancel request for this run. The run remains active until the
   * worker/provider reaches a terminal state; persisted so a reload keeps showing "cancelling".
   */
  cancelRequestedAt: z.string().datetime({ offset: true }).optional(),
});
export type NodeFlowRun = z.infer<typeof nodeFlowRunSchema>;

export const nodeFlowPositionSchema = z.strictObject({
  x: z.number().min(-1_000_000).max(1_000_000),
  y: z.number().min(-1_000_000).max(1_000_000),
});
export const nodeFlowViewportSchema = nodeFlowPositionSchema.extend({
  zoom: z.number().min(0.01).max(10),
});
export const nodeFlowRevisionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export function nodeFlowSerializedSize(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}
