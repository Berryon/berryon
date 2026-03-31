import { fal } from "@fal-ai/client";
import { EnvHttpProxyAgent, fetch as undiciFetch } from "undici";

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
};

export const FAL_VIDEO_T2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/text-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/text-to-video",
};

export const FAL_VIDEO_I2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/image-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/image-to-video",
};

export const FAL_MODEL_MAP: Record<string, string> = {
  "nano-banana-2": "fal-ai/nano-banana-2",
  "seedream-4.5": "fal-ai/bytedance/seedream/v4.5/text-to-image",
  "seedream-5-lite": "fal-ai/bytedance/seedream/v5/lite/text-to-image",
  "flux-2-pro": "fal-ai/flux-2-pro",
};

export const FAL_EDIT_MODEL_MAP: Record<string, string> = {
  "nano-banana-2": "fal-ai/nano-banana-2/edit",
  "seedream-4.5": "fal-ai/bytedance/seedream/v4.5/edit",
  "seedream-5-lite": "fal-ai/bytedance/seedream/v5/lite/edit",
  "flux-2-pro": "fal-ai/flux-2-pro/edit",
};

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

const hasProxyEnv = Boolean(
  process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    process.env.ALL_PROXY ||
    process.env.all_proxy,
);

const proxyDispatcher = hasProxyEnv ? new EnvHttpProxyAgent() : undefined;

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
  console.log("[fal.ai] Download request", {
    label,
    url,
    viaProxy: hasProxyEnv,
  });

  return await undiciFetch(url, {
    dispatcher: proxyDispatcher,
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

export function buildFalInput(
  modelId: string,
  prompt: string,
  aspectRatio: string,
  imageSize: string,
  numberOfImages: number,
  imageUrls?: string[],
): Record<string, unknown> {
  const base: Record<string, unknown> = {};

  if (modelId === "nano-banana-2") {
    Object.assign(base, {
      prompt,
      aspect_ratio: aspectRatio,
      resolution: imageSize,
      num_images: numberOfImages,
      output_format: "png",
    });
  } else if (modelId === "flux-2-pro") {
    const falImageSize = FAL_ASPECT_RATIO_MAP[aspectRatio] || "square";
    Object.assign(base, {
      prompt,
      image_size: falImageSize,
      output_format: "png",
    });
  } else {
    const falImageSize = FAL_ASPECT_RATIO_MAP[aspectRatio] || "square";
    Object.assign(base, {
      prompt,
      image_size: falImageSize,
      num_images: numberOfImages,
    });
  }

  if (imageUrls && imageUrls.length > 0) {
    base.image_urls = imageUrls;
  }

  return base;
}
