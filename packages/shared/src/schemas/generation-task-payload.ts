/**
 * Operation-tagged request payloads for generation tasks.
 *
 * Rationale: upscale and background-remove piggyback on the image_generate
 * task type so they share the worker queue, credits reservation, and finalize
 * path. To distinguish them at runtime we wrap the original request in
 * `{ operation, payload }` before writing to `requestPayload`.
 *
 * Legacy payloads (before this change) don't have an `operation` field and are
 * interpreted as `{ operation: "generate", payload: <legacy as-is> }` so rows
 * already in the database keep working without migration.
 */

import { z } from "zod";
import { generateImageSchema, removeBackgroundSchema, upscaleImageSchema } from "./ai-image";

export const generationTaskOperationSchema = z.enum(["generate", "upscale", "bg_remove"]);
export type GenerationTaskOperation = z.infer<typeof generationTaskOperationSchema>;

// Individual tagged payloads -------------------------------------------------

export const taggedGeneratePayloadSchema = z.object({
  operation: z.literal("generate"),
  payload: generateImageSchema,
});
export type TaggedGeneratePayload = z.infer<typeof taggedGeneratePayloadSchema>;

export const taggedUpscalePayloadSchema = z.object({
  operation: z.literal("upscale"),
  payload: upscaleImageSchema,
});
export type TaggedUpscalePayload = z.infer<typeof taggedUpscalePayloadSchema>;

export const taggedBgRemovePayloadSchema = z.object({
  operation: z.literal("bg_remove"),
  payload: removeBackgroundSchema,
});
export type TaggedBgRemovePayload = z.infer<typeof taggedBgRemovePayloadSchema>;

export const taggedImageTaskPayloadSchema = z.discriminatedUnion("operation", [
  taggedGeneratePayloadSchema,
  taggedUpscalePayloadSchema,
  taggedBgRemovePayloadSchema,
]);
export type TaggedImageTaskPayload = z.infer<typeof taggedImageTaskPayloadSchema>;

// Helpers --------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

  if (raw.operation === "generate" || raw.operation === "upscale" || raw.operation === "bg_remove") {
    const payload = raw.payload;
    if (!isPlainObject(payload)) {
      throw new Error(`generation task payload.payload missing for operation=${raw.operation}`);
    }
    return {
      operation: raw.operation,
      payload: payload as TaggedImageTaskPayload["payload"],
    } as TaggedImageTaskPayload;
  }

  throw new Error(`unknown generation task operation: ${String(raw.operation)}`);
}

/** Narrow to a specific operation or throw. Useful at the branch entry point. */
export function assertImageTaskOperation<T extends GenerationTaskOperation>(
  payload: TaggedImageTaskPayload,
  operation: T,
): Extract<TaggedImageTaskPayload, { operation: T }> {
  if (payload.operation !== operation) {
    throw new Error(
      `expected generation task operation=${operation}, got ${payload.operation}`,
    );
  }
  return payload as Extract<TaggedImageTaskPayload, { operation: T }>;
}
