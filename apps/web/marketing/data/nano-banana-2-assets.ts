/** Berryon Nano Banana 2 evidence jobs. CDN mapping: public-media-assets.json.
 * Yuzu provenance: apps/web/public/real-assets/manifest.json → home-compare-nano-banana-2.
 * Banner and strip are native-ratio runs. They are not crops of the yuzu file.
 */
export const nanoBanana2Assets = {
  cherrySneakers: {
    id: "product",
    src: "/nano-banana-2/cherry-red-sneakers.webp",
    requestId: "task_01M34WWVFSPEC0X8MR405NV9HR",
    providerModel: "apimart/gemini-3.1-flash-image-preview",
    width: 1200,
    height: 896,
  },
  yuzuSparklingTea: {
    id: "beverage",
    src: "/home-capabilities/compare-nano-banana-2.webp",
    requestId: "task_01M16KSEQVS3NAVRJNR1VDASCM",
    providerModel: "apimart/gemini-3.1-flash-image-preview",
    width: 1200,
    height: 900,
  },
  synthDeskBanner: {
    id: "banner",
    src: "/nano-banana-2/synth-desk-banner.webp",
    requestId: "task_01M34X80Q6MV162CKH00A7J3Z5",
    providerModel: "apimart/gemini-3.1-flash-image-preview",
    width: 2064,
    height: 512,
  },
  sculpturalLampStrip: {
    id: "strip",
    src: "/nano-banana-2/sculptural-lamp-strip.webp",
    requestId: "task_01M34X9ZGJ4NS1JFZPYG66KQE1",
    providerModel: "apimart/gemini-3.1-flash-image-preview",
    width: 512,
    height: 2064,
  },
} as const;

/** Homepage yuzu still. One of the four evidence jobs, not a crop source. */
export const nanoBanana2Still = nanoBanana2Assets.yuzuSparklingTea;

/** Sibling still from the same homepage brief. This is GPT Image 2, not Nano Banana 2. */
export const nanoBanana2CompareSibling = {
  src: "/home-capabilities/compare-gpt-image-2.webp",
  requestId: "task_01M16KSEQPGF58BFZ969M3S0QF",
  providerModel: "apimart/gpt-image-2-official",
  width: 1024,
  height: 768,
} as const;

export type NanoBanana2AssetId = keyof typeof nanoBanana2Assets;
export type NanoBanana2ShowcaseId = (typeof nanoBanana2Assets)[NanoBanana2AssetId]["id"];
