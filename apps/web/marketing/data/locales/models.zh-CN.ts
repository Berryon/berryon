import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  limits?: MarketingModelPage["limits"];
  practicalNotes?: MarketingModelPage["practicalNotes"];
  referenceLinks?: MarketingModelPage["referenceLinks"];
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
    title: "商品静帧、原生条幅和长条",
    description:
      "每次请求一张图，包含原生 4:1 条幅和 1:4 长条。先看四张香蕉2成片，再试你自己的方向。",
    bestFor: ["商品和饮料静帧", "原生 4:1 条幅与 1:4 长条", "快速单图方向确认"],
    practicalNotes: [
      {
        title: "先看一张，再决定",
        body: "登记路由每次请求返回一张图。适合在继续修改之前判断方向。",
      },
      {
        title: "很宽和很高的画幅都能请求",
        body: "包含 1:4、4:1、1:8、8:1，以及常见社媒比例。",
      },
    ],
    limits: [
      {
        title: "不是批量生成器",
        body: "需要另一张图时再请求一次。这条路由不会一次返回一组。",
      },
      {
        title: "不是去背景",
        body: "去背景是单独的工具，不是香蕉2的能力。",
      },
    ],
    referenceLinks: [
      {
        source: "Google",
        title: "Nano Banana 2 发布文章",
        href: "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
        note: "Google 的文章。香蕉2是 Gemini 3.1 Flash Image 的社区叫法。",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image 模型页",
        href: "https://deepmind.google/models/gemini-image/flash/",
        note: "DeepMind 上这个 Flash 图像模型的页面。",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image 模型卡",
        href: "https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-1-Flash-Image-Model-Card.pdf",
        note: "评估与安全背景的模型卡。",
      },
      {
        source: "Reddit",
        title: "社区讨论",
        href: "https://www.reddit.com/r/Bard/comments/1rea45x/nano_banana_2_is_real_gemini_31_flash_image_just/",
        note: "关于上线的社区讨论，不是 Berryon 的结果。",
      },
    ],
    faqs: [
      {
        question: "什么时候用香蕉2？",
        answer: "适合快速确认一张图的方向，尤其是条幅、长条和其他非常规画幅。",
      },
      {
        question: "它会批量生成吗？",
        answer: "不会。登记路由每次请求返回一张图。还要一张就再跑一次。",
      },
      {
        question: "香蕉2能去背景吗？",
        answer: "不能。去背景是单独的工具。",
      },
    ],
    seo: {
      title: "香蕉2 图片生成器：商品、条幅与长条 | Berryon",
      description:
        "用香蕉2（Gemini 3.1 Flash Image）每次生成一张图。看商品静帧、柚子气泡茶、原生 4:1 条幅和原生 1:4 长条。",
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
