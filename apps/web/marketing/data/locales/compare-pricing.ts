import { MARKETING_BILLING } from "../../lib/format-usd";
import { nanoBananaAdvantageRange } from "../../lib/marketing-price";

const advantageRange = nanoBananaAdvantageRange();

export type ComparePricingLocale = "en" | "zh-CN";

export interface ComparePricingCopy {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  callout: {
    ariaLabel: string;
    selfHost: { label: string; value: string; detail: string };
    cloud: { label: string; value: string; detail: string };
  };
  benchmarks: {
    eyebrow: string;
    title: string;
    description: string;
    ariaLabel: string;
    legend: {
      selfHost: string;
      cloud: string;
      competitor: string;
      heavyAnnual: string;
      reference: string;
    };
    empty: string;
  };
  formulaAriaLabel: string;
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
    creditValueLabel: string; // "Balance added": the key name is read by apps/web/src/pages/compare-pricing.tsx
    percentageFeeLabel: string;
    fixedFeeLabel: string;
    totalChargeLabel: string;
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
  billingPathsNote: {
    title: string;
    body: string;
  };
  ctas: {
    openCanvas: string;
    cloudPricing: string;
    selfHostDocs: string;
    enterprise: string;
  };
  footnote: string;
}

export const comparePricingCopy: Record<ComparePricingLocale, ComparePricingCopy> = {
  en: {
    seoTitle: "Compare AI Model Pricing: Upstream Supplier List vs Berryon | Berryon",
    seoDescription:
      "Line-by-line price transparency: APIMart public list prices compared with Berryon Cloud (supplier list price, 5.5% + $0.40 per top-up), Berryon Self-Host ($0 platform fee), Lovart, and Renoise.",
    eyebrow: "Open Pricing Benchmark",
    title: "What one generation costs, published side by side.",
    subtitle:
      "Berryon Cloud charges each generation at the supplier's public list price. You prepay a USD balance that never expires, and each top-up adds 5.5% + $0.40 at checkout ($10 minimum). Or self-host with your own API keys and pay the providers directly.",
    callout: {
      ariaLabel: "Pricing summary",
      selfHost: {
        label: "Open-Source Self-Host BYOK",
        value: "$0 platform fee",
        detail: "Plug in your APIMart or fal.ai key and pay the upstream list price directly.",
      },
      cloud: {
        label: "Berryon Cloud Prepaid Balance",
        value: "Supplier list price, 5.5% + $0.40 per top-up",
        detail: "A prepaid USD balance that never expires. No subscription.",
      },
    },
    benchmarks: {
      eyebrow: "Visual benchmark",
      title: "Cost per generation, side by side",
      description:
        "Bars are normalized within each card. Berryon Self-Host is the supplier list price; Berryon Cloud is the supplier list price plus the 5.5% top-up fee. Competitor bars are published standard rates from the shared pricing catalog.",
      ariaLabel: "Per-generation price benchmarks",
      legend: {
        selfHost: "Berryon Self-Host",
        cloud: "Berryon Cloud",
        competitor: "Competitor plan",
        heavyAnnual: "Heavy annual bundle",
        reference: "Same-model tier",
      },
      empty: "No benchmark cards in this category.",
    },
    formulaAriaLabel: "Pricing formulas",
    formulaCards: [
      {
        label: "Berryon Cloud Formula",
        value: "Supplier list price + 5.5% (+ $0.40/top-up)",
        detail: "Minimum $10 top-up · Balance never expires",
      },
      {
        label: "Berryon Self-Host BYOK",
        value: "$0 Platform Fee",
        detail: "Bring your own APIMart / fal.ai keys · Direct supplier billing",
      },
      {
        label: "Verified Image Advantage",
        value: `${advantageRange} lower on Nano Banana 2 & Pro`,
        detail:
          "Verified only on Nano Banana 2 & Nano Banana Pro against published standard rates, with the 5.5% top-up fee included and the $0.40 per top-up left out",
      },
    ],
    simulator: {
      eyebrow: "TOP-UP BREAKDOWN SIMULATOR",
      title: "See the exact fee before you top up",
      description:
        "Select a top-up pack size to inspect the 5.5% fee, $0.40 fixed payment fee, total checkout charge, and the balance added.",
      presetLabel: "Top-up amount",
      creditValueLabel: "Balance added",
      percentageFeeLabel: "5.5% platform & processing fee",
      fixedFeeLabel: "Fixed top-up fee",
      totalChargeLabel: "Total checkout charge",
      effectiveRateLabel: "Paid per $1 of balance",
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
      eyebrow: "Model pricing comparison",
      title: "Supplier public list vs. Berryon & studio platforms",
      description:
        "Berryon Cloud shows the billed USD: the supplier list price plus the 5.5% top-up fee. Lovart and Renoise columns show published rates and ratios vs. Supplier Public List where verified.",
      caption:
        "Model-by-model comparison of upstream list price, Berryon Cloud billed USD, Berryon Self-Host, Lovart, and Renoise",
      headers: {
        model: "Model",
        spec: "Spec",
        supplier: "Upstream Supplier",
        supplierList: "Supplier List",
        berryonCloud: "Berryon Cloud (Billed +5.5%)",
        berryonSelfHost: "Berryon Self-Host",
        lovart: "Lovart (vs. Supplier Public List)",
        renoise: "Renoise (vs. Supplier Public List)",
      },
      selfHostValue: "$0 fee",
      notPublished: "Not published",
    },
    competitorsWin: {
      eyebrow: "TRADE-OFFS · WHERE COMPETITORS WIN",
      title: "When heavy annual video subscriptions beat pay-as-you-go",
      body: "We publish the cases where Berryon costs more. On heavy annual subscriptions (Lovart Pro Annual and Renoise Advanced Annual), effective per-second rates on video models like Seedance 2.0, Seedance 2.5, and MAGI-2 can drop to 0.46x–0.95x of upstream supplier list prices if you consume nearly your entire monthly quota.",
      points: [
        "Choose a heavy annual bundle (Lovart Pro Annual / Renoise Advanced Annual) if you burn through large monthly Seedance 2.0, Seedance 2.5, or MAGI-2 video quotas every month.",
        `Choose Berryon Cloud if you want a USD balance that never expires, no annual lock-in, and a verified ${advantageRange} lower billed cost on Nano Banana 2 and Nano Banana Pro.`,
        "Choose Berryon Self-Host BYOK if you want $0 platform fee and direct billing with APIMart or fal.ai under AGPL-3.0.",
      ],
    },
    billingPathsNote: {
      title: "How Self-Host and Cloud top-ups differ",
      body: `Self-Host (AGPL-3.0 BYOK) has no balance: you bring your own provider keys and pay the providers directly. A Berryon Cloud top-up is any amount from ${MARKETING_BILLING.minTopUp} to ${MARKETING_BILLING.maxTopUp}. Checkout adds ${MARKETING_BILLING.topUpFee}, and the balance grows by exactly the amount you chose.`,
    },
    ctas: {
      openCanvas: "Open Canvas",
      cloudPricing: "View Cloud Pricing",
      selfHostDocs: "Self-Host Quickstart",
      enterprise: "Enterprise Commercial License",
    },
    footnote:
      "Upstream supplier list prices reflect public APIMart rate cards at publication. Berryon Cloud billed USD equals the supplier list price × 1.055 (excluding the $0.40 fixed fee per top-up). Competitor ratios compare Lovart / Renoise against each model's Supplier Public List price assuming full annual quota utilization.",
  },
  "zh-CN": {
    seoTitle: "模型价格对比与透明计费：上游公价 vs Berryon | Berryon",
    seoDescription:
      "逐模型透明对比：APIMart 上游公开价格对比 Berryon Cloud（供应商公开标价，每次充值加收 5.5% + $0.40）、Berryon 自托管 BYOK（$0 平台费）、Lovart 与 Renoise。",
    eyebrow: "开放价格基准",
    title: "一次生成多少钱，并排公开。",
    subtitle:
      "Berryon Cloud 按供应商的公开标价收取每次生成的费用。你预充美元余额，余额永不过期；每次充值在结账时加收 5.5% + $0.40（最低 $10）。也可以自托管，接入自己的 API Key，直接向供应商付费。",
    callout: {
      ariaLabel: "计费摘要",
      selfHost: {
        label: "开源自托管 BYOK",
        value: "$0 平台费",
        detail: "接入你自己的 APIMart 或 fal.ai Key，直接按上游公开价向供应商付费。",
      },
      cloud: {
        label: "Berryon Cloud 预充余额",
        value: "供应商公开标价，每次充值加收 5.5% + $0.40",
        detail: "预充的美元余额，永不过期，没有订阅。",
      },
    },
    benchmarks: {
      eyebrow: "可视化基准",
      title: "单次生成成本并排对比",
      description:
        "每张卡片内的柱长独立归一化。Berryon 自托管为上游公开价；Berryon Cloud 为供应商公开标价加 5.5% 充值费；竞品柱来自共享定价目录中的已核实标准单价。",
      ariaLabel: "单次生成价格基准",
      legend: {
        selfHost: "Berryon 自托管",
        cloud: "Berryon Cloud",
        competitor: "竞品方案",
        heavyAnnual: "重度年付套餐",
        reference: "同模型档位",
      },
      empty: "该分类下暂无基准卡片。",
    },
    formulaAriaLabel: "计费公式",
    formulaCards: [
      {
        label: "Berryon Cloud 公式",
        value: "供应商公开标价 + 5.5%（+ $0.40/次）",
        detail: "最低充值 $10 · 余额永不过期",
      },
      {
        label: "Berryon 自托管 BYOK",
        value: "$0 平台抽成",
        detail: "自带 APIMart / fal.ai Key · 直接由上游供应商结算",
      },
      {
        label: "已核实图片价格优势",
        value: `Nano Banana 2 与 Pro 低 ${advantageRange}`,
        detail:
          "仅针对已核实竞品数据的 Nano Banana 2 与 Pro，按已计入 5.5% 充值费、不含每次充值 $0.40 的价格比较",
      },
    ],
    simulator: {
      eyebrow: "充值费用明细模拟器",
      title: "充值前看清每一笔费用",
      description: "选择常见充值档位，查看 5.5% 服务费、$0.40 固定手续费、实付总额与到账余额。",
      presetLabel: "充值面额",
      creditValueLabel: "到账余额",
      percentageFeeLabel: "5.5% 平台与通道费",
      fixedFeeLabel: "单笔固定费用",
      totalChargeLabel: "结账实付总额",
      effectiveRateLabel: "每 $1 余额实付",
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
      eyebrow: "模型价格对比表",
      title: "上游公开价 vs Berryon 与同类平台",
      description:
        "Berryon Cloud 展示实付美元：供应商公开标价加 5.5% 充值费。Lovart 与 Renoise 列展示已核实单价及其「对比上游公开价」倍率。",
      caption: "各模型上游公价、Berryon Cloud 实付单价、Berryon 自托管、Lovart 与 Renoise 对比表",
      headers: {
        model: "模型",
        spec: "规格",
        supplier: "上游供应商",
        supplierList: "上游公开价",
        berryonCloud: "Berryon Cloud（实付 +5.5%）",
        berryonSelfHost: "Berryon 自托管",
        lovart: "Lovart（对比上游公开价）",
        renoise: "Renoise（对比上游公开价）",
      },
      selfHostValue: "$0 平台费",
      notPublished: "未公布",
    },
    competitorsWin: {
      eyebrow: "取舍 · 竞品更有优势的场景",
      title: "重度年付视频订阅何时比按量付费更划算",
      body: "我们直接公开 Berryon 价格更高的场景：在重度年付方案（Lovart Pro Annual 与 Renoise Advanced Annual）下，如果你每个月都能用满额度，Seedance 2.0、Seedance 2.5 和 MAGI-2 等视频模型的折算每秒单价可能达到上游公开价的 0.46x–0.95x，低于按量付费。",
      points: [
        "如果你每月高频消耗大量 Seedance 2.0、Seedance 2.5 或 MAGI-2 视频额度且能接受年付锁定，重度年付套餐（Lovart Pro Annual / Renoise Advanced Annual）通常更省。",
        `如果你希望美元余额永不过期、没有年付锁定，并在已核实的 Nano Banana 2 与 Nano Banana Pro 上获得低 ${advantageRange} 的实际生图成本，Berryon Cloud 更合适。`,
        "如果你希望 $0 平台费用并直接对接自己的 APIMart 或 fal.ai 密钥，可选择 AGPL-3.0 自托管 BYOK 模式。",
      ],
    },
    billingPathsNote: {
      title: "自托管与 Cloud 充值的区别",
      body: `自托管（AGPL-3.0 BYOK）没有余额：你自带供应商 Key，直接向供应商付费。Berryon Cloud 的充值金额可以是 ${MARKETING_BILLING.minTopUp} 到 ${MARKETING_BILLING.maxTopUp} 之间的任意数额，结账时加收 ${MARKETING_BILLING.topUpFee}，余额恰好增加你选择的金额。`,
    },
    ctas: {
      openCanvas: "打开画布",
      cloudPricing: "查看 Cloud 价格",
      selfHostDocs: "自托管快速上手",
      enterprise: "企业商业授权",
    },
    footnote:
      "上游价格依据公开发布时的 APIMart 价目表整理；Berryon Cloud 实付美元按「供应商公开标价 × 1.055」计算（不含每笔充值的 $0.40 固定费用）；竞品倍率均为对比对应模型「上游公开价」且假设年付额度满额使用下的测算值。",
  },
};
