import type { DeliverableSkillRegistration } from "./index";

const substrate = {
  count: 1,
  generation: {
    operation: "image_generate",
    model: "seedream-5-lite",
    imageSize: "2K",
    framing: "fixed",
    aspectRatio: "1:1",
  } as const,
  finalPixels: { width: 1600, height: 1600 },
  inputRoles: ["logo"],
  plateReferences: "none" as const,
  dependsOn: [],
};
const lighting =
  "Soft studio light, neutral background, camera level and square to the front face. Show the whole object in silhouette against the sweep. The front is a continuous expanse of plain, unprinted material.";

export default {
  id: "brand-merch-mockups",
  category: "brand",
  title: "Brand merch mockups",
  description: "Three front-facing mockups printed with the original transparent logo.",
  recommended: true,
  order: -2,
  cover: {
    assetKey: "/logo-generator/knot.webp",
    alt: { en: "Logo design reference", "zh-CN": "标志设计参考图" },
  },
  samples: [],
  instructions:
    "Use the original transparent PNG independently on each of the three blank surfaces. Preserve the entire mark, orientation, aspect ratio and colors.",
  references: {},
  inputs: [
    {
      key: "logo",
      kind: "image",
      label: { en: "Transparent PNG logo", "zh-CN": "透明 PNG 标志" },
      min: 1,
      max: 1,
      mediaTypes: ["image/png"],
    },
  ],
  taskDraft: {
    revision: 1,
    template: {
      en: "Show my logo {{logo}} on three mockups: a tote, a mug and a packaging box.",
      "zh-CN": "用这个 Logo {{logo}} 做 3 张周边提案：帆布包、马克杯、包装盒各一张。",
    },
    placeholders: { logo: { en: "[add]", "zh-CN": "[添加]" } },
  },
  slots: [
    {
      ...substrate,
      key: "tote",
      name: { en: "Canvas tote", "zh-CN": "帆布包" },
      composition: { template: "print-tote", revision: "1" },
      promptTemplate:
        "A single ivory canvas tote bag hangs upright by two long loop handles. Woven cotton, stitched side seams and a soft folded bottom outline the flat bag body. Keep the rectangle from 32% to 68% across and 41% to 70% down entirely on flat front fabric. " +
        lighting,
    },
    {
      ...substrate,
      key: "mug",
      name: { en: "Ceramic mug", "zh-CN": "马克杯" },
      composition: { template: "print-mug", revision: "2" },
      promptTemplate:
        "A single white ceramic coffee mug stands upright, its oval open rim visible and its curved loop handle silhouetted on the right. Keep the rectangle from 37% to 59% across and 40% to 63% down entirely within the front-facing wall. " +
        lighting,
    },
    {
      ...substrate,
      key: "box",
      name: { en: "Packaging box", "zh-CN": "包装盒" },
      composition: { template: "print-box", revision: "1" },
      promptTemplate:
        "A single closed cream paperboard packaging box stands upright, its folded lid above a broad blank front panel. Keep the rectangle from 27% to 73% across and 37% to 62% down entirely on that panel. " +
        lighting,
    },
  ],
} satisfies DeliverableSkillRegistration;
