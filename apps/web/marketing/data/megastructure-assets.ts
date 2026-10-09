/** Berryon megastructure SEO proofs. CDN mapping: public-media-assets.json.
 * Generator: apps/api/scripts/generate-megastructure-proofs.ts (APIMart doubao-seedream-5-0-pro).
 * Video hero clips deferred when Seedance publish is not ready — stills lead the lander.
 */
export const megastructureAssets = {
  floatingCity: {
    id: "floating-city",
    src: "/megastructure/floating-city.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  orbitalRing: {
    id: "orbital-ring",
    src: "/megastructure/orbital-ring.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
  canyonMegacity: {
    id: "canyon-megacity",
    src: "/megastructure/canyon-megacity.webp",
    width: 1728,
    height: 2304,
    generated: true,
  },
  desertMonument: {
    id: "desert-monument",
    src: "/megastructure/desert-monument.webp",
    width: 1728,
    height: 2304,
    generated: true,
  },
  underwaterTower: {
    id: "underwater-tower",
    src: "/megastructure/underwater-tower.webp",
    width: 1440,
    height: 2560,
    generated: true,
  },
  skybridgeDistrict: {
    id: "skybridge-district",
    src: "/megastructure/skybridge-district.webp",
    width: 2560,
    height: 1440,
    generated: true,
  },
} as const;

export const megastructureOg = megastructureAssets.floatingCity;

export const megastructureGallery = [
  megastructureAssets.floatingCity,
  megastructureAssets.orbitalRing,
  megastructureAssets.canyonMegacity,
  megastructureAssets.desertMonument,
  megastructureAssets.underwaterTower,
  megastructureAssets.skybridgeDistrict,
] as const;

export type MegastructureAssetId = (typeof megastructureGallery)[number]["id"];
