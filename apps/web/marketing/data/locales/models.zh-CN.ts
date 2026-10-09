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
    title: "商品静物、海报和爆炸图",
    description:
      "腕表商品图、桌面静物、球鞋爆炸图、港湾海报，四张 GPT Image 2 实测都在本页。可在此试一张，文字请逐字校对。",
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
      title: "GPT Image 2：真实静物与海报，本页可试 | Berryon",
      description:
        "商品静物、海报和爆炸图，均为 GPT Image 2 实测。本页可看四张示例并试生成一张，文字请逐字校对。",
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
  "seedream-5-lite": {
    title: "版式、多语言文字与草图标注",
    description:
      "工作室开业思维导图、四种语言的港湾设计周海报、车间人像，以及用红笔标注改过的书桌。四张都是 Seedream 5.0 Lite 的成片。",
    bestFor: ["高密度版式与思维导图", "多语言海报", "写实人像", "草图引导编辑"],
    practicalNotes: [
      {
        title: "把文字写进提示词",
        body: "在 Berryon 上，Seedream 5.0 Lite 不会联网查资料。标签自己提供，再校对成图。",
      },
      {
        title: "写明每一行用哪种文字",
        body: "韩文行只能用谚文。没写明之前，汉字会混进那一行。",
      },
    ],
    limits: [
      {
        title: "每次最多四张，2K 或 3K",
        body: "Berryon 每次最多返回四张，可选 2K 或 3K。本页试玩只返回一张。",
      },
      {
        title: "图层是 Pro 的工具",
        body: "Lite 不返回图层。需要拆层时用 Seedream 5.0 Pro 的图层工具。",
      },
    ],
    referenceLinks: [
      {
        source: "字节跳动 Seed",
        title: "Seedream 5.0 Lite",
        href: "https://seed.bytedance.com/en/seedream5_0_lite",
        note: "官方模型页：版式、多语言文字、摄影、标注编辑。",
      },
      {
        source: "字节跳动 Seed",
        title: "Seedream 5.0 Lite 介绍",
        href: "https://seed.bytedance.com/en/blog/deeper-thinking-more-accurate-generation-introducing-seedream-5-0-lite",
        note: "模型发布说明。",
      },
    ],
    faqs: [
      {
        question: "Berryon 上的 Seedream 5.0 Lite 能设什么？",
        answer:
          "2K 和 3K，每次最多四张，画幅为 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。需要登录，每次生成消耗积分。这里不提供实时联网检索。",
      },
      {
        question: "这页上的图是 Berryon 生成的吗？",
        answer: "是。它们在 Berryon 上通过产品同一条 Seedream 5.0 Lite APIMart 路由生成。",
      },
      {
        question: "Lite 会返回图层吗？",
        answer: "不会。图层分离是 Seedream 5.0 Pro 的工具。",
      },
      {
        question: "它会替图表或多语言行查资料吗？",
        answer: "不会。把文字写进提示词，写明每一行的文字种类，再校对成图。韩文行只用谚文。",
      },
    ],
    seo: {
      title: "Seedream 5.0 Lite：版式、多语言文字与草图标注 | Berryon",
      description:
        "在 Berryon 画布里用 Seedream 5.0 Lite：版式、多语言文字和草图标注，2K 或 3K，每次最多四张。图片是 Berryon 成片。需要登录并消耗积分。",
    },
  },
  "seedream-5-pro": {
    title: "信息图、多语言海报与草图标注编辑",
    description:
      "咖啡信息图、四种语言的电影节海报、黎明街头人像，以及用红笔标注改过的客厅。四张都是 Seedream 5.0 Pro 的成片。",
    bestFor: ["高密度信息图", "草图引导编辑", "写实人像", "多语言海报"],
    practicalNotes: [
      {
        title: "把事实写进提示词",
        body: "Seedream 5.0 Pro 不会联网查资料。标签和数字自己提供，再校对成图。",
      },
      {
        title: "写明每一行用哪种文字",
        body: "韩文行只能用谚文。没写明之前，汉字会混进那一行。",
      },
    ],
    limits: [
      {
        title: "每次一张，1K 或 2K",
        body: "Berryon 每次返回一张图，可选 1K 或 2K，最多 10 张参考图。",
      },
      {
        title: "图层是另一个工具",
        body: "生图不返回图层。需要拆层时用 Seedream 5.0 Pro 的图层工具。",
      },
    ],
    referenceLinks: [
      {
        source: "字节跳动 Seed",
        title: "Seedream 5.0 Pro",
        href: "https://seed.bytedance.com/en/seedream5_0_pro",
        note: "官方模型页：信息图、空间编辑、摄影细节、多语言文字。",
      },
      {
        source: "字节跳动 Seed",
        title: "Seedream 5.0 Pro 介绍",
        href: "https://seed.bytedance.com/en/blog/beyond-generation-it-understands-design-introducing-seedream-5-0-pro",
        note: "模型发布说明。",
      },
    ],
    faqs: [
      {
        question: "Berryon 上的 Seedream 5.0 Pro 能设什么？",
        answer:
          "1K 和 2K，每次一张，最多 10 张参考图，画幅为 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。需要登录，每次生成消耗积分。",
      },
      {
        question: "生成会返回图层吗？",
        answer: "不会。客厅那张回来的是一张图。图层分离是 Berryon 的另一个工具。",
      },
      {
        question: "多语言海报怎样才不会串字？",
        answer:
          "写明每一行用哪种文字。电影节海报第一次把汉字混进了韩文行，提示词写明只用谚文之后才对。每一行都要核对。",
      },
      {
        question: "它会替信息图查资料吗？",
        answer: "不会。把标签和数字写进提示词，再校对结果。",
      },
    ],
    seo: {
      title: "Seedream 5.0 Pro：信息图、多语言海报与草图标注编辑 | Berryon",
      description:
        "在 Berryon 画布里用 Seedream 5.0 Pro 做图像生成与编辑：信息图、多语言海报、写实人像和草图标注。需要登录并消耗积分。",
    },
  },
  "seedance-2-0": {
    title: "Seedance 2.0 真实成片：排球与陶艺",
    description:
      "两段真实的 15 秒 Seedance 2.0 成片：室内排球回合，以及陶艺工坊一镜，720p 16:9。看完可在本页画布启动 2.0 或 2.0 Fast。",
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
      title: "Seedance 2.0：真实 15 秒成片，本页可试 | Berryon",
      description:
        "室内排球回合与陶艺工坊，两段真实 Seedance 2.0 成片：15 秒、720p、16:9。本页可在画布启动 2.0 或 2.0 Fast。",
    },
  },
};
