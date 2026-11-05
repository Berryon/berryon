/** /ai-love-story-video trend proofs. Rendered MP4s stay silent; posters are the visible stills.
 * Paths map through public-media-assets.json once these clips are published to the marketing CDN.
 * Both examples come from this page's prompts and two uploaded photos (Seedance 2.0, 9:16, 4s).
 */
export const aiLoveStoryVideoAssets = {
  couple: {
    id: "couple",
    src: "/ai-love-story-video/couple.mp4",
    poster: "/ai-love-story-video/couple-poster.webp",
    width: 720,
    height: 1280,
    generated: true,
  },
  proposal: {
    id: "proposal",
    src: "/ai-love-story-video/proposal.mp4",
    poster: "/ai-love-story-video/proposal-poster.webp",
    width: 720,
    height: 1280,
    generated: true,
  },
  og: {
    id: "og",
    src: "/ai-love-story-video/og.webp",
    width: 1200,
    height: 630,
    generated: true,
  },
} as const;

export const aiLoveStoryVideoOg = aiLoveStoryVideoAssets.og;

export const aiLoveStoryVideoExamples = [
  aiLoveStoryVideoAssets.couple,
  aiLoveStoryVideoAssets.proposal,
] as const;

export type AiLoveStoryVideoExampleId = (typeof aiLoveStoryVideoExamples)[number]["id"];
