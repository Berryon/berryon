/**
 * Fixed provider endpoints for tool operations such as upscale and background removal
 * stay out of generation pickers. Add one registry row per tool; service, runner and route
 * code use the shared registry.
 */

import type { AIProvider } from "./model-registry";

export const ANGLE_MODEL_ID = "fal-ai/qwen-image-edit-2511-multiple-angles";

export type ToolModelCategory =
  | "angle"
  | "upscale"
  | "bg_remove"
  | "vectorize"
  | "decompose"
  | "inpaint"
  | "expand";

export type ToolModelId =
  | typeof ANGLE_MODEL_ID
  | "bria-ad-delayer"
  | "fal-ai/seedvr/upscale/video"
  | "fal-ai/seedvr/upscale/image"
  | "bria-rmbg-2.0"
  | "fal-ai/recraft/vectorize"
  | "qwen-image-layered"
  | "gpt-image-2-official"
  | "fal-ai/flux-2-pro/outpaint";

export interface ToolModelEntry {
  id: ToolModelId;
  provider: AIProvider;
  category: ToolModelCategory;
  /** Human-readable label used in logs and placeholder meta. */
  displayName: string;
}

export const TOOL_MODEL_REGISTRY: Record<ToolModelId, ToolModelEntry> = {
  [ANGLE_MODEL_ID]: {
    id: ANGLE_MODEL_ID,
    provider: "fal",
    category: "angle",
    displayName: "Qwen Image Edit 2511 Multiple Angles",
  },
  "bria-ad-delayer": {
    id: "bria-ad-delayer",
    provider: "fal",
    category: "decompose",
    displayName: "Bria AD Delayer",
  },
  "fal-ai/seedvr/upscale/video": {
    id: "fal-ai/seedvr/upscale/video",
    provider: "fal",
    category: "upscale",
    displayName: "SeedVR2 Video Upscale",
  },
  "fal-ai/seedvr/upscale/image": {
    id: "fal-ai/seedvr/upscale/image",
    provider: "fal",
    category: "upscale",
    displayName: "SeedVR2 Upscale",
  },
  "bria-rmbg-2.0": {
    id: "bria-rmbg-2.0",
    provider: "fal",
    category: "bg_remove",
    displayName: "Remove Background",
  },
  "fal-ai/recraft/vectorize": {
    id: "fal-ai/recraft/vectorize",
    provider: "fal",
    category: "vectorize",
    displayName: "Recraft Vectorize",
  },
  // Retained as an explicit experimental fallback.
  "qwen-image-layered": {
    id: "qwen-image-layered",
    provider: "fal",
    category: "decompose",
    displayName: "Qwen Image Layered",
  },
  "gpt-image-2-official": {
    id: "gpt-image-2-official",
    provider: "apimart",
    category: "inpaint",
    displayName: "GPT Image 2 Inpaint",
  },
  "fal-ai/flux-2-pro/outpaint": {
    id: "fal-ai/flux-2-pro/outpaint",
    provider: "fal",
    category: "expand",
    displayName: "Flux 2 Pro Outpaint",
  },
};

/** Non-throwing lookup against all tool models. */
export function findToolModel(modelId: string): ToolModelEntry | undefined {
  return (TOOL_MODEL_REGISTRY as Record<string, ToolModelEntry | undefined>)[modelId];
}
