/** Published Berryon Nano Banana 2 still.
 * Provenance: apps/web/public/real-assets/manifest.json → home-compare-nano-banana-2
 * (apimart/gemini-3.1-flash-image-preview). CDN mapping: public-media-assets.json.
 */
export const nanoBanana2Still = {
  id: "yuzu",
  src: "/home-capabilities/compare-nano-banana-2.webp",
  requestId: "task_01M16KSEQVS3NAVRJNR1VDASCM",
  providerModel: "apimart/gemini-3.1-flash-image-preview",
  width: 1200,
  height: 900,
  aspectRatio: "4:3",
} as const;

/** Sibling still from the same homepage brief. This is GPT Image 2, not Nano Banana 2. */
export const nanoBanana2CompareSibling = {
  src: "/home-capabilities/compare-gpt-image-2.webp",
  requestId: "task_01M16KSEQPGF58BFZ969M3S0QF",
  providerModel: "apimart/gpt-image-2-official",
  width: 1024,
  height: 768,
} as const;

export const nanoBanana2GalleryFrames = [
  { id: "published", aspect: "4 / 3", kind: "run" },
  { id: "banner", aspect: "4 / 1", kind: "crop-preview" },
  { id: "strip", aspect: "1 / 4", kind: "crop-preview" },
] as const;

export type NanoBanana2FrameId = (typeof nanoBanana2GalleryFrames)[number]["id"];
