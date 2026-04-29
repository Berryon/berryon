export const publicMessages = {
  header: {
    pricing: "价格",
    openMenu: "打开菜单",
  },
  footer: {
    description: "接入所有顶级 AI 模型，在同一块画布上生成、对比、打磨你的创意。",
    product: "产品",
    community: "社群",
    joinCommunity: "加入内测社群",
    legal: "法律",
    copyright: "© {{year}} Berryon。保留所有权利。",
  },
  landing: {
    cta: "开始创作",
    taglinePrefix: "让创意变得",
    rotatingTexts: [
      "真实 🎯",
      "惊艳 ✨",
      "能交付 📦",
      "老板满意 😌",
      "甲方不改 🙏",
      "一稿过 🎉",
      "随便发圈 📱",
      "可以收钱 💰",
      "精准 🎯",
      "专业 💼",
      "你的 🫵",
      "有点厉害 🔥",
      "可爱 ♥️",
    ],
    subtitle: "一块无限画布，接入所有主流 AIGC 模型\n生成、对比、打磨，从想法直接到成品",
  },
  hero: {
    title: "一块画布，所有 AI 模型。",
    titleAccent: "创作不设限",
    description:
      "一块无限画布连接所有顶级 AI 模型——在同一个工作区生成图片、视频和视觉素材。你来指挥，AI 来执行。",
    primaryCta: "免费开始 — 赠 {{signupBonusCredits}} 算力",
    secondaryCta: "查看价格",
    modelBadgeLabel: "驱动引擎",
    screenshotAlt: "Berryon AI 画布工作区",
    // Legacy keys — kept until hero.tsx is rewritten
    browserUrl: "berryon.art/canvas",
    screenshotPlaceholder: "AI 设计工作台预览",
  },
  trustBar: {
    label: "创作者正在使用",
    modelCount: "已接入 6+ AI 模型",
  },
  howItWorks: {
    title: "三步开始创作",
    description: "从想法到成品，只需三步",
    steps: [
      {
        title: "描述你的创意",
        description: "输入提示词、选择模型、设置参数。AI 理解你的创作意图。",
      },
      {
        title: "AI 在画布上生成",
        description: "结果直接出现在你的无限画布上。不同模型的输出可以并排对比。",
      },
      {
        title: "调整并导出",
        description: "局部重绘细节、放大分辨率、重新排布——然后导出可用于生产的素材。",
      },
    ],
  },
  features: {
    title: "为创作者打造的 AI 工作台",
    description: "生成、对比、迭代——都在同一块画布上完成，不再在多个工具之间来回倒腾。",
    items: [
      {
        iconName: "Stack",
        title: "所有顶级模型，一个地方用",
        description: "Flux、Kling、Veo、Imagen——不用开多个账号，在同一块画布上切换模型、对比结果。",
      },
      {
        iconName: "Robot",
        title: "AI Agent 协作",
        description: "描述你想要的风格和方向，AI 在画布上生成、排布、迭代——你来做决策，AI 来执行。",
      },
      {
        iconName: "FrameCorners",
        title: "无限画布，创意不散落",
        description:
          "把生成的素材、参考图、方案版本都放在同一块画布上组织，随时拖动对比，告别多工具来回切换。",
      },
      {
        iconName: "Selection",
        title: "精准局部重绘",
        description: "选中图片的任意区域，描述想要的改动，AI 只改你指定的部分，其余保持不变。",
      },
      {
        iconName: "ArrowsOut",
        title: "高清放大",
        description: "一键 2x / 4x 放大，输出可用于印刷和交付的高分辨率素材。",
      },
      {
        iconName: "ClockCounterClockwise",
        title: "随时调整，始终掌控",
        description:
          "每一步生成结果都留在画布上，可以随时回头调整、对比、重新生成，不会丢失任何版本。",
      },
    ],
  },
  showcase: {
    title: "精选创作",
    emptyState: "精选作品即将上线",
    followCta: "关注我们获取更新",
  },
  gallery: {
    title: "看看设计师在做什么",
    description: "真实用户在 Berryon 画布上创作的作品",
    comingSoon: "作品展示即将上线",
  },
  landingPricing: {
    title: "简单透明的定价",
    description: "按需购买算力即可，不需要订阅。",
    signupBonus: "注册即送 {{signupBonusCredits}} 算力",
    mostPopular: "最受欢迎",
    creditsLabel: "{{count}} 算力",
    approximateUsage: "≈ {{count}} 次图片生成",
  },
  cta: {
    title: "准备好开始创作了吗？",
    description: "接入所有顶级 AI 模型，在一块画布上把你的创意意图精准落地。",
    bonusLine: "注册即送 {{signupBonusCredits}} 算力",
    primaryCta: "免费开始创作",
    secondaryCta: "登录",
  },
  pricingPage: {
    eyebrow: "方案与算力",
    modeLabel: "按量付费",
    title: "价格",
    description: "按需购买算力，用多少买多少。",
    badges: {
      mostPopular: "最受欢迎",
      bonus: "额外赠送 {{percent}}%",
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
    betaBanner: "🎉 内测期间每日赠送 {{dailyGrantCredits}} 免费算力",
    betaFree: "内测免费",
  },
  demoCanvas: {
    navHome: "首页",
    navDemo: "体验",
    navPricing: "价格",
    login: "登录 / 注册",
    startCreating: "开始创作",
    heroTitle: "Berryon",
    heroTagline: "AI 驱动的无限创作画布",
    heroDescription:
      "在无限画布上，用 AI 将你的创意变为现实。从一句描述开始，生成图像、视频、角色和分镜。",
    demoSectionTitle: "开始创作试试吧",
    scrollDown: "向下滑动",
    continueExploring: "继续探索",
    closingMessage: "开始你的无限创意创造吗？",
    loginDialogTitle: "开始创作",
    loginDialogDescription: "免费注册，获得 ~10 次 AI 生成额度",
    loginDialogGoogle: "使用 Google 登录",
    loginDialogOr: "或",
    loginDialogEmailPlaceholder: "输入邮箱地址",
    loginDialogSendLink: "发送登录链接",
    loginDialogCheckEmail: "查看你的邮箱",
    loginDialogCheckEmailDescription: "我们已向 {{email}} 发送了一封登录邮件",
    loginDialogUseAnotherEmail: "使用其他邮箱",
    loginDialogLoggedInTitle: "进入工作台",
    loginDialogLoggedInDescription: "进入你的画布，开始真正的创作",
  },
  notFound: {
    title: "你访问的页面不存在。",
    description: "它可能已被移动或删除。",
  },
} as const;
