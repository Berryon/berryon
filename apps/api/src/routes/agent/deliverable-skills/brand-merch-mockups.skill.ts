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
  description:
    "Use for branded merchandise mockups from a logo, such as a tote, mug and packaging box.",
  recommended: true,
  order: -2,
  cover: {
    assetKey: "/logo-generator/knot.webp",
    alt: { en: "Logo design reference", "zh-CN": "标志设计参考图" },
  },
  samples: [
    {
      kind: "output",
      slot: "tote",
      assetKey: "/skill-samples/tote.webp",
      alt: { en: "Canvas tote", "zh-CN": "帆布包" },
    },
    {
      kind: "output",
      slot: "mug",
      assetKey: "/skill-samples/mug.webp",
      alt: { en: "Ceramic mug", "zh-CN": "马克杯" },
    },
    {
      kind: "output",
      slot: "box",
      assetKey: "/skill-samples/box.webp",
      alt: { en: "Packaging box", "zh-CN": "包装盒" },
    },
  ],
  instructions:
    "Default to three square studio mockups. The original logo is composited at the IMAGE center after generation. Use exactLogo with the same transparent logo referenceId, anchor center, marginFraction 0, choose widthFraction relative to the full frame so the entire mark, including its height, fits the printable area with breathing room. Start near 0.17 for roughly square marks and reduce for tall marks or narrow surfaces. Omit the logo from referenceIds. Describe only the plain unprinted object. Repeat this framing in every prompt: tightly framed straight-on eye-level catalog photograph, broad flat blank front surface fills the central third of the frame, edges and seams well outside that area, consistent soft light. Tote: short handles folded back behind the bag, front fabric centered. Mug: center the body, right handle to one side. Box: upright closed carton, wide front face parallel to the camera, no overhead or three-quarter view, lid seam near the top. Check placement before calling it print-ready.",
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
