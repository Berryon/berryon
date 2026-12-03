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
  inputRoles: [],
  composition: { template: "product-scene", revision: "1" },
};
const emptySet =
  "Photograph only the empty setting. Use the reference to match light direction and product scale. Leave clear central space and a level support plane near the bottom for the original product. Exclude products, lettering, logos and packaging.";
const photo = {
  assetKey: "/guides/skincare-packaging-design/product-hero.webp",
  alt: { en: "Source photograph of the blue MELT tins", "zh-CN": "蓝色 MELT 小罐的产品原图" },
};

export default {
  id: "product-listing-pack",
  category: "ecommerce",
  title: "Product listing pack",
  description:
    "Five square listing images made from one product photo and two approved selling points.",
  recommended: true,
  order: -4,
  cover: photo,
  samples: [{ ...photo, kind: "input", slot: "hero" }],
  instructions:
    "Use one opaque product photo. Extract the actual product once. Reuse its saved cutout for each setting and claim. Keep both selling points verbatim and in order.",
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
        "Soft window light across a pale oak worktop. A linen curtain just enters the far edge. " +
        emptySet,
    },
    {
      ...scene,
      key: "stone",
      name: { en: "Stone shelf scene", "zh-CN": "石台场景" },
      promptTemplate:
        "A honed slate display shelf against warm plaster, with grazing side light and soft shade. " +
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
        "Make a text-free matte studio backplate, taking color cues from the reference packaging. Reserve the upper center for an original cutout and lower third for typesetting. Approved message for mood only: {{points.index}}. No product, text, logo, or lettering on the plate.",
    },
  ],
} satisfies DeliverableSkillRegistration;
