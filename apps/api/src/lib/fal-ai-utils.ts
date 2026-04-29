import { fal } from "@fal-ai/client";
import { DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION } from "@repo/shared";
import { EnvHttpProxyAgent, fetch as undiciFetch } from "undici";

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
  "3K": 3072,
};

// Seedream models require total pixels within specific ranges. We target a
// safe interior point per size to ensure any supported aspect ratio lands
// within bounds after dimension calculation.
//
// seedream-4.5: total pixels 2560*1440=3,686,400 ~ 4096*4096=16,777,216
// seedream-5-lite: total pixels 2560*1440=3,686,400 ~ 3072*3072=9,437,184
//
// For a given target total pixels P and aspect ratio w:h, the dimensions are:
//   height = sqrt(P * h / w), width = height * w / h
const SEEDREAM_TARGET_PIXELS: Record<string, Record<string, number>> = {
  "seedream-4.5": {
    "2K": 5_600_000, // ~ mid-range, safe for all supported ratios
  },
  "seedream-5-lite": {
    "2K": 4_500_000, // ~ low end of allowed range (lower bound 3.7M)
    "3K": 8_500_000, // ~ high end of allowed range (upper bound 9.4M)
  },
};

export const FAL_VIDEO_T2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/text-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/text-to-video",
  "happy-horse": "alibaba/happy-horse/text-to-video",
};

export const FAL_VIDEO_I2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/image-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/image-to-video",
  "happy-horse": "alibaba/happy-horse/image-to-video",
};

export const FAL_VIDEO_R2V_MAP: Record<string, string> = {
  "happy-horse": "alibaba/happy-horse/reference-to-video",
};

export const FAL_VIDEO_EDIT_MAP: Record<string, string> = {
  "happy-horse": "alibaba/happy-horse/video-edit",
};

const VIDEO_EXTENSION_BY_MIME: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-matroska": "mkv",
  "video/x-msvideo": "avi",
};

export function buildFalVideoRequest(params: {
  prompt: string;
  model?: string;
  duration?: number;
  aspectRatio?: string;
  referenceImageUrls?: string[];
  referenceImageUrl?: string; // Backward-compatible alias for single-reference callers.
  resolution?: "720p" | "1080p";
}): {
  endpoint: string;
  mode: "text-to-video" | "image-to-video" | "reference-to-video";
  input: Record<string, unknown>;
} {
  const modelId = params.model || "kling-v3-pro";
  const referenceImageUrls =
    params.referenceImageUrls ?? (params.referenceImageUrl ? [params.referenceImageUrl] : []);
  const referenceImageCount = referenceImageUrls.length;
  const endpointMap = getFalVideoEndpointMap(referenceImageCount);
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

  if (modelId === "happy-horse") {
    input.resolution = params.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
  }

  if (referenceImageCount === 1) {
    const referenceImageUrl = referenceImageUrls[0];
    if (modelId === "seedance-v1.5-pro" || modelId === "happy-horse") {
      input.image_url = referenceImageUrl;
    } else {
      input.start_image_url = referenceImageUrl;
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
  resolution?: "720p" | "1080p";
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

// ---------------------------------------------------------------------------
// Config-driven fal model definitions
// ---------------------------------------------------------------------------

interface FalModelConfig {
  endpoint: string; // text-to-image endpoint
  editEndpoint?: string; // edit/image-to-image endpoint
  sizeMode: "resolution-string" | "custom-dimensions" | "gpt-image-enum" | "custom-wh";
  supportsNumImages: boolean;
  defaults?: Record<string, unknown>;
}

// gpt-image-1.5 uses a fixed enum for image_size. Our data model treats these
// 3 fal sizes as aspect ratios (see spec), so we map at the adapter boundary.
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

export function getFalEndpoint(modelId: string): string {
  const config = FAL_MODEL_CONFIGS[modelId];
  if (!config) {
    throw new Error(`Unknown fal model: ${modelId}`);
  }
  return config.endpoint;
}

export function getFalEditEndpoint(modelId: string): string {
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

// Lazy proxy detection — env vars may not be loaded when this module is first imported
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

// Cache dispatcher after first use (created lazily to respect env load order)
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

/**
 * Compute seedream dimensions for a target total-pixel count.
 * Given aspect ratio w:h and target P, solves width*height=P with width/height=w/h:
 *   height = sqrt(P * h / w), width = height * w / h
 * Both dimensions are rounded to the nearest even integer (fal.ai prefers even sizes).
 */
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

export async function downloadFalFile(url: string, label: string) {
  const hasProxy = getProxyEnv();
  console.log("[fal.ai] Download request", {
    label,
    url,
    viaProxy: hasProxy,
  });

  return await undiciFetch(url, {
    dispatcher: getProxyDispatcher(),
    headers: {
      "User-Agent": "Berryon/1.0 (+fal-download)",
      Accept: "*/*",
    },
  });
}

export async function resolveToUrl(image: string): Promise<string> {
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }

  let buffer: Buffer;
  let mimeType = "image/png";
  if (image.startsWith("data:")) {
    const commaIndex = image.indexOf(",");
    const meta = image.slice(0, commaIndex);
    const mimeMatch = meta.match(/data:([^;]+)/);
    if (mimeMatch) mimeType = mimeMatch[1];
    buffer = Buffer.from(image.slice(commaIndex + 1), "base64");
  } else {
    buffer = Buffer.from(image, "base64");
  }

  const ext = mimeType.split("/")[1] || "png";
  const uint8 = new Uint8Array(buffer);
  const file = new File([uint8], `image.${ext}`, { type: mimeType });
  return await fal.storage.upload(file);
}

export async function resolveVideoToUrl(video: string): Promise<string> {
  if (video.startsWith("http://") || video.startsWith("https://")) {
    return video;
  }

  let buffer: Buffer;
  let mimeType = "video/mp4";
  let ext = "mp4";
  if (video.startsWith("data:")) {
    const commaIndex = video.indexOf(",");
    if (commaIndex === -1 || commaIndex === video.length - 1) {
      throw new Error("Invalid video data URL");
    }

    const meta = video.slice(0, commaIndex);
    if (!meta.includes(";base64")) {
      throw new Error("Invalid video data URL");
    }

    const mimeMatch = meta.match(/data:([^;]+)/);
    if (mimeMatch) mimeType = mimeMatch[1];
    ext = getVideoExtensionForMime(mimeType);
    buffer = decodeBase64VideoPayload(video.slice(commaIndex + 1));
  } else {
    buffer = decodeBase64VideoPayload(video);
  }

  const uint8 = new Uint8Array(buffer);
  const file = new File([uint8], `video.${ext}`, { type: mimeType });
  return await fal.storage.upload(file);
}

function getVideoExtensionForMime(mimeType: string): string {
  if (!mimeType.startsWith("video/")) {
    throw new Error(`Unsupported video MIME type: ${mimeType}`);
  }
  return VIDEO_EXTENSION_BY_MIME[mimeType] ?? mimeType.slice("video/".length).replace(/^x-/, "");
}

function decodeBase64VideoPayload(payload: string): Buffer {
  const normalized = payload.replace(/\s/g, "");
  if (!normalized || normalized.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new Error("Invalid video base64 data");
  }
  return Buffer.from(normalized, "base64");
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
): Record<string, unknown> {
  const config = FAL_MODEL_CONFIGS[modelId];
  if (!config) {
    throw new Error(`Unknown fal model: ${modelId}`);
  }

  const input: Record<string, unknown> = { prompt, ...config.defaults };

  // Size parameters depend on the model's sizeMode
  switch (config.sizeMode) {
    case "resolution-string":
      input.resolution = imageSize;
      input.aspect_ratio = aspectRatio;
      break;
    case "custom-dimensions":
      // Seedream models require tight pixel-range constraints. Use a dedicated
      // calculator that targets safe pixel counts per size. All other models
      // use the generic baseSize calculator.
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
      input.image_size = { width: width ?? 1024, height: height ?? 1024 };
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
