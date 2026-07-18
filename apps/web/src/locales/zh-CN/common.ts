export const common = {
  languageSwitcher: {
    label: "语言",
    options: {
      en: "EN",
      "zh-CN": "中文",
    },
  },
  themeToggle: {
    label: "主题",
    triggerLabel: "主题：{{theme}}",
    systemHint: "{{theme}}",
    options: {
      light: "浅色",
      dark: "深色",
      system: "跟随系统",
    },
  },
  actions: {
    getStarted: "开始使用",
    signIn: "登录",
    goToApp: "进入应用",
    backToHome: "返回首页",
    purchase: "购买",
    subscribe: "订阅",
    processing: "处理中...",
    currentPlan: "当前方案",
    comingSoon: "敬请期待",
    close: "关闭",
  },
  status: {
    loading: "加载中...",
    connecting: "连接中...",
    sending: "发送中...",
    checkingAccess: "检查访问权限中...",
  },
  errors: {
    unexpected: "发生了意外错误",
    checkoutFailed: "结算失败",
    userDataFailed: "获取用户数据失败",
    operationFailed: "操作失败，请重试",
  },
  errorBoundary: {
    title: "页面出现错误",
    reload: "重新加载页面",
  },
  updateAvailable: {
    title: "新版本可用",
    description: "Berryon 有新版本可用，请重新加载页面以更新。",
    reload: "重新加载",
  },
  impersonation: {
    active: "正以管理员身份查看 {{email}}",
    exit: "退出代入",
    exiting: "正在退出...",
    stopFailed: "恢复管理员会话失败，请重试。",
  },
  feedback: {
    send: "发送反馈",
    thanksTitle: "感谢你的反馈！",
    thanksDescription: "我们非常重视你的意见。",
    description: "帮助我们改进 Berryon。Bug 反馈、功能建议和一般意见都欢迎。",
    type: "类型",
    message: "内容",
    messagePlaceholder: "详细描述你的反馈...",
    messageTooShort: "反馈内容至少需要 10 个字符",
    cancel: "取消",
    submitting: "提交中...",
    submit: "提交反馈",
    submitFailed: "提交反馈失败",
    types: {
      bug: "Bug 反馈",
      feature: "功能建议",
      general: "一般反馈",
    },
  },
  confirm: "确认",
  save: "保存",
  cancel: "取消",
  legal: {
    privacy: "隐私政策",
    terms: "服务条款",
  },
  recharge: {
    title: "为创作充值算力",
    titleInsufficient: "算力不足",
    eyebrow: "充值 · 美元",
    subtitle: "算力永不过期，按生成消耗扣费。Stripe 安全结算。",
    subtitleInsufficient: "当前算力不足以完成此操作，充值后即可继续。",
    balanceLabel: "Balance",
    balanceUnit: "算力",
    currentBalance: "当前余额：{{count}} 算力",
    recommendedTag: "推荐",
    bonusLabel: "BONUS",
    bonusExtraLabel: "EXTRA",
    selectShort: "选择",
    selectNamed: "选择 {{name}}",
    buyNow: "立即购买",
    faqTitle: "常见问题",
    faqExpandHint: "点击展开",
    rechargeSuccess: "算力充值成功！",
    paymentSuccess: "付款成功，算力通常会在几秒内到账。",
    trustModelsLabel: "模型家族已包含",
    trustModelsText: "同一份算力余额可用于已支持的图像与视频模型家族。",
    securePaymentLabel: "安全结算",
    securePaymentText: "Stripe 通过加密结算页面处理你的支付信息。",
    subscriptionPrompt: "稳定创作或需要高级模型权限？订阅计划通常更划算。",
    subscriptionCta: "查看订阅计划",
    packageHelpers: {
      starterTagline: "尝鲜试用",
      standardTagline: "日常创作 · 主推",
      powerTagline: "重度使用",
      // {{lo}}-{{hi}} 是按 (高级 16 算力 / 张, 标准 8 算力 / 张) 反推的图片张数
      imageRange: "算力 · ≈ {{hi}}–{{lo}} 张图（标准 / 高级）",
    },
    faq: {
      paymentMethodsQ: "支持哪些支付方式？",
      paymentMethodsA:
        "支持通过 Stripe 使用银行卡支付。如需使用支付宝，请先将 Berryon 切换到中文，再进入 Stripe Checkout 选择支付宝（以 Stripe 结算页当前可用方式为准）。",
      refundQ: "可以退款吗？",
      refundA: "已购算力不支持退款。请在购买前确认所选档位，算力永不过期。",
      expireQ: "算力会过期吗？",
      expireA: "不会。算力永不过期，留存于你的账户内直至消耗。",
      failureQ: "生成失败会扣算力吗？",
      failureA: "不会。任何因服务器错误、模型异常或超时导致的失败，已扣的算力会自动退回。",
      deliveryQ: "支付后多久到账？",
      deliveryA:
        "通过 Stripe 支付成功后，算力通常会在几秒内到账。若暂未显示，可在计费面板手动刷新余额。",
      tierDiffQ: "不同档位除了算力多少，还有别的区别吗？",
      tierDiffA:
        "没有。所有档位享受相同的功能和模型。Standard / Power 包仅在算力总量和单价上更划算。",
      imageCostQ: "生成一张图片需要多少算力？",
      imageCostA:
        "GPT Image 2 medium 约 8 算力起。1K 标准图像约 12 算力/张，高级模型约 20 算力起，高质量大图最高可到 56 算力。",
      videoCostQ: "生成视频需要多少算力？",
      videoCostA:
        "按时长和模型计费。Kling 8 秒约 120 算力，SeedDance 8 秒约 56 算力；高端 1080p 视频可能需要数百算力。",
      editCostQ: "局部重绘和放大需要多少算力？",
      editCostA: "局部重绘约 12 算力/次，放大约 5 算力/次，背景去除约 4 算力/次。",
    },
  },
  subscription: {
    eyebrow: "会员订阅 · 美元",
    title: "选择你的创作档位",
    subtitle: "Free 有算力时可用标准模型。付费档位增加月度算力、存储空间和高级模型权限。",
    perMonth: "/月",
    monthlyCredits: "每月 {{count}} 算力",
    gptImages: "约 {{count}} 张标准图",
    planPill: "{{count}} 算力",
    creditDiscount: "省 {{percent}}%",
    planCta: "订阅",
    starterCta: "订阅 Starter",
    proCta: "订阅 Pro · {{capacity}}",
    checkoutLoading: "正在打开结算...",
    checkoutFailed: "打开订阅结算失败",
    topUpCta: "先用充值包",
    disabledCheckoutCta: "订阅结算",
    footerNote: "会员算力按账期刷新，充值包算力仍可作为补充余额。",
    billing: {
      monthly: "月付",
      annual: "年付",
      annualBadge: "最高省 29%",
      annualSavings: "年付每年省 {{savings}}",
      annualActiveSavings: "省 {{percent}}% · 每年少 {{savings}}",
      earlyAccessBadge: "内测早鸟价",
      earlyBirdDiscount: "-{{percent}}%",
      earlyBirdAnnualSavings: "年付省 {{savings}}/年",
      annualBilling: "按年付费 {{price}}",
      discount: "省 {{percent}}%",
    },
    badges: {
      popular: "最受欢迎",
      bestValue: "最划算",
      lowCommitment: "轻量尝鲜",
      custom: "定制",
    },
    publicPlans: {
      starter: {
        eyebrow: "Starter",
        name: "Starter",
        tagline: "用更低的月度门槛开始稳定创作。",
      },
      pro: {
        eyebrow: "Pro",
        name: "Pro",
        tagline: "根据自己的生产节奏选择合适的月度容量。",
      },
    },
    capacity: {
      eyebrow: "月度容量",
      selected: "每月 {{count}} 算力",
      ariaLabel: "选择 Pro 月度算力容量",
      ariaValue: "每月 {{count}} 算力",
    },
    sections: {
      plans: {
        eyebrow: "订阅",
        title: "会员档位",
        subtitle: "同一权限，选择不同额度。",
      },
      planMatrix: {
        eyebrow: "产出速查",
        title: "每档大约能做什么",
        subtitle: "只保留最常被比较的图片和视频产出。",
      },
      member: {
        eyebrow: "会员权益",
      },
      compare: {
        eyebrow: "Free 与付费",
      },
    },
    metric: {
      startingPrice: "入门价格",
      includedCredits: "包含算力",
      includedCreditsValue: "{{count}} 算力/月",
    },
    free: {
      price: "Free",
      planPill: "基础",
      creditsValue: "无月度算力",
      outputValue: "使用赠送算力",
      cta: "继续免费使用",
    },
    planLabels: {
      free: "Free",
      starter: "会员",
      creator: "会员",
      pro: "会员",
      studio: "会员",
    },
    plans: {
      free: {
        name: "Free",
        tagline: "基础试用。",
      },
      starter: {
        name: "Starter",
        tagline: "完整权限，额度较轻。",
      },
      creator: {
        name: "Pro · 6K",
        tagline: "Pro 权益，每月 6,000 算力。",
      },
      pro: {
        name: "Pro · 10K",
        tagline: "Pro 权益，每月 10,000 算力。",
      },
      studio: {
        name: "Pro · 24K",
        tagline: "Pro 权益，每月 24,000 算力。",
      },
    },
    planStats: {
      credits: "月度算力",
      gptImage2: "GPT Image 2",
      activeTasks: "并行任务",
      storage: "工作区存储",
    },
    planFeatures: {
      freeModels: "基础图片模型",
      freeTopUp: "仍可购买充值包",
      freeQueue: "标准队列",
      monthlyCredits: "月度算力",
      gptImage2: "适合稳定生成 GPT Image 2 图片",
      nanoBanana2: "Nano Banana 2 适合较轻量图片创作",
      premiumModels: "高级模型权限",
      activeTasks: "最多 {{count}} 个同时进行的生成任务",
      seedance2: "用 Seedance 2.0 生成短视频",
      topUp: "可叠加充值包",
      memberQueue: "会员队列权限",
      priority: "会员队列权限",
      batchWorkflow: "给看板、批量创作和项目迭代更多空间",
      topUpBoost: "后续计划给会员充值加赠",
    },
    valueStrip: {
      sameAccess: "高级模型权限一致",
      monthlyRefresh: "算力每月刷新",
      topUp: "充值包仍可使用",
    },
    planFeatureChips: {
      freeModels: "基础模型",
      freeTopUp: "充值包",
      freeQueue: "标准队列",
      monthlyCredits: "月度额度",
      gptImage2: "GPT Image 2",
      nanoBanana2: "Nano Banana 2",
      premiumModels: "高级模型",
      seedance2: "Seedance 2.0",
      topUp: "充值包",
      memberQueue: "会员队列",
      priority: "会员队列",
      batchWorkflow: "批量工作流",
      topUpBoost: "充值加赠",
    },
    planMatrix: {
      headers: {
        feature: "功能项",
      },
      rows: {
        monthlyPrice: "价格",
        monthlyCredits: "算力",
        workspaceStorage: "存储",
        standardImageOutput: "GPT Image 2",
        nanoBanana2: "Nano Banana 2",
        nanoBananaPro: "Nano Banana Pro · 1K",
        seedance2: "Seedance 2.0",
        modelAccess: "模型权限",
        bestFor: "适合场景",
      },
      creditValue: "{{count}} 算力",
      freeMonthlyCredits: "无月度算力",
      freeOutputValue: "赠送算力",
      paidOnlyValue: "付费开放",
      notApplicableValue: "—",
      imageValue: "{{count}} 张图",
      videoValue: "{{count}} 秒视频",
      modelAccessValues: {
        free: "标准模型权限",
        starter: "高级图片和视频模型",
        pro: "高级图片和视频模型",
        studio: "高级图片和视频模型",
      },
    },
    enterprise: {
      eyebrow: "企业计划",
      title: "Enterprise",
      subtitle: "为团队定制算力、培训和支持。",
      letsTalk: "直接聊聊",
      customTerms: "定制账单与合作条款",
      cta: "联系我们",
      items: {
        customCredits: {
          label: "定制算力额度",
          body: "按活动和生产量设计月度额度，而不是硬套公开档位。",
        },
        training: {
          label: "团队培训",
          body: "帮助团队统一提示词、参考图和生产交付方法。",
        },
        support: {
          label: "优先支持",
          body: "给有持续生产需求的团队一个更明确的支持路径。",
        },
        api: {
          label: "API 规划",
          body: "在正式上线前讨论工作流 API 和私有模型路由需求。",
        },
      },
    },
    member: {
      title: "付费档位包含什么",
      subtitle:
        "Starter 和所有 Pro 容量都包含同一套高级模型权限。Pro 提供更优惠的算力单价，并可选择更多存储和生产空间。",
      items: {
        monthlyGrant: {
          label: "月度额度",
          body: "算力随每个账期加入账户，方便提前规划每月创作量。",
        },
        priority: {
          label: "会员队列",
          body: "Starter 和所有 Pro 容量都使用付费会员队列。",
        },
        launchAccess: {
          label: "高级图片和视频模型",
          body: "可使用 Nano Banana Pro、Flux 2 Pro、Kling Pro、Veo、Seedance 2.0，以及后续上线的高级生成模型。",
        },
        topUp: {
          label: "可叠加充值包",
          body: "当月额度不够时，可以直接加购充值包，不必马上换档。",
        },
      },
    },
    faq: {
      eyebrow: "FAQ",
      title: "选档前常见问题",
      subtitle: "这些是会影响日常使用、预算和生产节奏的细节。",
      items: {
        monthlyCredits: {
          question: "月度算力怎么刷新？",
          answer:
            "会员算力会随每个账期刷新。未用完的会员算力会被新账期额度替换，充值包算力会单独保留，用完为止。",
        },
        modelAccess: {
          question: "付费档位开放的模型不同吗？",
          answer:
            "不是。Starter 和所有 Pro 容量开放同一套高级模型，包括 Nano Banana Pro、Flux 2 Pro、Kling Pro、Veo 和 Seedance 2.0。Free 有算力时仍可使用标准模型。",
        },
        activeTasks: {
          question: "活跃任务数量限制指什么？",
          answer:
            "排队中和运行中的生成都会算作活跃任务。Free 和 Starter 分别允许 {{free}}、{{starter}} 个任务；Pro 6K、Pro 10K、Pro 24K 分别允许 {{creator}}、{{pro}}、{{studio}} 个任务。",
        },
        topUps: {
          question: "当月算力不够怎么办？",
          answer:
            "可以直接加购充值包，不必马上换档。充值包算力会和会员额度一起使用，并且会保留到用完为止。",
        },
        storage: {
          question: "存储空间会计算哪些内容？",
          answer:
            "工作区存储会计算账号内保留的上传参考图和生成资产。删除不再使用的资产可以释放空间。",
        },
        planChanges: {
          question: "之后可以取消吗？",
          answer:
            "可以。你可以在计费页面取消续费，并继续使用到当前付费周期结束。暂时还不支持自助切换容量。",
        },
      },
    },
    compare: {
      title: "Free 与付费档位的区别",
      subtitle:
        "Free 有赠送或充值算力时可使用标准模型；任一付费档位都会增加月度算力，并开放高级模型。",
      headers: {
        topic: "变化",
        member: "付费会员",
        payg: "Free 或仅充值",
      },
      rows: {
        credits: {
          topic: "月度算力",
          member: "每个账期包含订阅额度。",
          payg: "没有月度订阅额度。",
        },
        modelAccess: {
          topic: "模型权限",
          member: "可使用高级图片和视频模型。",
          payg: "可用标准模型，高级模型保持锁定。",
        },
        costModel: {
          topic: "额外用量",
          member: "当月额度用完后可以继续加购充值包。",
          payg: "只使用已购买或已赠送的算力。",
        },
        queue: {
          topic: "队列",
          member: "会员队列权限。",
          payg: "标准队列。",
        },
        topUp: {
          topic: "充值包算力",
          member: "充值包算力仍然用完为止。",
          payg: "充值包算力仍然用完为止。",
        },
      },
    },
  },
} as const;
