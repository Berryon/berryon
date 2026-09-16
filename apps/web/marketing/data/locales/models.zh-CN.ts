import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const zhModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "海报、商品图，以及可以复核的编辑",
    description:
      "OpenAI GPT Image 2 接受文字与图片输入，用于生成和编辑图片。适合商业静物、海报和爆炸图——生成后请逐字校对。",
    bestFor: ["商业商品静物", "海报与社交画幅", "爆炸图与标注稿", "参考图编辑"],
    seo: {
      title: "GPT Image 2 生成器：海报、商品图与图片编辑 | Berryon",
      description:
        "用 OpenAI GPT Image 2 生成并编辑图片。查看真实商品图、海报和爆炸图，再在本页试生成一张 medium 质量图片。文字必须校对。",
    },
  },
  "nano-banana-2": {
    title: "面向快速图片迭代的 Nano Banana 2",
    description: "Nano Banana 2 适合快速单图探索、更广画幅测试，以及需要先快速判断的视觉方向。",
    bestFor: ["快速单图提示词测试", "时尚、商品和社交视觉变体", "宽幅与竖幅画幅实验"],
    seo: {
      title: "Nano Banana 2 图片生成器 | Berryon",
      description:
        "查看 Nano Banana 2 的优势、限制、画幅支持、外部参考和商品、时尚、社交视觉提示词。",
    },
  },
  "seedance-2-0": {
    title: "面向 AI 视频生成的 Seedance 2.0",
    description: "Seedance 2.0 适合短视频动效测试，重点是镜头运动、参考帧稳定、节奏和多镜头方向。",
    bestFor: ["电影感图生视频测试", "商品动效短片", "编辑和活动视频研究"],
    seo: {
      title: "Seedance 2.0 AI 视频生成器 | Berryon",
      description: "查看 Seedance 2.0 的优势、限制、官方参考和图生视频提示词示例。",
    },
  },
};
