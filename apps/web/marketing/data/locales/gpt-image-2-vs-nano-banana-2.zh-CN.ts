import type { GptImage2VsNanoBanana2Copy } from "./gpt-image-2-vs-nano-banana-2";

export const zhGptImage2VsNanoBanana2Copy = {
  seoTitle: "GPT Image 2 vs 香蕉2 | Berryon",
  seoDescription:
    "同一条提示词对比 GPT Image 2 和香蕉2：钛金属腕表、夜间展厅、雾中港口。两个模型都可以在 Berryon 画布上跑。不编 Elo，不排名次。",
  socialAlt: "GPT Image 2 和香蕉2并排的钛金属腕表成片，黑色玄武岩台面",
  h1: "GPT Image 2 vs 香蕉2",
  eyebrow: "模型对比",
  lede: "同一条提示词，两张静帧。GPT Image 2 和香蕉2都可以在 Berryon 画布上跑。先看画面，再用你自己的 brief。这不是记分板。",
  modelGpt: "GPT Image 2",
  modelNano: "香蕉2",
  pairs: {
    watch: {
      title: "钛金属腕表",
      brief: "同一条提示词：黑色玄武岩上的钛金属腕表，一道硬侧光，画面边缘有亚麻袖口。",
      gptAlt: "GPT Image 2 生成的钛金属腕表，黑色玄武岩台面，左侧有亚麻袖口",
      nanoAlt: "香蕉2生成的钛金属腕表，黑色玄武岩台面，侧光",
      gptObservation: "表身偏左。袖口和两根手指从左侧进入，影子拉过石面。画面上没有文字。",
      nanoObservation: "表身更靠近石板中央。画面停在表壳和那道侧光上。画面上没有文字。",
    },
    gallery: {
      title: "夜间展厅",
      brief:
        "同一条提示词：夜间空的石灰石展厅、一条矮凳、画面边缘的一只手，暗墙上写着 berryon.ai。",
      gptAlt: "GPT Image 2 竖幅夜间展厅，墙上有 berryon.ai，石凳上有一只手",
      nanoAlt: "香蕉2竖幅石灰石展厅，墙上有 berryon.ai，长凳上有一只手",
      gptObservation:
        "暗墙、矮凳、边缘的一只手。墙面上有 berryon.ai。把它当成最终文字之前，先核对拼写。",
      nanoObservation:
        "更亮的石灰石房间，同样的长凳和一只手。墙面上有 berryon.ai。把它当成最终文字之前，先核对拼写。",
    },
    harbor: {
      title: "雾中港口",
      brief: "同一条提示词：蓝调时刻的浓雾港口、一盏码头灯、一条混凝土步道。",
      gptAlt: "GPT Image 2 生成的雾中港口、码头灯和混凝土步道",
      nanoAlt: "香蕉2生成的雾中港口、码头灯和空的混凝土步道",
      gptObservation: "雾、一盏暖灯、黑水上的步道。远处有一个很小的人影。画面上没有招牌。",
      nanoObservation: "雾、一盏灯、一条空步道。画面上没有招牌。",
    },
  },
  proofNote:
    "每一对用的是同一条提示词。GPT Image 2 为 medium，画幅用画布上该比例的默认尺寸：16:9 是 1536×864，9:16 是 864×1536，路由按 1k 档发送。香蕉2为 1K、同一画幅；供应商返回 1376×768 或 768×1376。日期：2026-10-20。每边各一次，走 Berryon 已登记的 APIMart 路由。不是评测：没有延迟、Elo 或胜率。画面上的文字在当成终稿前都要核对。",
  proofOpen: "查看完整图片",
  primaryCta: "打开画布，两个模型都跑一次",
  secondaryGptCta: "阅读 GPT Image 2 使用笔记",
  secondaryNanoCta: "阅读香蕉2使用笔记",
  tableEyebrow: "任务表，不是记分板",
  tableTitle: "任务对上了，再伸手去拿那个模型。",
  tableCaption: "按工作选，不打 1–10 分。不编延迟、Elo 或胜率。",
  tableHead: ["任务", "这时用 GPT Image 2", "这时用香蕉2"],
  tableRows: [
    [
      "商品 / 广告 / 信息图",
      "需要层级、标签、阅读顺序或包装文字（文字仍要逐字校对）。",
      "想先快速试光、试裁切，再做结构化一稿。",
    ],
    [
      "画幅",
      "画布路由接受自定义宽高；营销试玩只露出常见比例。",
      "需要条幅、长条或非标准社媒裁切（1:8 / 8:1 等）。",
    ],
    ["数量", "画布路由这个模型最多可要 4 张。", "登记路由每次请求一张——不要承诺批量。"],
    [
      "下一步",
      "继续编辑、打磨信息图，或对留下的静帧做图层分离。",
      "用 Seedance 2.0 在同一块板上把静帧做成短运动测试。",
    ],
  ],
  tableNote: "第三方测试是别人的提示词、别人的日期。当背景看，不要当成 Berryon 的分数。",
  sourcesEyebrow: "官方来源",
  sourcesTitle: "这份对比所依据的一手产品资料。",
  sourcesBody:
    "以下官方页面核对于 2026 年 9 月 1 日，用来支撑公开模型身份与能力说明。Berryon 的控件和输出数量来自线上产品已登记路由，不是供应商页面。",
  sources: [
    {
      href: "https://developers.openai.com/api/docs/models/gpt-image-2",
      label: "OpenAI GPT Image 2 模型资料",
      description: "官方模型 ID、版本快照、图片输入输出，以及生成与编辑能力。",
    },
    {
      href: "https://openai.com/index/introducing-chatgpt-images-2-0/",
      label: "OpenAI ChatGPT Images 2.0 发布说明",
      description: "OpenAI 于 2026 年 4 月 21 日发布的官方说明。",
    },
    {
      href: "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
      label: "Google Nano Banana 2 发布说明",
      description: "确认其官方名称为 Gemini 3.1 Flash Image，并列出 Google 公布的能力与限制。",
    },
  ],
  limitsEyebrow: "需要提前接受的限制",
  limitsTitle: "两个模型在交给客户前都要人工看过。",
  gptLimitsTitle: "GPT Image 2",
  gptLimits: [
    "所有文字都要校对。反复出现的品牌元素可能跑偏。",
    "蒙版只是引导，不是保证可用的抠图路径。",
    "大尺寸可能较慢。",
    "透明 PNG/WebP 仍是预览能力；Berryon 公开试玩没有放出背景控件。",
  ],
  nanoLimitsTitle: "香蕉2",
  nanoLimits: [
    "这条登记路由不是批量生图。",
    "不是背景移除工具。",
    "需要可读结果时，提示词尽量一个主体、一种裁切。",
  ],
  relatedTitle: "从这里继续",
  relatedLinks: [
    { href: "/gpt-image-2", label: "GPT Image 2 使用笔记" },
    { href: "/nano-banana-2", label: "香蕉2笔记" },
    { href: "/image-layer-separator", label: "AI 图层分离" },
    { href: "/seedance-2-0", label: "Seedance 2.0 运动测试" },
    { href: "/prompts", label: "提示词库" },
    { href: "/pricing", label: "点数与价格" },
  ],
  faqEyebrow: "GPT IMAGE 2 VS 香蕉2 常见问题",
  faqTitle: "用来做任务判断，不是打分评测。",
  faqBody: "文字和版式，对速度和非常规裁切。没有星级评分。",
  faqs: [
    {
      question: "GPT Image 2 比香蕉2更好吗？",
      answer:
        "没有单一赢家。结构化版式和偏文字的草稿，先测 GPT Image 2。要速度和非常规裁切，先测香蕉2。用同一条 brief 对比。",
    },
    {
      question: "我能在 Berryon 上同时跑两个吗？",
      answer:
        "可以。两个模型都已登记在 Berryon。把它们生成到画布上，当场看卡片。没有单独的对比按钮。",
    },
    {
      question: "香蕉2 / Nano Banana 2 是什么？",
      answer:
        "Google Gemini 3.1 Flash Image 的社区叫法。Berryon 模型页是 /nano-banana-2。占用同一绰号的无关站点不是这个产品。",
    },
    {
      question: "商品图该用哪一个？",
      answer:
        "包装静物、标签和市场版式先从 GPT Image 2 开始。用香蕉2探索光线和非常规裁切。选定方向后继续在画布上改。",
    },
  ],
  closeEyebrow: "下一步",
  closeTitle: "同一条提示词，跑两个模型。",
  closeBody:
    "让 brief 和两边的输出都留在画布上。然后继续改留下的那张，或交给 Seedance 2.0——公开页仍是 Seedance 2.0。",
} as const satisfies GptImage2VsNanoBanana2Copy;
