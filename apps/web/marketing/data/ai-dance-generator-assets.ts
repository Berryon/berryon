/** /ai-dance-generator trend proofs. Rendered MP4s stay silent; posters are the visible stills.
 * Paths map through public-media-assets.json once these clips are published to the marketing CDN.
 * Keep the ids in sync with the page and its test.
 */
export const aiDanceGeneratorAssets = {
  solo: {
    id: "solo",
    src: "/ai-dance-generator/solo.mp4",
    poster: "/ai-dance-generator/solo-poster.webp",
    width: 496,
    height: 864,
    generated: true,
  },
  duo: {
    id: "duo",
    src: "/ai-dance-generator/duo.mp4",
    poster: "/ai-dance-generator/duo-poster.webp",
    width: 496,
    height: 864,
    generated: true,
  },
  og: {
    id: "og",
    src: "/ai-dance-generator/og.webp",
    width: 1200,
    height: 630,
    generated: true,
  },
} as const;

export const aiDanceGeneratorOg = aiDanceGeneratorAssets.og;

export const aiDanceGeneratorExamples = [
  aiDanceGeneratorAssets.solo,
  aiDanceGeneratorAssets.duo,
] as const;

export type AiDanceGeneratorExampleId = (typeof aiDanceGeneratorExamples)[number]["id"];
