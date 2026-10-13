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
 * Berryon generation of a white mug printed with a readable berryon.ai mark.
 * Absolute generation-result URL; not a hashed marketing asset.
 */
export const grokImagineVideoProof = {
  id: "grok-imagine-video-1.5-mug-brand",
  src: "https://media.berryon.art/generation-results/40641d2e-84b5-4d98-b942-bdc2abcf59f2/58f68e6e-a183-45b3-9ddc-55ccf7059e8b/0",
  modelId: grokImagineVideoCanvasModelId,
  duration: 6,
  resolution: "720p",
  aspectRatio: "16:9",
  hasAudio: true,
  showsBrandMark: true,
} as const;

/** Settings the on-page generator and canvas CTA send with the brand prompt. */
export const grokImagineVideoBrandRun = {
  duration: grokImagineVideoProof.duration,
  resolution: grokImagineVideoProof.resolution,
  aspectRatio: grokImagineVideoProof.aspectRatio,
} as const;
