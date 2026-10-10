/** /ai-megastructure-video SEO proofs — reuse #621 Chinese megastructure stills on CDN (no re-upload).
 * Paths map via public-media-assets.json → img.berryon.art/marketing/seo/.../megastructure/
 * Aesthetic: 中式巨构 (flying eaves, sky louge, mountain temple cities).
 * Hero video clips: optional; deferred CTA to Seedance/Kling when not published.
 */
export const aiMegastructureVideoAssets = {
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

export const aiMegastructureVideoOg = aiMegastructureVideoAssets.cliffPalace;

export const aiMegastructureVideoGallery = [
  aiMegastructureVideoAssets.cliffPalace,
  aiMegastructureVideoAssets.skyLouge,
  aiMegastructureVideoAssets.mountainTempleCity,
  aiMegastructureVideoAssets.cloudJadeBridge,
  aiMegastructureVideoAssets.silkRoadFortress,
  aiMegastructureVideoAssets.submergedPalace,
] as const;

/** When a published MP4 exists, set src; otherwise leave null and show deferred CTA. */
export const aiMegastructureVideoHeroClips: ReadonlyArray<{
  id: string;
  src: string | null;
  posterId: keyof typeof aiMegastructureVideoAssets;
}> = [
  { id: "cliff-palace-flyby", src: null, posterId: "cliffPalace" },
  { id: "mountain-temple-crane", src: null, posterId: "mountainTempleCity" },
];

export type AiMegastructureVideoAssetId = (typeof aiMegastructureVideoGallery)[number]["id"];
