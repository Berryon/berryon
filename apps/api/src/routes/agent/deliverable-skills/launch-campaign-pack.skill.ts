import type { DeliverableSkillRegistration } from "./index";

const generation = {
  operation: "image_generate",
  model: "seedream-5-lite",
  imageSize: "2K",
  framing: "fixed",
} as const;
const format = {
  count: 1,
  inputRoles: ["visual", "copy", "date"],
  plateReferences: "source" as const,
  dependsOn: ["poster"],
  composition: { template: "campaign", revision: "1" },
};
const plate =
  "Make an empty sheet of matte paper in two muted tones sampled from the reference. Let soft side light roll from one tone to the other across the sheet. The original artwork and copy will be mounted separately.";
const visual = {
  assetKey: "/image-to-prompt/poster-source.webp",
  alt: { en: "Source geometric poster artwork", "zh-CN": "几何海报主视觉原图" },
};

export default {
  id: "launch-campaign-pack",
  category: "campaign",
  title: "Launch campaign pack",
  description:
    "Use to adapt one launch campaign across a poster, homepage banner and vertical story with shared visuals, copy and date.",
  recommended: true,
  order: -1,
  cover: visual,
  samples: [
    {
      kind: "output",
      slot: "poster",
      assetKey: "/skill-samples/poster.webp",
      alt: { en: "Exhibition poster", "zh-CN": "展览海报" },
    },
    {
      kind: "output",
      slot: "banner",
      assetKey: "/skill-samples/banner.webp",
      alt: { en: "Website banner", "zh-CN": "官网横幅" },
    },
    {
      kind: "output",
      slot: "story",
      assetKey: "/skill-samples/story.webp",
      alt: { en: "Vertical story", "zh-CN": "竖版故事图" },
    },
    {
      kind: "output",
      slot: "poster",
      assetKey: "/skill-samples/poster-zh.webp",
      alt: { en: "Chinese poster example", "zh-CN": "中文海报示例" },
    },
    { ...visual, kind: "input", slot: "poster" },
  ],
  instructions:
    "Use the same key visual referenceId in referenceIds for every format. Recompose the full visual for a 3:4 poster, a 16:9 homepage banner and a 9:16 story. Put the identical approved copy and display date in visibleCopy on each, keeping all text inside safe margins. Treat an explicit list of the only allowed copy as final. Omit all other wording and do not ask about optional additions. Repeat placement and typography constraints in every prompt.",
  references: {},
  inputs: [
    {
      key: "visual",
      kind: "image",
      label: { en: "Key visual", "zh-CN": "主视觉" },
      min: 1,
      max: 1,
      mediaTypes: ["image/png", "image/jpeg", "image/webp"],
    },
    {
      key: "copy",
      kind: "text",
      label: { en: "Approved copy", "zh-CN": "活动文案" },
      min: 1,
      max: 1,
      maxLength: 80,
    },
    // Preserve the approved display string, including Chinese date units, in every export.
    {
      key: "date",
      kind: "text",
      label: { en: "Event date as printed", "zh-CN": "活动日期原文" },
      min: 1,
      max: 1,
      maxLength: 40,
    },
  ],
  taskDraft: {
    revision: 1,
    template: {
      en: "Make a launch poster, homepage banner and vertical story using {{visual}} and {{copy}}. Event date {{date}}.",
      "zh-CN": "用{{visual}}和{{copy}}做发布海报、首页横幅、竖版故事图各一张。日期：{{date}}。",
    },
    placeholders: {
      visual: { en: "[key visual]", "zh-CN": "[主视觉]" },
      copy: { en: "[copy]", "zh-CN": "[活动文案]" },
      date: { en: "[enter]", "zh-CN": "[填写]" },
    },
  },
  slots: [
    {
      ...format,
      key: "poster",
      composition: { template: "campaign", revision: "2" },
      name: { en: "Launch poster", "zh-CN": "发布海报" },
      dependsOn: [],
      generation: { ...generation, aspectRatio: "3:4" },
      finalPixels: { width: 1200, height: 1600 },
      promptTemplate: `Design a portrait poster backplate. ${plate}`,
    },
    {
      ...format,
      key: "banner",
      name: { en: "Homepage banner", "zh-CN": "首页横幅" },
      generation: { ...generation, aspectRatio: "16:9" },
      finalPixels: { width: 1920, height: 1080 },
      promptTemplate:
        "Extend the poster palette into a wide horizontal field, keeping detail at the lateral edges. " +
        plate,
    },
    {
      ...format,
      key: "story",
      name: { en: "Vertical story", "zh-CN": "竖版故事图" },
      generation: { ...generation, aspectRatio: "9:16" },
      finalPixels: { width: 1080, height: 1920 },
      promptTemplate:
        "Develop a tall vertical companion to the poster with a quiet center and a gentle vertical color transition. " +
        plate,
    },
  ],
} satisfies DeliverableSkillRegistration;
