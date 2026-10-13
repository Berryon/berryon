export const minimaxH3Route = "/minimax-h3";

export const minimaxH3Research = "https://www.minimax.io/blog/minimax-h3";

/** Supplier ids. Berryon generates with MiniMax-H3 as `minimax-h3`. Max is not wired. */
export const minimaxH3ModelIds = ["MiniMax-H3", "MiniMax-H3-Max"] as const;

export const minimaxH3CanvasModelId = "minimax-h3" as const;

export const minimaxH3Sources = [
  { href: "https://platform.minimax.io/docs/guides/video-generation", id: "guide" },
  {
    href: "https://platform.minimax.io/docs/api-reference/video-generation-v2-create",
    id: "create",
  },
  { href: minimaxH3Research, id: "research" },
  { href: "https://platform.minimax.io/docs/api-reference/video-generation-t2v", id: "v1" },
] as const;

/**
 * Berryon generation of a fruit-market stall whose wooden sign reads berryon.ai.
 * Absolute generation-result URL; not a hashed marketing asset.
 */
export const minimaxH3Proof = {
  id: "minimax-h3-market-sign",
  src: "https://media.berryon.art/generation-results/cd7596dd-421c-4f4c-a0e6-0381ee5b4415/7e23143c-9d3e-4c4a-813a-ec3597101f26/0",
  modelId: minimaxH3CanvasModelId,
  duration: 6,
  resolution: "2k",
  aspectRatio: "16:9",
  hasAudio: true,
  showsBrandMark: true,
} as const;

/** Settings the on-page generator and canvas CTA send with the brand prompt. */
export const minimaxH3BrandRun = {
  duration: minimaxH3Proof.duration,
  resolution: minimaxH3Proof.resolution,
  aspectRatio: minimaxH3Proof.aspectRatio,
} as const;
