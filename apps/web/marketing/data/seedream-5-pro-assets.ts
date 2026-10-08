/** Berryon Seedream 5.0 Pro proofs. CDN mapping: public-media-assets.json.
 * Generator: apps/api/scripts/generate-seedream-5-pro-proofs.ts (APIMart doubao-seedream-5-0-pro).
 * room-annotated is the marked reference we drew on room-source; it is not a model output.
 */
export const seedream5ProAssets = {
  infographic: {
    id: "infographic",
    src: "/seedream-5-pro/infographic-coffee.webp",
    width: 1200,
    height: 1600,
    generated: true,
  },
  poster: {
    id: "poster",
    src: "/seedream-5-pro/multilingual-poster.webp",
    width: 1200,
    height: 1600,
    generated: true,
  },
  portrait: {
    id: "portrait",
    src: "/seedream-5-pro/portrait-cook.webp",
    width: 1200,
    height: 1600,
    generated: true,
  },
  roomSource: {
    id: "source",
    src: "/seedream-5-pro/room-source.webp",
    width: 1200,
    height: 900,
    generated: true,
  },
  roomAnnotated: {
    id: "marked",
    src: "/seedream-5-pro/room-annotated.webp",
    width: 1200,
    height: 900,
    generated: false,
  },
  roomEdit: {
    id: "edit",
    src: "/seedream-5-pro/room-edit.webp",
    width: 1200,
    height: 900,
    generated: true,
  },
} as const;

export const seedream5ProOg = seedream5ProAssets.infographic;

export const seedream5ProEditSteps = [
  seedream5ProAssets.roomSource,
  seedream5ProAssets.roomAnnotated,
  seedream5ProAssets.roomEdit,
] as const;

export type Seedream5ProShowcaseId = "infographic" | "poster" | "portrait" | "edit";
