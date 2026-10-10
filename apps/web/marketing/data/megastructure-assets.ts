/** Berryon megastructure SEO proofs. CDN mapping: public-media-assets.json.
 * Generator: apps/api/scripts/generate-megastructure-proofs.ts (APIMart doubao-seedream-5-0-pro).
 * Aesthetic: Chinese megastructure (中式巨构) — flying eaves, sky louge, mountain temple cities.
 * Video hero clips deferred when Seedance publish is not ready — stills lead the lander.
 */
export const megastructureAssets = {
  cliffPalace: {
    id: "cliff-palace",
    src: "/megastructure/cliff-palace.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  skyLouge: {
    id: "sky-louge",
    src: "/megastructure/sky-louge.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  mountainTempleCity: {
    id: "mountain-temple-city",
    src: "/megastructure/mountain-temple-city.webp",
    width: 1728,
    height: 2304,
    generated: true,
  },
  cloudJadeBridge: {
    id: "cloud-jade-bridge",
    src: "/megastructure/cloud-jade-bridge.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  silkRoadFortress: {
    id: "silk-road-fortress",
    src: "/megastructure/silk-road-fortress.webp",
    width: 1728,
    height: 2304,
    generated: true,
  },
  submergedPalace: {
    id: "submerged-palace",
    src: "/megastructure/submerged-palace.webp",
    width: 1440,
    height: 2560,
    generated: true,
  },
} as const;

export const megastructureOg = megastructureAssets.cliffPalace;

export const megastructureGallery = [
  megastructureAssets.cliffPalace,
  megastructureAssets.skyLouge,
  megastructureAssets.mountainTempleCity,
  megastructureAssets.cloudJadeBridge,
  megastructureAssets.silkRoadFortress,
  megastructureAssets.submergedPalace,
] as const;

export type MegastructureAssetId = (typeof megastructureGallery)[number]["id"];
