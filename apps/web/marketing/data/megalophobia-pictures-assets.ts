/** Berryon megalophobia-pictures SEO proofs. CDN mapping: public-media-assets.json.
 * Generator: apps/api/scripts/generate-megalophobia-pictures-proofs.ts (APIMart doubao-seedream-5-0-pro).
 * Distinct from /megastructure set — compositions that read as fear-of-vastness stills.
 */
export const megalophobiaPicturesAssets = {
  endlessCathedralNave: {
    id: "endless-cathedral-nave",
    src: "/megalophobia-pictures/endless-cathedral-nave.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  craterMegacityRim: {
    id: "crater-megacity-rim",
    src: "/megalophobia-pictures/crater-megacity-rim.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  orbitalHabitatInterior: {
    id: "orbital-habitat-interior",
    src: "/megalophobia-pictures/orbital-habitat-interior.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  desertMonolithField: {
    id: "desert-monolith-field",
    src: "/megalophobia-pictures/desert-monolith-field.webp",
    width: 1728,
    height: 2304,
    generated: true,
  },
  deepMineShaft: {
    id: "deep-mine-shaft",
    src: "/megalophobia-pictures/deep-mine-shaft.webp",
    width: 1440,
    height: 2560,
    generated: true,
  },
  submergedAmphitheater: {
    id: "submerged-amphitheater",
    src: "/megalophobia-pictures/submerged-amphitheater.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
} as const;

export const megalophobiaPicturesOg = megalophobiaPicturesAssets.endlessCathedralNave;

export const megalophobiaPicturesGallery = [
  megalophobiaPicturesAssets.endlessCathedralNave,
  megalophobiaPicturesAssets.craterMegacityRim,
  megalophobiaPicturesAssets.orbitalHabitatInterior,
  megalophobiaPicturesAssets.desertMonolithField,
  megalophobiaPicturesAssets.deepMineShaft,
  megalophobiaPicturesAssets.submergedAmphitheater,
] as const;

export type MegalophobiaPicturesAssetId = (typeof megalophobiaPicturesGallery)[number]["id"];
