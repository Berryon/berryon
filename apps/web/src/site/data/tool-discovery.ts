import type { MarketingLocale } from "../lib/i18n";
import { browserImageToolPages } from "./browser-image-tools";
import { getHomeToolPreview } from "./home-tools";
import { imageToPromptCopy } from "./image-to-prompt";
import { beforeAfterRoute } from "./locales/before-after";
import { homeToolsCopy } from "./locales/home-tools";
import { socialImageCopy } from "./locales/social-image-packs";
import { utilityDiscoveryCopy } from "./locales/tool-discovery-utilities";
import { nanoBanana21Profile } from "./model-profiles/nano-banana-21";
import { SOCIAL_IMAGE_ROUTE } from "./social-image-presets";
import { styleCollection } from "./style-collection";
import { getToolCategory, type ToolCategory } from "./tool-categories";

export type DiscoveryTool = {
  href: string;
  label: string;
  body: string;
  category: ToolCategory;
  kind: "local" | "ai";
  beforeSrc?: string;
  afterSrc?: string;
};

export const HOME_FEATURED_TOOL_ROUTES = [
  "/ai-background-remover",
  "/ai-image-upscaler",
  "/ascii-art-generator",
  "/ai-dreamcore-generator",
  "/swiss-poster-maker",
  "/ai-character-sheet-generator",
] as const;

const homeCategoryRoutes: Record<ToolCategory, readonly string[]> = {
  edit: [
    "/ai-background-remover",
    "/ai-image-upscaler",
    "/image-layer-separator",
    "/image-to-prompt",
    "/batch-image-cropper",
    "/image-compressor",
  ],
  style: [
    "/ascii-art-generator",
    "/ai-age-filter",
    "/ai-dreamcore-generator",
    "/ai-fauvism-generator",
    "/photo-to-crayon",
    "/cut-paper-collage-maker",
  ],
  design: [
    "/swiss-poster-maker",
    "/brutalist-poster-maker",
    "/ai-logo-generator",
    "/ai-character-sheet-generator",
    "/sketch-to-image",
    "/seamless-texture-generator",
  ],
};

const megastructureDiscovery: Record<MarketingLocale, [string, string]> = {
  en: [
    "Megastructure AI",
    "Chinese megastructure stills and short AI video: cliff palaces, sky lounges, mountain temple cities.",
  ],
  "zh-CN": ["巨构 / 巨型建筑 AI", "中式巨构静帧与短视频：悬崖宫殿、空中楼阁、山岳寺城。"],
  ja: [
    "メガストラクチャー AI",
    "中華風メガ建築の静止画と短いAI動画。崖の宮殿、空中楼閣、山岳寺院都市。",
  ],
  ko: ["메가스트럭처 AI", "중식 거구 스틸과 짧은 AI 영상. 절벽 궁전, 공중 누각, 산악 사원 도시."],
};

const layerLabels: Record<MarketingLocale, string> = {
  en: "Separate image layers",
  "zh-CN": "拆分图片图层",
  ja: "画像をレイヤーに分離",
  ko: "이미지 레이어 분리",
};

const megalophobiaPicturesDiscovery: Record<MarketingLocale, [string, string]> = {
  en: [
    "Megalophobia Pictures",
    "AI stills of endless halls, crater rims, and deep shafts that evoke vast scale, made with Seedream on the canvas.",
  ],
  "zh-CN": [
    "巨物恐惧症图片",
    "无尽大厅、陨石坑边缘、深井等巨大空间 AI 静图，在画布上用 Seedream 生成。",
  ],
  ja: ["巨物恐怖症の画像", "無限のホールや立坑など広大スケール静止画。Seedream。"],
  ko: ["거대공포증 이미지", "끝없는 홀·깊은 갱도 등 광대 스케일 스틸. Seedream."],
};

const aiMegastructureVideoDiscovery: Record<MarketingLocale, [string, string]> = {
  en: [
    "AI Megastructure Video",
    "Fly-through AI video of Chinese megastructures: cliff palaces, sky lounges, mountain temple cities, made with Seedance / Kling.",
  ],
  "zh-CN": [
    "巨构 AI 视频",
    "中式巨构 AI 飞掠短视频：悬崖宫殿、空中楼阁、山岳寺城，在画布上用 Seedance / Kling 生成。",
  ],
  ja: [
    "メガストラクチャー AI動画",
    "中華風メガ建築のフライスルーAI動画。崖の宮殿、空中楼閣、山岳寺院都市。Seedance / Kling。",
  ],
  ko: [
    "메가스트럭처 AI 영상",
    "중식 거구 플라이스루 AI 영상. 절벽 궁전, 공중 누각, 산악 사원 도시. Seedance / Kling.",
  ],
};

/** The page is English-only; discovery labels stay in English until it is translated. */
const hotelLobbyAiDiscovery: [string, string] = [
  "Hotel Lobby AI",
  "Two uploaded photos become one silent 4s vertical clip in a warm orange hotel-lobby booth, ready for the trend sound.",
];

/** The page is English-only; discovery labels stay in English until it is translated. */
const aiLoveStoryVideoDiscovery: [string, string] = [
  "AI Love Story Video",
  "Upload two photos and get a silent 4-second vertical love-story clip: couple, proposal or wedding styling, then add your own music.",
];

const liminalAiAlternativeDiscovery: [string, string] = [
  "Liminal AI alternative",
  "How Liminal AI's agentic UGC pipeline compares with Berryon's canvas for avatar video, pricing, voice and control.",
];

const aiAvatarVideoDiscovery: [string, string] = [
  "AI Avatar Video",
  "Turn one clear photo into a silent 4-second talking-head clip for presenter intros, UGC ads and explainers.",
];

const aiImageModelsForFashionDiscovery: [string, string] = [
  "AI image models for fashion",
  "A job-based guide to GPT Image 2.6, 2.5, SeedDream, FLUX.3 and Nano Banana 2 for campaigns, editorials, garment edits and product mockups.",
];

const gptImage26Discovery: [string, string] = [
  "GPT Image 2.6",
  "OpenAI's image model on APIMart: custom sizes up to 4K, low/medium/high quality, edits with up to 16 references, and animated GIF loops.",
];

/** The page is English-only; discovery labels stay in English until it is translated. */
const angryDanceFilterDiscovery: [string, string] = [
  "Angry Dance AI Video Generator",
  "Upload two photos and generate a silent 4-second 9:16 clip of the pair hitting an angry dance routine. Add the trend sound, then post it.",
];

/** The page is English-only; discovery labels stay in English until it is translated. */
const aiChristmasVideoDiscovery: [string, string] = [
  "AI Christmas Video Generator",
  "Describe a Christmas scene and get a silent 4-second 9:16 clip: a snowy street, a candlelit card, a tree-lit room. Add music in the app, then post or send it.",
];

/** The page is English-only; discovery labels stay in English until it is translated. */
const animateOldPhotosDiscovery: [string, string] = [
  "Animate an Old Photo",
  "Upload one old family photo and generate a silent four-second 9:16 clip with subtle motion. Keep the original face, clothing and background; add the trend sound inside your social app.",
];

/** The page is English-only; discovery labels stay in English until it is translated. */
const santaCaughtOnCameraDiscovery: [string, string] = [
  "Santa Caught on Camera AI Video",
  "Upload a photo of your living room, tree, or front door and get a silent 5-second clip that looks like your home camera caught Santa delivering gifts.",
];

const videoIntentDiscovery: Record<
  MarketingLocale,
  Record<"generator" | "film" | "trailer", [string, string]>
> = {
  en: {
    generator: [
      "AI video generator",
      "One clip from Seedance, Kling, Veo, Happy Horse, Grok, or MiniMax. The price shows before you submit.",
    ],
    film: [
      "AI film shots",
      "One cinematic shot: a ridge, a kite, a paper boat. Subtitles and a score are not included.",
    ],
    trailer: [
      "Trailer beats",
      "One trailer beat: a rally, a night orbit, a splash. The cut and the music stay outside the page.",
    ],
  },
  "zh-CN": {
    generator: [
      "AI 视频生成器",
      "用 Seedance、Kling、Veo、Happy Horse、Grok 或 MiniMax 生成一条视频。提交前会显示价格。",
    ],
    film: ["电影感镜头", "山脊、纸鸢、纸船，一条连续镜头。不含字幕和配乐。"],
    trailer: ["预告片节拍", "一个回合、一次夜戏环绕、一次水花。剪辑和音乐不在这一页。"],
  },
  ja: {
    generator: [
      "AI video generator",
      "One clip from Seedance, Kling, Veo, Happy Horse, Grok, or MiniMax.",
    ],
    film: ["AI film shots", "One cinematic shot. Subtitles and a score are not included."],
    trailer: ["Trailer beats", "One trailer beat. The cut and the music stay outside the page."],
  },
  ko: {
    generator: [
      "AI video generator",
      "One clip from Seedance, Kling, Veo, Happy Horse, Grok, or MiniMax.",
    ],
    film: ["AI film shots", "One cinematic shot. Subtitles and a score are not included."],
    trailer: ["Trailer beats", "One trailer beat. The cut and the music stay outside the page."],
  },
};

export function getDiscoveryTools(locale: MarketingLocale): DiscoveryTool[] {
  const tools: DiscoveryTool[] = [
    {
      href: "/ai-video-generator",
      label: videoIntentDiscovery[locale].generator[0],
      body: videoIntentDiscovery[locale].generator[1],
      category: "design",
      kind: "ai",
      afterSrc: "/model-profiles/happy-horse-robot-new-poster.png",
    },
    {
      href: "/ai-film-generator",
      label: videoIntentDiscovery[locale].film[0],
      body: videoIntentDiscovery[locale].film[1],
      category: "design",
      kind: "ai",
      afterSrc: "/model-profiles/kling-3-0-ridge-hiker-poster.webp",
    },
    {
      href: "/ai-movie-trailer-generator",
      label: videoIntentDiscovery[locale].trailer[0],
      body: videoIntentDiscovery[locale].trailer[1],
      category: "design",
      kind: "ai",
      afterSrc: "/model-profiles/kling-3-0-court-crossover-poster.webp",
    },
    {
      href: "/ai-megastructure-video",
      label: aiMegastructureVideoDiscovery[locale][0],
      body: aiMegastructureVideoDiscovery[locale][1],
      category: "design",
      kind: "ai",
      afterSrc: "/megastructure/cliff-palace.webp",
    },
    {
      href: "/megalophobia-pictures",
      label: megalophobiaPicturesDiscovery[locale][0],
      body: megalophobiaPicturesDiscovery[locale][1],
      category: "design",
      kind: "ai",
      afterSrc: "/megalophobia-pictures/endless-cathedral-nave.webp",
    },
    {
      href: "/santa-caught-on-camera",
      label: santaCaughtOnCameraDiscovery[0],
      body: santaCaughtOnCameraDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/santa-caught-on-camera/living-room-poster.webp",
    },
    {
      href: "/animate-old-photos",
      label: animateOldPhotosDiscovery[0],
      body: animateOldPhotosDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/animate-old-photos/mother-blink-poster.webp",
    },
    {
      href: "/ai-christmas-video",
      label: aiChristmasVideoDiscovery[0],
      body: aiChristmasVideoDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/ai-christmas-video/street-poster.webp",
    },
    {
      href: "/angry-dance-filter",
      label: angryDanceFilterDiscovery[0],
      body: angryDanceFilterDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/angry-dance-filter/duo-poster.webp",
    },
    {
      href: "/hotel-lobby-ai",
      label: hotelLobbyAiDiscovery[0],
      body: hotelLobbyAiDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/hotel-lobby-ai/couple-poster.webp",
    },
    {
      href: "/liminal-ai-alternative",
      label: liminalAiAlternativeDiscovery[0],
      body: liminalAiAlternativeDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/ai-avatar-video/presenter-poster.webp",
    },
    {
      href: "/ai-love-story-video",
      label: aiLoveStoryVideoDiscovery[0],
      body: aiLoveStoryVideoDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/ai-love-story-video/couple-poster.webp",
    },
    {
      href: "/ai-avatar-video",
      label: aiAvatarVideoDiscovery[0],
      body: aiAvatarVideoDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/ai-avatar-video/presenter-poster.webp",
    },
    {
      href: "/ai-image-models-for-fashion",
      label: aiImageModelsForFashionDiscovery[0],
      body: aiImageModelsForFashionDiscovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/ai-image-models-for-fashion/editorial.webp",
    },
    {
      href: "/gpt-image-2-6",
      label: gptImage26Discovery[0],
      body: gptImage26Discovery[1],
      category: "design",
      kind: "ai",
      afterSrc: "/gpt-image-2-6/poster-text.webp",
    },

    {
      href: `/${nanoBanana21Profile.slug}`,
      label: nanoBanana21Profile.name,
      body: nanoBanana21Profile.copy[locale].summary,
      category: "design",
      kind: "ai",
      afterSrc: "/nano-banana-2-1/typography.webp",
    },
    {
      href: "/megastructure",
      label: megastructureDiscovery[locale][0],
      body: megastructureDiscovery[locale][1],
      category: "design",
      kind: "ai",
      afterSrc: "/megastructure/cliff-palace.webp",
    },
    ...styleCollection.map(
      (style): DiscoveryTool => ({
        href: style.route,
        label: style.copy[locale][0],
        body: style.copy[locale][1],
        category: getToolCategory(style.route),
        kind: "kind" in style ? style.kind : "ai",
        beforeSrc: style.beforeSrc,
        afterSrc: style.afterSrc,
      }),
    ),
    ...homeToolsCopy[locale].supportingTools.map(
      (tool): DiscoveryTool => ({
        ...tool,
        category: getToolCategory(tool.href),
        kind: [beforeAfterRoute, "/normal-map-generator"].includes(tool.href) ? "local" : "ai",
        ...getHomeToolPreview(tool.href),
      }),
    ),
    {
      href: "/image-to-image",
      label: locale === "zh-CN" ? "AI 图生图合集" : "Image to Image AI",
      body:
        locale === "zh-CN"
          ? "按商拍、老照片修复、人像滤镜、版画风格与多轮参考模型直达图生图入口。"
          : "Choose an image-to-image workflow by job: product photography, old photo restoration, portrait filters, print styles, and multi-reference models.",
      category: "edit",
      kind: "ai",
      afterSrc: "/seedream-5-5/hero-desk.webp",
    },
    {
      href: "/ai-product-photography",
      label: locale === "zh-CN" ? "AI 商品摄影" : "AI Product Photography",
      body:
        locale === "zh-CN"
          ? "上传一张手机实拍商品图，生成保留包装文字与外形的电商白底图与场景大片。"
          : "Turn one phone product photo into studio white-background or sunlit lifestyle shots while keeping packaging labels intact.",
      category: "edit",
      kind: "ai",
      beforeSrc: "/ai-product-photography/source-01.webp",
      afterSrc: "/ai-product-photography/result-01.webp",
    },
    {
      href: "/photo-restoration",
      label: locale === "zh-CN" ? "AI 老照片修复" : "AI Photo Restoration",
      body:
        locale === "zh-CN"
          ? "修复折痕、划痕、泛黄与模糊的老照片，保留真实五官，并可衔接「老照片动起来」。"
          : "Repair creases, scratches, blur, and fading on old family photos while keeping real facial identity intact.",
      category: "edit",
      kind: "ai",
      beforeSrc: "/photo-restoration/source-01.webp",
      afterSrc: "/photo-restoration/result-01.webp",
    },
    {
      href: "/image-layer-separator",
      label: layerLabels[locale],
      body: homeToolsCopy[locale].featured.body,
      category: "edit",
      kind: "ai",
    },
    {
      href: "/image-to-prompt",
      label: imageToPromptCopy[locale].title,
      body: imageToPromptCopy[locale].description,
      category: "edit",
      kind: "ai",
    },
    ...browserImageToolPages.map((page): DiscoveryTool => {
      const [label, body] = utilityDiscoveryCopy[locale][page.id];
      return {
        href: page.route,
        label,
        body,
        category: getToolCategory(page.route),
        kind: "local",
        afterSrc: page.proofs?.[0]?.src,
      };
    }),
    {
      href: SOCIAL_IMAGE_ROUTE,
      label: socialImageCopy[locale].shortTitle,
      body: socialImageCopy[locale].description,
      category: getToolCategory(SOCIAL_IMAGE_ROUTE),
      kind: "local",
    },
  ];
  return tools.filter((tool, index) => tools.findIndex(({ href }) => href === tool.href) === index);
}

export function getHomeDiscoveryTools(
  locale: MarketingLocale,
  category?: ToolCategory,
): DiscoveryTool[] {
  const tools = getDiscoveryTools(locale);
  const routes = category ? homeCategoryRoutes[category] : HOME_FEATURED_TOOL_ROUTES;
  return routes.map((route) => {
    const tool = tools.find(({ href }) => href === route);
    if (!tool) throw new Error(`Missing featured tool: ${route}`);
    return tool;
  });
}
