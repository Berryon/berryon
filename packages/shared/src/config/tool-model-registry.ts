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

export type ToolModelCategory = "upscale" | "bg_remove" | "decompose" | "inpaint" | "expand";

export type ToolModelId =
  | "fal-ai/seedvr/upscale/image"
  | "bria-rmbg-2.0"
  | "qwen-image-layered"
  | "fal-ai/nano-banana-2/edit"
  | "fal-ai/flux-2-pro/outpaint";

export interface ToolModelEntry {
  id: ToolModelId;
  provider: AIProvider;
  category: ToolModelCategory;
  /** Human-readable label used in logs and placeholder meta. */
  displayName: string;
}

export const TOOL_MODEL_REGISTRY: Record<ToolModelId, ToolModelEntry> = {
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
  // Decompose runs on Replicate's qwen-image-layered + Bria inpaint, but the
  // worker dispatches it through the fal-task-runner pipeline, mirroring how
  // upscale/bg_remove are routed. Provider is "fal" so canExecuteModel
  // matches the task-runner ownership rather than the underlying API host.
  "qwen-image-layered": {
    id: "qwen-image-layered",
    provider: "fal",
    category: "decompose",
    displayName: "Qwen Image Layered",
  },
  "fal-ai/nano-banana-2/edit": {
    id: "fal-ai/nano-banana-2/edit",
    provider: "fal",
    category: "inpaint",
    displayName: "Nano Banana 2 Edit",
  },
  "fal-ai/flux-2-pro/outpaint": {
    id: "fal-ai/flux-2-pro/outpaint",
    provider: "fal",
    category: "expand",
    displayName: "Flux 2 Pro Outpaint",
  },
};

export function getToolModel(id: ToolModelId): ToolModelEntry {
  return TOOL_MODEL_REGISTRY[id];
}

/** Non-throwing lookup against all tool models. */
export function findToolModel(modelId: string): ToolModelEntry | undefined {
  return (TOOL_MODEL_REGISTRY as Record<string, ToolModelEntry | undefined>)[modelId];
}

export const TOOL_MODEL_IDS: ToolModelId[] = Object.keys(TOOL_MODEL_REGISTRY) as ToolModelId[];
