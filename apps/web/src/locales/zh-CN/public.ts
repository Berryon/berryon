export const publicMessages = {
  header: {
    pricing: "升级计划",
    membershipComingSoon: "升级计划",
    imageTools: "图片工具",
    discord: "Discord",
    community: "社群",
    openMenu: "打开菜单",
  },
  footer: {
    description: "接入所有顶级 AI 模型，在同一块画布上生成、对比、打磨你的创意。",
    product: "产品",
    community: "社群",
    joinDiscord: "加入 Discord",
    joinCommunity: "加入内测社群",
    legal: "法律",
    copyright: "© {{year}} HaruTech, LLC。保留所有权利。",
  },
  pricingPage: {
    eyebrow: "方案与算力",
    modeLabel: "购买方式",
    title: "选择购买方式",
    description: "订阅适合稳定创作，算力包适合一次性补充余额。两种方式可以同时使用。",
    tabs: {
      subscription: "订阅计划",
      credits: "购买算力",
    },
    subscriptionSection: {
      title: "订阅计划",
      description: "每月刷新算力，并解锁高级模型、并发和存储权益。",
      monthlyCredits: "每月 {{count}} 算力",
      storage: "{{count}} GB 工作区存储",
    },
    creditSection: {
      title: "算力包",
      description: "一次性购买，永久有效，适合补充余额或低频使用。",
      cta: "购买算力",
    },
    subscriptionCta: "升级计划",
    subscriptionSecondaryCta: "规划月度用量",
    creditsLabel: "{{count}} 算力",
    badges: {
      mostPopular: "最受欢迎",
      bonus: "额外赠送 {{percent}}%",
      earlyBird: "内测早鸟价 · 省 {{percent}}%",
    },
    creditPackExtras: {
      neverExpires: "永久有效",
      securePayment: "安全支付",
    },
    creditPackNames: {
      starter: "入门算力包",
      professional: "标准算力包",
      enterprise: "高阶算力包",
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
