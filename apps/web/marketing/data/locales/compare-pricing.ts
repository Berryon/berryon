export type ComparePricingLocale = "en" | "zh-CN";

export interface ComparePricingCopy {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  formulaCards: readonly {
    label: string;
    value: string;
    detail: string;
  }[];
  simulator: {
    eyebrow: string;
    title: string;
    description: string;
    presetLabel: string;
    creditValueLabel: string;
    percentageFeeLabel: string;
    fixedFeeLabel: string;
    totalChargeLabel: string;
    creditsGrantedLabel: string;
    effectiveRateLabel: string;
    selfHostLabel: string;
    selfHostValue: string;
  };
  filters: {
    all: string;
    image: string;
    video: string;
    supplierLabel: string;
    supplierAll: string;
    countSuffix: string;
  };
  table: {
    eyebrow: string;
    title: string;
    description: string;
    caption: string;
    headers: {
      model: string;
      spec: string;
      supplier: string;
      supplierList: string;
      berryonCloud: string;
      berryonSelfHost: string;
      lovart: string;
      renoise: string;
    };
    selfHostValue: string;
    notPublished: string;
  };
  competitorsWin: {
    eyebrow: string;
    title: string;
    body: string;
    points: readonly string[];
  };
  ctas: {
    cloudPricing: string;
    selfHostDocs: string;
    enterprise: string;
  };
  footnote: string;
}

export const comparePricingCopy: Record<ComparePricingLocale, ComparePricingCopy> = {
  en: {
    seoTitle: "Compare AI Model Pricing — Upstream Supplier List vs Berryon | Berryon",
    seoDescription:
      "Line-by-line price transparency: APIMart and fal.ai public list prices compared with Berryon Cloud (+5.5% + $0.40/top-up), Berryon Self-Host ($0 platform fee), Lovart, and Renoise.",
    eyebrow: "OPEN PRICING TRANSPARENCY",
    title: "Upstream supplier list prices, published side by side.",
    subtitle:
      "Berryon Cloud charges the upstream supplier public list price plus a 5.5% top-up fee (+ $0.40 per top-up, $10 minimum) with 1 credit = $0.01 USD and non-expiring credits. Or self-host with your own API keys for $0 platform fee.",
    formulaCards: [
      {
        label: "Berryon Cloud Formula",
        value: "Supplier List + 5.5% (+ $0.40/top-up)",
        detail: "Minimum $10 top-up · 1 credit = $0.01 USD · Credits never expire",
      },
      {
        label: "Berryon Self-Host BYOK",
        value: "$0 Platform Fee",
        detail: "Bring your own APIMart / fal.ai keys · Direct supplier billing",
      },
      {
        label: "Image Model Advantage",
        value: "3x–9x Lower vs. Annual Bundles",
        detail: "No monthly seat fee or expiring monthly credit forfeiture",
      },
    ],
    simulator: {
      eyebrow: "TOP-UP BREAKDOWN SIMULATOR",
      title: "See the exact fee before you top up",
      description:
        "Select a top-up pack size to inspect the 5.5% fee, $0.40 fixed payment fee, total checkout charge, and exact credits granted.",
      presetLabel: "Top-up amount",
      creditValueLabel: "Compute credit value",
      percentageFeeLabel: "5.5% platform & processing fee",
      fixedFeeLabel: "Fixed top-up fee",
      totalChargeLabel: "Total checkout charge",
      creditsGrantedLabel: "Credits granted (never expire)",
      effectiveRateLabel: "Effective cost per credit",
      selfHostLabel: "Self-Host BYOK platform fee",
      selfHostValue: "$0.00 (bill APIMart / fal.ai directly)",
    },
    filters: {
      all: "All Models",
      image: "Image Models",
      video: "Video Models",
      supplierLabel: "Upstream supplier",
      supplierAll: "All suppliers",
      countSuffix: "models shown",
    },
    table: {
      eyebrow: "VERIFIED MODEL COMPARISON",
      title: "Supplier public list vs. Berryon & studio platforms",
      description:
        "All Berryon Cloud unit estimates show upstream public list price × 1.055. Lovart and Renoise columns reflect published Standard / Pro (or Advanced) annual bundle rates where verified.",
      caption:
        "Model-by-model comparison of upstream list price, Berryon Cloud, Berryon Self-Host, Lovart, and Renoise",
      headers: {
        model: "Model",
        spec: "Spec",
        supplier: "Upstream Supplier",
        supplierList: "Supplier List",
        berryonCloud: "Berryon Cloud (+5.5%)",
        berryonSelfHost: "Berryon Self-Host",
        lovart: "Lovart (Std / Pro Annual)",
        renoise: "Renoise (Std / Adv Annual)",
      },
      selfHostValue: "$0 fee",
      notPublished: "—",
    },
    competitorsWin: {
      eyebrow: "HONEST TRADE-OFFS · WHERE COMPETITORS WIN",
      title: "When heavy annual video subscriptions beat pay-as-you-go",
      body: "We publish the cases where Berryon is not the cheapest option. On heavy annual subscriptions (Lovart Pro Annual and Renoise Advanced Annual), effective per-second rates on video models like Seedance 2.0, Seedance 2.5, and MAGI-2 can drop to 0.46x–0.95x of upstream supplier list prices if you consume nearly your entire monthly quota.",
      points: [
        "Choose a heavy annual bundle (Lovart Pro Annual / Renoise Advanced Annual) if you burn through large monthly Seedance 2.0, Seedance 2.5, or MAGI-2 video quotas every single month.",
        "Choose Berryon Cloud if you want 1 credit = $0.01 USD non-expiring credits, zero annual lock-in, and 3x–9x lower per-image cost on Nano Banana 2, Nano Banana Pro, Seedream, and GPT Image models.",
        "Choose Berryon Self-Host BYOK if you want $0 platform fee and direct billing with APIMart or fal.ai under AGPL-3.0.",
      ],
    },
    ctas: {
      cloudPricing: "View Cloud Credit Packs",
      selfHostDocs: "Self-Host (AGPL-3.0)",
      enterprise: "Enterprise Commercial License",
    },
    footnote:
      "Upstream supplier list prices reflect public APIMart and fal.ai rate cards at publication. Competitor annual ratios compare effective per-asset rates on Standard / Pro / Advanced annual plans assuming full quota utilization.",
  },
  "zh-CN": {
    seoTitle: "模型价格对比与透明计费 — 上游公价 vs Berryon | Berryon",
    seoDescription:
      "逐模型透明对比：APIMart 与 fal.ai 上游公开价格对比 Berryon Cloud（+5.5% + $0.40/次充值）、Berryon 自托管 BYOK（$0 平台费）、Lovart 与 Renoise。",
    eyebrow: "透明计费对比",
    title: "上游供应商公开价格，逐项并排对比。",
    subtitle:
      "Berryon Cloud 按「上游公开价 + 5.5% 充值费（+ $0.40/次，最低 $10）」透明计费，1 credit = $0.01 USD，算力永久有效；也可自托管接入自己的 API Key，平台抽成为 $0。",
    formulaCards: [
      {
        label: "Berryon Cloud 公式",
        value: "上游公价 + 5.5%（+ $0.40/次）",
        detail: "最低充值 $10 · 1 credit = $0.01 USD · 积分永久不过期",
      },
      {
        label: "Berryon 自托管 BYOK",
        value: "$0 平台抽成",
        detail: "自带 APIMart / fal.ai Key · 直接由上游供应商结算",
      },
      {
        label: "图片模型价格优势",
        value: "比年付套餐低 3x–9x",
        detail: "无月度席位绑定，也无月底积分清零",
      },
    ],
    simulator: {
      eyebrow: "充值费用明细模拟器",
      title: "充值前看清每一笔费用",
      description: "选择常见充值档位，查看 5.5% 服务费、$0.40 固定手续费、实付总额与实际到账积分。",
      presetLabel: "充值面额",
      creditValueLabel: "实际可用算力额度",
      percentageFeeLabel: "5.5% 平台与通道费",
      fixedFeeLabel: "单笔固定费用",
      totalChargeLabel: "结账实付总额",
      creditsGrantedLabel: "到账积分（永久有效）",
      effectiveRateLabel: "折合每积分成本",
      selfHostLabel: "自托管 BYOK 平台费",
      selfHostValue: "$0.00（直接向 APIMart / fal.ai 结算）",
    },
    filters: {
      all: "全部模型",
      image: "图片模型",
      video: "视频模型",
      supplierLabel: "上游供应商",
      supplierAll: "全部供应商",
      countSuffix: "项模型规格",
    },
    table: {
      eyebrow: "实测价格对比表",
      title: "上游公开价 vs Berryon 与同类平台",
      description:
        "Berryon Cloud 单价按上游公开价 × 1.055 估算。Lovart 与 Renoise 列展示已核实的 Standard / Pro（或 Advanced）年付套餐折算单价及倍数。",
      caption: "各模型上游公价、Berryon Cloud、Berryon 自托管、Lovart 与 Renoise 单价对比表",
      headers: {
        model: "模型",
        spec: "规格",
        supplier: "上游供应商",
        supplierList: "上游公开价",
        berryonCloud: "Berryon Cloud (+5.5%)",
        berryonSelfHost: "Berryon 自托管",
        lovart: "Lovart (Std / Pro 年付)",
        renoise: "Renoise (Std / Adv 年付)",
      },
      selfHostValue: "$0 平台费",
      notPublished: "—",
    },
    competitorsWin: {
      eyebrow: "坦诚对比 · 竞品更有优势的场景",
      title: "重度年付视频订阅何时比按量付费更划算",
      body: "我们直接公开 Berryon 并非最便宜的场景：在重度年付方案（Lovart Pro Annual 与 Renoise Advanced Annual）下，如果你每个月都能用满额度，Seedance 2.0、Seedance 2.5 和 MAGI-2 等视频模型的折算每秒单价可能达到上游公开价的 0.46x–0.95x，低于按量付费。",
      points: [
        "如果你每月高频消耗大量 Seedance 2.0、Seedance 2.5 或 MAGI-2 视频额度且能接受年付锁定，重度年付套餐（Lovart Pro Annual / Renoise Advanced Annual）通常更省。",
        "如果你希望 1 credit = $0.01 USD 且积分永久不过期、无年付锁定，并在 Nano Banana 2、Nano Banana Pro、Seedream、GPT Image 等图片模型上获得低 3x–9x 的成本，Berryon Cloud 更合适。",
        "如果你希望 $0 平台费用并直接对接自己的 APIMart 或 fal.ai 密钥，可选择 AGPL-3.0 自托管 BYOK 模式。",
      ],
    },
    ctas: {
      cloudPricing: "查看 Cloud 充值方案",
      selfHostDocs: "自托管指南 (AGPL-3.0)",
      enterprise: "企业商业授权",
    },
    footnote:
      "上游价格依据公开发布时的 APIMart 与 fal.ai 价目表整理；竞品年付折算倍率基于 Standard / Pro / Advanced 年付方案在满额使用下的测算值。",
  },
};
