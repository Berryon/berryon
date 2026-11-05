/** /ai-avatar-video proof assets. Rendered MP4s stay silent; posters are the visible stills.
 * Paths map through public-media-assets.json once these clips are published to the marketing CDN.
 * Both examples come from this page's fixed avatar prompt and one uploaded photo (Seedance 2.0,
 * 9:16, 4s). Posters are 720 × 1280.
 */
export const aiAvatarVideoAssets = {
  presenter: {
    id: "presenter",
    src: "/ai-avatar-video/presenter.mp4",
    poster: "/ai-avatar-video/presenter-poster.webp",
    width: 720,
    height: 1280,
    generated: true,
  },
  explainer: {
    id: "explainer",
    src: "/ai-avatar-video/explainer.mp4",
    poster: "/ai-avatar-video/explainer-poster.webp",
    width: 720,
    height: 1280,
    generated: true,
  },
  og: {
    id: "og",
    src: "/ai-avatar-video/og.webp",
    width: 1200,
    height: 630,
    generated: true,
  },
} as const;

export const aiAvatarVideoOg = aiAvatarVideoAssets.og;

export const aiAvatarVideoExamples = [
  aiAvatarVideoAssets.presenter,
  aiAvatarVideoAssets.explainer,
] as const;

export type AiAvatarVideoExampleId = (typeof aiAvatarVideoExamples)[number]["id"];
