import {
  buildHappyWanApimartBody,
  buildMagi2ApimartBody,
  isHappyWanModel,
  MAGI_2_MODEL_ID,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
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
  Exclude<VideoModel, "muse-video-2">,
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
  "seedance-2.0": {
    model: "doubao-seedance-2.0",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  "seedance-2.5": {
    model: "seedance-2.5",
    aspectRatioField: "size",
    audioField: "generate_audio",
    defaultResolution: "720p",
  },
  "seedance-2-5-flash": {
    model: "seedance-2-5-flash",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
  },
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
  generation_type?: "frame" | "reference";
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
  video_url: string;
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

function getModelConfig(modelId: string | undefined): ApimartVideoModelConfig {
  const internalModel = (modelId || "veo-3.1-fast-generate-preview") as VideoModel;
  const config =
    internalModel === "muse-video-2" ? undefined : APIMART_VIDEO_MODEL_CONFIGS[internalModel];
  if (!config) {
    throw new Error(`Model ${internalModel} is not supported by APIMart video adapter`);
  }
  return config;
}

export function canApimartExecuteVideoModel(modelId: string): boolean {
  return modelId in APIMART_VIDEO_MODEL_CONFIGS;
}

export function buildApimartVideoGenerationBody(
  params: GenerateVideoParams,
  resolved: ResolvedVideoMedia = {},
): ApimartVideoGenerationBody {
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
  if (params.model === MAGI_2_MODEL_ID || isHappyWanModel(params.model)) {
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
    return params.model === MAGI_2_MODEL_ID
      ? buildMagi2ApimartBody(input)
      : buildHappyWanApimartBody(input);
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
  return body;
}

export function buildApimartVideoEditBody(
  params: EditVideoParams,
  media: ResolvedVideoEditMedia,
): ApimartVideoEditBody {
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
