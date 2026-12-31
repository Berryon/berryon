import { z } from "zod";
import { SEEDANCE_2_5_MODEL_IDS } from "../config/seedance-2-5";

/** Product model IDs validated by the API before a generation task is created. */
export const aiModelSchema = z.enum([
  "nano-banana-3",
  "nano-banana-2",
  "nano-banana-2.1",
  "nano-banana-pro",
  "seedream-4.5",
  "seedream-5-lite",
  "seedream-5-pro",
  "seedream-5.5",
  "kling-v4-image",
  "flux-2-pro",
  "flux-3-image",
  "muse-image-2",
  "flux-3.1-image",
  "flux-3.1-image-fast",
  "flux-3-image-klein",
  "ideogram-4.5",
  "gpt-image-1.5",
  "gpt-image-2",
  "gpt-image-2.5-flare",
  "gpt-image-2.5-sunburst",
  "gpt-image-2.6-flare",
  "gpt-image-2.6-sunburst",
  "midjourney-v8.2",
  "midjourney-v8.1",
  "midjourney-v7",
  "kling-v4-long-image",
]);

export type AIModel = z.infer<typeof aiModelSchema>;

export const videoModelSchema = z.enum([
  "veo-3.1-generate-preview",
  "veo-3.1-fast-generate-preview",
  "kling-v4.5-preview",
  "kling-v3-pro",
  "seedance-v1.5-pro",
  "seedance-2.6",
  "pixverse-v7",
  "seedance-2.6-flash",
  "seedance-2.0",
  ...SEEDANCE_2_5_MODEL_IDS,
  "seedance-2.0-fast",
  "happy-horse",
  "minimax-h3",
  "grok-imagine-video-1.5",
  "magi-2",
  "happywan",
  "happywan-prime",
  "muse-video-2",
  "muse-video-2-fast",
]);

export type BuiltInVideoModel = z.infer<typeof videoModelSchema>;

export type CatalogVideoModelId = `catalog-${string}`;

export type VideoModel = BuiltInVideoModel | CatalogVideoModelId;
