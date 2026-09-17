import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const zhModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "海报、商品图，以及可以复核的编辑",
    description:
      "OpenAI GPT Image 2 接受文字与图片输入，用于生成和编辑图片。适合商业静物、海报和爆炸图——生成后请逐字校对。",
    bestFor: ["商业商品静物", "海报与社交画幅", "爆炸图与标注稿", "参考图编辑"],
    faqs: [
      {
        question: "GPT Image 2 能直接生成最终排版吗？",
        answer: "它能生成可用文字，但交付前仍应逐字校对，并重建关键排版。",
      },
      {
        question: "实际工作流是什么？",
        answer: "先写生产简报，少量生成并检查构图和文字，再把选中的结果带入画布。",
      },
    ],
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
    faqs: [
      {
        question: "什么时候适合用 Nano Banana 2？",
        answer: "适合快速判断单图方向，尤其是测试非常宽或非常高的画幅。",
      },
      { question: "它会批量生成吗？", answer: "当前路由每次返回一张，需要多张变体时请重复运行。" },
    ],
    seo: {
      title: "Nano Banana 2 图片生成器 | Berryon",
      description:
        "查看 Nano Banana 2 的优势、限制、画幅支持、外部参考和商品、时尚、社交视觉提示词。",
    },
  },
  "seedance-2-0": {
    title: "用 Seedance 2.0 做镜头运动短片测试",
    description:
      "两段真实的 15 秒 Seedance 2.0 成片：室内排球回合，以及陶艺工坊一镜。先看镜头运动、主体稳定和节奏，再打开画布用 2.0 或 2.0 Fast。",
    bestFor: ["短镜头运动测试", "商品与纪实短片", "15 秒 720p 动效研究"],
    faqs: [
      {
        question: "Seedance 2.0 示例能证明什么？",
        answer: "它们是真实的 15 秒、720p、16:9 成片，可观察镜头运动、主体稳定、节奏和声音。",
      },
      {
        question: "Seedance 2.0 适合生成静态图吗？",
        answer: "不适合。先用图片模型确定视觉方向，再用 Seedance 测试运动。",
      },
    ],
    seo: {
      title: "Seedance 2.0：15 秒镜头运动与商品短片 | Berryon",
      description:
        "先看真实 Seedance 2.0 成片：室内排球与陶艺工坊，15 秒 720p 16:9。再在画布启动 2.0 / 2.0 Fast，或用同提示词对比 Seedance 2.5。",
    },
  },
};
