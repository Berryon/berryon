import type { DeliverableSkillRegistration } from "./index";

const card = {
  generation: {
    operation: "image_generate",
    model: "seedream-5-lite",
    imageSize: "2K",
    framing: "fixed",
    aspectRatio: "3:4",
  } as const,
  finalPixels: { width: 1080, height: 1350 },
  composition: { template: "carousel", revision: "1" },
  plateReferences: "predecessor-plate" as const,
  dependsOn: ["cover"],
};
const design =
  "Compose one editorial illustration in the upper two thirds, with generous crop-safe margins. Leave the bottom third quiet for typesetting. Use {{swatch}} as an accent. Tell the story entirely through silhouettes, textured shapes and their shadows. Keep every surface unlettered and the lower field one uninterrupted color.";

export default {
  id: "social-carousel-pack",
  category: "social",
  title: "Social carousel",
  description:
    "Use for a multi-slide social carousel with a cover, ordered content cards and a closing call to action.",
  recommended: true,
  order: -3,
  cover: {
    assetKey: "/seedream-layerize/examples/creative-workspace/source.webp",
    alt: { en: "Creative workspace reference", "zh-CN": "创作桌面参考图" },
  },
  samples: [
    {
      kind: "output",
      slot: "cover",
      assetKey: "/skill-samples/cover.webp",
      alt: { en: "Cover", "zh-CN": "封面" },
    },
    {
      kind: "output",
      slot: "content",
      assetKey: "/skill-samples/remove.webp",
      alt: { en: "Clear the desk", "zh-CN": "移走闲置物" },
    },
    {
      kind: "output",
      slot: "content",
      assetKey: "/skill-samples/sort.webp",
      alt: { en: "Group by purpose", "zh-CN": "按用途分区" },
    },
    {
      kind: "output",
      slot: "content",
      assetKey: "/skill-samples/space.webp",
      alt: { en: "Make space", "zh-CN": "每天留白" },
    },
    {
      kind: "output",
      slot: "cta",
      assetKey: "/skill-samples/save.webp",
      alt: { en: "Closing slide", "zh-CN": "收藏引导" },
    },
    {
      kind: "output",
      slot: "cover",
      assetKey: "/skill-samples/carousel-zh.webp",
      alt: { en: "Chinese typography example", "zh-CN": "中文排版示例" },
    },
  ],
  instructions:
    "Default to five portrait 4:5 slides. Write one shared art direction and repeat it verbatim in EVERY prompt: same title position with numeric margins, high contrast type with a fixed weight and size relative to the canvas, illustration style, paper color and a flat brand HEX accent in the same shape, size and position. Keep texture off solid color areas. Vary the central illustration to show each point clearly. Use visibleCopy for the topic on the cover, one approved point per content card in order, and the approved CTA on the final slide. Suggest Save for later (收藏备用) if needed. No source image is required. Verify visual consistency before claiming a precise color match.",
  references: {},
  inputs: [
    {
      key: "topic",
      kind: "text",
      label: { en: "Topic", "zh-CN": "主题" },
      min: 1,
      max: 1,
      maxLength: 80,
    },
    {
      key: "points",
      kind: "text",
      label: { en: "Ordered point", "zh-CN": "要点" },
      min: 3,
      max: 3,
      maxLength: 80,
    },
    {
      key: "swatch",
      kind: "color",
      label: { en: "Brand HEX color", "zh-CN": "品牌 HEX 色值" },
      min: 1,
      max: 1,
    },
    {
      key: "cta",
      kind: "text",
      label: { en: "Call to action", "zh-CN": "行动号召" },
      defaultValue: { en: "Save for later", "zh-CN": "收藏备用" },
      min: 1,
      max: 1,
      maxLength: 60,
    },
  ],
  taskDraft: {
    revision: 1,
    template: {
      en: "Make a five-slide carousel about {{topic}}: cover, three content cards and a CTA. Points {{points.1}}, {{points.2}}, {{points.3}}. Brand color {{swatch}}. CTA: {{cta}}.",
      "zh-CN":
        "为{{topic}}做 5 页轮播：封面、3 张要点卡和行动页。要点：{{points.1}}、{{points.2}}、{{points.3}}。品牌色：{{swatch}}。行动号召：{{cta}}。",
    },
    placeholders: {
      topic: { en: "[topic]", "zh-CN": "[主题]" },
      points: { en: "[…]", "zh-CN": "[…]" },
      swatch: { en: "[choose]", "zh-CN": "[选择]" },
      cta: { en: "Save for later", "zh-CN": "收藏备用" },
    },
  },
  slots: [
    {
      ...card,
      key: "cover",
      name: { en: "Cover", "zh-CN": "封面" },
      count: 1,
      dependsOn: [],
      inputRoles: ["topic", "swatch"],
      promptTemplate: `Give {{topic}} one recognizable silhouette in the upper half. Let the illustration taper into a broad field of color beneath it for the headline. ${design}`,
    },
    {
      ...card,
      key: "content",
      name: { en: "Content card", "zh-CN": "要点卡" },
      count: 3,
      inputRoles: ["points.index", "swatch"],
      promptTemplate:
        "Illustrate this action: {{points.index}}. Match the reference cover's motif, medium and palette. " +
        design,
    },
    {
      ...card,
      key: "cta",
      name: { en: "Call to action", "zh-CN": "行动页" },
      count: 1,
      inputRoles: ["cta", "swatch"],
      promptTemplate:
        "Close the series with a single simplified echo of the cover motif and its palette. " +
        design,
    },
  ],
} satisfies DeliverableSkillRegistration;
