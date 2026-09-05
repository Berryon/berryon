import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const zhModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "面向创意生产的 GPT Image 2",
    description:
      "GPT Image 2 接受文字与图片输入，用于生成和编辑图片。它值得用来尝试 Campaign 方向、结构化视觉草稿、参考图编辑和仍会经过人工复核的社媒创意。",
    bestFor: ["Campaign 与广告方向探索", "信息图与图解草稿", "参考图编辑", "社媒格式测试"],
    seo: {
      title: "GPT Image 2 生成器、用途与限制 | Berryon",
      description:
        "了解 GPT Image 2 是什么、OpenAI 公开了什么、适合哪些生产任务、有哪些限制，并在 Berryon 试生成一张图片。",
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
