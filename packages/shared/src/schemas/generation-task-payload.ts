import { deliverableRenderSchema } from "./deliverable-render";
import { logoPlacementSchema } from "./exact-logo";
import { mediaReferenceSchema } from "./media-reference";
/**
 * Operation-tagged request payloads for generation tasks.
 *
 * Rationale: upscale and background-remove piggyback on the image_generate
 * task type so they share the worker queue, balance reservation, and finalize
 * path. To distinguish them at runtime we wrap the original request in
 * `{ operation, payload }` before writing to `requestPayload`.
 *
 * Legacy payloads (before this change) don't have an `operation` field and are
 * interpreted as `{ operation: "generate", payload: <legacy as-is> }` so rows
 * already in the database keep working without migration.
 */

import { z } from "zod";
import {
  expandImageTaskPayloadSchema,
  generateImageTaskSchema,
  generateVideoTaskSchema,
  inpaintImageSchema,
  removeBackgroundTaskPayloadSchema,
  upscaleImageTaskPayloadSchema,
  vectorizeImageTaskPayloadSchema,
} from "./ai-image";
import { decomposeImageTaskPayloadSchema } from "./decompose-image";
import { editVideoSchema } from "./edit-video";

export const generationTaskOperationSchema = z.enum([
  "generate",
  "upscale",
  "bg_remove",
  "vectorize",
  "inpaint",
  "decompose",
  "expand",
]);
export type GenerationTaskOperation = z.infer<typeof generationTaskOperationSchema>;

const editVideoSpecificKeys = ["videoUrl", "inputDuration", "inputWidth", "inputHeight"] as const;

function hasEditVideoSpecificKeys(value: unknown): boolean {
  if (!isPlainObject(value)) {
    return false;
  }
  return editVideoSpecificKeys.some((key) => key in value);
}

function hasNestedEditVideoSpecificKeys(value: unknown): boolean {
  if (!isPlainObject(value)) {
    return false;
  }
  return hasEditVideoSpecificKeys(value) || hasEditVideoSpecificKeys(value.payload);
}

const notEditVideoLikeSchema = z.unknown().superRefine((value, ctx) => {
  if (hasEditVideoSpecificKeys(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "edit-video-like payload must satisfy editVideoSchema",
    });
  }
});

const generationImageTaskPayloadSchema = notEditVideoLikeSchema.pipe(generateImageTaskSchema);
const generationVideoTaskPayloadSchema = notEditVideoLikeSchema.pipe(generateVideoTaskSchema);
const legacyTaskPayloadSchema = z.record(z.string(), z.unknown()).superRefine((value, ctx) => {
  if (hasNestedEditVideoSpecificKeys(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "edit-video-like payload must satisfy editVideoSchema",
    });
  }
});

export const generationTaskMarketingToolMetadataSchema = z.object({
  toolSlug: z.string().min(1).max(120),
  promptSlug: z.string().min(1).max(180).optional(),
});
export type GenerationTaskMarketingToolMetadata = z.infer<
  typeof generationTaskMarketingToolMetadataSchema
>;

export const generationTaskMoodboardMetadataSchema = z.object({
  id: z.guid(),
  name: z.string().min(1),
  styleSummary: z.string(),
  sourceReferenceImages: z.array(mediaReferenceSchema),
  appliedReferenceImages: z.array(mediaReferenceSchema),
  truncated: z.boolean(),
});
export type GenerationTaskMoodboardMetadata = z.infer<typeof generationTaskMoodboardMetadataSchema>;

export const generationTaskAgentOriginSchema = z.object({
  runId: z.guid(),
  toolCallId: z.string().min(1).max(200),
  toolName: z.string().min(1).max(120),
  sourceShapeId: z.string().min(1).max(500).optional(),
});
export type GenerationTaskAgentOrigin = z.infer<typeof generationTaskAgentOriginSchema>;

export const generationTaskAgentArtifactSchema = z.object({
  editBaseUrl: mediaReferenceSchema.optional(),
  intent: z.string().min(1).max(160).optional(),
  supersedesShapeIds: z.array(z.string().min(1).max(4_000)).max(6).default([]),
});
export type GenerationTaskAgentArtifact = z.infer<typeof generationTaskAgentArtifactSchema>;

/** Legacy: written by earlier code for the free first Layerize run. Read-only. */
export const generationTaskLayerizeBillingSchema = z.object({
  complimentary: z.boolean(),
  userChargeCap: z.number().int().nonnegative(),
});
export type GenerationTaskLayerizeBilling = z.infer<typeof generationTaskLayerizeBillingSchema>;

export const generationTaskMetadataSchema = z.object({
  displayPrompt: z.string().optional(),
  deliverable: z
    .strictObject({
      id: z.guid(),
      slotKey: z.string().max(80),
      render: deliverableRenderSchema.optional(),
    })
    .optional(),
  marketingTool: generationTaskMarketingToolMetadataSchema.optional(),
  moodboard: generationTaskMoodboardMetadataSchema.optional(),
  agent: generationTaskAgentOriginSchema.optional(),
  agentArtifact: generationTaskAgentArtifactSchema.optional(),
  exactLogo: logoPlacementSchema.extend({ logoUrl: mediaReferenceSchema }).optional(),
  layerizeBilling: generationTaskLayerizeBillingSchema.optional(),
  preparedInputUrls: z.array(mediaReferenceSchema).min(1).max(32).optional(),
});
export type GenerationTaskMetadata = z.infer<typeof generationTaskMetadataSchema>;

// Individual tagged payloads -------------------------------------------------

export const taggedGeneratePayloadSchema = z.object({
  operation: z.literal("generate"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: generationImageTaskPayloadSchema,
});
export type TaggedGeneratePayload = z.infer<typeof taggedGeneratePayloadSchema>;

export const taggedUpscalePayloadSchema = z.object({
  operation: z.literal("upscale"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: upscaleImageTaskPayloadSchema,
});
export type TaggedUpscalePayload = z.infer<typeof taggedUpscalePayloadSchema>;

export const taggedBgRemovePayloadSchema = z.object({
  operation: z.literal("bg_remove"),
  metadata: generationTaskMetadataSchema.optional(),
  payload: removeBackgroundTaskPayloadSchema,
});
export type TaggedBgRemovePayload = z.infer<typeof taggedBgRemovePayloadSchema>;

export const taggedVectorizePayloadSchema = z.object({
  operation: z.literal("vectorize"),
  metadata: generationTaskMetadataSchema.optional(),
  payload: vectorizeImageTaskPayloadSchema,
});
export type TaggedVectorizePayload = z.infer<typeof taggedVectorizePayloadSchema>;

export const taggedDecomposePayloadSchema = z.object({
  operation: z.literal("decompose"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: decomposeImageTaskPayloadSchema,
});
export type TaggedDecomposePayload = z.infer<typeof taggedDecomposePayloadSchema>;

export const taggedVideoGeneratePayloadSchema = z.object({
  operation: z.literal("video_generate"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: generationVideoTaskPayloadSchema,
});
export type TaggedVideoGeneratePayload = z.infer<typeof taggedVideoGeneratePayloadSchema>;

export const taggedVideoEditPayloadSchema = z.object({
  operation: z.literal("video_edit"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: editVideoSchema,
});
export type TaggedVideoEditPayload = z.infer<typeof taggedVideoEditPayloadSchema>;

export const taggedExpandPayloadSchema = z.object({
  operation: z.literal("expand"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: expandImageTaskPayloadSchema,
});
export type TaggedExpandPayload = z.infer<typeof taggedExpandPayloadSchema>;

export const taggedInpaintPayloadSchema = z.object({
  // New tasks retain the white-region mask; their execution engine prepares provider inputs.
  operation: z.literal("inpaint"),
  inputPreparation: z.literal("media-v1").optional(),
  metadata: generationTaskMetadataSchema.optional(),
  payload: inpaintImageSchema,
});
export type TaggedInpaintPayload = z.infer<typeof taggedInpaintPayloadSchema>;

export const taggedImageTaskPayloadSchema = z.discriminatedUnion("operation", [
  taggedGeneratePayloadSchema,
  taggedUpscalePayloadSchema,
  taggedBgRemovePayloadSchema,
  taggedVectorizePayloadSchema,
  taggedInpaintPayloadSchema,
  taggedDecomposePayloadSchema,
  taggedExpandPayloadSchema,
]);
export type TaggedImageTaskPayload = z.infer<typeof taggedImageTaskPayloadSchema>;

export const generationTaskRequestPayloadSchema = z.union([
  taggedImageTaskPayloadSchema,
  taggedVideoGeneratePayloadSchema,
  taggedVideoEditPayloadSchema,
  editVideoSchema,
  generationImageTaskPayloadSchema,
  generationVideoTaskPayloadSchema,
  // Deliberate legacy DB compatibility. New Happy Horse paths use the typed
  // generateVideoSchema/editVideoSchema branches above.
  legacyTaskPayloadSchema,
]);
export type GenerationTaskPayload = z.infer<typeof generationTaskRequestPayloadSchema>;

// Helpers --------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Keep renderer instructions in the execution payload when projecting a task for display. */
export function taskPayloadForDisplay(raw: GenerationTaskPayload): GenerationTaskPayload {
  if (
    "metadata" in raw &&
    isPlainObject(raw.metadata) &&
    typeof raw.metadata.displayPrompt === "string" &&
    "payload" in raw &&
    isPlainObject(raw.payload)
  ) {
    return { ...raw, payload: { ...raw.payload, prompt: raw.metadata.displayPrompt } };
  }
  return raw;
}

/**
 * Read the tagged payload from an untrusted `requestPayload`. A payload without
 * an `operation` field is treated as a legacy generate payload so old rows
 * continue to work.
 */
export function extractImageTaskPayload(raw: unknown): TaggedImageTaskPayload {
  if (!isPlainObject(raw)) {
    throw new Error("generation task payload is not an object");
  }

  if (typeof raw.operation !== "string") {
    // Legacy: raw IS the generate payload.
    return { operation: "generate", payload: raw as TaggedGeneratePayload["payload"] };
  }

  if (
    raw.operation === "generate" ||
    raw.operation === "upscale" ||
    raw.operation === "bg_remove" ||
    raw.operation === "vectorize" ||
    raw.operation === "inpaint" ||
    raw.operation === "decompose" ||
    raw.operation === "expand"
  ) {
    const payload = raw.payload;
    if (!isPlainObject(payload)) {
      throw new Error(`generation task payload.payload missing for operation=${raw.operation}`);
    }
    const metadata = isPlainObject(raw.metadata)
      ? (raw.metadata as GenerationTaskMetadata)
      : undefined;
    const inputPreparation =
      raw.inputPreparation === "media-v1" &&
      (raw.operation === "generate" ||
        raw.operation === "upscale" ||
        raw.operation === "inpaint" ||
        raw.operation === "decompose" ||
        raw.operation === "expand")
        ? "media-v1"
        : undefined;
    return {
      operation: raw.operation,
      ...(inputPreparation ? { inputPreparation } : {}),
      ...(metadata ? { metadata } : {}),
      payload: payload as TaggedImageTaskPayload["payload"],
    } as TaggedImageTaskPayload;
  }

  throw new Error(`unknown generation task operation: ${String(raw.operation)}`);
}

export function extractVideoTaskPayload(raw: unknown): TaggedVideoGeneratePayload {
  if (!isPlainObject(raw)) {
    throw new Error("video generation task payload is not an object");
  }

  if (raw.operation === "video_generate") {
    const payload = raw.payload;
    if (!isPlainObject(payload)) {
      throw new Error("video generation task payload.payload missing");
    }
    const inputPreparation = raw.inputPreparation === "media-v1" ? "media-v1" : undefined;
    return {
      operation: "video_generate",
      ...(inputPreparation ? { inputPreparation } : {}),
      metadata: isPlainObject(raw.metadata)
        ? (raw.metadata as TaggedVideoGeneratePayload["metadata"])
        : undefined,
      payload: payload as TaggedVideoGeneratePayload["payload"],
    };
  }

  return {
    operation: "video_generate",
    payload: raw as TaggedVideoGeneratePayload["payload"],
  };
}

export function extractVideoEditTaskPayload(raw: unknown): TaggedVideoEditPayload {
  if (!isPlainObject(raw)) {
    throw new Error("video edit task payload is not an object");
  }

  if (raw.operation === "video_edit") {
    const payload = raw.payload;
    if (!isPlainObject(payload)) {
      throw new Error("video edit task payload.payload missing");
    }
    const inputPreparation = raw.inputPreparation === "media-v1" ? "media-v1" : undefined;
    return {
      operation: "video_edit",
      ...(inputPreparation ? { inputPreparation } : {}),
      metadata: isPlainObject(raw.metadata)
        ? (raw.metadata as TaggedVideoEditPayload["metadata"])
        : undefined,
      payload: payload as TaggedVideoEditPayload["payload"],
    };
  }

  return {
    operation: "video_edit",
    payload: raw as TaggedVideoEditPayload["payload"],
  };
}

/** Narrow to a specific operation or throw. Useful at the branch entry point. */
export function assertImageTaskOperation<T extends GenerationTaskOperation>(
  payload: TaggedImageTaskPayload,
  operation: T,
): Extract<TaggedImageTaskPayload, { operation: T }> {
  if (payload.operation !== operation) {
    throw new Error(`expected generation task operation=${operation}, got ${payload.operation}`);
  }
  return payload as Extract<TaggedImageTaskPayload, { operation: T }>;
}
