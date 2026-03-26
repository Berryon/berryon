export const publicMessages = {
  header: {
    pricing: "价格",
    openMenu: "打开菜单",
  },
  footer: {
    description: "接入所有顶级 AI 模型，在同一块画布上生成、对比、打磨你的创意。",
    product: "产品",
    legal: "法律",
    copyright: "© {{year}} Berryon。保留所有权利。",
  },
  hero: {
    title: "用 AI 指挥创意，",
    titleAccent: "而不是用 AI 碰运气",
    description:
      "一块无限画布，接入所有顶级 AI 模型。描述你想要的，AI 在画布上执行——你看着它生成，随时调整，始终掌控。",
    primaryCta: "开始使用",
    secondaryCta: "查看价格",
    browserUrl: "berryon.art/canvas",
    screenshotPlaceholder: "AI 设计工作台预览",
  },
  features: {
    title: "设计师的 AI 创作工作台",
    description: "生成、对比、迭代——都在同一块画布上完成，不再在多个工具之间来回倒腾。",
    items: [
      {
        icon: "✦",
        title: "所有顶级模型，一个地方用",
        description:
          "Midjourney、Flux、Kling、Veo——不用开多个账号，在同一块画布上切换模型、对比结果。",
      },
      {
        icon: "✦",
        title: "无限画布，创意不散落",
        description:
          "把生成的素材、参考图、方案版本都放在同一块画布上组织，随时拖动对比，告别 Figma + Midjourney + 备忘录三开。",
      },
      {
        icon: "✦",
        title: "AI Agent 协作",
        description:
          "描述你想要的风格和方向，AI 在画布上生成、排布、迭代——你来做决策，AI 来执行。",
      },
      {
        icon: "✦",
        title: "精准局部重绘",
        description: "选中图片的任意区域，描述想要的改动，AI 只改你指定的部分，其余保持不变。",
      },
      {
        icon: "✦",
        title: "高清放大",
        description: "一键 2x / 4x 放大，输出可用于印刷和交付的高分辨率素材。",
      },
      {
        icon: "✦",
        title: "随时调整，始终掌控",
        description:
          "每一步生成结果都留在画布上，可以随时回头调整、对比、重新生成，不会丢失任何版本。",
      },
    ],
  },
  gallery: {
    title: "看看设计师在做什么",
    description: "真实用户在 Berryon 画布上创作的作品",
    comingSoon: "作品展示即将上线",
  },
  landingPricing: {
    title: "简单透明的定价",
    description: "按需购买点数即可，不需要订阅。",
    mostPopular: "最受欢迎",
    creditsLabel: "{{count}} 点数",
  },
  cta: {
    title: "准备好开始创作了吗？",
    description: "接入所有顶级 AI 模型，在一块画布上把你的创意意图精准落地。",
    primaryCta: "开始使用",
    secondaryCta: "登录",
  },
  pricingPage: {
    eyebrow: "方案与点数",
    modeLabel: "按量付费",
    title: "价格",
    description: "按需购买点数，用多少买多少。",
    badges: {
      mostPopular: "最受欢迎",
    },
    creditPackExtras: {
      neverExpires: "永久有效",
      securePayment: "安全支付",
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
