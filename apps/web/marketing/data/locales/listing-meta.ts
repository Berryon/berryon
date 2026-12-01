export const productListingMeta = {
  en: {
    title: "Berryon — AI Canvas & Design Agent",
    description:
      "Berryon is an AI creative canvas for images and video — styles, model landers, scribble-to-image, plus an Agent that picks skills and runs multi-step creation.",
    socialDescription: "AI canvas + Agent for image/video. Prompt or skill → still/clip.",
  },
  "zh-CN": {
    title: "Berryon｜AI 创作画布与设计 Agent",
    description:
      "Berryon 是面向图片和视频的 AI 创作画布——风格页、模型落地页、涂鸦成图，再加上会挑选技能、跑完多步创作的 Agent。",
    socialDescription: "AI 画布 + Agent，做图片和视频。提示词或技能，生成图片或短片。",
  },
} as const;

export function listingSocialDescription(seo: {
  description: string;
  socialDescription?: string;
}): string {
  return seo.socialDescription ?? seo.description;
}
