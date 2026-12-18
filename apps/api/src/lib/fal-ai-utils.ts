import {
  buildFalOrdinaryImageSubmission,
  FAL_ORDINARY_IMAGE_MODEL_CONFIGS,
  type FalOrdinaryImageRequest,
} from "@repo/generation-core";
import { MUSE_VIDEO_2_MODEL_ID, mediaReferenceSchema } from "@repo/shared";
import { EnvHttpProxyAgent, fetch as undiciFetch } from "undici";
import { resolveUpstreamFalMediaUrl } from "./resolve-upstream-media-url";

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
  "3K": 3072,
  "4K": 4096,
  "8K": 8192,
};

export {
  FAL_ORDINARY_IMAGE_MODEL_CONFIGS as FAL_MODEL_CONFIGS,
  getFalOrdinaryImageEditEndpoint as getFalEditEndpoint,
  getFalOrdinaryImageEndpoint as getFalEndpoint,
} from "@repo/generation-core";
export {
  buildFalVideoEditRequest,
  buildFalVideoRequest,
  canFalExecuteVideoModel,
  FAL_VIDEO_EDIT_MAP,
  FAL_VIDEO_I2V_MAP,
  FAL_VIDEO_R2V_MAP,
  FAL_VIDEO_T2V_MAP,
} from "./fal-video-request";

export function canFalExecuteImageModel(modelId: string): boolean {
  return Object.hasOwn(FAL_ORDINARY_IMAGE_MODEL_CONFIGS, modelId);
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
export async function resolveAudioToUrl(audio: string, model?: string): Promise<string> {
  return resolveUpstreamFalMediaUrl(
    mediaReferenceSchema.parse(audio),
    model === MUSE_VIDEO_2_MODEL_ID ? "muse-audio" : "audio",
  );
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
  options?: Pick<
    FalOrdinaryImageRequest,
    "negativePrompt" | "background" | "editableSvg" | "longImage"
  >,
): Record<string, unknown> {
  return buildFalOrdinaryImageSubmission({
    ...options,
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
