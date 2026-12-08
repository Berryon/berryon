import { MARKETING_BILLING } from "../../lib/format-usd";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  proofs?: Array<{ id: string; title: string; caption: string }>;
  limits?: MarketingModelPage["limits"];
  practicalNotes?: MarketingModelPage["practicalNotes"];
  referenceLinks?: MarketingModelPage["referenceLinks"];
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const zhModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "生成写实广告静帧",
    description: "用制作简报生成写实画册静帧。在 Berryon 上生成一张，再校对结果。",
    bestFor: [
      "写实广告与画册静帧",
      "制作 brief 提示词",
      "画布上的参考图编辑",
      "仍需校对的画面文字",
    ],
    practicalNotes: [
      {
        title: "把提示词写成制作 brief",
        body: "写明交付物、主体、光线、画幅，以及什么不能入画。本页卡片上的文字就是生成那些静帧的 brief。",
      },
      {
        title: "生成的文字只是草稿",
        body: "OpenAI 写过文字渲染有改进，但位置和清晰度仍会失败。逐字校对，并重做最终排版。",
      },
      {
        title: "本页和画布不是同一条路径",
        body: "本页每次一张，六个常用画幅，默认中等质量。参考图编辑、最多四张和符合规则的自定义尺寸在画布里。",
      },
    ],
    limits: [
      {
        title: "逐字校对",
        body: "画面里的文字可能拼错或漂移。法律文案、价格和最终排版应重新制作。",
      },
      {
        title: "下一张可能不一样",
        body: "人物、衣服和小标记会在多次生成之间变化。逐张比较。",
      },
      {
        title: "画质决定价格",
        body: `本页低质量一张是 ${PRICES.gptImage2Low}，中等质量是 ${PRICES.gptImage2Medium}，高质量是 ${PRICES.gptImage2High}，随画幅而定。价格是供应商的公开标价，运行前会显示。`,
      },
      {
        title: "精确几何交给别的工具",
        body: "遮罩、图纸和生产尺寸在这里只是引导。像素必须符合规格时，用确定性工具。",
      },
    ],
    faqs: [
      {
        question: "GPT Image 2 一张要多少钱？",
        answer: `低质量是 ${PRICES.gptImage2Low}，中等质量是 ${PRICES.gptImage2Medium}，高质量是 ${PRICES.gptImage2High}，随画幅而定。新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。`,
      },
      {
        question: "GPT Image 2 提示词要写什么？",
        answer:
          "写明交付物、主体、光线、画幅，以及什么不能入画。本页卡片就是生成那些静帧的提示词。复制一条，再改主体。画面里的文字要校对。",
      },
      {
        question: "Berryon 出售 GPT Image 2 API 吗？",
        answer:
          "不出售。OpenAI 文档里有 GPT Image 2 的 API。Berryon 不提供 API 访问。在本页或画布里生成。",
      },
      {
        question: "GPT Image 2 能直接生成最终排版吗？",
        answer: "它能生成可用文字，但交付前仍应逐字校对，并重建关键排版。",
      },
    ],
    seo: {
      title: "GPT Image 2：生成写实广告静帧 | Berryon",
      description: `在 Berryon 用 GPT Image 2 生成写实广告与画册静帧。中等质量一张 ${PRICES.gptImage2Medium}。`,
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
        answer: `2K 和 3K，每次最多四张，画幅为 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。需要登录，每张 ${PRICES.seedream5Lite}。这里不提供实时联网检索。`,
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
      description: `在 Berryon 画布里用 Seedream 5.0 Lite：版式、多语言文字和草图标注，2K 或 3K，每次最多四张。图片是 Berryon 成片。每张 ${PRICES.seedream5Lite}。`,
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
        answer: `1K 和 2K，每次一张，最多 10 张参考图，画幅为 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。需要登录，每张 ${PRICES.seedream5Pro1K}（1K）或 ${PRICES.seedream5Pro2K}（2K）。`,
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
      description: `在 Berryon 画布里用 Seedream 5.0 Pro 做图像生成与编辑：信息图、多语言海报、写实人像和草图标注。1K 每张 ${PRICES.seedream5Pro1K}，2K 每张 ${PRICES.seedream5Pro2K}。`,
    },
  },
  "seedream-5-5": {
    title: "多轮改图，改动之外尽量不动",
    description:
      "Seedream 5.5 在反复改图时尽量保持未改动区域，密集小字更准，写实感更强。Berryon 提供 1K 或 2K、最多 10 张参考图，每次返回一张。",
    bestFor: [
      "同一张图多轮编辑",
      "海报与信息图的密集小字",
      "写实商品与人像细节",
      "参考图驱动的修图",
    ],
    practicalNotes: [
      {
        title: "保留一张主文件",
        body: "每一轮都把上一轮结果作为输入。每隔几轮存一次：未改动区域比旧版 Seedream 稳得多，但没有模型能永远无损。",
      },
      {
        title: "事实写进提示词，再逐字校对",
        body: "Seedream 5.5 不会联网查资料。标签、价格和数字都写进提示词，并按 100% 放大逐个核对。",
      },
      {
        title: "写明每一行用哪种文字",
        body: "密集的中英文是这一版最强项，但不等于自动通过；其他文字仍要逐行核对。",
      },
    ],
    limits: [
      {
        title: "每次一张，1K 或 2K",
        body: "Berryon 每次返回一张图，可选 1K 或 2K，最多 10 张参考图。APIMart 没有列出这一版的 4K 档。",
      },
      {
        title: "暂不提供透明底",
        body: "Seedream 5.5 原生支持 RGBA，但 Berryon 这条路径返回普通图片。需要抠图时用去背景工具。",
      },
      {
        title: "图层是另一个工具",
        body: "生图返回一张平面图。需要拆层时用 Seedream 5.0 Pro 的图层工具。",
      },
      {
        title: "不会联网查资料",
        body: "模型不浏览网页。图表或价目表里的数据需要自己提供。",
      },
    ],
    referenceLinks: [
      {
        source: "字节跳动 Seed",
        title: "Seedream 5.5",
        href: "https://seed.bytedance.com/en/seedream5_5",
        note: "官方模型页：多轮编辑、RGBA 素材与文字渲染。",
      },
      {
        source: "字节跳动 Seed",
        title: "Seedream 5.5 介绍",
        href: "https://seed.bytedance.com/en/blog/more-realistic-images-more-stable-editing-across-100-rounds-introducing-seedream-5-5",
        note: "2026-11-09 发布的模型说明。",
      },
    ],
    faqs: [
      {
        question: "Berryon 上的 Seedream 5.5 能设什么？",
        answer: `1K 和 2K，每次一张，最多 10 张参考图，画幅为 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。需要登录，每张 ${PRICES.seedream55Price1K}（1K）或 ${PRICES.seedream55Price2K}（2K）。`,
      },
      {
        question: "真的能改 100 轮吗？",
        answer:
          "这个数字来自字节跳动自己对同一张图反复编辑的评测。Berryon 每一轮都是独立任务，需要你自己把上一轮结果接回来。依赖之前请逐轮校对。",
      },
      {
        question: "能拿到透明底图片吗？",
        answer:
          "不能。模型可以输出 RGBA，但 Berryon 这条路径返回普通图片。需要透明素材时另做一步去背景。",
      },
      {
        question: "Seedream 5.5 是 Pro 版吗？",
        answer:
          "不是。字节跳动先发布 5.5，并表示后续会推出这一系列的 Pro 版。图层工具目前仍用 Seedream 5.0 Pro。",
      },
    ],
    proofs: [
      {
        id: "hero-desk",
        title: "被光线撑起来的桌面",
        caption: "木纹、空气里的灰尘、黄铜台灯的高光都在。2K 单张直出，没有参考图。",
      },
      {
        id: "edit-source",
        title: "原始静帧",
        caption: "七本书顺序固定，陶罐、黄铜钟、一幅挂画。后面每一轮都不许动这些。",
      },
      {
        id: "edit-round-1",
        title: "第 1 轮 · 加一张凳子",
        caption: "编织坐面的胡桃木凳落到地毯上。书仍是原来的顺序，枝条形状没变。",
      },
      {
        id: "edit-round-2",
        title: "第 2 轮 · 换面料",
        caption: "扶手椅变成橄榄绿丝绒，褶皱保留；新凳子和每本书各归原位。",
      },
      {
        id: "edit-round-3",
        title: "第 3 轮 · 只换挂画",
        caption: "三轮之后，挂画换成炭笔素描，位置大小不变。机位、椅子、凳子和影子都还在。",
      },
      {
        id: "text-poster",
        title: "小字依然清晰",
        caption: "三段 8pt 正文、中文标题块、四个日期和一行页脚，逐字按提示词生成。",
      },
      {
        id: "portrait-baker",
        title: "两个光源下的真实皮肤",
        caption: "一侧是炉火暖光，另一侧是冷色后厨。毛孔、指节上的面粉和一道小烫伤都保留到 2K。",
      },
    ],
    seo: {
      title: "Seedream 5.5：多轮改图更稳、小字更准 | Berryon",
      description: `在 Berryon 画布里使用 Seedream 5.5：反复编辑时尽量保持未改动区域，密集小字更准确，1K 或 2K、最多 10 张参考图。1K 每张 ${PRICES.seedream55Price1K}，2K 每张 ${PRICES.seedream55Price2K}。`,
    },
  },
  "kling-image-4-0": {
    title: "产品细节，稳稳拿住",
    description:
      "Kling Image 4.0 是 Kling 的静帧模型，不是它的视频线。Berryon 提供 2K 或 4K、最多 10 张参考图、每次 1–4 张，支持包括 21:9 在内的常用画幅。",
    bestFor: ["商品与包装细节", "海报上的密集小字", "参考图驱动的构图", "21:9 宽画幅"],
    practicalNotes: [
      {
        title: "给参考图，不要只给形容词",
        body: "最多可以传 10 张参考图。在提示词里点名每张图负责什么（主体、包装、材质），比从零描述更稳。",
      },
      {
        title: "先定画幅",
        body: "模型只接受比例或 auto，不接受像素尺寸。21:9 也支持，这一档很多静帧模型没有。",
      },
      {
        title: "文字不错，但仍要校对",
        body: "密集小字比上一代 Kling 图像模型好，但每个标签仍要按 100% 放大核对。",
      },
    ],
    limits: [
      {
        title: "这里只有 2K 和 4K",
        body: `APIMart 这一版还列了 8K，Berryon 目前开放 2K 和 4K，两者都是每张 ${PRICES.klingImage}。`,
      },
      {
        title: "只出静帧",
        body: "这是 Kling 的图像模型。Kling 视频是另外的入口，单独计费。",
      },
      {
        title: "暂不支持组图模式",
        body: "APIMart 支持一次生成 2–4 张内容相关的组图，Berryon 目前发的是普通 1–4 张，结果彼此独立。",
      },
      {
        title: "长图是另一个模型",
        body: "在 Berryon 的可灵图像 4.0 长图页面生成电商详情页和网页长图。",
        href: "/kling-image-4-0-long-image",
      },
    ],
    faqs: [
      {
        question: "Berryon 上的 Kling Image 4.0 能设什么？",
        answer: `2K 和 4K，每次 1–4 张，最多 10 张参考图，画幅为 auto、16:9、9:16、1:1、4:3、3:4、3:2、2:3、21:9。需要登录，每张 ${PRICES.klingImage}。`,
      },
      {
        question: "它和 Kling 视频是同一个模型吗？",
        answer: "不是。Kling Image 4.0 只出静帧；Kling 视频是独立入口，单独计价。",
      },
      {
        question: "为什么没有 8K？",
        answer: `APIMart 列了 2K、4K、8K，Berryon 目前开放 2K 和 4K，都是每张 ${PRICES.klingImage}。`,
      },
      {
        question: "会一次返回一组相关图片吗？",
        answer: "APIMart 有 2–4 张的组图模式，Berryon 目前发普通请求，最多四张，每张是独立结果。",
      },
    ],
    proofs: [
      {
        id: "hero-wide",
        title: "像拍产品一样拍相机",
        caption: "拉丝铝、磨砂机身、深色胡桃木。2K 单张，没有参考图。",
      },
      {
        id: "beauty-set",
        title: "1:1 的静物美妆",
        caption: "磨砂玻璃瓶、一碟面霜、一支兰花。侧光干净，接触阴影自然。",
      },
      {
        id: "dense-poster",
        title: "海报文字，逐字对上",
        caption: "标题、三行正文、四个场次时间和一行页脚，2K 下全部按提示词生成。",
      },
    ],
    seo: {
      title: "Kling Image 4.0：商品细节、密集小字与 21:9 | Berryon",
      description: `在 Berryon 画布里使用 Kling Image 4.0：2K 或 4K 静帧、最多 10 张参考图、密集小字和 21:9 画幅。每张 ${PRICES.klingImage}。`,
    },
  },
  "seedance-2-0": {
    title: "排球回合与陶艺工坊，15 秒 Seedance 2.0 成片",
    description:
      "在本页试两段真实成片：室内排球回合与陶艺工坊，15 秒、720p、16:9。可启动 2.0 或 2.0 Fast。",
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
      title: "Seedance 2.0：试排球与陶艺 15 秒成片 | Berryon",
      description:
        "在 Berryon 试用 Seedance 2.0：室内排球回合与陶艺工坊，15 秒、720p、16:9。可启动 2.0 或 2.0 Fast。",
    },
  },
};
