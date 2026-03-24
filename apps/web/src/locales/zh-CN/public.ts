export const publicMessages = {
  header: {
    pricing: "价格",
    openMenu: "打开菜单",
  },
  footer: {
    description: "在一个 AI 优先的创作工作台里，更快完成分镜、脚本和视觉方案。",
    product: "产品",
    legal: "法律",
    copyright: "© {{year}} Berryon。保留所有权利。",
  },
  hero: {
    title: "把你的想法变成分镜",
    titleAccent: "以更快的速度",
    description:
      "一个面向脚本、镜头设计和视觉生成的 AI 创作工作台，让你的下一个创意从模糊想法更快推进到可执行方案。",
    primaryCta: "开始使用",
    secondaryCta: "查看价格",
    browserUrl: "berryon.ai/canvas",
    screenshotPlaceholder: "创作工作台预览",
  },
  features: {
    title: "你需要的核心能力都在这里",
    description: "从脚本到视觉规划，Berryon 把探索、打磨和交付创意的流程收拢到同一个工作空间。",
    items: [
      {
        icon: "⚡",
        title: "快速迭代",
        description: "更快产出想法、镜头和创意方向，不必在多个工具之间来回切换。",
      },
      {
        icon: "🧠",
        title: "AI 原生流程",
        description: "直接在工作台里生成脚本、素材和不同创意版本。",
      },
      {
        icon: "🗂️",
        title: "以项目为中心",
        description: "让分镜表、脚本和视觉参考始终围绕同一个项目组织。",
      },
      {
        icon: "🎬",
        title: "为视觉团队而建",
        description: "适合电影、广告、短视频等视觉叙事场景的前期创作与规划。",
      },
      {
        icon: "📊",
        title: "类型安全平台",
        description: "现代 TypeScript 技术栈让前后端产品逻辑保持一致。",
      },
      {
        icon: "🚀",
        title: "可直接扩展",
        description: "认证、计费和项目基础设施已经具备持续增长所需的底座。",
      },
    ],
  },
  landingPricing: {
    title: "简单透明的定价",
    description: "按需购买点数即可，不需要订阅。",
    mostPopular: "最受欢迎",
    creditsLabel: "{{count}} 点数",
  },
  cta: {
    title: "准备更快开始创作了吗？",
    description: "在同一个 AI 工作台里推进脚本、分镜和生产方案。",
    primaryCta: "开始创作",
    secondaryCta: "登录",
  },
  pricingPage: {
    title: "价格",
    description: "按需购买点数，用多少买多少。",
    tabs: {
      subscriptions: "订阅方案",
      credits: "点数包",
    },
    intervals: {
      monthly: "按月",
      yearly: "按年",
      save: "省 17%",
      perMonth: "/月",
    },
    badges: {
      recommended: "推荐",
      mostPopular: "最受欢迎",
    },
    creditPackExtras: {
      neverExpires: "永久有效",
      securePayment: "安全支付",
    },
    planNames: {
      free: "免费版",
      pro: "专业版",
      max: "旗舰版",
    },
    planDescriptions: {
      free: "以基础功能开始使用",
      pro: "适合专业创作者",
      max: "无限创作能力",
    },
    planFeatures: {
      free: ["5 个项目", "1K 分辨率", "按需购买点数", "标准队列"],
      pro: ["50 个项目", "2K 分辨率", "每月含 500 点数", "支持视频生成", "3 个并发任务"],
      max: [
        "无限项目",
        "4K 分辨率",
        "每月含 2,000 点数",
        "支持视频生成",
        "5 个并发任务",
        "优先队列",
      ],
    },
    creditPackNames: {
      starter: "入门点数包",
      professional: "标准点数包",
      enterprise: "高阶点数包",
    },
    creditPackDescriptions: {
      starter: "更低门槛，适合第一次购买试用",
      professional: "适合稳定复购和日常创作",
      enterprise: "适合高频创作和更大批量使用",
    },
  },
  notFound: {
    title: "你访问的页面不存在。",
    description: "它可能已被移动或删除。",
  },
} as const;
