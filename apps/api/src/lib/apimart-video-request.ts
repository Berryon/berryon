import { isDeepStrictEqual } from "node:util";
import type { GenerationExecutionSpec } from "@repo/generation-core";
import {
  type BuiltInVideoModel,
  buildHappyWanApimartBody,
  buildMagi2ApimartBody,
  buildMuseVideo2ApimartBody,
  buildPixVerseApimartBody,
  isCatalogVideoModelId,
  isHappyWanModel,
  MAGI_2_MODEL_ID,
  MUSE_VIDEO_2_APIMART_MODEL,
  type MUSE_VIDEO_2_FAST_MODEL_ID,
  MUSE_VIDEO_2_MODEL_ID,
  type PricingTariffSnapshot,
  SEEDANCE_2_5_APIMART_MODEL_CONFIGS,
  type VideoResolution,
} from "@repo/shared";
import {
  catalogVideoRequestHasMedia,
  getValidatedCatalogVideoModel,
  resolveCatalogVideoAspectRatio,
  resolveCatalogVideoDuration,
  resolveCatalogVideoResolution,
} from "./catalog-video-model";
import type { EditVideoParams, GenerateVideoParams } from "./generation-types";

interface ApimartVideoModelConfig {
  model: string;
  aspectRatioField: "aspect_ratio" | "size";
  autoAspectRatioValue?: string;
  audioField?: "audio" | "generate_audio";
  defaultResolution?: VideoResolution;
  defaultDuration?: number;
  upperCaseResolution?: boolean;
  requireHttps?: boolean;
  mode?: "pro";
  useImageWithRoles?: boolean;
  useFirstLastFields?: boolean;
  frameOnly?: boolean;
  firstFrameField?: "first_frame_image";
}

const APIMART_VIDEO_MODEL_CONFIGS: Record<
  Exclude<BuiltInVideoModel, typeof MUSE_VIDEO_2_FAST_MODEL_ID>,
  ApimartVideoModelConfig
> = {
  "veo-3.1-fast-generate-preview": {
    model: "veo3.1-fast-official",
    frameOnly: true,
    aspectRatioField: "aspect_ratio",
    defaultResolution: "720p",
    useFirstLastFields: true,
  },
  "veo-3.1-generate-preview": {
    model: "veo3.1-quality-official",
    frameOnly: true,
    aspectRatioField: "aspect_ratio",
    defaultResolution: "720p",
    useFirstLastFields: true,
  },
  "kling-v4.5-preview": {
    model: "kling-v4.5-preview",
    aspectRatioField: "aspect_ratio",
    defaultResolution: "1080p",
  },
  "kling-v3-pro": {
    model: "kling-v3",
    aspectRatioField: "aspect_ratio",
    mode: "pro",
  },
  "seedance-v1.5-pro": {
    model: "doubao-seedance-1-5-pro",
    aspectRatioField: "aspect_ratio",
    audioField: "audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  "seedance-2.6": {
    model: "seedance-2-6",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    defaultDuration: 5,
    useImageWithRoles: true,
  },
  "pixverse-v7": { model: "pixverse-v7", aspectRatioField: "aspect_ratio" },
  "seedance-2.6-flash": {
    model: "seedance-2-6-flash",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    defaultDuration: 5,
    useImageWithRoles: true,
  },
  "seedance-2.0": {
    model: "doubao-seedance-2.0",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  ...SEEDANCE_2_5_APIMART_MODEL_CONFIGS,
  "seedance-2.0-fast": {
    model: "doubao-seedance-2.0-fast",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  "happy-horse": {
    model: "happyhorse-1.0",
    aspectRatioField: "size",
    defaultResolution: "1080p",
    upperCaseResolution: true,
    firstFrameField: "first_frame_image",
  },
  "minimax-h3": {
    model: "MiniMax-H3",
    aspectRatioField: "aspect_ratio",
    defaultResolution: "2k",
    upperCaseResolution: true,
    useFirstLastFields: true,
  },
  "grok-imagine-video-1.5": {
    model: "grok-imagine-video-1.5",
    aspectRatioField: "aspect_ratio",
    defaultResolution: "480p",
    defaultDuration: 8,
    requireHttps: true,
  },
  "magi-2": {
    model: "magi-2",
    aspectRatioField: "aspect_ratio",
    defaultResolution: "1080p",
    defaultDuration: 5,
    audioField: "generate_audio",
  },
  happywan: {
    model: "happywan",
    aspectRatioField: "aspect_ratio",
    autoAspectRatioValue: "adaptive",
    defaultResolution: "1080p",
    defaultDuration: 5,
    upperCaseResolution: true,
    audioField: "audio",
  },
  "happywan-prime": {
    model: "happywan-prime",
    aspectRatioField: "aspect_ratio",
    autoAspectRatioValue: "adaptive",
    defaultResolution: "1080p",
    defaultDuration: 5,
    upperCaseResolution: true,
    audioField: "audio",
  },
  "muse-video-2": {
    model: MUSE_VIDEO_2_APIMART_MODEL,
    aspectRatioField: "aspect_ratio",
    defaultResolution: "720p",
    defaultDuration: 5,
  },
};

export interface ApimartVideoGenerationBody {
  model: string;
  prompt: string;
  duration?: number;
  aspect_ratio?: string;
  size?: string;
  resolution?: string;
  mode?: string;
  audio?: boolean;
  generate_audio?: boolean;
  generation_type?: "frame" | "reference" | "text_to_video" | "first_frame" | "video_to_video";
  image_references?: Array<{ url: string; ref_name: string }>;
  image_urls?: string[];
  image_with_roles?: Array<{ url: string; role: "first_frame" | "last_frame" | "reference_image" }>;
  first_frame_image?: string;
  last_frame_image?: string;
  video_urls?: string[];
  audio_urls?: string[];
  omni_reference_task_type?: "reference";
}

export interface ApimartVideoEditBody {
  model: string;
  prompt: string;
  video_url?: string;
  video_urls?: string[];
  omni_reference_task_type?: "extend" | "edit";
  duration?: number;
  audio?: boolean;
  resolution?: string;
  image_urls?: string[];
}

export type ResolvedVideoMedia = {
  referenceVideoUrls?: string[];
  referenceAudioUrls?: string[];
  referenceImageUrls?: string[];
  /** Server-issued private-avatar `asset://` refs; reference-mode input. */
  referenceAssets?: string[];
  startImageUrl?: string;
  endImageUrl?: string;
};

export type ResolvedVideoEditMedia = {
  videoUrl: string;
  referenceImageUrls?: string[];
};

type ApimartBuiltInVideoModel = keyof typeof APIMART_VIDEO_MODEL_CONFIGS;

function getModelConfig(modelId: string | undefined): ApimartVideoModelConfig {
  const internalModel = modelId || "veo-3.1-fast-generate-preview";
  if (isCatalogVideoModelId(internalModel)) {
    throw new Error(`Model ${internalModel} is not supported by APIMart video adapter`);
  }
  const config = Object.hasOwn(APIMART_VIDEO_MODEL_CONFIGS, internalModel)
    ? APIMART_VIDEO_MODEL_CONFIGS[internalModel as ApimartBuiltInVideoModel]
    : undefined;
  if (!config) {
    throw new Error(`Model ${internalModel} is not supported by APIMart video adapter`);
  }
  return config;
}

export function canApimartExecuteVideoModel(modelId: string): boolean {
  if (isCatalogVideoModelId(modelId)) return getValidatedCatalogVideoModel(modelId) !== null;
  return Object.hasOwn(APIMART_VIDEO_MODEL_CONFIGS, modelId);
}

export interface ApimartVideoRequestOptions {
  tariffs?: PricingTariffSnapshot | null;
  ignoreExecutionSpec?: boolean;
}

function buildCatalogVideoGenerationBody(
  modelId: string,
  params: GenerateVideoParams,
  resolved: ResolvedVideoMedia,
  tariffs?: PricingTariffSnapshot | null,
): ApimartVideoGenerationBody {
  const entry = getValidatedCatalogVideoModel(modelId, tariffs);
  if (!entry) throw new Error(`Video model ${modelId} is not available`);
  const media = {
    referenceImages:
      resolved.referenceImageUrls ??
      params.referenceImages ??
      (params.referenceImage ? [params.referenceImage] : undefined),
    referenceImage: params.referenceImage,
    referenceVideos: resolved.referenceVideoUrls ?? params.referenceVideos,
    referenceAudios: resolved.referenceAudioUrls ?? params.referenceAudios,
    referenceVideoSeconds: params.referenceVideoSeconds,
    referenceAudioSeconds: params.referenceAudioSeconds,
    referenceAssets: resolved.referenceAssets ?? params.referenceAssets,
    startImage: resolved.startImageUrl ?? params.startImage,
    endImage: resolved.endImageUrl ?? params.endImage,
    videoInputMode: params.videoInputMode,
  };
  if (catalogVideoRequestHasMedia(media)) {
    throw new Error("Catalog video models support text-to-video only");
  }
  const duration = resolveCatalogVideoDuration(entry, params.duration);
  if (duration === null) {
    throw new Error(
      `Catalog video model ${entry.id} does not support duration ${String(params.duration)}`,
    );
  }
  const resolution = resolveCatalogVideoResolution(entry, params.resolution);
  if (resolution === null) {
    throw new Error(
      `Catalog video model ${entry.id} does not support resolution ${String(params.resolution)}`,
    );
  }
  const aspectRatio = resolveCatalogVideoAspectRatio(entry, params.aspectRatio);
  if (aspectRatio === null) {
    throw new Error(
      `Catalog video model ${entry.id} does not support aspect ratio ${String(params.aspectRatio)}`,
    );
  }
  const audioSwitch = params.generateAudio ?? params.audio;
  return {
    model: entry.upstreamModel,
    prompt: params.prompt,
    duration,
    size: aspectRatio === "auto" ? "adaptive" : aspectRatio,
    resolution,
    generate_audio: audioSwitch ?? true,
  };
}

const CATALOG_VIDEO_BODY_KEYS = [
  "duration",
  "generate_audio",
  "model",
  "prompt",
  "resolution",
  "size",
] as const;

function buildCatalogVideoExecutionBody(
  modelId: string,
  params: GenerateVideoParams,
  executionSpec: GenerationExecutionSpec,
): ApimartVideoGenerationBody {
  if (
    executionSpec.version !== 1 ||
    executionSpec.adapterKind !== "apimart-video" ||
    executionSpec.endpoint !== "v1/videos/generations"
  ) {
    throw new Error("Catalog video execution spec has an invalid provider route");
  }
  if (catalogVideoRequestHasMedia(params)) {
    throw new Error("Catalog video models support text-to-video only");
  }
  const upstreamModel = modelId.startsWith("catalog-") ? modelId.slice("catalog-".length) : "";
  if (!upstreamModel) throw new Error("Catalog video execution spec requires a catalog model");
  const input = executionSpec.input;
  const keys = Object.keys(input).sort();
  if (!isDeepStrictEqual(keys, [...CATALOG_VIDEO_BODY_KEYS])) {
    throw new Error("Catalog video execution spec contains unexpected provider fields");
  }
  if (
    input.model !== upstreamModel ||
    typeof input.prompt !== "string" ||
    input.prompt !== params.prompt ||
    typeof input.duration !== "number" ||
    !Number.isInteger(input.duration) ||
    input.duration <= 0 ||
    typeof input.size !== "string" ||
    typeof input.resolution !== "string" ||
    typeof input.generate_audio !== "boolean"
  ) {
    throw new Error("Catalog video execution spec is invalid");
  }
  if (params.duration !== undefined && params.duration !== input.duration) {
    throw new Error("Catalog video execution spec does not match duration");
  }
  if (params.resolution !== undefined && params.resolution !== input.resolution) {
    throw new Error("Catalog video execution spec does not match resolution");
  }
  if (params.aspectRatio !== undefined) {
    const size = params.aspectRatio === "auto" ? "adaptive" : params.aspectRatio;
    if (input.size !== size) {
      throw new Error("Catalog video execution spec does not match aspect ratio");
    }
  }
  const audioSwitch = params.generateAudio ?? params.audio ?? true;
  if (input.generate_audio !== audioSwitch) {
    throw new Error("Catalog video execution spec does not match audio");
  }
  return {
    model: input.model,
    prompt: input.prompt,
    duration: input.duration,
    size: input.size,
    resolution: input.resolution,
    generate_audio: input.generate_audio,
  };
}

export function buildApimartVideoGenerationBody(
  params: GenerateVideoParams,
  resolved: ResolvedVideoMedia = {},
  options: ApimartVideoRequestOptions = {},
): ApimartVideoGenerationBody {
  if (typeof params.model === "string" && isCatalogVideoModelId(params.model)) {
    if (params.executionSpec && !options.ignoreExecutionSpec) {
      return buildCatalogVideoExecutionBody(params.model, params, params.executionSpec);
    }
    return buildCatalogVideoGenerationBody(params.model, params, resolved, options.tariffs);
  }
  const media: ResolvedVideoMedia = {
    referenceImageUrls:
      resolved.referenceImageUrls ??
      params.referenceImages ??
      (params.referenceImage ? [params.referenceImage] : undefined),
    referenceVideoUrls: resolved.referenceVideoUrls ?? params.referenceVideos,
    referenceAudioUrls: resolved.referenceAudioUrls ?? params.referenceAudios,
    referenceAssets: resolved.referenceAssets ?? params.referenceAssets,
    startImageUrl: resolved.startImageUrl ?? params.startImage,
    endImageUrl: resolved.endImageUrl ?? params.endImage,
  };
  const hasClips = media.referenceVideoUrls?.length || media.referenceAudioUrls?.length;
  if (
    (media.startImageUrl || media.endImageUrl) &&
    (hasClips || params.videoInputMode === "reference")
  ) {
    throw new Error("Video frames cannot be combined with reference mode or reference clips");
  }
  if (
    params.model === "pixverse-v7" ||
    params.model === MAGI_2_MODEL_ID ||
    params.model === MUSE_VIDEO_2_MODEL_ID ||
    isHappyWanModel(params.model)
  ) {
    if (media.referenceAssets?.length)
      throw new Error("Private-avatar references are not supported by this video model");
    const input = {
      ...params,
      referenceImages: media.referenceImageUrls,
      referenceVideos: media.referenceVideoUrls,
      referenceAudios: media.referenceAudioUrls,
      startImage: media.startImageUrl,
      endImage: media.endImageUrl,
    };
    if (params.model === "pixverse-v7") return buildPixVerseApimartBody(input);
    if (params.model === MAGI_2_MODEL_ID) return buildMagi2ApimartBody(input);
    if (params.model === MUSE_VIDEO_2_MODEL_ID) return buildMuseVideo2ApimartBody(input);
    return buildHappyWanApimartBody(input);
  }
  const config = getModelConfig(params.model);
  if (hasClips) throw new Error("This video model does not accept reference video or audio");
  if (media.endImageUrl && !media.startImageUrl)
    throw new Error("A last frame requires a first frame");
  if (media.endImageUrl && config.firstFrameField)
    throw new Error("This video model does not accept a last frame");
  if (
    media.referenceImageUrls?.length &&
    (params.videoInputMode === "first-frame" || config.frameOnly)
  ) {
    if (media.referenceImageUrls.length !== 1 || media.startImageUrl || media.endImageUrl) {
      throw new Error("First-frame mode accepts one image");
    }
    media.startImageUrl = media.referenceImageUrls[0];
    media.referenceImageUrls = undefined;
  }
  const body: ApimartVideoGenerationBody = {
    model: config.model,
    prompt: params.prompt,
    duration: params.duration ?? config.defaultDuration ?? 5,
  };
  const aspectRatio = params.aspectRatio || "16:9";
  body[config.aspectRatioField] =
    aspectRatio === "auto" && config.autoAspectRatioValue
      ? config.autoAspectRatioValue
      : aspectRatio;

  const resolution = getVideoResolution(params.resolution, config);
  if (resolution) body.resolution = resolution;
  if (config.mode) body.mode = config.mode;
  // Both the private-avatar audio flag and the VI05 audio switch map to the same
  // provider field; omit it to keep the historical default (audio on).
  const audioSwitch = params.generateAudio ?? params.audio;
  if (config.audioField) body[config.audioField] = audioSwitch ?? true;
  else if (audioSwitch !== undefined)
    throw new Error("audio is not supported for this video model");
  applyVideoMedia(body, config, media);
  if (config.model === "kling-v4.5-preview" && body.image_urls?.length) delete body.aspect_ratio;
  if (config.model.startsWith("seedance-2-6") && body.image_with_roles?.length)
    body.size = "adaptive";
  return body;
}

export function buildApimartVideoEditBody(
  params: EditVideoParams,
  media: ResolvedVideoEditMedia,
): ApimartVideoEditBody {
  if (isCatalogVideoModelId(params.model))
    throw new Error("Catalog video models support text-to-video only");
  if (params.model === "happywan") {
    const extend = params.tool === "extend";
    return {
      model: params.model,
      video_urls: [media.videoUrl],
      resolution: "720P",
      omni_reference_task_type: params.tool,
      prompt: extend
        ? `Extend 视频1 forward only. Continue the motion after the last frame. ${params.prompt}`
        : `Edit 视频1. Keep timing, camera motion and subject movement. ${params.prompt}`,
      duration: extend ? params.seconds : -1,
      audio: true,
      ...(media.referenceImageUrls?.length && { image_urls: media.referenceImageUrls }),
    };
  }
  if (params.model !== "happy-horse") throw new Error("Unsupported APIMart video tool");
  const config = getModelConfig(params.model);
  const body: ApimartVideoEditBody = {
    model: config.model,
    prompt: params.prompt,
    video_url: media.videoUrl,
    resolution: getVideoResolution(params.resolution, config),
  };
  if (media.referenceImageUrls?.length) body.image_urls = media.referenceImageUrls;
  return body;
}

function assertHttpsUrl(url: string, field: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${field} must be an HTTPS URL`);
  }
  if (parsed.protocol !== "https:") throw new Error(`${field} must be an HTTPS URL`);
}

function applyVideoMedia(
  body: ApimartVideoGenerationBody,
  config: ApimartVideoModelConfig,
  media: ResolvedVideoMedia,
) {
  if ((media.startImageUrl || media.endImageUrl) && media.referenceImageUrls?.length) {
    throw new Error("video frames cannot be combined with referenceImages");
  }
  if ((media.startImageUrl || media.endImageUrl) && media.referenceAssets?.length) {
    throw new Error("video frames cannot be combined with private-avatar references");
  }
  if (media.referenceImageUrls?.length && media.referenceAssets?.length) {
    throw new Error("uploaded referenceImages cannot be combined with private-avatar references");
  }
  if (config.requireHttps) {
    for (const url of [
      media.startImageUrl,
      media.endImageUrl,
      ...(media.referenceImageUrls ?? []),
    ]) {
      if (url) assertHttpsUrl(url, "image URL");
    }
  }
  if (media.startImageUrl) {
    if (config.useFirstLastFields) {
      body.first_frame_image = media.startImageUrl;
      if (media.endImageUrl) body.last_frame_image = media.endImageUrl;
      return;
    }
    if (config.useImageWithRoles) {
      body.image_with_roles = [{ url: media.startImageUrl, role: "first_frame" }];
      if (media.endImageUrl)
        body.image_with_roles.push({ url: media.endImageUrl, role: "last_frame" });
      return;
    }
    if (config.firstFrameField) {
      body[config.firstFrameField] = media.startImageUrl;
      return;
    }
    body.image_urls = media.endImageUrl
      ? [media.startImageUrl, media.endImageUrl]
      : [media.startImageUrl];
    return;
  }
  if (media.referenceImageUrls?.length) body.image_urls = media.referenceImageUrls;
  else if (media.referenceAssets?.length) body.image_urls = media.referenceAssets;
}

function getVideoResolution(
  resolution: GenerateVideoParams["resolution"] | undefined,
  config: ApimartVideoModelConfig,
): string | undefined {
  const value = resolution ?? config.defaultResolution;
  if (!value) return undefined;
  return config.upperCaseResolution ? value.toUpperCase() : value;
}
