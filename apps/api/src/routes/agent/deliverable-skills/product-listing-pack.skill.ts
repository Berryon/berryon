import type { DeliverableSkillRegistration } from "./index";

const scene = {
  count: 1,
  generation: {
    operation: "image_generate",
    model: "seedream-5-lite",
    imageSize: "2K",
    framing: "fixed",
    aspectRatio: "1:1",
  } as const,
  finalPixels: { width: 1600, height: 1600 },
  dependsOn: ["hero"],
  plateReferences: "none" as const,
  inputRoles: [],
  composition: { template: "product-scene", revision: "1" },
};
const emptySet =
  "Photograph the empty set at countertop height. Keep the middle open and the supporting surface continuous across the lower half.";
const photo = {
  assetKey: "/guides/skincare-packaging-design/product-hero.webp",
  alt: { en: "Source photograph of the blue MELT tins", "zh-CN": "蓝色 MELT 小罐的产品原图" },
};

export default {
  id: "product-listing-pack",
  category: "ecommerce",
  title: "Product listing pack",
  description:
    "Use for a coordinated ecommerce product listing set with a hero, lifestyle scenes and selling-point graphics.",
  recommended: true,
  order: -4,
  cover: photo,
  samples: [
    {
      kind: "output",
      slot: "hero",
      assetKey: "/skill-samples/hero.webp",
      alt: { en: "Product hero", "zh-CN": "商品主图" },
    },
    {
      kind: "output",
      slot: "daylight",
      assetKey: "/skill-samples/bath.webp",
      alt: { en: "Window light", "zh-CN": "窗边场景" },
    },
    {
      kind: "output",
      slot: "stone",
      assetKey: "/skill-samples/travel.webp",
      alt: { en: "Travel kit", "zh-CN": "旅行场景" },
    },
    {
      kind: "output",
      slot: "claim",
      assetKey: "/skill-samples/solid.webp",
      alt: { en: "Balm texture", "zh-CN": "膏体质地" },
    },
    {
      kind: "output",
      slot: "claim",
      assetKey: "/skill-samples/lid.webp",
      alt: { en: "Screw cap", "zh-CN": "旋盖设计" },
    },
    {
      kind: "output",
      slot: "claim",
      assetKey: "/skill-samples/claim-zh.webp",
      alt: { en: "Chinese callout example", "zh-CN": "中文卖点图示例" },
    },
    { ...photo, kind: "input", slot: "hero" },
  ],
  instructions:
    "Default to five square images: a white hero, two lifestyle scenes and two selling-point graphics. Use the same product photo in referenceIds on every call. Explicitly describe the count, arrangement, open/closed state, shape, material and original label of all products in EVERY prompt, including both graphics. Preserve the entire set even when emphasizing one detail. Distinguish complete products from detached parts and accessories when counting units. Repeat the same grid, font weight, type size, color, placement and lighting in both graphics. Put only the respective approved phrase in visibleCopy, in order. Do not add claims.",
  references: {},
  inputs: [
    {
      key: "photo",
      kind: "image",
      label: { en: "Product photo", "zh-CN": "产品照" },
      min: 1,
      max: 1,
      mediaTypes: ["image/png", "image/jpeg", "image/webp"],
    },
    {
      key: "points",
      kind: "text",
      label: { en: "Selling point", "zh-CN": "卖点" },
      min: 2,
      max: 2,
      maxLength: 80,
      distinct: true,
    },
  ],
  taskDraft: {
    revision: 1,
    template: {
      en: "Make five listing images for this product: one white-background hero, two lifestyle scenes and one graphic per selling point. Product photo {{photo}}. Selling points {{points.1}} and {{points.2}}.",
      "zh-CN":
        "为这款产品做一套上架图：白底主图 1 张、场景图 2 张、卖点图 2 张。产品照：{{photo}}。卖点 1：{{points.1}}。卖点 2：{{points.2}}。",
    },
    placeholders: {
      photo: { en: "[add]", "zh-CN": "[添加]" },
      points: { en: "[…]", "zh-CN": "[…]" },
    },
  },
  slots: [
    {
      key: "hero",
      name: { en: "White-background hero", "zh-CN": "白底主图" },
      count: 1,
      generation: { operation: "image_background_remove" },
      inputRoles: ["photo"],
      dependsOn: [],
      promptTemplate: "",
      finalPixels: { width: 1600, height: 1600 },
      composition: { template: "cutout-white", revision: "1" },
    },
    {
      ...scene,
      key: "daylight",
      name: { en: "Window-side scene", "zh-CN": "窗边场景" },
      promptTemplate:
        "An open casement window fills the upper left, with a visible sill, white mullions and leafy daylight beyond. Sunlight casts the mullion shadows across an empty oak worktop. " +
        emptySet,
    },
    {
      ...scene,
      key: "stone",
      name: { en: "Stone shelf scene", "zh-CN": "石台场景" },
      promptTemplate:
        "An empty charcoal slate slab spans the frame. Its thick chipped front edge and pale mineral veins catch low side light against a rough quarry-stone wall. " +
        emptySet,
    },
    {
      ...scene,
      key: "claim",
      name: { en: "Selling point", "zh-CN": "卖点图" },
      count: 2,
      inputRoles: ["points.index"],
      composition: { template: "product-claim", revision: "1" },
      promptTemplate:
        "Photograph an empty matte studio sweep. Let soft side light grade gently across the upper field and keep the lower third an uninterrupted tone.",
    },
  ],
} satisfies DeliverableSkillRegistration;
