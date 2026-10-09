/** /ai-megastructure-video SEO proofs — reuse #621 megastructure stills on CDN (no re-upload).
 * Paths map via public-media-assets.json → img.berryon.art/marketing/seo/.../megastructure/
 * Hero video clips: optional; deferred CTA to Seedance/Kling when not published.
 */
export const aiMegastructureVideoAssets = {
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

export const aiMegastructureVideoOg = aiMegastructureVideoAssets.floatingCity;

export const aiMegastructureVideoGallery = [
  aiMegastructureVideoAssets.floatingCity,
  aiMegastructureVideoAssets.orbitalRing,
  aiMegastructureVideoAssets.canyonMegacity,
  aiMegastructureVideoAssets.desertMonument,
  aiMegastructureVideoAssets.underwaterTower,
  aiMegastructureVideoAssets.skybridgeDistrict,
] as const;

/** When a published MP4 exists, set src; otherwise leave null and show deferred CTA. */
export const aiMegastructureVideoHeroClips: ReadonlyArray<{
  id: string;
  src: string | null;
  posterId: keyof typeof aiMegastructureVideoAssets;
}> = [
  { id: "floating-city-flyby", src: null, posterId: "floatingCity" },
  { id: "canyon-crane", src: null, posterId: "canyonMegacity" },
];

export type AiMegastructureVideoAssetId = (typeof aiMegastructureVideoGallery)[number]["id"];
