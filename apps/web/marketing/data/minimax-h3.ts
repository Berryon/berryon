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
 * Interim Berryon result from the 2026-10-12 production smoke test (red apple,
 * 4s, 768P). It does not show a readable berryon.ai mark.
 *
 * TODO(will): regenerate with the localized brand prompt (readable "berryon.ai"
 * on a stall sign), stage the mp4 under apps/web/public/minimax-h3/, publish with
 * apps/api/scripts/publish-marketing-assets.ts --publish, then replace `src` with
 * the logical `/minimax-h3/...` path. Do not commit the binary.
 */
export const minimaxH3Proof = {
  id: "minimax-h3-apple-smoke",
  src: "https://media.berryon.art/generation-results/ced0336a-010c-4d64-8ea1-ba0b74a05a2d/be970a7d-c462-4253-98df-29d538eb079d/0",
  modelId: minimaxH3CanvasModelId,
  duration: 4,
  resolution: "768p",
  aspectRatio: "16:9",
  hasAudio: true,
  generatedOn: "2026-10-12",
  showsBrandMark: false,
} as const;

/** Settings the on-page generator and canvas CTA send with the brand prompt. */
export const minimaxH3BrandRun = {
  duration: 4,
  resolution: "768p",
  aspectRatio: "16:9",
} as const;
