import { COMPETITOR_RATES_CHECKED_AT } from "@repo/shared";
import { MARKETING_BILLING } from "../../lib/format-usd";

export type ComparePricingLocale = "en" | "zh-CN";

export interface ComparePricingCopy {
  seoTitle: string;
  seoDescription: string;
  banner: {
    eyebrow: string;
    headline: string;
    line: string;
    selfHostCta: string;
    cloudCta: string;
  };
  title: string;
  subtitle: string;
  tabs: { ariaLabel: string; image: string; video: string };
  units: { image: string; grid: string; second: string };
  /** Display names for catalog image specs that need translating; others show as-is. */
  specLabels: Readonly<Record<string, string>>;
  /** Video clip length, e.g. "5s" or "5 秒". */
  seconds: (count: string) => string;
  billing: { title: string; points: readonly string[] };
  selfHost: { title: string; body: string; link: string };
  method: { title: string; body: string };
}

/** "$1" rather than "$1.00" for whole-dollar amounts in running copy. */
const signupBalance = MARKETING_BILLING.signupBalance.replace(/\.00$/, "");
const { maxTopUp, minTopUp, usageMarkup } = MARKETING_BILLING;

function formatCheckedAt(locale: ComparePricingLocale): string {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${COMPETITOR_RATES_CHECKED_AT}T00:00:00Z`));
}

export const SELF_HOST_REPO_URL = "https://github.com/Berryon/berryon";
export const SELF_HOST_GUIDE_URL = `${SELF_HOST_REPO_URL}#quick-start-self-host-with-docker-compose-3-minutes`;

export const comparePricingCopy: Record<ComparePricingLocale, ComparePricingCopy> = {
  en: {
    seoTitle: "AI Image and Video Prices: Berryon vs Lovart vs Renoise | Berryon",
    seoDescription: `What one image or one second of video costs on Berryon Cloud, Lovart and Renoise. Berryon Cloud charges each supplier's public price plus a ${usageMarkup} platform fee, with no top-up fee, and self-hosting has no platform fee.`,
    banner: {
      eyebrow: "Open source · AGPL-3.0",
      headline: "Run Berryon on your own server and pay model providers directly.",
      line: `$0 platform fee with your own API keys. Berryon Cloud adds ${usageMarkup} to the same supplier price and charges nothing to top up.`,
      selfHostCta: "Self-host from GitHub",
      cloudCta: `Start on Cloud (${signupBalance} included)`,
    },
    title: "What one image or one second of video costs",
    subtitle: `Berryon prices include the ${usageMarkup} platform fee. Lovart and Renoise prices are their published standard rates, checked ${formatCheckedAt("en")}.`,
    tabs: { ariaLabel: "Model type", image: "Image", video: "Video" },
    units: { image: "per image", grid: "per grid", second: "per second" },
    specLabels: { "Low 1K": "Low · 1K", "Med 1K": "Medium · 1K", "High 1K": "High · 1K" },
    seconds: (count) => `${count}s`,
    billing: {
      title: "How Berryon Cloud billing works",
      points: [
        `Top up any amount from ${minTopUp} to ${maxTopUp} with no fee. Your balance grows by exactly the amount you pay.`,
        `Each generation costs the supplier's public price plus ${usageMarkup}, which covers payment processing, hosting and storage. A failed generation goes back to your balance.`,
        `Agent chat is charged for the DeepSeek tokens it uses plus the same ${usageMarkup}, usually about $0.01 a turn.`,
        `Your balance doesn't expire. New accounts start with ${signupBalance}.`,
      ],
    },
    selfHost: {
      title: "Self-host",
      body: "Self-hosting costs nothing. Add an APIMart or fal.ai key for images and video, plus an OpenAI- or Anthropic-compatible key for the Agent, and pay those providers directly.",
      link: "Read the setup guide",
    },
    method: {
      title: "How we compare",
      body: `Berryon prices are each supplier's public price list plus the ${usageMarkup} platform fee. Competitor prices come from their public pricing pages, checked ${formatCheckedAt("en")}.`,
    },
  },
  "zh-CN": {
    seoTitle: "AI 图片与视频价格对比：Berryon、Lovart、Renoise | Berryon",
    seoDescription: `一张图、一秒视频在 Berryon Cloud、Lovart 和 Renoise 上各要多少钱。Berryon Cloud 按供应商公开价加 ${usageMarkup} 平台服务费扣费，充值不收手续费；自托管不收平台费。`,
    banner: {
      eyebrow: "开源 · AGPL-3.0",
      headline: "把 Berryon 部署在自己的服务器上，直接向模型供应商付费。",
      line: `用自己的 API Key，平台费为 $0。Berryon Cloud 在同样的供应商价格上加 ${usageMarkup}，充值不收手续费。`,
      selfHostCta: "从 GitHub 自托管",
      cloudCta: `开始使用 Cloud（含 ${signupBalance} 余额）`,
    },
    title: "生成一张图、一秒视频要花多少钱",
    subtitle: `Berryon 价格已含 ${usageMarkup} 平台服务费。Lovart 和 Renoise 价格取自其公开的标准价，核对于 ${formatCheckedAt("zh-CN")}。`,
    tabs: { ariaLabel: "模型类型", image: "图片", video: "视频" },
    units: { image: "每张", grid: "每组", second: "每秒" },
    specLabels: {
      "Low 1K": "低画质 · 1K",
      "Med 1K": "中画质 · 1K",
      "High 1K": "高画质 · 1K",
      "4-image grid": "四宫格",
    },
    seconds: (count) => `${count} 秒`,
    billing: {
      title: "Berryon Cloud 怎么计费",
      points: [
        `充值金额可在 ${minTopUp} 到 ${maxTopUp} 之间任选，不收手续费，付多少余额就加多少。`,
        `每次生成按供应商公开价加 ${usageMarkup} 扣费，这部分用于支付处理、服务器和存储。生成失败的费用会退回余额。`,
        `Agent 对话按实际用掉的 DeepSeek token 加同样的 ${usageMarkup} 计费，通常每轮约 $0.01。`,
        `余额永不过期。新账户自带 ${signupBalance} 余额。`,
      ],
    },
    selfHost: {
      title: "自托管",
      body: "自托管不收任何费用。填一个 APIMart 或 fal.ai 的 Key 用来生成图片和视频，再填一个兼容 OpenAI 或 Anthropic 的 Key 给 Agent 用，费用直接付给这些供应商。",
      link: "查看部署指南",
    },
    method: {
      title: "价格怎么比",
      body: `Berryon 价格为各供应商的公开价目表加 ${usageMarkup} 平台服务费。竞品价格来自它们官网的公开定价页，核对于 ${formatCheckedAt("zh-CN")}。`,
    },
  },
};
