import {
  buildFalOrdinaryImageSubmission,
  getFalOrdinaryImageEditEndpoint,
  getFalOrdinaryImageEndpoint,
} from "@repo/generation-core";
import {
  DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION,
  mediaReferenceSchema,
  type VideoResolution,
} from "@repo/shared";
import { EnvHttpProxyAgent, fetch as undiciFetch } from "undici";
import { resolveUpstreamFalMediaUrl } from "./resolve-upstream-media-url";

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
  "3K": 3072,
};

const SEEDREAM_TARGET_PIXELS: Record<string, Record<string, number>> = {
  "seedream-4.5": { "2K": 5_600_000 },
  "seedream-5-lite": { "2K": 4_500_000, "3K": 8_500_000 },
};

export const FAL_VIDEO_T2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/text-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/text-to-video",
  "seedance-2.0": "bytedance/seedance-2.0/text-to-video",
  "seedance-2.0-fast": "bytedance/seedance-2.0/fast/text-to-video",
  "happy-horse": "alibaba/happy-horse/text-to-video",
};

export const FAL_VIDEO_I2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/image-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/image-to-video",
  "seedance-2.0": "bytedance/seedance-2.0/image-to-video",
  "seedance-2.0-fast": "bytedance/seedance-2.0/fast/image-to-video",
  "happy-horse": "alibaba/happy-horse/image-to-video",
};

export const FAL_VIDEO_R2V_MAP: Record<string, string> = {
  "seedance-2.0": "bytedance/seedance-2.0/reference-to-video",
  "seedance-2.0-fast": "bytedance/seedance-2.0/fast/reference-to-video",
  "happy-horse": "alibaba/happy-horse/reference-to-video",
};

export const FAL_VIDEO_EDIT_MAP: Record<string, string> = {
  "happy-horse": "alibaba/happy-horse/video-edit",
};

function getFalVideoReferenceImages(params: {
  referenceImageUrls?: string[];
  referenceImageUrl?: string;
  startImageUrl?: string;
}): string[] {
  if (params.referenceImageUrls) return params.referenceImageUrls;
  if (params.startImageUrl) return [params.startImageUrl];
  if (params.referenceImageUrl) return [params.referenceImageUrl];
  return [];
}

export function buildFalVideoRequest(params: {
  prompt: string;
  model?: string;
  duration?: number;
  aspectRatio?: string;
  referenceImageUrls?: string[];
  referenceImageUrl?: string;
  startImageUrl?: string;
  endImageUrl?: string;
  resolution?: VideoResolution;
  generateAudio?: boolean;
}): {
  endpoint: string;
  mode: "text-to-video" | "image-to-video" | "reference-to-video";
  input: Record<string, unknown>;
} {
  const modelId = params.model || "kling-v3-pro";
  const referenceImageUrls = getFalVideoReferenceImages(params);
  const referenceImageCount = referenceImageUrls.length;
  const endpointMap = getFalVideoEndpointMap(params.endImageUrl ? 1 : referenceImageCount);
  const endpoint = endpointMap[modelId];
  if (!endpoint) {
    throw new Error(
      referenceImageCount >= 2
        ? `Video model ${modelId} does not support reference-to-video on fal.ai`
        : `Video model ${modelId} is not supported by fal.ai provider`,
    );
  }

  const duration = params.duration ?? 5;
  const input: Record<string, unknown> = {
    prompt: params.prompt,
    duration: modelId === "happy-horse" ? Number(duration) : String(params.duration || 5),
    aspect_ratio: params.aspectRatio || "16:9",
  };

  if (params.resolution || modelId === "happy-horse") {
    input.resolution = params.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
  }
  if (modelId === "seedance-2.0" || modelId === "seedance-2.0-fast") {
    input.generate_audio = params.generateAudio ?? true;
  }

  if (referenceImageCount === 1) {
    const referenceImageUrl = referenceImageUrls[0];
    if (
      modelId === "seedance-v1.5-pro" ||
      modelId === "seedance-2.0" ||
      modelId === "seedance-2.0-fast" ||
      modelId === "happy-horse"
    ) {
      input.image_url = referenceImageUrl;
    } else {
      input.start_image_url = referenceImageUrl;
    }
    if (params.endImageUrl) {
      input.end_image_url = params.endImageUrl;
    }
  } else if (referenceImageCount >= 2) {
    input.image_urls = referenceImageUrls;
  }

  return {
    endpoint,
    mode: getFalVideoMode(referenceImageCount),
    input,
  };
}

export function buildFalVideoEditRequest(params: {
  prompt: string;
  model?: string;
  videoUrl: string;
  resolution?: VideoResolution;
  referenceImageUrls?: string[];
}): {
  endpoint: string;
  input: Record<string, unknown>;
} {
  const modelId = params.model || "happy-horse";
  const endpoint = FAL_VIDEO_EDIT_MAP[modelId];
  if (!endpoint) {
    throw new Error(`Video model ${modelId} does not support video editing on fal.ai`);
  }

  const input: Record<string, unknown> = {
    prompt: params.prompt,
    video_url: params.videoUrl,
    resolution: params.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION,
  };
  if (params.referenceImageUrls && params.referenceImageUrls.length > 0) {
    input.reference_image_urls = params.referenceImageUrls;
  }

  return { endpoint, input };
}

function getFalVideoEndpointMap(referenceImageCount: number): Record<string, string> {
  if (referenceImageCount === 0) return FAL_VIDEO_T2V_MAP;
  if (referenceImageCount === 1) return FAL_VIDEO_I2V_MAP;
  return FAL_VIDEO_R2V_MAP;
}

function getFalVideoMode(
  referenceImageCount: number,
): "text-to-video" | "image-to-video" | "reference-to-video" {
  if (referenceImageCount === 0) return "text-to-video";
  if (referenceImageCount === 1) return "image-to-video";
  return "reference-to-video";
}

interface FalModelConfig {
  endpoint: string; // text-to-image endpoint
  editEndpoint?: string; // edit/image-to-image endpoint
  sizeMode: "resolution-string" | "custom-dimensions" | "gpt-image-enum" | "custom-wh";
  supportsNumImages: boolean;
  defaults?: Record<string, unknown>;
}

const GPT_IMAGE_RATIO_TO_SIZE: Record<string, string> = {
  "1:1": "1024x1024",
  "3:2": "1536x1024",
  "2:3": "1024x1536",
};

export const FAL_MODEL_CONFIGS: Record<string, FalModelConfig> = {
  "nano-banana-2": {
    endpoint: "fal-ai/nano-banana-2",
    editEndpoint: "fal-ai/nano-banana-2/edit",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "nano-banana-pro": {
    endpoint: "fal-ai/nano-banana-pro",
    editEndpoint: "fal-ai/nano-banana-pro/edit",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "seedream-4.5": {
    endpoint: "fal-ai/bytedance/seedream/v4.5/text-to-image",
    editEndpoint: "fal-ai/bytedance/seedream/v4.5/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: true,
  },
  "seedream-5-lite": {
    endpoint: "fal-ai/bytedance/seedream/v5/lite/text-to-image",
    editEndpoint: "fal-ai/bytedance/seedream/v5/lite/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: true,
  },
  "flux-2-pro": {
    endpoint: "fal-ai/flux-2-pro",
    editEndpoint: "fal-ai/flux-2-pro/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    defaults: { output_format: "png" },
  },
  "gpt-image-1.5": {
    endpoint: "fal-ai/gpt-image-1.5",
    editEndpoint: "fal-ai/gpt-image-1.5/edit",
    sizeMode: "gpt-image-enum",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "gpt-image-2": {
    endpoint: "openai/gpt-image-2",
    editEndpoint: "openai/gpt-image-2/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
};

// Models whose full request building lives in @repo/generation-core (the same
// builder the Workflow runtime uses) and are therefore not duplicated here.
const FAL_ORDINARY_DELEGATED_MODELS = new Set([
  "ideogram-4.5",
  "flux-3-image",
  "nano-banana-2.1",
  "gpt-image-2.6-flare",
  "gpt-image-2.6-sunburst",
]);

export function canFalExecuteImageModel(modelId: string): boolean {
  return modelId in FAL_MODEL_CONFIGS || FAL_ORDINARY_DELEGATED_MODELS.has(modelId);
}

export function canFalExecuteVideoModel(modelId: string): boolean {
  return (
    modelId in FAL_VIDEO_T2V_MAP ||
    modelId in FAL_VIDEO_I2V_MAP ||
    modelId in FAL_VIDEO_R2V_MAP ||
    modelId in FAL_VIDEO_EDIT_MAP
  );
}

export function getFalEndpoint(modelId: string): string {
  if (FAL_ORDINARY_DELEGATED_MODELS.has(modelId)) {
    return getFalOrdinaryImageEndpoint(modelId);
  }
  const config = FAL_MODEL_CONFIGS[modelId];
  if (!config) {
    throw new Error(`Unknown fal model: ${modelId}`);
  }
  return config.endpoint;
}

export function getFalEditEndpoint(modelId: string): string {
  if (FAL_ORDINARY_DELEGATED_MODELS.has(modelId)) {
    return getFalOrdinaryImageEditEndpoint(modelId);
  }
  const config = FAL_MODEL_CONFIGS[modelId];
  if (!config) {
    throw new Error(`Unknown fal model: ${modelId}`);
  }
  if (!config.editEndpoint) {
    throw new Error(`Model ${modelId} does not support image-to-image on fal.ai`);
  }
  return config.editEndpoint;
}

export const FAL_ASPECT_RATIO_MAP: Record<string, string> = {
  "1:1": "square",
  "3:2": "landscape_4_3",
  "2:3": "portrait_4_3",
  "3:4": "portrait_4_3",
  "4:3": "landscape_4_3",
  "4:5": "portrait_4_3",
  "5:4": "landscape_4_3",
  "9:16": "portrait_16_9",
  "16:9": "landscape_16_9",
};

function getProxyEnv(): boolean {
  return Boolean(
    process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      process.env.ALL_PROXY ||
      process.env.all_proxy,
  );
}

let _proxyDispatcher: EnvHttpProxyAgent | undefined;
let _proxyDispatcherInitialized = false;

function getProxyDispatcher(): EnvHttpProxyAgent | undefined {
  if (!_proxyDispatcherInitialized) {
    _proxyDispatcherInitialized = true;
    _proxyDispatcher = getProxyEnv() ? new EnvHttpProxyAgent() : undefined;
  }
  return _proxyDispatcher;
}

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 2_000;

export function calculateDimensions(
  aspectRatio: string,
  imageSize: string,
): { width: number; height: number } {
  const baseSize = IMAGE_SIZE_PIXELS[imageSize] || 1024;
  const [wRatio, hRatio] = aspectRatio.split(":").map(Number);
  if (!wRatio || !hRatio) {
    return { width: baseSize, height: baseSize };
  }
  if (wRatio >= hRatio) {
    return { width: baseSize, height: Math.round((baseSize * hRatio) / wRatio) };
  }
  return { width: Math.round((baseSize * wRatio) / hRatio), height: baseSize };
}

export function calculateSeedreamDimensions(
  modelId: string,
  aspectRatio: string,
  imageSize: string,
): { width: number; height: number } {
  const targetsForModel = SEEDREAM_TARGET_PIXELS[modelId];
  const targetPixels = targetsForModel?.[imageSize];
  if (!targetPixels) {
    throw new Error(`No seedream target pixels for ${modelId} at ${imageSize}`);
  }

  const [wRatio, hRatio] = aspectRatio.split(":").map(Number);
  if (!wRatio || !hRatio) {
    const side = Math.round(Math.sqrt(targetPixels));
    return { width: roundEven(side), height: roundEven(side) };
  }

  const height = Math.sqrt((targetPixels * hRatio) / wRatio);
  const width = (height * wRatio) / hRatio;
  return { width: roundEven(width), height: roundEven(height) };
}

function roundEven(n: number): number {
  return 2 * Math.round(n / 2);
}

function is429Error(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes("429") || msg.includes("too many requests") || msg.includes("rate limit");
  }
  return false;
}

export async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!is429Error(error) || attempt === MAX_RETRIES) {
        throw error;
      }
      const backoff = INITIAL_BACKOFF_MS * 2 ** attempt;
      console.warn(
        `[fal.ai] ${label} hit 429, retrying in ${backoff}ms (attempt ${attempt + 1}/${MAX_RETRIES})`,
      );
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }
  throw lastError;
}

export async function downloadFalFile(url: string, label: string, signal?: AbortSignal) {
  const hasProxy = getProxyEnv();
  console.log("[fal.ai] Download request", {
    label,
    viaProxy: hasProxy,
  });

  return await undiciFetch(url, {
    signal,
    dispatcher: getProxyDispatcher(),
    headers: {
      "User-Agent": "Berryon/1.0 (+fal-download)",
      Accept: "*/*",
    },
  });
}

const retryableDownloadStatuses = new Set([408, 429, 500, 502, 503, 504]);

export async function downloadFalMedia(url: string, label: string) {
  const deadline = AbortSignal.timeout(180_000);
  for (let attempt = 1; ; attempt++) {
    deadline.throwIfAborted();
    let delay = 1000 * 2 ** (attempt - 1);
    try {
      const response = await downloadFalFile(url, label, deadline);
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      await response.body?.cancel().catch(() => {});
      const retryAfter = Number(response.headers.get("retry-after"));
      if (attempt >= 3 || !retryableDownloadStatuses.has(response.status) || retryAfter > 15) {
        throw new Error(`Failed to download fal.ai ${label}: ${response.status}`);
      }
      if (retryAfter > 0) delay = Math.max(delay, retryAfter * 1000);
    } catch (error) {
      if (!(error instanceof TypeError) || attempt >= 3 || deadline.aborted) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

export async function resolveToUrl(image: string): Promise<string> {
  const valid = mediaReferenceSchema.parse(image);
  return resolveUpstreamFalMediaUrl(valid, "image");
}
export async function resolveVideoToUrl(video: string): Promise<string> {
  const valid = mediaReferenceSchema.parse(video);
  return resolveUpstreamFalMediaUrl(valid, "video");
}

export function buildFalInput(
  modelId: string,
  prompt: string,
  aspectRatio: string,
  imageSize: string,
  numberOfImages: number,
  imageUrls?: string[],
  quality?: string,
  width?: number,
  height?: number,
  outputFormat?: "png" | "gif",
  frameCount?: number,
  frameDurationMs?: number,
): Record<string, unknown> {
  if (FAL_ORDINARY_DELEGATED_MODELS.has(modelId)) {
    return buildFalOrdinaryImageSubmission({
      model: modelId,
      prompt,
      aspectRatio,
      imageSize,
      numberOfImages,
      referenceImages: imageUrls,
      quality,
      width,
      height,
      outputFormat,
      frameCount,
      frameDurationMs,
    }).input;
  }
  const config = FAL_MODEL_CONFIGS[modelId];
  if (!config) {
    throw new Error(`Unknown fal model: ${modelId}`);
  }

  const input: Record<string, unknown> = { prompt, ...config.defaults };

  switch (config.sizeMode) {
    case "resolution-string":
      input.resolution = imageSize;
      input.aspect_ratio = aspectRatio;
      break;
    case "custom-dimensions":
      input.image_size =
        modelId in SEEDREAM_TARGET_PIXELS
          ? calculateSeedreamDimensions(modelId, aspectRatio, imageSize)
          : calculateDimensions(aspectRatio, imageSize);
      break;
    case "gpt-image-enum":
      input.image_size = GPT_IMAGE_RATIO_TO_SIZE[aspectRatio] ?? "1024x1024";
      if (quality) input.quality = quality;
      break;
    case "custom-wh":
      input.image_size =
        aspectRatio === "auto" ? "auto" : { width: width ?? 1024, height: height ?? 1024 };
      if (quality) input.quality = quality;
      break;
  }

  if (config.supportsNumImages) {
    input.num_images = numberOfImages;
  }

  if (imageUrls && imageUrls.length > 0) {
    input.image_urls = imageUrls;
  }

  return input;
}
