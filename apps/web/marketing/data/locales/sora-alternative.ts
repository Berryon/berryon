import type { MarketingLocale } from "../../lib/i18n";
import { SIGNUP_BALANCE_LEGACY_CREDIT_UNITS as SIGNUP_BONUS_CREDITS } from "../../lib/legacy-credit-units";
import {
  type SoraAlternativeAudio,
  type soraAlternativeModels,
  soraAlternativeSampleQuote,
} from "../sora-alternative";

type ModelId = (typeof soraAlternativeModels)[number]["modelId"];

type SoraAlternativeCopy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  facts: string;
  lede: string;
  generateCta: string;
  canvasCta: string;
  creditsCta: string;
  comparisonTitle: string;
  comparisonIntro: string;
  comparisonNote: string;
  promptLabel: string;
  play: string;
  pause: string;
  pageMark: string;
  brandTitle: string;
  brandIntro: string;
  brand: Record<
    "veo-coast" | "grok-mug" | "minimax-sign",
    { title: string; caption: string; alt: string }
  >;
  generatorTitle: string;
  generatorNote: string;
  tableTitle: string;
  tableHead: readonly string[];
  modelName: Record<ModelId, string>;
  duration: Record<ModelId, string>;
  realism: Record<ModelId, string>;
  quoteSetting: Record<ModelId, string>;
  audio: Record<SoraAlternativeAudio, string>;
  planAny: string;
  planStarter: string;
  tableNote: string;
  alsoLive: string;
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
  sourcesTitle: string;
  sources: readonly string[];
};

const en: SoraAlternativeCopy = {
  title: "Best Sora alternatives you can use now | Berryon",
  description:
    "Need a Sora alternative? The Videos API shut down on September 24, 2026. Compare live Berryon models on one prompt, then generate it here.",
  h1: "Best Sora alternatives you can use now",
  eyebrow: "After Sora",
  facts: "Videos API closed September 24, 2026 · Berryon does not run Sora",
  lede: "OpenAI shut down sora-2, sora-2-pro, and the Videos API on September 24, 2026, and lists no replacement API. The clips below are Berryon outputs from models this product can run today.",
  generateCta: "Generate this prompt",
  canvasCta: "Open Seedance 2.5 on the canvas",
  creditsCta: "Credit packs",
  comparisonTitle: "Same prompt: Seedance 2.0 and 2.5",
  comparisonIntro:
    "One 15-second indoor volleyball brief, 720p, 16:9, audio requested, no reference images. Both clips were generated on Berryon on September 16, 2026.",
  comparisonNote:
    "The berryon.ai label on each player is this page’s mark. These two clips do not spell berryon.ai in the frame. Kling 3.0 Pro, Veo 3.1, Grok Imagine Video 1.5, and MiniMax H3 do not have a published take of this prompt.",
  promptLabel: "Shared prompt",
  play: "Play together",
  pause: "Pause",
  pageMark: "berryon.ai",
  brandTitle: "Readable berryon.ai, on other live models",
  brandIntro:
    "These three studies use different briefs. Each prompt asked for the readable lowercase text berryon.ai. They are not the volleyball comparison.",
  brand: {
    "veo-coast": {
      title: "Veo 3.1",
      alt: "Coastal drone shot with berryon.ai on a trail sign",
      caption:
        "veo-3.1-generate-preview, 8 seconds, 16:9. Readable berryon.ai is on a wooden trail sign. Berryon does not send an audio flag for this model.",
    },
    "grok-mug": {
      title: "Grok Imagine Video 1.5",
      alt: "White mug printed with berryon.ai",
      caption:
        "grok-imagine-video-1.5, 6 seconds, 720p, 16:9. The mug is printed with berryon.ai. This published clip has audio. The request does not send a separate audio flag.",
    },
    "minimax-sign": {
      title: "MiniMax H3",
      alt: "Market stall sign that reads berryon.ai",
      caption:
        "minimax-h3, 6 seconds, 2K, 16:9. A wooden market sign reads berryon.ai. This published clip has audio. The request does not send a separate audio flag.",
    },
  },
  generatorTitle: "Run the volleyball prompt",
  generatorNote: `The form submits a real Berryon job. It opens on Seedance 2.5 at 15 seconds and 720p, the same brief as the pair above. That quote is ${soraAlternativeSampleQuote} credits. A new account receives ${SIGNUP_BONUS_CREDITS} permanent credits once, so this sample needs a credit pack. Switching models keeps the prompt and resets duration to a value that model allows. Veo 3.1 only offers 4, 6, or 8 seconds. Kling 3.0 Pro stops at 15 seconds and does not receive an audio flag.`,
  tableTitle: "What Berryon can run today",
  tableHead: ["Model", "Duration", "Audio", "Realism", "Plan", "Credits"],
  modelName: {
    "seedance-2.5": "Seedance 2.5",
    "seedance-2.0": "Seedance 2.0",
    "kling-v3-pro": "Kling 3.0 Pro",
    "veo-3.1-generate-preview": "Veo 3.1",
    "grok-imagine-video-1.5": "Grok Imagine Video 1.5",
    "minimax-h3": "MiniMax H3",
  },
  duration: {
    "seedance-2.5": "4–30s",
    "seedance-2.0": "4–15s",
    "kling-v3-pro": "3–15s",
    "veo-3.1-generate-preview": "4, 6, or 8s",
    "grok-imagine-video-1.5": "1–15s",
    "minimax-h3": "4–15s",
  },
  realism: {
    "seedance-2.5":
      "Longest single take here, with audio requested. Closest duration to a Sora 2 brief, which reached 20 seconds.",
    "seedance-2.0":
      "Same volleyball prompt as 2.5. Shorter cap. Reference images stay on the canvas. Starter plan.",
    "kling-v3-pro":
      "Motion studies up to 15 seconds. No published take of the volleyball prompt. Kling 4.0 is not live.",
    "veo-3.1-generate-preview":
      "Short cinematic clips. The coast study is 8 seconds. No resolution control, and no audio flag.",
    "grok-imagine-video-1.5":
      "Short clips. The mug study is 6 seconds at 720p and includes audio on the file.",
    "minimax-h3": "Up to 2K. The market study is 6 seconds and includes audio on the file.",
  },
  quoteSetting: {
    "seedance-2.5": "15s · 720p",
    "seedance-2.0": "15s · 720p",
    "kling-v3-pro": "15s",
    "veo-3.1-generate-preview": "8s",
    "grok-imagine-video-1.5": "6s · 720p",
    "minimax-h3": "6s · 2K",
  },
  audio: {
    requested: "On. Berryon sends an audio flag.",
    "not-requested": "Not requested. Berryon sends no audio flag.",
    "native-on-proof": "Audio is on the published clip. No separate audio flag is sent.",
  },
  planAny: "Any plan",
  planStarter: "Starter plan",
  tableNote:
    "Credits are the Berryon quote for the setting in that row. They are not a per-second list price.",
  alsoLive:
    "Veo Fast, Seedance 2.0 Fast, Seedance 1.5 Pro, and Happy Horse also run on Berryon. They are not in this comparison.",
  faqTitle: "Sora alternative FAQ",
  faqs: [
    [
      "Can I reuse a Sora prompt?",
      "Yes. Keep the subject, the order of actions, the camera, and the sound, and drop Sora-only settings. This page fills the generator with the volleyball brief already run on Seedance 2.0 and 2.5. Veo 3.1 only generates 4, 6, or 8 seconds, so shorten the timeline in the prompt if you pick it. Kling 3.0 Pro stops at 15 seconds.",
    ],
    [
      "Which live model is closest to the Sora 2 look?",
      "Berryon does not run Sora 2. For length and sound together, Seedance 2.5 is the closest model that runs here: 4–30 seconds, with an audio flag on the request. Sora 2 generations reached 20 seconds. The published pair is 15 seconds at 720p. Kling 4.0 is not in the Berryon registry. Kling 3.0 Pro runs at 3–15 seconds, without an audio flag, on a Starter plan.",
    ],
    [
      "Do I get free credits?",
      `A new account receives ${SIGNUP_BONUS_CREDITS} permanent credits once. Daily rewards are off. The 15-second 720p Seedance 2.5 sample quotes ${soraAlternativeSampleQuote} credits, so that run needs a one-time credit pack. The generator shows the quote before you submit.`,
    ],
    [
      "Is Kling 4.0 on Berryon?",
      "No. Berryon generates with kling-v3-pro, Kling 3.0 Pro. There is no Kling 4.0 id in the model registry, so this page does not offer it.",
    ],
    [
      "Does Berryon still run Sora?",
      "No. The Sora web and app closed on April 26, 2026. The Videos API, sora-2, and sora-2-pro shut down on September 24, 2026. OpenAI lists no replacement API.",
    ],
  ],
  relatedTitle: "Related models",
  related: [
    ["AI video generator", "/ai-video-generator"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["Seedance 2.5 vs 2.0", "/seedance-2-5-vs-2-0"],
    ["Kling 3.0 Pro", "/kling-3-0"],
    ["Kling 4.0, not live", "/kling-4-0"],
    ["Grok Imagine Video", "/grok-imagine-video"],
    ["MiniMax H3", "/minimax-h3"],
    ["Veo 3.1", "/veo-3-1"],
  ],
  sourcesTitle: "Sources",
  sources: [
    "OpenAI · API deprecations",
    "OpenAI · Video generation guide",
    "OpenAI Help · Sora discontinuation",
  ],
};

const zh: SoraAlternativeCopy = {
  title: "现在可用的 Sora 替代方案 | Berryon",
  description:
    "在找 Sora alternative？Videos API 已于 2026 年 9 月 24 日关闭。在 Berryon 上对照同一提示词的成片，并直接生成。",
  h1: "现在就能用的 Sora 替代方案",
  eyebrow: "Sora 之后",
  facts: "Videos API 于 2026 年 9 月 24 日关闭 · Berryon 不运行 Sora",
  lede: "OpenAI 已于 2026 年 9 月 24 日关闭 sora-2、sora-2-pro 和 Videos API，且没有列出替代 API。下面的成片都来自 Berryon 今天可以运行的模型。",
  generateCta: "用这条提示词生成",
  canvasCta: "在画布打开 Seedance 2.5",
  creditsCta: "积分包",
  comparisonTitle: "同一提示词：Seedance 2.0 与 2.5",
  comparisonIntro:
    "一条 15 秒的室内排球简报，720p，16:9，请求开启声音，没有参考图。两段都于 2026 年 9 月 16 日在 Berryon 生成。",
  comparisonNote:
    "播放器上的 berryon.ai 是本页标记。这两段成片的画面里没有拼出 berryon.ai。Kling 3.0 Pro、Veo 3.1、Grok Imagine Video 1.5 和 MiniMax H3 没有这条提示词的已发布成片。",
  promptLabel: "共用提示词",
  play: "同时播放",
  pause: "暂停",
  pageMark: "berryon.ai",
  brandTitle: "其他在线模型里的可读 berryon.ai",
  brandIntro:
    "这三段用的是不同简报。每条提示词都要求画面里出现可读的小写 berryon.ai。它们不是上面的排球对照。",
  brand: {
    "veo-coast": {
      title: "Veo 3.1",
      alt: "海岸航拍，路标上有 berryon.ai",
      caption:
        "veo-3.1-generate-preview，8 秒，16:9。木制路标上有可读的 berryon.ai。Berryon 不为这个模型发送声音开关。",
    },
    "grok-mug": {
      title: "Grok Imagine Video 1.5",
      alt: "印着 berryon.ai 的白杯子",
      caption:
        "grok-imagine-video-1.5，6 秒，720p，16:9。杯子上印着 berryon.ai。这段已发布成片带声音。请求本身不另发声音开关。",
    },
    "minimax-sign": {
      title: "MiniMax H3",
      alt: "写着 berryon.ai 的市集招牌",
      caption:
        "minimax-h3，6 秒，2K，16:9。木招牌上写着 berryon.ai。这段已发布成片带声音。请求本身不另发声音开关。",
    },
  },
  generatorTitle: "跑这条排球提示词",
  generatorNote: `这个表单会提交一次真实的 Berryon 任务。默认是 Seedance 2.5、15 秒、720p，和上面那对成片同一条简报。报价是 ${soraAlternativeSampleQuote} 积分。新账户一次性获得 ${SIGNUP_BONUS_CREDITS} 永久积分，所以这条样例需要积分包。切换模型会保留提示词，并把时长改到该模型允许的值。Veo 3.1 只有 4、6 或 8 秒。Kling 3.0 Pro 最长 15 秒，且不会收到声音开关。`,
  tableTitle: "Berryon 今天能跑的模型",
  tableHead: ["模型", "时长", "声音", "画面", "方案", "积分"],
  modelName: en.modelName,
  duration: {
    "seedance-2.5": "4–30 秒",
    "seedance-2.0": "4–15 秒",
    "kling-v3-pro": "3–15 秒",
    "veo-3.1-generate-preview": "4、6 或 8 秒",
    "grok-imagine-video-1.5": "1–15 秒",
    "minimax-h3": "4–15 秒",
  },
  realism: {
    "seedance-2.5": "这里最长的单条成片，并且会请求声音。时长最接近 Sora 2，后者最长到 20 秒。",
    "seedance-2.0":
      "与 2.5 使用同一条排球提示词。时长更短。参考图在画布里使用。需要 Starter 方案。",
    "kling-v3-pro": "偏动作的 3–15 秒成片。没有这条排球提示词的已发布成片。Kling 4.0 尚未上线。",
    "veo-3.1-generate-preview": "短电影感成片。海岸样例是 8 秒。没有分辨率控件，也不发送声音开关。",
    "grok-imagine-video-1.5": "短片。杯子样例为 6 秒 720p，文件本身带声音。",
    "minimax-h3": "最高 2K。市集样例为 6 秒，文件本身带声音。",
  },
  quoteSetting: {
    "seedance-2.5": "15 秒 · 720p",
    "seedance-2.0": "15 秒 · 720p",
    "kling-v3-pro": "15 秒",
    "veo-3.1-generate-preview": "8 秒",
    "grok-imagine-video-1.5": "6 秒 · 720p",
    "minimax-h3": "6 秒 · 2K",
  },
  audio: {
    requested: "开启。Berryon 会发送声音开关。",
    "not-requested": "未请求。Berryon 不发送声音开关。",
    "native-on-proof": "已发布成片带声音。请求不另发声音开关。",
  },
  planAny: "任意方案",
  planStarter: "Starter 方案",
  tableNote: "积分是该行设置下的 Berryon 报价，不是按秒标价。",
  alsoLive:
    "Veo Fast、Seedance 2.0 Fast、Seedance 1.5 Pro 和 Happy Horse 也能在 Berryon 上运行。它们不在这张表里。",
  faqTitle: "Sora 替代常见问题",
  faqs: [
    [
      "原来的 Sora 提示词还能用吗？",
      "可以。保留主体、动作顺序、运镜和声音，去掉只属于 Sora 的参数。本页生成器填入的是已经在 Seedance 2.0 和 2.5 上跑过的排球简报。Veo 3.1 只能生成 4、6 或 8 秒，选它时请把提示词里的时间线缩短。Kling 3.0 Pro 最长 15 秒。",
    ],
    [
      "哪个在线模型最接近 Sora 2 的成片？",
      "Berryon 不运行 Sora 2。若同时看重时长和声音，目前最接近的是 Seedance 2.5：4–30 秒，请求会打开声音。Sora 2 的生成最长到 20 秒。本页已发布的对照是 15 秒、720p。Kling 4.0 不在 Berryon 的模型注册表里。Kling 3.0 Pro 可以生成 3–15 秒，不发送声音开关，且需要 Starter 方案。",
    ],
    [
      "新用户有免费积分吗？",
      `新账户一次性获得 ${SIGNUP_BONUS_CREDITS} 永久积分。每日奖励已关闭。15 秒、720p 的 Seedance 2.5 样例报价是 ${soraAlternativeSampleQuote} 积分，高于注册赠送，所以这条样例需要一次性积分包。提交前，生成器会显示报价。`,
    ],
    [
      "Berryon 上有 Kling 4.0 吗？",
      "没有。Berryon 用 kling-v3-pro，也就是 Kling 3.0 Pro 生成。模型注册表里没有 Kling 4.0，所以本页不提供它。",
    ],
    [
      "Berryon 还能跑 Sora 吗？",
      "不能。Sora 网页和 App 已于 2026 年 4 月 26 日关闭。Videos API、sora-2 和 sora-2-pro 已于 2026 年 9 月 24 日关闭。OpenAI 没有列出替代 API。",
    ],
  ],
  relatedTitle: "相关模型",
  related: [
    ["AI 视频生成器", "/ai-video-generator"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["Seedance 2.5 与 2.0", "/seedance-2-5-vs-2-0"],
    ["Kling 3.0 Pro", "/kling-3-0"],
    ["Kling 4.0，尚未上线", "/kling-4-0"],
    ["Grok Imagine Video", "/grok-imagine-video"],
    ["MiniMax H3", "/minimax-h3"],
    ["Veo 3.1", "/veo-3-1"],
  ],
  sourcesTitle: "来源",
  sources: ["OpenAI · API 弃用说明", "OpenAI · 视频生成指南", "OpenAI 帮助中心 · Sora 停用"],
};

export const soraAlternativePageLocales = [
  "en",
  "zh-CN",
] as const satisfies readonly MarketingLocale[];

const copies = { en, "zh-CN": zh } as const;

export function getSoraAlternativeCopy(locale: MarketingLocale) {
  if (locale === "zh-CN") return copies["zh-CN"];
  return copies.en;
}
