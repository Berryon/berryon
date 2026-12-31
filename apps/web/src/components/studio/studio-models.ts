import {
  type AIModel,
  type AspectRatio,
  clampMagi2AspectRatio,
  countVideoReferenceImages,
  getAvailableVideoModels,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  getVideoModelConfig,
  IMAGE_MODEL_LIST,
  IMAGE_MODEL_REGISTRY,
  type ImageBackground,
  type ImageModelConfig,
  type ImageQuality,
  type ImageSize,
  isGenerationModelPaused,
  isMuseVideo2Model,
  type KlingLongImageLength,
  type KlingLongImageOptions,
  type KlingLongImageRole,
  type KlingLongImageSkill,
  klingLongImageRequestIssue,
  klingWebpageRoles,
  MAGI_2_MODEL_ID,
  type MidjourneyOptions,
  magi2AspectRatios,
  type marketingVideoGenerateSchema,
  NANO_BANANA_3_MODEL_ID,
  nanoBanana3MaxImagesForSize,
  type PricingTariffSnapshot,
  type QuoteRuntimeOptions,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  resolveImageOutputCount,
  resolvePublicImageMaxReferenceImages,
  resolvePublicVideoMaxReferenceImages,
  resolveVideoDuration,
  type VideoAspectRatio,
  type VideoInputMode,
  type VideoModel,
  type VideoModelConfig,
  type VideoResolution,
  validateGptImage2Dimensions,
  videoModelSchema,
} from "@repo/shared";
import { isBillingEnabled } from "@/lib/billing-display";
import { inspectStudioMidjourneyPrompt } from "./studio-midjourney-prompt";

export type StudioLocale = "en" | "zh-CN";
export type StudioMediaKind = "video" | "image";
export type StudioComposerMode = StudioMediaKind | "agent";
export type StudioModelAccent = "peach" | "violet" | "mint" | "sky" | "gold";
export type StudioGalleryFilter = "all" | "video" | "image";
export type StudioDateBucket = "today" | "yesterday" | "earlier";
export type StudioVideoComposerMode = "reference" | "frames";
export type StudioModelGroup = "recommended" | "motion" | "cinematic" | "fast" | "specialized";

export interface StudioLocalizedText {
  en: string;
  "zh-CN": string;
}

export interface StudioVideoModelMeta {
  shortName: string;
  accent: StudioModelAccent;
  group: StudioModelGroup;
  order: number;
  badge: StudioLocalizedText;
  tagline: StudioLocalizedText;
  defaultDuration?: number;
  defaultResolution?: VideoResolution;
  defaultRatio?: VideoAspectRatio;
  alwaysHasAudio?: boolean;
}

export interface StudioImageModelMeta {
  shortName: string;
  accent: StudioModelAccent;
  group: StudioModelGroup;
  order: number;
  badge: StudioLocalizedText;
  tagline: StudioLocalizedText;
  defaultRatio?: AspectRatio;
  defaultSize?: ImageSize;
  defaultQuality?: ImageQuality;
}

export interface StudioStarter {
  kind: StudioComposerMode;
  modelId?: string;
  prompt: StudioLocalizedText;
}

export const STUDIO_QUALITY_LABELS: Record<
  ImageQuality,
  { en: string; "zh-CN": string; descEn: string; descZh: string }
> = {
  low: { en: "Draft", "zh-CN": "标准", descEn: "Fast & economical", descZh: "快速出稿 · 低成本" },
  medium: {
    en: "Balanced",
    "zh-CN": "均衡",
    descEn: "Recommended daily tier",
    descZh: "日常推荐 · 速度与细节均衡",
  },
  high: {
    en: "High",
    "zh-CN": "精绘",
    descEn: "Maximum detail & clarity",
    descZh: "高精细节 · 适合成品海报",
  },
};

export type StudioBuiltInVideoModel = ReturnType<typeof videoModelSchema.parse>;

export interface StudioLongImageState {
  skill: KlingLongImageSkill;
  length: KlingLongImageLength;
  singleRole: KlingLongImageRole;
}

export interface StudioVideoModelSpec {
  id: StudioBuiltInVideoModel;
  kind: "video";
  name: string;
  shortName: string;
  accent: StudioModelAccent;
  group: StudioModelGroup;
  order: number;
  badge: StudioLocalizedText;
  tagline: StudioLocalizedText;
  config: VideoModelConfig;
  ratios: readonly VideoAspectRatio[];
  imageModeRatios?: readonly VideoAspectRatio[];
  defaultRatio: VideoAspectRatio;
  durations: readonly number[];
  defaultDuration: number;
  resolutions: readonly VideoResolution[];
  defaultResolution?: VideoResolution;
  supportsAudioToggle: boolean;
  alwaysHasAudio: boolean;
  supportsFirstFrame: boolean;
  supportsStartEndFrames: boolean;
  maxReferenceImages: number;
  maxReferenceVideos: number;
  maxReferenceAudios: number;
  minReferenceClipSeconds: number;
  maxReferenceClipSeconds: number;
  maxReferenceTotalSeconds: number;
  supportsReferenceMode: boolean;
  supportsFramesMode: boolean;
}

export interface StudioImageModelSpec {
  id: AIModel;
  kind: "image";
  name: string;
  shortName: string;
  accent: StudioModelAccent;
  group: StudioModelGroup;
  order: number;
  badge: StudioLocalizedText;
  tagline: StudioLocalizedText;
  config: ImageModelConfig;
  ratios: readonly AspectRatio[];
  defaultRatio: AspectRatio;
  sizes: readonly ImageSize[];
  defaultSize: ImageSize;
  supportsQuality: boolean;
  qualities: readonly ImageQuality[];
  defaultQuality: ImageQuality;
  supportsN: boolean;
  maxImages: number;
  fixedOutputCount?: number;
  supportsBackground: boolean;
  supportsCustomDimensions: boolean;
  supportsHd: boolean;
  supportsRaw: boolean;
  supportsReferenceStrength: boolean;
  preservesReferenceDimensions: boolean;
  longImage: boolean;
  maxReferenceImages: number;
}

export const DEFAULT_MIDJOURNEY_OPTIONS: MidjourneyOptions = {
  hd: false,
  raw: false,
  referenceStrength: 1,
};

export const DEFAULT_LONG_IMAGE_OPTIONS: StudioLongImageState = {
  skill: "ecommerce",
  length: "medium",
  singleRole: "subject",
};

export const VIDEO_MODEL_META: Record<StudioBuiltInVideoModel, StudioVideoModelMeta> = {
  "muse-video-2": {
    shortName: "Muse 2",
    accent: "peach",
    group: "recommended",
    order: 1,
    badge: { en: "Real UGC", "zh-CN": "真人 UGC" },
    tagline: {
      en: "Phone-shot realism, native speech, up to 20 refs & video/audio",
      "zh-CN": "手机实拍级真实感 · 原生口播 · 支持图/视频/音频参考",
    },
    defaultDuration: 8,
    defaultResolution: "720p",
    defaultRatio: "9:16",
    alwaysHasAudio: true,
  },
  "muse-video-2-fast": {
    shortName: "Muse 2 Fast",
    accent: "peach",
    group: "motion",
    order: 20,
    badge: { en: "Short wait", "zh-CN": "极速出片" },
    tagline: {
      en: "The same Muse Video 2, usually ready in 1–2 minutes",
      "zh-CN": "同样的 Muse Video 2 · 通常 1–2 分钟出片",
    },
    defaultDuration: 8,
    defaultResolution: "720p",
    defaultRatio: "9:16",
    alwaysHasAudio: true,
  },
  happywan: {
    shortName: "HappyWan",
    accent: "violet",
    group: "recommended",
    order: 2,
    badge: { en: "480p Fast", "zh-CN": "全能试跑" },
    tagline: {
      en: "2–45s · 480p half-price draft, start/end frames & omni references",
      "zh-CN": "2–45 秒 · 480p 低价试跑、首尾帧与视频/音频全能参考",
    },
    defaultDuration: 8,
    defaultResolution: "480p",
    defaultRatio: "9:16",
  },
  "happywan-prime": {
    shortName: "HappyWan Prime",
    accent: "violet",
    group: "motion",
    order: 3,
    badge: { en: "Prime Speed", "zh-CN": "极速高质" },
    tagline: {
      en: "Faster HappyWan tier with full 2–45s omni-reference support",
      "zh-CN": "HappyWan 加速高质档 · 支持 2–45 秒全能参考与首尾帧",
    },
    defaultDuration: 8,
    defaultResolution: "480p",
    defaultRatio: "9:16",
  },
  "pixverse-v7": {
    shortName: "PixVerse V7",
    accent: "sky",
    group: "motion",
    order: 4,
    badge: { en: "Up to 2K", "zh-CN": "最高 2K" },
    tagline: {
      en: "3–45s · First frame or up to 30 reference images · Optional audio",
      "zh-CN": "3–45 秒 · 支持首帧或最多 30 张参考图 · 音频可选",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "9:16",
  },
  "magi-2": {
    shortName: "MAGI-2",
    accent: "mint",
    group: "recommended",
    order: 5,
    badge: { en: "1080p Audio", "zh-CN": "1080p 原声" },
    tagline: {
      en: "1080p native audio commercials, start/end frames & video/audio refs",
      "zh-CN": "1080p 带原声广告大片 · 支持首尾帧与视频/音频参考",
    },
    defaultDuration: 5,
    defaultResolution: "1080p",
    defaultRatio: "9:16",
  },
  "seedance-2.6": {
    shortName: "Seedance 2.6",
    accent: "gold",
    group: "cinematic",
    order: 6,
    badge: { en: "Flagship 4K", "zh-CN": "旗舰 4K" },
    tagline: {
      en: "Flagship lighting & motion up to 4K with start/end frames",
      "zh-CN": "旗舰光影运镜 · 最高 4K · 支持首尾帧与原声",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "9:16",
  },
  "kling-v4.5-preview": {
    shortName: "Kling 4.5",
    accent: "sky",
    group: "cinematic",
    order: 7,
    badge: { en: "3–45s Audio", "zh-CN": "长镜头原声" },
    tagline: {
      en: "3–45s continuous shots with native audio & start/end frames",
      "zh-CN": "3–45 秒长镜头原生配音 · 支持首尾帧精准过渡",
    },
    defaultDuration: 5,
    defaultResolution: "1080p",
    defaultRatio: "16:9",
    alwaysHasAudio: true,
  },
  "seedance-2.6-flash": {
    shortName: "Seedance 2.6 Flash",
    accent: "sky",
    group: "fast",
    order: 8,
    badge: { en: "2.6 for Less", "zh-CN": "2.6 低价版" },
    tagline: {
      en: "Lower-cost Seedance 2.6 with 480p–1080p, start/end frames & 10 refs",
      "zh-CN": "2.6 的低价版 · 480p–1080p · 首尾帧与 10 张参考图",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "9:16",
  },
  "seedance-2.0-fast": {
    shortName: "Seedance Fast",
    accent: "sky",
    group: "fast",
    order: 9,
    badge: { en: "Low Cost", "zh-CN": "极速低价" },
    tagline: {
      en: "Low-cost smooth camera motion & start/end frame animation",
      "zh-CN": "极速顺滑运镜 · 最低成本快测首尾帧与参考图",
    },
    defaultDuration: 5,
    defaultResolution: "480p",
    defaultRatio: "9:16",
  },
  "seedance-2-5-flash": {
    shortName: "Seedance 2.5 Flash",
    accent: "sky",
    group: "fast",
    order: 10,
    badge: { en: "Flash", "zh-CN": "疾速成片" },
    tagline: {
      en: "Fast Seedance 2.5 generation with audio toggle",
      "zh-CN": "Seedance 2.5 极速档 · 适合高频创意验证",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "9:16",
  },
  "seedance-2.5": {
    shortName: "Seedance 2.5",
    accent: "gold",
    group: "cinematic",
    order: 11,
    badge: { en: "Cinema", "zh-CN": "电影运镜" },
    tagline: {
      en: "Rich cinema lighting and dynamic subject consistency",
      "zh-CN": "电影级动态光影与人物动作稳定性",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "9:16",
  },
  "seedance-2.0": {
    shortName: "Seedance 2.0",
    accent: "gold",
    group: "cinematic",
    order: 12,
    badge: { en: "1080p", "zh-CN": "1080p 均衡" },
    tagline: {
      en: "Balanced 480p–1080p generation with start/end frames",
      "zh-CN": "480p–1080p 全档覆盖 · 支持首尾帧与原声",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "9:16",
  },
  "minimax-h3": {
    shortName: "MiniMax H3",
    accent: "mint",
    group: "cinematic",
    order: 13,
    badge: { en: "2K Sharp", "zh-CN": "2K 超清" },
    tagline: {
      en: "768p / 2K crisp video with start/end frames & references",
      "zh-CN": "支持 2K 超清画质、首尾帧与多图参考",
    },
    defaultDuration: 6,
    defaultResolution: "768p",
    defaultRatio: "16:9",
  },
  "veo-3.1-fast-generate-preview": {
    shortName: "Veo 3.1 Fast",
    accent: "sky",
    group: "fast",
    order: 14,
    badge: { en: "Google Veo", "zh-CN": "Veo 极速" },
    tagline: {
      en: "Fast Google Veo 3.1 text-to-video in 16:9 & 9:16",
      "zh-CN": "Google Veo 3.1 极速版 · 物理规律与光影自然",
    },
    defaultDuration: 6,
    defaultRatio: "16:9",
  },
  "veo-3.1-generate-preview": {
    shortName: "Veo 3.1",
    accent: "sky",
    group: "cinematic",
    order: 15,
    badge: { en: "Google Veo", "zh-CN": "Veo 旗舰" },
    tagline: {
      en: "Full Google Veo 3.1 realism for commercial shots",
      "zh-CN": "Google Veo 3.1 标准版 · 电影级质感直出",
    },
    defaultDuration: 6,
    defaultRatio: "16:9",
  },
  "grok-imagine-video-1.5": {
    shortName: "Grok Video 1.5",
    accent: "peach",
    group: "motion",
    order: 16,
    badge: { en: "1–15s", "zh-CN": "1–15s 灵活" },
    tagline: {
      en: "1–15s flexible clips with 480p/720p/1080p & 3:2/2:3 ratios",
      "zh-CN": "1–15 秒灵活时长 · 支持 480p/720p/1080p",
    },
    defaultDuration: 6,
    defaultResolution: "720p",
    defaultRatio: "16:9",
  },
  "kling-v3-pro": {
    shortName: "Kling 3.0 Pro",
    accent: "violet",
    group: "cinematic",
    order: 17,
    badge: { en: "Classic Pro", "zh-CN": "经典专业" },
    tagline: {
      en: "3–15s reliable camera motion and character control",
      "zh-CN": "3–15 秒稳定镜头运动与人物控制",
    },
    defaultDuration: 5,
    defaultRatio: "16:9",
  },
  "happy-horse": {
    shortName: "Happy Horse",
    accent: "peach",
    group: "motion",
    order: 18,
    badge: { en: "720p/1080p", "zh-CN": "流畅动作" },
    tagline: {
      en: "3–15s smooth action scenes with reference images",
      "zh-CN": "3–15 秒流畅动态场景 · 支持参考图",
    },
    defaultDuration: 5,
    defaultResolution: "720p",
    defaultRatio: "16:9",
  },
  "seedance-v1.5-pro": {
    shortName: "SeedDance 1.5",
    accent: "sky",
    group: "fast",
    order: 19,
    badge: { en: "Legacy", "zh-CN": "经典版" },
    tagline: {
      en: "4–12s classic SeedDance generation with audio toggle",
      "zh-CN": "4–12 秒经典版 · 支持原声开关",
    },
    defaultDuration: 5,
    defaultRatio: "16:9",
  },
};

export const IMAGE_MODEL_META: Record<AIModel, StudioImageModelMeta> = {
  "nano-banana-3": {
    shortName: "Nano 3",
    accent: "peach",
    group: "recommended",
    order: 1,
    badge: { en: "Flagship 8K", "zh-CN": "旗舰 · 透明底" },
    tagline: {
      en: "1–4 batch, up to 8K, native transparent PNG & 14 ref images",
      "zh-CN": "1–4 张批量 · 最高 8K · 原生透明背景 · 14 张参考图",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "gpt-image-2.6-flare": {
    shortName: "GPT 2.6 Flare",
    accent: "gold",
    group: "recommended",
    order: 2,
    badge: { en: "Typography", "zh-CN": "精准排版" },
    tagline: {
      en: "1–4 batch, custom W×H pixels & accurate text rendering",
      "zh-CN": "1–4 张批量 · 自定义像素宽高 · 包装/海报文字精准",
    },
    defaultRatio: "3:4",
    defaultQuality: "medium",
  },
  "seedream-5.5": {
    shortName: "SeedDream 5.5",
    accent: "violet",
    group: "recommended",
    order: 3,
    badge: { en: "Editorial", "zh-CN": "棚拍光影" },
    tagline: {
      en: "Chinese-native semantics & commercial lookbook lighting",
      "zh-CN": "中文理解与电商棚拍光影质感出众",
    },
    defaultRatio: "3:4",
    defaultSize: "2K",
  },
  "midjourney-v8.2": {
    shortName: "Midjourney 8.2",
    accent: "violet",
    group: "recommended",
    order: 4,
    badge: { en: "4-Grid · HD", "zh-CN": "4 宫格 · 艺术" },
    tagline: {
      en: "Signature 4-image grid with HD 2K, Raw mode & ref strength",
      "zh-CN": "标志性 4 张直出 · 支持 HD 2K、Raw 原生与参考权重",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "kling-v4-image": {
    shortName: "Kling Image 4.0",
    accent: "sky",
    group: "cinematic",
    order: 5,
    badge: { en: "2K/4K · Batch", "zh-CN": "2K/4K 批量" },
    tagline: {
      en: "1–4 batch commercial photography in 2K & 4K with ref image",
      "zh-CN": "1–4 张批量直出 2K/4K 商业摄影 · 支持单张参考图",
    },
    defaultRatio: "3:4",
    defaultSize: "2K",
  },
  "ideogram-4.5": {
    shortName: "Ideogram 4.5",
    accent: "gold",
    group: "specialized",
    order: 6,
    badge: { en: "Poster Text", "zh-CN": "文字海报" },
    tagline: {
      en: "1–4 batch graphic design & typography with quality tiers",
      "zh-CN": "1–4 张批量平面海报与字体设计 · 支持画质分档",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
    defaultQuality: "medium",
  },
  "flux-3.1-image": {
    shortName: "FLUX 3.1 Image",
    accent: "mint",
    group: "cinematic",
    order: 7,
    badge: { en: "Quality", "zh-CN": "标准模式" },
    tagline: {
      en: "1K–4K images with up to 10 reference images",
      "zh-CN": "1K–4K · 最多 10 张参考图",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "flux-3.1-image-fast": {
    shortName: "FLUX 3.1 Image Fast",
    accent: "mint",
    group: "fast",
    order: 8,
    badge: { en: "Fast", "zh-CN": "快速模式" },
    tagline: {
      en: "Lower-cost fast mode, 1K–4K with up to 10 reference images",
      "zh-CN": "价格更低的快速模式 · 1K–4K · 最多 10 张参考图",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "muse-image-2": {
    shortName: "Muse Image 2",
    accent: "sky",
    group: "fast",
    order: 9,
    badge: { en: "1K / 2K", "zh-CN": "1K / 2K" },
    tagline: {
      en: "Up to 10 reference images, same price for 1K and 2K",
      "zh-CN": "最多 10 张参考图 · 1K 和 2K 同价",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "flux-3-image": {
    shortName: "FLUX.3",
    accent: "mint",
    group: "cinematic",
    order: 10,
    badge: { en: "Photoreal", "zh-CN": "极致写实" },
    tagline: {
      en: "Next-gen FLUX.3 photorealism with reference image support",
      "zh-CN": "新一代 FLUX.3 写实质感 · 支持参考图延续风格",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "flux-3-image-klein": {
    shortName: "FLUX.3 Klein",
    accent: "mint",
    group: "fast",
    order: 11,
    badge: { en: "1K–4K Fast", "zh-CN": "极速 4K" },
    tagline: {
      en: "Fast FLUX.3 variant supporting 1K, 2K & 4K outputs",
      "zh-CN": "FLUX.3 轻量极速版 · 支持 1K / 2K / 4K 输出",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "kling-v4-long-image": {
    shortName: "Kling 长图",
    accent: "peach",
    group: "specialized",
    order: 12,
    badge: { en: "Long Poster", "zh-CN": "电商详情长图" },
    tagline: {
      en: "1–3 product images for ecommerce pages or 0–2 refs for webpages",
      "zh-CN": "电商详情长图（1–3 张商品图）· 网页长图（0–2 张参考）",
    },
    defaultRatio: "1:1",
    defaultSize: "2K",
  },
  "nano-banana-2": {
    shortName: "Nano 2",
    accent: "mint",
    group: "fast",
    order: 13,
    badge: { en: "Low Cost", "zh-CN": "高性价比" },
    tagline: {
      en: "Ultra-affordable 0.5K–4K iterations for rapid concept testing",
      "zh-CN": "0.5K–4K 低成本快跑 · 适合高频试创意",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "gpt-image-2.6-sunburst": {
    shortName: "GPT 2.6 Sunburst",
    accent: "gold",
    group: "cinematic",
    order: 14,
    badge: { en: "Vivid", "zh-CN": "明艳色彩" },
    tagline: {
      en: "Vibrant GPT Image 2.6 tuning with custom W×H & 1–4 batch",
      "zh-CN": "GPT 2.6 明艳光影调色 · 自定义宽高与 1–4 张批量",
    },
    defaultRatio: "3:4",
    defaultQuality: "medium",
  },
  "seedream-5-lite": {
    shortName: "SeedDream 5 Lite",
    accent: "sky",
    group: "fast",
    order: 15,
    badge: { en: "2K/3K · Batch", "zh-CN": "3K 批量" },
    tagline: {
      en: "Fast 1–4 batch output in crisp 2K & 3K resolution",
      "zh-CN": "1–4 张批量输出 · 支持 2K / 3K 分辨率",
    },
    defaultRatio: "3:4",
    defaultSize: "2K",
  },
  "seedream-5-pro": {
    shortName: "SeedDream 5 Pro",
    accent: "violet",
    group: "cinematic",
    order: 16,
    badge: { en: "Pro Studio", "zh-CN": "商业棚拍" },
    tagline: {
      en: "Balanced studio portrait and product rendering up to 2K",
      "zh-CN": "商业人像与商品质感均衡呈现 · 最高 2K",
    },
    defaultRatio: "3:4",
    defaultSize: "2K",
  },
  "nano-banana-2.1": {
    shortName: "Nano 2.1",
    accent: "peach",
    group: "fast",
    order: 17,
    badge: { en: "1K–4K", "zh-CN": "极速高质" },
    tagline: {
      en: "1K–4K versatile generation with reference image guidance",
      "zh-CN": "1K–4K 多用途极速出图 · 支持参考图引导",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "nano-banana-pro": {
    shortName: "Nano Pro",
    accent: "peach",
    group: "cinematic",
    order: 18,
    badge: { en: "1K–4K", "zh-CN": "经典旗舰" },
    tagline: {
      en: "Crisp 1K–4K studio visuals with broad aspect ratios",
      "zh-CN": "经典 1K–4K 高解析写实渲染",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "flux-2-pro": {
    shortName: "Flux 2 Pro",
    accent: "mint",
    group: "cinematic",
    order: 19,
    badge: { en: "Studio", "zh-CN": "经典写实" },
    tagline: {
      en: "Classic Flux 2 Pro rendering up to 2K with reference support",
      "zh-CN": "经典 Flux 2 Pro 写实渲染 · 最高 2K",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "midjourney-v8.1": {
    shortName: "Midjourney 8.1",
    accent: "violet",
    group: "specialized",
    order: 20,
    badge: { en: "4-Grid", "zh-CN": "4 宫格" },
    tagline: {
      en: "Midjourney 8.1 with HD, Raw and reference strength",
      "zh-CN": "Midjourney 8.1 · 支持 HD / Raw / 参考权重",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "midjourney-v7": {
    shortName: "Midjourney 7",
    accent: "violet",
    group: "specialized",
    order: 21,
    badge: { en: "4-Grid", "zh-CN": "经典 MJ7" },
    tagline: {
      en: "Classic Midjourney 7 aesthetic with Raw & ref strength",
      "zh-CN": "经典 Midjourney 7 美学风格 · 支持 Raw 与参考权重",
    },
    defaultRatio: "3:4",
    defaultSize: "1K",
  },
  "gpt-image-2.5-flare": {
    shortName: "GPT 2.5 Flare",
    accent: "gold",
    group: "fast",
    order: 22,
    badge: { en: "Custom W×H", "zh-CN": "自定义尺寸" },
    tagline: {
      en: "GPT Image 2.5 with custom W×H pixels and quality tiers",
      "zh-CN": "GPT 2.5 · 自定义像素宽高与画质分档",
    },
    defaultRatio: "3:4",
    defaultQuality: "medium",
  },
  "gpt-image-2.5-sunburst": {
    shortName: "GPT 2.5 Sunburst",
    accent: "gold",
    group: "fast",
    order: 23,
    badge: { en: "Custom W×H", "zh-CN": "自定义尺寸" },
    tagline: {
      en: "Warm GPT Image 2.5 color tuning with 1–4 batch",
      "zh-CN": "GPT 2.5 暖色风格 · 1–4 张批量",
    },
    defaultRatio: "3:4",
    defaultQuality: "medium",
  },
  "gpt-image-2": {
    shortName: "GPT Image 2",
    accent: "gold",
    group: "fast",
    order: 24,
    badge: { en: "Custom W×H", "zh-CN": "经典版" },
    tagline: {
      en: "GPT Image 2 with custom dimensions & 1–4 batch",
      "zh-CN": "GPT Image 2 经典版 · 自定义像素尺寸与批量",
    },
    defaultRatio: "3:4",
    defaultQuality: "medium",
  },
  "gpt-image-1.5": {
    shortName: "GPT Image 1.5",
    accent: "gold",
    group: "fast",
    order: 25,
    badge: { en: "Batch", "zh-CN": "轻量版" },
    tagline: {
      en: "Lightweight 1–4 batch generation with quality tiers",
      "zh-CN": "轻量 1–4 张批量出图 · 支持三档画质",
    },
    defaultRatio: "1:1",
    defaultQuality: "medium",
  },
  "seedream-4.5": {
    shortName: "SeedDream 4.5",
    accent: "sky",
    group: "fast",
    order: 26,
    badge: { en: "2K Batch", "zh-CN": "2K 批量" },
    tagline: {
      en: "1–4 batch 2K generation with reference image guidance",
      "zh-CN": "1–4 张批量 2K 输出 · 支持参考图",
    },
    defaultRatio: "3:4",
    defaultSize: "2K",
  },
};

function toVideoModelSpec(config: VideoModelConfig): StudioVideoModelSpec {
  const builtInId = videoModelSchema.parse(config.id);
  const meta = VIDEO_MODEL_META[builtInId];
  const resolutions = config.supportedResolutions ?? [];
  const durations = config.supportedDurations;
  const ratios = config.supportedAspectRatios;
  const defaultDuration =
    meta?.defaultDuration && durations.includes(meta.defaultDuration)
      ? meta.defaultDuration
      : resolveVideoDuration(config);
  const defaultResolution =
    meta?.defaultResolution && resolutions.includes(meta.defaultResolution)
      ? meta.defaultResolution
      : resolutions[0];
  const defaultRatio =
    meta?.defaultRatio && ratios.includes(meta.defaultRatio)
      ? meta.defaultRatio
      : (ratios[0] ?? "16:9");
  const maxReferenceImages = resolvePublicVideoMaxReferenceImages(config);
  const maxReferenceVideos = config.maxReferenceVideos ?? 0;
  const maxReferenceAudios = config.maxReferenceAudios ?? 0;
  const supportsFirstFrame = Boolean(config.supportsFirstFrame || config.supportsStartEndFrames);
  const supportsStartEndFrames = Boolean(config.supportsStartEndFrames);
  const supportsReferenceMode =
    maxReferenceImages > 0 || maxReferenceVideos > 0 || maxReferenceAudios > 0;

  return {
    id: builtInId,
    kind: "video",
    name: config.name,
    shortName: meta?.shortName ?? config.name,
    accent: meta?.accent ?? "sky",
    group: meta?.group ?? "cinematic",
    order: meta?.order ?? 100,
    badge: meta?.badge ?? { en: "Video", "zh-CN": "视频模型" },
    tagline: meta?.tagline ?? {
      en: `${durations[0]}–${durations[durations.length - 1]}s AI video generation`,
      "zh-CN": `${durations[0]}–${durations[durations.length - 1]} 秒 AI 视频生成`,
    },
    config,
    ratios,
    imageModeRatios: config.imageModeAspectRatios,
    defaultRatio,
    durations,
    defaultDuration,
    resolutions,
    defaultResolution,
    supportsAudioToggle: Boolean(config.supportsAudio),
    alwaysHasAudio: Boolean(meta?.alwaysHasAudio),
    supportsFirstFrame,
    supportsStartEndFrames,
    maxReferenceImages,
    maxReferenceVideos,
    maxReferenceAudios,
    minReferenceClipSeconds: config.minReferenceClipSeconds ?? 2,
    maxReferenceClipSeconds: config.maxReferenceClipSeconds ?? 30,
    maxReferenceTotalSeconds: config.maxReferenceTotalSeconds ?? 30,
    supportsReferenceMode,
    supportsFramesMode: supportsFirstFrame || supportsStartEndFrames,
  };
}

function toImageModelSpec(config: ImageModelConfig): StudioImageModelSpec {
  const meta = IMAGE_MODEL_META[config.id];
  const sizes = config.supportedSizes;
  const ratios: readonly AspectRatio[] = config.supportsCustomDimensions
    ? ["auto", "1:1", "3:4", "4:3", "4:5", "9:16", "16:9", "3:2", "2:3"]
    : config.supportedAspectRatios;
  const defaultRatio =
    meta?.defaultRatio && ratios.includes(meta.defaultRatio)
      ? meta.defaultRatio
      : (ratios[0] ?? "1:1");
  const defaultSize =
    meta?.defaultSize && sizes.includes(meta.defaultSize) ? meta.defaultSize : (sizes[0] ?? "1K");
  const qualities: readonly ImageQuality[] = config.supportsQuality
    ? ["low", "medium", "high"]
    : [];

  return {
    id: config.id,
    kind: "image",
    name: config.name,
    shortName: meta?.shortName ?? config.name,
    accent: meta?.accent ?? "gold",
    group: meta?.group ?? "fast",
    order: meta?.order ?? 100,
    badge: meta?.badge ?? { en: "Image", "zh-CN": "图片模型" },
    tagline: meta?.tagline ?? {
      en: `${sizes.join(" / ")} AI image generation`,
      "zh-CN": `${sizes.join(" / ")} AI 图片生成`,
    },
    config,
    ratios,
    defaultRatio,
    sizes,
    defaultSize,
    supportsQuality: Boolean(config.supportsQuality),
    qualities,
    defaultQuality: meta?.defaultQuality ?? "medium",
    supportsN: config.supportsN,
    maxImages: config.maxImages,
    fixedOutputCount: config.fixedOutputCount,
    supportsBackground: Boolean(config.supportsBackground),
    supportsCustomDimensions: Boolean(config.supportsCustomDimensions),
    supportsHd: Boolean(config.supportsHd),
    supportsRaw: Boolean(config.supportsRaw),
    supportsReferenceStrength: Boolean(config.supportsReferenceStrength),
    preservesReferenceDimensions: Boolean(config.preservesReferenceDimensions),
    longImage: Boolean(config.longImage),
    maxReferenceImages: resolveStudioImageMaxReferenceImages(
      { id: config.id, longImage: Boolean(config.longImage), config },
      "ecommerce",
    ),
  };
}

export function resolveStudioImageMaxReferenceImages(
  model: Pick<StudioImageModelSpec, "id" | "longImage" | "config">,
  longImageSkill: KlingLongImageSkill = "ecommerce",
): number {
  if (model.longImage) {
    return longImageSkill === "webpage" ? 2 : 3;
  }
  return resolvePublicImageMaxReferenceImages(model.config);
}

export function sanitizeMidjourneyOptions(
  model: Pick<StudioImageModelSpec, "supportsHd" | "supportsRaw" | "supportsReferenceStrength">,
  options: MidjourneyOptions,
): MidjourneyOptions {
  const rawStrength = Number.isFinite(options.referenceStrength) ? options.referenceStrength : 1;
  return {
    hd: model.supportsHd ? Boolean(options.hd) : false,
    raw: model.supportsRaw ? Boolean(options.raw) : false,
    referenceStrength: model.supportsReferenceStrength ? Math.max(0, Math.min(3, rawStrength)) : 1,
  };
}

export function usesFrameDrivenVideoAspectRatio(
  model: Pick<StudioVideoModelSpec, "id">,
  composerMode: StudioVideoComposerMode,
  hasStartFrame: boolean,
): boolean {
  return (
    composerMode === "frames" &&
    hasStartFrame &&
    ["kling-v4.5-preview", "seedance-2.6", "seedance-2.6-flash", "pixverse-v7"].includes(model.id)
  );
}

export function clipsFitStudioModelBudget(
  clips: readonly { durationSeconds: number }[],
  model: StudioVideoModelSpec,
  mediaKind: "video" | "audio",
): { ok: true } | { ok: false; message: StudioLocalizedText } {
  if (clips.length === 0) return { ok: true };
  if (clips.some((clip) => !Number.isFinite(clip.durationSeconds) || clip.durationSeconds <= 0)) {
    return {
      ok: false,
      message: {
        en: "Reference media duration could not be verified.",
        "zh-CN": "未能读取参考音视频的有效时长，请重新上传。",
      },
    };
  }
  if (isMuseVideo2Model(model.id) && mediaKind === "audio") {
    return { ok: true };
  }
  const min = model.minReferenceClipSeconds;
  const max = model.maxReferenceClipSeconds;
  const maxTotal = model.maxReferenceTotalSeconds;
  const labelEn = mediaKind === "video" ? "video" : "audio";
  const labelZh = mediaKind === "video" ? "视频" : "音频";
  if (clips.some((clip) => clip.durationSeconds < min || clip.durationSeconds > max)) {
    return {
      ok: false,
      message: {
        en: `Each ${labelEn} clip for ${model.shortName} must be ${min}–${max}s.`,
        "zh-CN": `${model.shortName} 的单个参考${labelZh}需在 ${min}–${max} 秒之间。`,
      },
    };
  }
  const total = clips.reduce((sum, clip) => sum + clip.durationSeconds, 0);
  if (total > maxTotal) {
    return {
      ok: false,
      message: {
        en: `Reference ${labelEn} clips for ${model.shortName} must total at most ${maxTotal}s.`,
        "zh-CN": `${model.shortName} 的参考${labelZh}总时长不能超过 ${maxTotal} 秒。`,
      },
    };
  }
  return { ok: true };
}

export function computeEffectivePromptLimit(input: {
  kind: StudioMediaKind;
  videoModel: StudioVideoModelSpec;
  imageModel: StudioImageModelSpec;
  imageAspectRatio: AspectRatio;
  midjourneyOptions: MidjourneyOptions;
  hasReferenceImages: boolean;
}): { minChars: number; maxChars: number; measureLength: (prompt: string) => number } {
  if (input.kind === "video") {
    return {
      minChars: 1,
      maxChars: input.videoModel.config.promptMaxLength ?? 6000,
      measureLength: (prompt) => prompt.trim().length,
    };
  }
  if (input.imageModel.id === "nano-banana-2.1") {
    return {
      minChars: 3,
      maxChars: 4000,
      measureLength: (prompt) => prompt.trim().length,
    };
  }
  if (input.imageModel.id === "midjourney-v8.2") {
    const sanitized = sanitizeMidjourneyOptions(input.imageModel, input.midjourneyOptions);
    return {
      minChars: 1,
      maxChars: 1023,
      measureLength: (prompt) =>
        inspectStudioMidjourneyPrompt({
          modelId: input.imageModel.id,
          prompt,
          aspectRatio: input.imageAspectRatio,
          midjourneyOptions: sanitized,
          hasReferenceImages: input.hasReferenceImages,
        })?.compiledLength ?? 0,
    };
  }
  return {
    minChars: 1,
    maxChars: 6000,
    measureLength: (prompt) => prompt.trim().length,
  };
}

export interface StudioRequoteState {
  requestIdentity: string;
  idempotencyKey: string;
  previousMicroUsd: number;
  microUsd: number;
}

export function createStudioSubmissionTracker() {
  const keys = new Map<string, { id: string; approvedMicroUsd: number }>();
  return {
    begin(identity: string, approvedMicroUsd: number) {
      const id = keys.get(identity)?.id ?? crypto.randomUUID();
      keys.set(identity, { id, approvedMicroUsd });
      return id;
    },
    finish(identity: string, id: string) {
      if (keys.get(identity)?.id === id) {
        keys.delete(identity);
      }
    },
    currentKey(identity: string) {
      return keys.get(identity)?.id ?? null;
    },
  };
}

export function readStudioQuoteChangedError(
  error: { status?: number; code?: string; details?: Record<string, unknown> } | null,
  requestIdentity: string | null,
  idempotencyKey: string,
  previousMicroUsd: number,
): StudioRequoteState | null {
  if (!requestIdentity || error?.status !== 409 || error.code !== "QUOTE_CHANGED") {
    return null;
  }
  const microUsd = error.details?.microUsd;
  if (
    typeof microUsd !== "number" ||
    !Number.isSafeInteger(microUsd) ||
    microUsd <= previousMicroUsd
  ) {
    return null;
  }
  return { requestIdentity, idempotencyKey, previousMicroUsd, microUsd };
}

export function listStudioVideoModels(
  tariffs?: PricingTariffSnapshot | null,
): StudioVideoModelSpec[] {
  return getAvailableVideoModels()
    .filter(
      (config) =>
        videoModelSchema.safeParse(config.id).success &&
        !isGenerationModelPaused(
          { modelId: config.id, provider: config.provider, providerModel: config.id },
          tariffs ?? null,
        ),
    )
    .map(toVideoModelSpec)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function listStudioImageModels(
  tariffs?: PricingTariffSnapshot | null,
): StudioImageModelSpec[] {
  return IMAGE_MODEL_LIST.filter(
    (config) =>
      !isGenerationModelPaused(
        { modelId: config.id, provider: config.provider, providerModel: config.id },
        tariffs ?? null,
      ),
  )
    .map(toImageModelSpec)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export const STUDIO_VIDEO_MODELS: readonly StudioVideoModelSpec[] = listStudioVideoModels();
export const STUDIO_IMAGE_MODELS: readonly StudioImageModelSpec[] = listStudioImageModels();

export function getStudioDefaults(
  billing = isBillingEnabled(),
  videoModels: readonly StudioVideoModelSpec[] = STUDIO_VIDEO_MODELS,
  imageModels: readonly StudioImageModelSpec[] = STUDIO_IMAGE_MODELS,
): { kind: StudioMediaKind; videoModelId: string; imageModelId: string } {
  return {
    kind: billing ? "video" : "image",
    videoModelId: getStudioVideoModel(billing ? undefined : "kling-v3-pro", videoModels).id,
    imageModelId: getStudioImageModel(billing ? undefined : "nano-banana-2", imageModels).id,
  };
}

export function getStudioVideoModel(
  id: string | null | undefined,
  models: readonly StudioVideoModelSpec[] = STUDIO_VIDEO_MODELS,
): StudioVideoModelSpec {
  return models.find((item) => item.id === id) ?? models[0] ?? STUDIO_VIDEO_MODELS[0];
}

export function getStudioImageModel(
  id: string | null | undefined,
  models: readonly StudioImageModelSpec[] = STUDIO_IMAGE_MODELS,
): StudioImageModelSpec {
  return models.find((item) => item.id === id) ?? models[0] ?? STUDIO_IMAGE_MODELS[0];
}

export function resolveDefaultVideoComposerMode(
  model: StudioVideoModelSpec,
): StudioVideoComposerMode {
  if (model.supportsReferenceMode) return "reference";
  if (model.supportsFramesMode) return "frames";
  return "reference";
}

export function resolveStudioVideoRatios(
  model: StudioVideoModelSpec,
  composerMode: StudioVideoComposerMode,
  hasFrames: boolean,
  hasReferenceImages: boolean,
): readonly VideoAspectRatio[] {
  if (
    composerMode === "reference" &&
    hasReferenceImages &&
    model.config.referenceModeAspectRatios?.length
  ) {
    return model.config.referenceModeAspectRatios;
  }
  if (model.id === MAGI_2_MODEL_ID) {
    return magi2AspectRatios(composerMode === "frames" && hasFrames ? "image" : "text");
  }
  if (composerMode === "frames" && hasFrames && model.imageModeRatios?.length) {
    return model.imageModeRatios;
  }
  return model.ratios;
}

export function resolveMaxImageCount(model: StudioImageModelSpec, imageSize: ImageSize): number {
  if (model.fixedOutputCount) return model.fixedOutputCount;
  if (!model.supportsN) return 1;
  if (model.id === NANO_BANANA_3_MODEL_ID) {
    return nanoBanana3MaxImagesForSize(imageSize);
  }
  return model.maxImages;
}

export function formatStudioUsd(microUsd: number | null | undefined): string | null {
  if (microUsd === null || microUsd === undefined || !Number.isFinite(microUsd) || microUsd <= 0) {
    return null;
  }
  const step = microUsd >= 100_000 ? 10_000 : 1_000;
  const usd = (Math.ceil(microUsd / step) * step) / 1_000_000;
  return `$${usd.toFixed(3).replace(/0$/, "")}`;
}

function findStudioModelMeta(
  modelId: string,
): StudioVideoModelMeta | StudioImageModelMeta | undefined {
  if (Object.hasOwn(VIDEO_MODEL_META, modelId)) {
    return VIDEO_MODEL_META[modelId as StudioBuiltInVideoModel];
  }
  if (Object.hasOwn(IMAGE_MODEL_META, modelId)) return IMAGE_MODEL_META[modelId as AIModel];
}

export function resolveStudioModelAccent(modelId: string): StudioModelAccent {
  const meta = findStudioModelMeta(modelId);
  if (meta) return meta.accent;
  if (modelId.includes("happywan")) return "violet";
  if (modelId.includes("muse")) return "peach";
  if (modelId.includes("magi")) return "mint";
  if (modelId.includes("seedance")) return "sky";
  return "gold";
}

export function resolveStudioModelDisplayName(modelId: string): string {
  return findStudioModelMeta(modelId)?.shortName ?? modelId;
}

export function resolveStudioModelFullName(modelId: string): string {
  if (Object.hasOwn(IMAGE_MODEL_REGISTRY, modelId))
    return IMAGE_MODEL_REGISTRY[modelId as AIModel].name;
  return getVideoModelConfig(modelId)?.name ?? resolveStudioModelDisplayName(modelId);
}

export function quoteStudioVideoMicroUsd(
  input: {
    modelId: VideoModel;
    duration: number;
    resolution?: VideoResolution;
    referenceImageCount?: number;
    referenceVideoSeconds?: readonly number[];
  },
  quoteRuntime?: QuoteRuntimeOptions,
): number | null {
  if (!isBillingEnabled()) return null;
  try {
    return quoteVideoMicroUsd(
      {
        modelId: input.modelId,
        duration: input.duration,
        resolution: input.resolution,
        referenceImageCount: input.referenceImageCount ?? 0,
        referenceVideoSeconds: input.referenceVideoSeconds?.length
          ? input.referenceVideoSeconds
          : undefined,
      },
      quoteRuntime,
    ).microUsd;
  } catch {
    return null;
  }
}

export function quoteStudioImageMicroUsd(
  input: {
    modelId: AIModel;
    aspectRatio: AspectRatio;
    imageSize: ImageSize;
    quality: ImageQuality;
    numberOfImages?: number;
    referenceImageCount?: number;
    width?: number;
    height?: number;
    longImage?: Pick<KlingLongImageOptions, "skill" | "length">;
  },
  quoteRuntime?: QuoteRuntimeOptions,
): number | null {
  if (!isBillingEnabled()) return null;
  try {
    const config = getImageModelConfig(input.modelId);
    const dims = config.supportsCustomDimensions
      ? input.aspectRatio === "auto"
        ? {}
        : {
            width: input.width ?? getDefaultGptImage2Dimensions(input.aspectRatio)?.width ?? 1024,
            height:
              input.height ?? getDefaultGptImage2Dimensions(input.aspectRatio)?.height ?? 1024,
          }
      : {};
    return quoteImageMicroUsd(
      {
        modelId: input.modelId,
        aspectRatio: input.aspectRatio,
        imageSize: input.imageSize,
        quality: config.supportsQuality ? input.quality : undefined,
        numberOfImages: resolveImageOutputCount(config, input.numberOfImages ?? 1),
        referenceImageCount: input.referenceImageCount ?? 0,
        ...(config.longImage && input.longImage ? { longImage: input.longImage } : {}),
        ...dims,
      },
      quoteRuntime,
    ).microUsd;
  } catch {
    return null;
  }
}

export function quoteStudioModelMinMicroUsd(
  model: StudioVideoModelSpec | StudioImageModelSpec,
  quoteRuntime?: QuoteRuntimeOptions,
): number | null {
  let min: number | null = null;
  const track = (value: number | null) => {
    if (value !== null && Number.isInteger(value) && value > 0) {
      min = min === null ? value : Math.min(min, value);
    }
  };
  if (model.kind === "video") {
    const resolutions = model.resolutions.length > 0 ? model.resolutions : [undefined];
    for (const duration of model.durations) {
      for (const resolution of resolutions) {
        track(
          quoteStudioVideoMicroUsd(
            {
              modelId: model.id,
              duration,
              resolution,
              referenceImageCount: 0,
            },
            quoteRuntime,
          ),
        );
      }
    }
    return min;
  }
  if (model.longImage) {
    const combos: Array<{
      skill: KlingLongImageSkill;
      length?: KlingLongImageLength;
      refs: number;
    }> = [
      { skill: "ecommerce", length: "short", refs: 1 },
      { skill: "ecommerce", length: "medium", refs: 1 },
      { skill: "ecommerce", length: "long", refs: 1 },
      { skill: "webpage", refs: 0 },
    ];
    for (const size of model.sizes) {
      for (const combo of combos) {
        track(
          quoteStudioImageMicroUsd(
            {
              modelId: model.id,
              aspectRatio: "1:1",
              imageSize: size,
              quality: model.defaultQuality,
              numberOfImages: 1,
              referenceImageCount: combo.refs,
              longImage: { skill: combo.skill, ...(combo.length ? { length: combo.length } : {}) },
            },
            quoteRuntime,
          ),
        );
      }
    }
    return min;
  }
  const qualities = model.qualities.length > 0 ? model.qualities : [model.defaultQuality];
  if (model.supportsCustomDimensions) {
    const presetRatios = model.ratios.filter((ratio) => ratio !== "auto");
    for (const quality of qualities) {
      for (const ratio of presetRatios) {
        const dims = getDefaultGptImage2Dimensions(ratio);
        if (!dims) continue;
        track(
          quoteStudioImageMicroUsd(
            {
              modelId: model.id,
              aspectRatio: ratio,
              imageSize: model.defaultSize,
              quality,
              numberOfImages: 1,
              referenceImageCount: 0,
              width: dims.width,
              height: dims.height,
            },
            quoteRuntime,
          ),
        );
      }
    }
    return min;
  }
  for (const size of model.sizes) {
    for (const quality of qualities) {
      for (const ratio of model.ratios) {
        track(
          quoteStudioImageMicroUsd(
            {
              modelId: model.id,
              aspectRatio: ratio,
              imageSize: size,
              quality,
              numberOfImages: 1,
              referenceImageCount: 0,
            },
            quoteRuntime,
          ),
        );
      }
    }
  }
  return min;
}

export function buildStudioVideoPayload(input: {
  model: StudioVideoModelSpec;
  composerMode: StudioVideoComposerMode;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: number;
  resolution?: VideoResolution;
  generateAudio: boolean;
  startImageUrl?: string;
  endImageUrl?: string;
  referenceImageUrls: readonly string[];
  referenceVideos: readonly { url: string; durationSeconds: number }[];
  referenceAudios: readonly { url: string; durationSeconds: number }[];
}): ReturnType<typeof marketingVideoGenerateSchema.parse> {
  const isFramesBranch = input.composerMode === "frames" && input.model.supportsFramesMode;
  const isReferenceBranch = input.composerMode === "reference" && input.model.supportsReferenceMode;
  const useFrames = isFramesBranch && Boolean(input.startImageUrl);

  let startImage: string | undefined;
  let endImage: string | undefined;
  let referenceImages: string[] | undefined;
  let referenceVideos: string[] | undefined;
  let referenceVideoSeconds: number[] | undefined;
  let referenceAudios: string[] | undefined;
  let referenceAudioSeconds: number[] | undefined;
  let videoInputMode: VideoInputMode | undefined;

  if (useFrames) {
    startImage = input.startImageUrl;
    if (input.model.supportsStartEndFrames && input.endImageUrl) {
      endImage = input.endImageUrl;
    }
    videoInputMode = endImage ? "start-end" : "first-frame";
  } else if (isReferenceBranch) {
    if (input.referenceImageUrls.length > 0 && input.model.maxReferenceImages > 0) {
      referenceImages = input.referenceImageUrls.slice(0, input.model.maxReferenceImages);
    }
    if (input.referenceVideos.length > 0 && input.model.maxReferenceVideos > 0) {
      const sliced = input.referenceVideos.slice(0, input.model.maxReferenceVideos);
      referenceVideos = sliced.map((item) => item.url);
      referenceVideoSeconds = sliced.map((item) => item.durationSeconds);
    }
    if (input.referenceAudios.length > 0 && input.model.maxReferenceAudios > 0) {
      const sliced = input.referenceAudios.slice(0, input.model.maxReferenceAudios);
      referenceAudios = sliced.map((item) => item.url);
      referenceAudioSeconds = sliced.map((item) => item.durationSeconds);
    }
    if (referenceImages?.length || referenceVideos?.length || referenceAudios?.length) {
      videoInputMode = "reference";
    }
  }

  let aspectRatio = input.aspectRatio;
  if (
    input.model.config.referenceModeAspectRatios &&
    !resolveStudioVideoRatios(
      input.model,
      input.composerMode,
      useFrames,
      Boolean(referenceImages?.length),
    ).includes(aspectRatio)
  ) {
    aspectRatio = input.model.defaultRatio;
  }
  if (input.model.id === MAGI_2_MODEL_ID) {
    aspectRatio = clampMagi2AspectRatio({
      mode: useFrames ? "image" : "text",
      aspectRatio,
    });
  }

  const effectiveResolution =
    input.model.resolutions.length > 0
      ? input.resolution && input.model.resolutions.includes(input.resolution)
        ? input.resolution
        : input.model.defaultResolution
      : undefined;

  return {
    toolSlug: "model-generator",
    model: input.model.id,
    prompt: input.prompt.trim(),
    aspectRatio,
    duration: input.duration,
    ...(effectiveResolution ? { resolution: effectiveResolution } : {}),
    ...(videoInputMode ? { videoInputMode } : {}),
    ...(startImage ? { startImage } : {}),
    ...(endImage ? { endImage } : {}),
    ...(referenceImages ? { referenceImages } : {}),
    ...(referenceVideos ? { referenceVideos } : {}),
    ...(referenceVideoSeconds ? { referenceVideoSeconds } : {}),
    ...(referenceAudios ? { referenceAudios } : {}),
    ...(referenceAudioSeconds ? { referenceAudioSeconds } : {}),
    ...(input.model.supportsAudioToggle && !isMuseVideo2Model(input.model.id)
      ? { generateAudio: input.generateAudio }
      : {}),
  };
}

export function buildStudioImagePayload(input: {
  model: StudioImageModelSpec;
  prompt: string;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  quality: ImageQuality;
  numberOfImages: number;
  background: ImageBackground;
  width?: number;
  height?: number;
  midjourneyOptions: MidjourneyOptions;
  longImage: StudioLongImageState;
  referenceImageUrls: readonly string[];
  approvedMicroUsd?: number;
}) {
  const sanitizedMj = sanitizeMidjourneyOptions(input.model, input.midjourneyOptions);
  const maxCount = resolveMaxImageCount(input.model, input.imageSize);
  const clampedCount = input.model.fixedOutputCount
    ? 1
    : Math.max(1, Math.min(maxCount, input.numberOfImages));
  const maxRefs = resolveStudioImageMaxReferenceImages(input.model, input.longImage.skill);
  const refs =
    maxRefs > 0 && input.referenceImageUrls.length > 0
      ? input.referenceImageUrls.slice(0, maxRefs)
      : undefined;

  const isCustomDims = input.model.supportsCustomDimensions;
  const dims =
    isCustomDims && input.aspectRatio !== "auto"
      ? {
          width: input.width ?? getDefaultGptImage2Dimensions(input.aspectRatio)?.width ?? 1024,
          height: input.height ?? getDefaultGptImage2Dimensions(input.aspectRatio)?.height ?? 1024,
        }
      : {};

  const effectiveSize = input.model.supportsHd
    ? sanitizedMj.hd
      ? "2K"
      : "1K"
    : input.model.sizes.includes(input.imageSize)
      ? input.imageSize
      : input.model.defaultSize;

  const effectiveRatio = input.model.longImage
    ? "1:1"
    : input.model.ratios.includes(input.aspectRatio)
      ? input.aspectRatio
      : input.model.defaultRatio;

  const hasMj =
    input.model.supportsHd || input.model.supportsRaw || input.model.supportsReferenceStrength;

  let longImagePayload: KlingLongImageOptions | undefined;
  if (input.model.longImage) {
    const webpageRoles =
      input.longImage.skill === "webpage"
        ? klingWebpageRoles(refs?.length ?? 0, input.longImage.singleRole)
        : undefined;
    longImagePayload = {
      skill: input.longImage.skill,
      ...(input.longImage.skill === "ecommerce" ? { length: input.longImage.length } : {}),
      ...(webpageRoles ? { webpageRoles } : {}),
    };
  }

  return {
    ...(input.approvedMicroUsd !== undefined ? { approvedMicroUsd: input.approvedMicroUsd } : {}),
    toolSlug: "model-generator",
    prompt: input.prompt.trim(),
    model: input.model.id,
    aspectRatio: effectiveRatio,
    imageSize: effectiveSize,
    numberOfImages: clampedCount,
    ...(input.model.supportsQuality ? { quality: input.quality } : {}),
    ...dims,
    ...(input.model.supportsBackground && input.background !== "auto"
      ? { background: input.background }
      : {}),
    ...(hasMj ? { midjourneyOptions: sanitizedMj } : {}),
    ...(longImagePayload ? { longImage: longImagePayload } : {}),
    ...(refs ? { referenceImages: refs } : {}),
  };
}

export function countStudioVideoPayloadRefs(input: {
  composerMode: StudioVideoComposerMode;
  model: StudioVideoModelSpec;
  startImageUrl?: string;
  endImageUrl?: string;
  referenceImageUrls: readonly string[];
}): number {
  if (input.composerMode === "frames") {
    if (!input.model.supportsFramesMode || !input.startImageUrl) return 0;
    return countVideoReferenceImages({
      startImage: input.startImageUrl,
      endImage: input.model.supportsStartEndFrames ? input.endImageUrl : undefined,
    });
  }
  return input.model.supportsReferenceMode
    ? Math.min(input.referenceImageUrls.length, input.model.maxReferenceImages)
    : 0;
}

export interface NormalizedStudioCompositionInput {
  kind: StudioMediaKind;
  prompt: string;
  activeModelUnavailable: boolean;
  isUploading: boolean;
  hasFailedMedia?: boolean;
  videoModel: StudioVideoModelSpec;
  videoComposerMode: StudioVideoComposerMode;
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;
  videoResolution?: VideoResolution;
  videoAudio: boolean;
  startImageUrl?: string;
  endImageUrl?: string;
  referenceVideoUrls: readonly { url: string; durationSeconds: number }[];
  referenceAudioUrls: readonly { url: string; durationSeconds: number }[];
  imageModel: StudioImageModelSpec;
  imageAspectRatio: AspectRatio;
  imageSize: ImageSize;
  imageQuality: ImageQuality;
  imageCount: number;
  imageBackground: ImageBackground;
  imageWidth?: number;
  imageHeight?: number;
  midjourneyOptions: MidjourneyOptions;
  longImageOptions: StudioLongImageState;
  referenceImageUrls: readonly string[];
  attachedReferenceImageCount?: number;
  referenceFileIssue?: string | null;
  billingEnabled: boolean;
  quoteRuntime?: QuoteRuntimeOptions;
}

export type NormalizedStudioComposition = {
  kind: StudioMediaKind;
  videoPayload: ReturnType<typeof marketingVideoGenerateSchema.parse> | null;
  imagePayload: ReturnType<typeof buildStudioImagePayload> | null;
  quoteMicroUsd: number | null;
  requestIdentity: string | null;
  blockingIssue: StudioLocalizedText | null;
  promptMaxChars: number;
  measuredPromptLength: number;
  videoReferenceCountForQuote: number;
  referenceVideoSecondsForQuote: readonly number[] | undefined;
};

export function resolveNormalizedStudioComposition(
  input: NormalizedStudioCompositionInput,
): NormalizedStudioComposition {
  const attachedRefCount = input.attachedReferenceImageCount ?? input.referenceImageUrls.length;
  const promptLimit = computeEffectivePromptLimit({
    kind: input.kind,
    videoModel: input.videoModel,
    imageModel: input.imageModel,
    imageAspectRatio: input.imageAspectRatio,
    midjourneyOptions: input.midjourneyOptions,
    hasReferenceImages: attachedRefCount > 0,
  });
  const measuredPromptLength = promptLimit.measureLength(input.prompt);
  const trimmedPrompt = input.prompt.trim();

  if (input.kind === "video") {
    const videoPayload = buildStudioVideoPayload({
      model: input.videoModel,
      composerMode: input.videoComposerMode,
      prompt: trimmedPrompt || "placeholder",
      aspectRatio: input.videoAspectRatio,
      duration: input.videoDuration,
      resolution: input.videoResolution,
      generateAudio: input.videoAudio,
      startImageUrl: input.startImageUrl,
      endImageUrl: input.endImageUrl,
      referenceImageUrls: input.referenceImageUrls,
      referenceVideos: input.referenceVideoUrls,
      referenceAudios: input.referenceAudioUrls,
    });
    const videoReferenceCountForQuote = countVideoReferenceImages(videoPayload);
    const referenceVideoSecondsForQuote = videoPayload.referenceVideoSeconds?.length
      ? videoPayload.referenceVideoSeconds
      : undefined;
    const quoteMicroUsd = quoteStudioVideoMicroUsd(
      {
        modelId: videoPayload.model,
        duration: videoPayload.duration ?? input.videoModel.defaultDuration,
        resolution: videoPayload.resolution,
        referenceImageCount: videoReferenceCountForQuote,
        referenceVideoSeconds: referenceVideoSecondsForQuote,
      },
      input.quoteRuntime,
    );

    let blockingIssue: StudioLocalizedText | null = null;
    if (input.activeModelUnavailable) {
      blockingIssue = {
        en: "The selected model is temporarily paused. Pick another model to continue.",
        "zh-CN": "当前模型暂不可用，请切换其他模型后再生成。",
      };
    } else if (input.isUploading) {
      blockingIssue = {
        en: "Wait for media uploads to finish before generating.",
        "zh-CN": "素材正在上传或解析中，完成后即可生成。",
      };
    } else if (input.hasFailedMedia) {
      blockingIssue = {
        en: "One or more uploads failed. Retry or remove failed items before generating.",
        "zh-CN": "存在上传失败的参考素材，请点击重试或移除后再生成。",
      };
    } else if (!trimmedPrompt) {
      blockingIssue = {
        en: "Enter a prompt to generate.",
        "zh-CN": "请输入画面描述后再生成。",
      };
    } else if (measuredPromptLength > promptLimit.maxChars) {
      blockingIssue = {
        en: `Prompt exceeds the ${promptLimit.maxChars}-character limit (${measuredPromptLength}/${promptLimit.maxChars}).`,
        "zh-CN": `描述长度超出上限（${measuredPromptLength}/${promptLimit.maxChars}）。`,
      };
    } else if (
      input.videoComposerMode === "frames" &&
      input.videoModel.supportsFramesMode &&
      input.videoModel.supportsStartEndFrames &&
      input.endImageUrl &&
      !input.startImageUrl
    ) {
      blockingIssue = {
        en: "Upload a start frame before using an end frame.",
        "zh-CN": "使用尾帧前请先上传首帧图片。",
      };
    } else if (input.videoComposerMode === "reference" && input.videoModel.supportsReferenceMode) {
      const videoBudget = clipsFitStudioModelBudget(
        input.referenceVideoUrls.slice(0, input.videoModel.maxReferenceVideos),
        input.videoModel,
        "video",
      );
      const audioBudget = clipsFitStudioModelBudget(
        input.referenceAudioUrls.slice(0, input.videoModel.maxReferenceAudios),
        input.videoModel,
        "audio",
      );
      if (attachedRefCount > input.videoModel.maxReferenceImages) {
        blockingIssue = {
          en: `Too many reference images for ${input.videoModel.shortName} (max ${input.videoModel.maxReferenceImages}). Remove extras first.`,
          "zh-CN": `${input.videoModel.shortName} 最多支持 ${input.videoModel.maxReferenceImages} 张参考图，请先移除多余图片。`,
        };
      } else if (!videoBudget.ok) {
        blockingIssue = videoBudget.message;
      } else if (!audioBudget.ok) {
        blockingIssue = audioBudget.message;
      }
    }

    if (!blockingIssue && input.billingEnabled && quoteMicroUsd === null) {
      blockingIssue = {
        en: "Live price is unavailable right now. Refresh and try again.",
        "zh-CN": "暂时无法获取实时报价，请刷新报价后重试。",
      };
    }

    const requestIdentity = trimmedPrompt ? JSON.stringify(["video", videoPayload]) : null;
    return {
      kind: "video",
      videoPayload: trimmedPrompt ? videoPayload : null,
      imagePayload: null,
      quoteMicroUsd,
      requestIdentity,
      blockingIssue,
      promptMaxChars: promptLimit.maxChars,
      measuredPromptLength,
      videoReferenceCountForQuote,
      referenceVideoSecondsForQuote,
    };
  }

  const imagePayload = buildStudioImagePayload({
    model: input.imageModel,
    prompt: trimmedPrompt || "placeholder",
    aspectRatio: input.imageAspectRatio,
    imageSize: input.imageSize,
    quality: input.imageQuality,
    numberOfImages: input.imageCount,
    background: input.imageBackground,
    width: input.imageWidth,
    height: input.imageHeight,
    midjourneyOptions: input.midjourneyOptions,
    longImage: input.longImageOptions,
    referenceImageUrls: input.referenceImageUrls,
  });

  const quoteMicroUsd = quoteStudioImageMicroUsd(
    {
      modelId: imagePayload.model,
      aspectRatio: imagePayload.aspectRatio,
      imageSize: imagePayload.imageSize,
      quality: input.imageQuality,
      numberOfImages: imagePayload.numberOfImages,
      referenceImageCount: imagePayload.referenceImages?.length ?? 0,
      width: imagePayload.width,
      height: imagePayload.height,
      longImage: imagePayload.longImage,
    },
    input.quoteRuntime,
  );

  const maxImageRefs = resolveStudioImageMaxReferenceImages(
    input.imageModel,
    input.longImageOptions.skill,
  );
  const mjInspection = inspectStudioMidjourneyPrompt({
    modelId: input.imageModel.id,
    prompt: input.prompt,
    aspectRatio: input.imageAspectRatio,
    midjourneyOptions: sanitizeMidjourneyOptions(input.imageModel, input.midjourneyOptions),
    hasReferenceImages: attachedRefCount > 0,
  });
  let blockingIssue: StudioLocalizedText | null = null;
  if (input.activeModelUnavailable) {
    blockingIssue = {
      en: "The selected model is temporarily paused. Pick another model to continue.",
      "zh-CN": "当前模型暂不可用，请切换其他模型后再生成。",
    };
  } else if (input.isUploading) {
    blockingIssue = {
      en: "Wait for image uploads to finish before generating.",
      "zh-CN": "参考图正在上传或解析中，完成后即可生成。",
    };
  } else if (input.hasFailedMedia) {
    blockingIssue = {
      en: "One or more uploads failed. Retry or remove failed items before generating.",
      "zh-CN": "存在上传失败的参考素材，请点击重试或移除后再生成。",
    };
  } else if (attachedRefCount > maxImageRefs) {
    blockingIssue = {
      en: `This mode accepts at most ${maxImageRefs} reference image(s). Remove extras first.`,
      "zh-CN": `当前模式最多支持 ${maxImageRefs} 张参考图，请先移除多余图片。`,
    };
  } else if (!trimmedPrompt) {
    blockingIssue = {
      en: "Enter a prompt to generate.",
      "zh-CN": "请输入画面描述后再生成。",
    };
  } else if (mjInspection && !mjInspection.hasProse) {
    blockingIssue = {
      en: "Midjourney prompt must include a description besides parameters.",
      "zh-CN": "Midjourney 描述需包含除参数外的画面文字。",
    };
  } else if (measuredPromptLength < promptLimit.minChars) {
    blockingIssue = {
      en: `${input.imageModel.shortName} requires at least ${promptLimit.minChars} characters.`,
      "zh-CN": `${input.imageModel.shortName} 描述至少需要 ${promptLimit.minChars} 个字符。`,
    };
  } else if (trimmedPrompt.length > 6000) {
    blockingIssue = {
      en: `Prompt exceeds the 6000-character request limit (${trimmedPrompt.length}/6000).`,
      "zh-CN": `描述原始长度超出接口上限（${trimmedPrompt.length}/6000）。`,
    };
  } else if (measuredPromptLength > promptLimit.maxChars) {
    blockingIssue = {
      en: `Prompt exceeds the ${promptLimit.maxChars}-character limit (${measuredPromptLength}/${promptLimit.maxChars}).`,
      "zh-CN": `描述长度超出上限（${measuredPromptLength}/${promptLimit.maxChars}${input.imageModel.id === "midjourney-v8.2" ? "，含 MJ 参数后缀" : ""}）。`,
    };
  } else if (
    input.imageModel.supportsCustomDimensions &&
    input.imageAspectRatio !== "auto" &&
    validateGptImage2Dimensions(imagePayload.width ?? 1024, imagePayload.height ?? 1024)
  ) {
    blockingIssue = {
      en: "Custom dimensions must be multiples of 16 within supported limits.",
      "zh-CN": "自定义宽高需为 16 的倍数且在模型允许范围内。",
    };
  } else if (input.referenceFileIssue) {
    blockingIssue = {
      en: input.referenceFileIssue,
      "zh-CN": input.referenceFileIssue,
    };
  } else if (input.imageModel.longImage) {
    const longIssue = klingLongImageRequestIssue({
      model: imagePayload.model,
      prompt: trimmedPrompt,
      imageSize: imagePayload.imageSize,
      numberOfImages: 1,
      aspectRatio: "1:1",
      referenceImages: imagePayload.referenceImages ?? [],
      longImage: imagePayload.longImage,
    });
    if (longIssue) {
      blockingIssue = {
        en: longIssue.message,
        "zh-CN":
          longIssue.code === "KLING_LONG_IMAGE_ECOMMERCE_REFS"
            ? "电商详情长图需要上传 1–3 张商品参考图（JPG/PNG）。"
            : longIssue.code === "KLING_LONG_IMAGE_WEBPAGE_REFS"
              ? "网页长图最多支持 2 张参考图（JPG/PNG）。"
              : longIssue.message,
      };
    }
  }

  if (!blockingIssue && input.billingEnabled && quoteMicroUsd === null) {
    blockingIssue = {
      en: "Live price is unavailable right now. Refresh and try again.",
      "zh-CN": "暂时无法获取实时报价，请刷新报价后重试。",
    };
  }

  const requestIdentity = trimmedPrompt ? JSON.stringify(["image", imagePayload]) : null;
  return {
    kind: "image",
    videoPayload: null,
    imagePayload: trimmedPrompt ? imagePayload : null,
    quoteMicroUsd,
    requestIdentity,
    blockingIssue,
    promptMaxChars: promptLimit.maxChars,
    measuredPromptLength,
    videoReferenceCountForQuote: 0,
    referenceVideoSecondsForQuote: undefined,
  };
}

export function resolveStudioDateBucket(isoDate: string, nowMs = Date.now()): StudioDateBucket {
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return "earlier";
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const targetMs = target.getTime();
  if (targetMs >= startOfToday) return "today";
  if (targetMs >= startOfYesterday) return "yesterday";
  return "earlier";
}
