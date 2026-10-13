export const grokImagineVideoRoute = "/grok-imagine-video";

export const grokImagineVideoAnnouncement = "https://x.ai/news/grok-imagine-video-1-5";

export const grokImagineVideoSources = [
  {
    href: "https://docs.x.ai/developers/model-capabilities/video/overview",
    title: "xAI · Video overview",
  },
  {
    href: "https://docs.x.ai/developers/model-capabilities/video/generation",
    title: "xAI · Video generation",
  },
  {
    href: grokImagineVideoAnnouncement,
    title: "xAI · Grok Imagine Video 1.5 announcement",
  },
  {
    href: "https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite",
    title: "xAI · grok-imagine-video-1.5-lite",
  },
] as const;

export const grokImagineVideoModelIds = [
  "grok-imagine-video-1.5",
  "grok-imagine-video-1.5-lite",
  "grok-imagine-video",
] as const;

export const grokImagineVideoCanvasModelId = "grok-imagine-video-1.5" as const;

/**
 * Interim Berryon result from the 2026-10-12 production smoke test (ceramic mug,
 * ~1s, 480p). It does not show a readable berryon.ai mark.
 *
 * TODO(will): regenerate with the localized brand prompt (readable "berryon.ai"
 * on the mug), stage the mp4 under apps/web/public/grok-imagine-video/, publish
 * with apps/api/scripts/publish-marketing-assets.ts --publish, then replace `src`
 * with the logical `/grok-imagine-video/...` path. Do not commit the binary.
 */
export const grokImagineVideoProof = {
  id: "grok-imagine-video-1.5-mug-smoke",
  src: "https://media.berryon.art/generation-results/deeb80f9-f342-4bb5-9acf-4996fb6eb1da/aa078e5d-99c0-4a62-9744-6cf2d2114f49/0",
  modelId: grokImagineVideoCanvasModelId,
  duration: 1,
  resolution: "480p",
  aspectRatio: "16:9",
  hasAudio: true,
  generatedOn: "2026-10-12",
  showsBrandMark: false,
} as const;

/** Settings the on-page generator and canvas CTA send with the brand prompt. */
export const grokImagineVideoBrandRun = {
  duration: 4,
  resolution: "480p",
  aspectRatio: "16:9",
} as const;
