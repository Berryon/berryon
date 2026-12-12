/**
 * Internal tool-model registry.
 *
 * Distinct from IMAGE_MODEL_REGISTRY / VIDEO_MODEL_REGISTRY because these
 * aren't user-facing generation models — they are hard-wired provider
 * endpoints for operations like upscale or background removal. Keeping them
 * in a separate registry avoids polluting the user-visible model pickers.
 *
 * Adding a new tool = one row here. No other special-casing should be
 * required in service / runner / route code.
 */

import type { AIProvider } from "./model-registry";

export type ToolModelCategory =
  | "upscale"
  | "bg_remove"
  | "vectorize"
  | "decompose"
  | "inpaint"
  | "expand";

export type ToolModelId =
  | "bria-ad-delayer"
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
  "bria-ad-delayer": {
    id: "bria-ad-delayer",
    provider: "fal",
    category: "decompose",
    displayName: "Bria AD Delayer",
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
