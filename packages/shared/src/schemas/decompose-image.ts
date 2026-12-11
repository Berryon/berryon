import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";

export const decomposeProcessingModeSchema = z.enum(["fast", "quality"]);
export type DecomposeProcessingMode = z.infer<typeof decomposeProcessingModeSchema>;

export const decomposeModelSchema = z.enum(["nano-banana-3", "seedream-5-pro", "bria-ad-delayer"]);
export type DecomposeModel = z.infer<typeof decomposeModelSchema>;
export const decomposeTextModeSchema = z.enum(["svg", "font"]);
export type DecomposeTextMode = z.infer<typeof decomposeTextModeSchema>;

/**
 * Worker payload for an image decomposition task. Project ownership belongs
 * to the task row, not the provider payload, which also lets projectless
 * marketing tools reuse the same queue and billing path.
 */
export const decomposeImageTaskPayloadSchema = z.object({
  imageUrl: mediaReferenceSchema,
  model: decomposeModelSchema.optional(),
  textMode: decomposeTextModeSchema.optional(),
  prompt: z.string().trim().min(1).max(2000).optional(),
  /**
   * Processing resolution tier: `"fast"` = 1K, `"quality"` = 2K.
   * Nano Banana 3 defaults to `"quality"` (2K), while Seedream defaults to `"fast"` (1K).
   */
  mode: decomposeProcessingModeSchema.optional(),
});
export type DecomposeImageTaskPayload = z.infer<typeof decomposeImageTaskPayloadSchema>;

export const marketingLayerizeRequestSchema = decomposeImageTaskPayloadSchema.extend({
  toolSlug: z.enum(["image-layer-separator", "seedream-5-pro-layerize", "bria-ad-delayer"]),
});

/**
 * Request schema for POST /api/ai-images/decompose.
 * Requires an R2 URL (not base64) so the backend can forward the URL
 * directly to the decomposition provider without re-uploading the payload.
 */
export const decomposeImageRequestSchema = decomposeImageTaskPayloadSchema.extend({
  projectId: z.guid(),
});

export type DecomposeImageRequest = z.infer<typeof decomposeImageRequestSchema>;

/**
 * Normalized bounding box of a layer's visible (non-transparent) content
 * relative to the source image. Values are fractions of the source's
 * width/height so the frontend can place layers without knowing the
 * source image's pixel size.
 *
 * For the background layer, bbox is always { x: 0, y: 0, w: 1, h: 1 }.
 */
export const layerBoundingBoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
});

export type LayerBoundingBox = z.infer<typeof layerBoundingBoxSchema>;

export const decomposedLayerSchema = z.object({
  type: z.enum(["background", "subject"]),
  r2Url: z.string().url(),
  // 0 = background, 1..N = foreground subjects stacked above it.
  index: z.number().int().min(0),
  // Where this layer's visible content sits within the source image,
  // normalized to [0, 1]. Lets the frontend create a shape that hugs the
  // subject instead of covering the full source canvas.
  bbox: layerBoundingBoxSchema,
});

export type DecomposedLayer = z.infer<typeof decomposedLayerSchema>;

export const decomposeImageResponseSchema = z.object({
  layers: z.array(decomposedLayerSchema).min(1),
});

export type DecomposeImageResponse = z.infer<typeof decomposeImageResponseSchema>;
