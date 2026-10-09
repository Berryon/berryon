/**
 * ByteDance official Seedream 5.0 Lite stills from
 * https://seed.bytedance.com/en/seedream5_0_lite
 * These are not Berryon runs. Swap them for files from
 * apps/api/scripts/generate-seedream-5-lite-proofs.ts after APIMart + R2 publish.
 * Signed URLs expire 2036-02-07 (x-expires=2085999508) and send Access-Control-Allow-Origin: *.
 * A non-ByteDance Referer gets HTTP 403, so the page sets referrerPolicy="no-referrer".
 */
const official = {
  mindmap:
    "https://p3-magicarena-online-sign.byteimg.com/dp-prompt/evaluation/images/%E7%94%9F%E6%88%90%E7%BB%93%E6%9E%9C1/b6b7979e05ad11f19e281ec899fb5ef5~tplv-d77oumduh0-watermark_ai_compression.webp?rk3s=a5b7ebca&x-expires=2085999508&x-signature=7bE5GmuJTlEWapiGNf1CiwBP1Dk%3D",
  slide:
    "https://p3-magicarena-online-sign.byteimg.com/dp-prompt/evaluation/images/%E7%94%9F%E6%88%90%E7%BB%93%E6%9E%9C1/b6cac43b05ad11f19e281ec899fb5ef5~tplv-d77oumduh0-watermark_ai_compression.webp?rk3s=a5b7ebca&x-expires=2085999508&x-signature=J7SzSX8RX9wNl%2FOs%2FSzYV74xRak%3D",
  photo:
    "https://p3-magicarena-online-sign.byteimg.com/dp-prompt/evaluation/images/%E7%94%9F%E6%88%90%E7%BB%93%E6%9E%9C1/b6b653ff05ad11f19e281ec899fb5ef5~tplv-d77oumduh0-watermark_ai_compression.webp?rk3s=a5b7ebca&x-expires=2085999508&x-signature=qUWMAx31VPSF5jX9bEUTjYH4hM8%3D",
  marked:
    "https://p3-magicarena-online-sign.byteimg.com/dp-prompt/evaluation/images/%E8%BE%93%E5%85%A5%E5%9B%BE1/b6f5ab0a05ad11f19e281ec899fb5ef5~tplv-d77oumduh0-watermark_ai_compression.webp?rk3s=a5b7ebca&x-expires=2085999508&x-signature=lDM319F0q9Fz7p9vfHFKFGBntP0%3D",
  edit: "https://p3-magicarena-online-sign.byteimg.com/dp-prompt/evaluation/images/%E7%94%9F%E6%88%90%E7%BB%93%E6%9E%9C1/b6b5882f05ad11f19e281ec899fb5ef5~tplv-d77oumduh0-watermark_ai_compression.webp?rk3s=a5b7ebca&x-expires=2085999508&x-signature=ehihFx7SaGOB%2FsXkRcZgfWbiidE%3D",
} as const;

export const seedream5LiteAssets = {
  mindmap: {
    id: "mindmap",
    src: official.mindmap,
    width: 3072,
    height: 3072,
    official: true,
  },
  slide: {
    id: "slide",
    src: official.slide,
    width: 1536,
    height: 2720,
    official: true,
  },
  photo: {
    id: "photo",
    src: official.photo,
    width: 4800,
    height: 1920,
    official: true,
  },
  marked: {
    id: "marked",
    src: official.marked,
    width: 2304,
    height: 1728,
    official: true,
  },
  edit: {
    id: "edit",
    src: official.edit,
    width: 2848,
    height: 1600,
    official: true,
  },
} as const;

export const seedream5LiteOg = seedream5LiteAssets.mindmap;

export const seedream5LiteEditSteps = [
  seedream5LiteAssets.marked,
  seedream5LiteAssets.edit,
] as const;

export type Seedream5LiteShowcaseId = "mindmap" | "slide" | "photo" | "edit";
