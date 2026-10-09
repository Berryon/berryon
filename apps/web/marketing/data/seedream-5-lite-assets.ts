/** Berryon Seedream 5.0 Lite proofs. CDN mapping: public-media-assets.json.
 * Generator: apps/api/scripts/generate-seedream-5-lite-proofs.ts (APIMart doubao-seedream-5-0-lite).
 * desk-annotated is the marked reference we drew on desk-source; it is not a model output.
 */
export const seedream5LiteAssets = {
  mindmap: {
    id: "mindmap",
    src: "/seedream-5-lite/mindmap-studio.webp",
    width: 1200,
    height: 1200,
    generated: true,
  },
  slide: {
    id: "slide",
    src: "/seedream-5-lite/multilingual-poster.webp",
    width: 1200,
    height: 1600,
    generated: true,
  },
  photo: {
    id: "photo",
    src: "/seedream-5-lite/portrait-mechanic.webp",
    width: 1200,
    height: 1600,
    generated: true,
  },
  deskSource: {
    id: "source",
    src: "/seedream-5-lite/desk-source.webp",
    width: 1200,
    height: 900,
    generated: true,
  },
  deskAnnotated: {
    id: "marked",
    src: "/seedream-5-lite/desk-annotated.webp",
    width: 1200,
    height: 900,
    generated: false,
  },
  deskEdit: {
    id: "edit",
    src: "/seedream-5-lite/desk-edit.webp",
    width: 1200,
    height: 900,
    generated: true,
  },
} as const;

export const seedream5LiteOg = seedream5LiteAssets.mindmap;

export const seedream5LiteEditSteps = [
  seedream5LiteAssets.deskSource,
  seedream5LiteAssets.deskAnnotated,
  seedream5LiteAssets.deskEdit,
] as const;

export type Seedream5LiteShowcaseId = "mindmap" | "slide" | "photo" | "edit";
