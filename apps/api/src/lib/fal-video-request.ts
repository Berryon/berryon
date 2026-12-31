import {
  assertHappyWanGeneration,
  assertMagi2Generation,
  type BuiltInVideoModel,
  buildMuseVideo2FalRequest,
  DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION,
  getVideoModelConfig,
  isCatalogVideoModelId,
  isHappyWanModel,
  isMuseVideo2Model,
  MUSE_VIDEO_2_ENDPOINTS,
  MUSE_VIDEO_2_FAST_MODEL_ID,
  MUSE_VIDEO_2_MODEL_ID,
  resolvePixVerse,
  type VideoResolution,
} from "@repo/shared";
import type { EditVideoParams, GenerateVideoParams } from "./generation-types";

const endpoints: Record<BuiltInVideoModel, string> = {
  "veo-3.1-fast-generate-preview": "fal-ai/veo3.1/fast",
  "veo-3.1-generate-preview": "fal-ai/veo3.1",
  "kling-v4.5-preview": "kling/v4.5-preview",
  "kling-v3-pro": "fal-ai/kling-video/v3/pro",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro",
  "seedance-2.0": "bytedance/seedance-2.0",
  "seedance-2.0-fast": "bytedance/seedance-2.0/fast",
  "seedance-2.5": "bytedance/seedance-2.5",
  "seedance-2-5-flash": "bytedance/seedance-2.5/flash",
  "seedance-2.6": "bytedance/seedance-2.6",
  "pixverse-v7": "pixverse/v7",
  "seedance-2.6-flash": "bytedance/seedance-2.6/flash",
  "happy-horse": "alibaba/happy-horse",
  "minimax-h3": "minimax/h3",
  "grok-imagine-video-1.5": "xai/grok-imagine-video/v1.5",
  "magi-2": "sand-ai/magi-2",
  [MUSE_VIDEO_2_MODEL_ID]: "meta/muse-video-2",
  [MUSE_VIDEO_2_FAST_MODEL_ID]: "meta/muse-video-2",
  happywan: "alibaba/happy-wan",
  "happywan-prime": "alibaba/happy-wan/prime",
};

export const FAL_VIDEO_T2V_MAP: Record<string, string> = {};
export const FAL_VIDEO_I2V_MAP: Record<string, string> = {};
export const FAL_VIDEO_R2V_MAP: Record<string, string> = {};
export const FAL_VIDEO_EDIT_MAP: Record<string, string> = {
  "happy-horse": "alibaba/happy-horse/video-edit",
};

for (const [model, endpoint] of Object.entries(endpoints)) {
  FAL_VIDEO_T2V_MAP[model] = model.startsWith("veo-") ? endpoint : `${endpoint}/text-to-video`;
  if (model === "seedance-2.5" || model === "seedance-2-5-flash") continue;
  FAL_VIDEO_I2V_MAP[model] = `${endpoint}/image-to-video`;
  if (
    model === "pixverse-v7" ||
    model.startsWith("seedance-2.0") ||
    model.startsWith("seedance-2.6") ||
    isHappyWanModel(model) ||
    isMuseVideo2Model(model) ||
    ["happy-horse", "minimax-h3", "grok-imagine-video-1.5", "magi-2"].includes(model)
  ) {
    FAL_VIDEO_R2V_MAP[model] = `${endpoint}/reference-to-video`;
  }
}

export function canFalExecuteVideoModel(modelId: string): boolean {
  return !isCatalogVideoModelId(modelId) && Object.hasOwn(endpoints, modelId);
}

type VideoMode = "text-to-video" | "image-to-video" | "reference-to-video" | "video-to-video";
type FalVideoParams = GenerateVideoParams & {
  referenceImageUrls?: string[];
  referenceImageUrl?: string;
  startImageUrl?: string;
  endImageUrl?: string;
};

function getMode(params: GenerateVideoParams): VideoMode {
  const frames = !!(params.startImage || params.endImage);
  const clips = !!(params.referenceVideos?.length || params.referenceAudios?.length);
  const count = params.referenceImages?.length ?? 0;
  if (params.referenceAssets?.length)
    throw new Error("Private avatars are not supported on fal.ai");
  if (frames && (count || clips || params.videoInputMode === "reference")) {
    throw new Error("Frame generation cannot include reference media");
  }
  if (params.videoInputMode === "start-end" && !(params.startImage && params.endImage)) {
    throw new Error("Start/end mode requires both frames");
  }
  if (params.videoInputMode === "first-frame" && (clips || count > 1 || params.endImage)) {
    throw new Error("First-frame mode accepts only a first frame");
  }
  if (isHappyWanModel(params.model) || params.model === "magi-2") {
    const mode = isHappyWanModel(params.model)
      ? assertHappyWanGeneration(params)
      : assertMagi2Generation(params);
    if (mode === "reference") return "reference-to-video";
    return mode === "image" ? "image-to-video" : "text-to-video";
  }
  if (clips || params.referenceAudioSeconds?.length || params.referenceVideoSeconds?.length) {
    throw new Error(
      `Video model ${params.model} does not support reference video or audio on fal.ai`,
    );
  }
  if (params.endImage && !params.startImage) throw new Error("Last frame requires a first frame");
  if (params.videoInputMode === "reference" && !count)
    throw new Error("Reference mode requires media");
  if (params.videoInputMode === "reference" || count > 1) return "reference-to-video";
  return frames || count ? "image-to-video" : "text-to-video";
}

const maxPromptLength: Partial<Record<BuiltInVideoModel, number>> = {
  "happy-horse": 2500,
  "kling-v3-pro": 2500,
  "grok-imagine-video-1.5": 4096,
  "veo-3.1-fast-generate-preview": 20000,
  "veo-3.1-generate-preview": 20000,
  "minimax-h3": 50000,
  "kling-v4.5-preview": 52000,
};

function validateVideoSettings(
  model: BuiltInVideoModel,
  params: GenerateVideoParams,
  mode: VideoMode,
  duration: number,
) {
  const config = getVideoModelConfig(model);
  if (!config.supportedDurations.includes(duration) || (model === "minimax-h3" && duration < 5)) {
    throw new Error(`Unsupported ${duration}s duration for ${model} on fal.ai`);
  }
  if (params.resolution && !config.supportedResolutions?.includes(params.resolution)) {
    throw new Error(`Unsupported resolution for ${model} on fal.ai`);
  }
  if (model === "seedance-2.6-flash" && params.resolution === "480p") {
    throw new Error("Seedance 2.6 Flash on fal.ai starts at 720p");
  }
  if (params.endImage && !config.supportsStartEndFrames)
    throw new Error(`${model} does not accept a last frame`);
  const images = params.referenceImages?.length ?? 0;
  if (images > (config.maxReferenceImages ?? 1))
    throw new Error(`Too many reference images for ${model}`);
  if (
    model === "grok-imagine-video-1.5" &&
    mode === "reference-to-video" &&
    (images > 7 || params.resolution === "1080p")
  ) {
    throw new Error("Grok reference-to-video on fal.ai supports at most 7 images and up to 720p");
  }
  if (
    params.aspectRatio === "auto" &&
    (model === "magi-2" || (model === "grok-imagine-video-1.5" && mode !== "image-to-video"))
  ) {
    throw new Error(`Choose an explicit aspect ratio for ${model} on fal.ai`);
  }
  if (
    model !== "magi-2" &&
    params.aspectRatio &&
    !config.supportedAspectRatios.some((ratio) => ratio === params.aspectRatio)
  ) {
    throw new Error(`Unsupported aspect ratio for ${model} on fal.ai`);
  }
  const limit = maxPromptLength[model];
  if (limit && Array.from(params.prompt).length > limit) {
    throw new Error(`${model} prompts on fal.ai support at most ${limit} characters`);
  }
  if (
    params.referenceAudios?.some((url) => /\.(?:m4a|ogg|aac|flac|opus|webm)(?:[?#]|$)/i.test(url))
  ) {
    throw new Error("fal.ai reference audio must be MP3 or WAV");
  }
  if (model === "magi-2" && params.referenceVideos?.some((url) => /\.webm(?:[?#]|$)/i.test(url))) {
    throw new Error("MAGI-2 reference video on fal.ai must be MP4 or MOV");
  }
}

export function buildFalVideoRequest(raw: FalVideoParams): {
  endpoint: string;
  mode: VideoMode;
  input: Record<string, unknown>;
} {
  const model = (raw.model || "kling-v3-pro") as BuiltInVideoModel;
  if (!canFalExecuteVideoModel(model))
    throw new Error(`Video model ${model} is not supported by fal.ai provider`);
  const single = raw.referenceImageUrl ?? raw.referenceImage;
  const supplied = raw.referenceImageUrls ?? raw.referenceImages;
  const images = supplied?.length ? supplied : single ? [single] : [];
  const params = {
    ...raw,
    model,
    referenceImages: images,
    startImage: raw.startImageUrl ?? raw.startImage,
    endImage: raw.endImageUrl ?? raw.endImage,
  };
  if (isMuseVideo2Model(model)) {
    const { endpoint, input } = buildMuseVideo2FalRequest(params);
    const mode =
      endpoint === MUSE_VIDEO_2_ENDPOINTS.video
        ? "video-to-video"
        : endpoint === MUSE_VIDEO_2_ENDPOINTS.reference
          ? "reference-to-video"
          : endpoint === MUSE_VIDEO_2_ENDPOINTS.image
            ? "image-to-video"
            : "text-to-video";
    return { endpoint, input, mode };
  }
  const mode = getMode(params);
  const imageMode = mode === "image-to-video";
  const endpoint =
    mode === "reference-to-video"
      ? FAL_VIDEO_R2V_MAP[model]
      : imageMode
        ? FAL_VIDEO_I2V_MAP[model]
        : FAL_VIDEO_T2V_MAP[model];
  if (!endpoint) throw new Error(`Video model ${model} does not support ${mode} on fal.ai`);

  if (model === "pixverse-v7") {
    const { frame, references, audio, common } = resolvePixVerse(params);
    return {
      endpoint,
      mode,
      input: {
        ...common,
        generate_audio_switch: audio,
        ...(frame && { image_url: frame }),
        ...(references && {
          image_references: references.map(({ url, ref_name }) => ({ image_url: url, ref_name })),
        }),
      },
    };
  }
  const veo = model.startsWith("veo-");
  const seedance = model.startsWith("seedance-");
  const wan = isHappyWanModel(model);
  const magi = model === "magi-2";
  const duration = Number(params.duration ?? (veo || model === "grok-imagine-video-1.5" ? 8 : 5));
  validateVideoSettings(model, params, mode, duration);
  const input: Record<string, unknown> = {
    prompt: params.prompt,
    duration: veo
      ? `${duration}s`
      : seedance || model === "kling-v3-pro"
        ? String(duration)
        : duration,
  };
  if (!imageMode || seedance || magi || wan || veo) {
    const ratio = params.aspectRatio ?? (wan ? "auto" : "16:9");
    if (imageMode && model.startsWith("seedance-2.6")) input.aspect_ratio = "auto";
    else input.aspect_ratio = wan && ratio === "auto" ? "adaptive" : ratio;
  }
  if (model === "happy-horse")
    input.resolution = params.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
  else if (model === "minimax-h3") input.resolution = (params.resolution ?? "2k").toUpperCase();
  else if (model === "grok-imagine-video-1.5") input.resolution = params.resolution ?? "480p";
  else if (params.resolution && !magi) input.resolution = params.resolution;
  const audio = params.generateAudio ?? params.audio;
  if (wan) input.audio = audio ?? true;
  else if (seedance || magi) input.generate_audio = audio ?? true;
  else if (audio !== undefined) {
    if (veo || model === "kling-v3-pro" || model === "grok-imagine-video-1.5")
      input.generate_audio = audio;
    else throw new Error(`${model} does not support the audio switch on fal.ai`);
  }

  if (imageMode) {
    const first = params.startImage ?? images[0];
    if (first) input[model.startsWith("kling-") || wan ? "start_image_url" : "image_url"] = first;
    if (params.endImage) input.end_image_url = params.endImage;
  } else if (mode === "reference-to-video") {
    if (images.length)
      input[seedance || model === "happy-horse" ? "image_urls" : "reference_image_urls"] = images;
    if (params.referenceVideos?.length) input.reference_video_urls = params.referenceVideos;
    if (params.referenceAudios?.length) input.reference_audio_urls = params.referenceAudios;
  }

  return { endpoint, mode, input };
}

export function assertFalVideoRequest(params: GenerateVideoParams): void {
  buildFalVideoRequest(params);
}

export function buildFalVideoEditRequest(params: {
  prompt: string;
  model?: string;
  videoUrl: string;
  resolution?: VideoResolution;
  referenceImageUrls?: string[];
}): { endpoint: string; input: Record<string, unknown> } {
  const model = params.model || "happy-horse";
  if (!Object.hasOwn(FAL_VIDEO_EDIT_MAP, model))
    throw new Error(`Video model ${model} does not support video editing on fal.ai`);
  if (Array.from(params.prompt).length > 2500 || (params.referenceImageUrls?.length ?? 0) > 5) {
    throw new Error(
      "Happy Horse edits on fal.ai support up to 2500 characters and 5 reference images",
    );
  }
  const resolution = params.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
  if (resolution !== "720p" && resolution !== "1080p")
    throw new Error("Happy Horse supports 720p or 1080p on fal.ai");
  const input: Record<string, unknown> = {
    prompt: params.prompt,
    video_url: params.videoUrl,
    resolution,
  };
  if (params.referenceImageUrls?.length) input.reference_image_urls = params.referenceImageUrls;
  return { endpoint: FAL_VIDEO_EDIT_MAP[model], input };
}

export function falVideoEditSubmission(
  params: EditVideoParams,
  videoUrl = params.videoUrl,
  referenceImageUrls = params.referenceImages,
) {
  if (params.model === "fal-ai/seedvr/upscale/video")
    return {
      endpoint: params.model,
      input: { video_url: videoUrl, upscale_mode: "factor", upscale_factor: params.factor },
    };
  if (params.model !== "happy-horse") throw new Error("This video edit requires APIMart");
  return buildFalVideoEditRequest({ ...params, videoUrl, referenceImageUrls });
}

export function assertFalVideoEditRequest(params: EditVideoParams): void {
  falVideoEditSubmission(params);
  if (params.model === "fal-ai/seedvr/upscale/video") return;
  const short = Math.min(params.inputWidth, params.inputHeight);
  const long = Math.max(params.inputWidth, params.inputHeight);
  if (
    short < 320 ||
    long > 2160 ||
    long / short > 2.5 ||
    /\.webm(?:[?#]|$)/i.test(params.videoUrl)
  ) {
    throw new Error(
      "Happy Horse edits on fal.ai require MP4/MOV, dimensions from 320 to 2160 px and an aspect ratio between 2:5 and 5:2",
    );
  }
}
