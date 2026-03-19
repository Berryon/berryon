/**
 * fal.ai Image Generation Service
 * Wraps @fal-ai/client for models hosted on fal.ai (SeedDream, Flux, etc.)
 */

import { fal } from "@fal-ai/client";
import { EnvHttpProxyAgent, fetch as undiciFetch } from "undici";
import { validateEnv } from "../env";
import type {
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoParams,
  GenerateVideoResult,
  InpaintImageParams,
} from "./gemini-ai";

// Map our video model IDs to fal.ai video endpoint IDs
// Kling v3 Pro: https://fal.ai/models/fal-ai/kling-video/v3/pro/text-to-video/llms.txt
// SeedDance v1.5 Pro: https://fal.ai/models/fal-ai/bytedance/seedance/v1.5/pro/text-to-video/llms.txt
const FAL_VIDEO_T2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/text-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/text-to-video",
};

// Kling v3 Pro: https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/llms.txt
// SeedDance v1.5 Pro: https://fal.ai/models/fal-ai/bytedance/seedance/v1.5/pro/image-to-video/llms.txt
const FAL_VIDEO_I2V_MAP: Record<string, string> = {
  "kling-v3-pro": "fal-ai/kling-video/v3/pro/image-to-video",
  "seedance-v1.5-pro": "fal-ai/bytedance/seedance/v1.5/pro/image-to-video",
};

// Map our model IDs to fal.ai text-to-image endpoint IDs
// Nano Banana 2: https://fal.ai/models/fal-ai/nano-banana-2/llms.txt
// SeedDream 4.5: https://fal.ai/models/fal-ai/bytedance/seedream/v4.5/text-to-image/llms.txt
const FAL_MODEL_MAP: Record<string, string> = {
  "nano-banana-2": "fal-ai/nano-banana-2",
  "seedream-4.5": "fal-ai/bytedance/seedream/v4.5/text-to-image",
};

// Map our model IDs to fal.ai image-to-image (edit) endpoint IDs
const FAL_EDIT_MODEL_MAP: Record<string, string> = {
  "nano-banana-2": "fal-ai/nano-banana-2/edit",
  "seedream-4.5": "fal-ai/bytedance/seedream/v4.5/edit",
};

// Map our aspect ratios to fal.ai image_size presets
const FAL_ASPECT_RATIO_MAP: Record<string, string> = {
  "1:1": "square",
  "3:2": "landscape_4_3", // closest fal.ai preset
  "2:3": "portrait_4_3",
  "3:4": "portrait_4_3",
  "4:3": "landscape_4_3",
  "4:5": "portrait_4_3",
  "5:4": "landscape_4_3",
  "9:16": "portrait_16_9",
  "16:9": "landscape_16_9",
};

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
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

function calculateDimensions(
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

// Retry with exponential backoff for 429 errors
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 2_000;

function is429Error(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes("429") || msg.includes("too many requests") || msg.includes("rate limit");
  }
  return false;
}

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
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

async function downloadFalFile(url: string, label: string): Promise<Response> {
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

/**
 * Resolve an image string to a URL suitable for fal.ai image_urls.
 * HTTP(S) URLs are passed through directly.
 * Data URLs / raw base64 are uploaded to fal temporary storage.
 */
async function resolveToUrl(image: string): Promise<string> {
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }

  // data URL or raw base64 → upload to fal temporary storage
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

let falInitialized = false;
function ensureFalInitialized(): void {
  if (falInitialized) return;
  const env = validateEnv();
  if (!env.FAL_KEY) {
    throw new Error("fal.ai not configured. Please set FAL_KEY environment variable.");
  }
  fal.config({ credentials: env.FAL_KEY });
  falInitialized = true;
  console.log("[fal.ai] Client initialized");
}

export function isFalConfigured(): boolean {
  const env = validateEnv();
  return !!env.FAL_KEY;
}

/**
 * Build model-specific fal.ai input params.
 * - nano-banana-2: uses `aspect_ratio` (e.g. "1:1") and `resolution` (e.g. "1K")
 * - seedream-4.5: uses `image_size` presets (e.g. "square", "landscape_16_9")
 */
function buildFalInput(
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
  } else {
    // SeedDream and other models use image_size presets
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

const GENERATE_TIMEOUT_MS = 120_000;

export async function generateFalImages(
  params: GenerateImageParams,
): Promise<GenerateMultipleImagesResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "nano-banana-2";
  const falModelId = FAL_MODEL_MAP[modelId];
  if (!falModelId) {
    throw new Error(`Model ${modelId} is not supported by fal.ai provider`);
  }

  const aspectRatio = params.aspectRatio || "1:1";
  const imageSize = params.imageSize || "1K";
  const numberOfImages = params.numberOfImages || 1;
  const dimensions = calculateDimensions(aspectRatio, imageSize);
  const hasReferenceImages = params.referenceImages && params.referenceImages.length > 0;

  // Determine endpoint: edit (image-to-image) or text-to-image
  let endpoint = falModelId;
  let imageUrls: string[] | undefined;

  if (hasReferenceImages) {
    const editEndpoint = FAL_EDIT_MODEL_MAP[modelId];
    if (!editEndpoint) {
      throw new Error(`Model ${modelId} does not support image-to-image on fal.ai`);
    }
    endpoint = editEndpoint;
    imageUrls = await Promise.all(params.referenceImages!.map(resolveToUrl));
  }

  console.log("[fal.ai] Starting image generation", {
    model: modelId,
    falModel: endpoint,
    mode: hasReferenceImages ? "image-to-image" : "text-to-image",
    aspectRatio,
    imageSize,
    numberOfImages,
    referenceImageCount: imageUrls?.length ?? 0,
  });

  // Build model-specific input params
  const input = buildFalInput(
    modelId,
    params.prompt,
    aspectRatio,
    imageSize,
    numberOfImages,
    imageUrls,
  );

  const result = await withRetry(
    () =>
      fal.subscribe(endpoint, {
        input,
        timeout: GENERATE_TIMEOUT_MS,
      }),
    `generateImage(${modelId})`,
  );

  const data = result.data as {
    images: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
  };

  // Download images as Buffers to match GenerateImageResult format
  const images: GenerateImageResult[] = [];
  for (const [index, img] of data.images.entries()) {
    console.log("[fal.ai] Downloading generated image", {
      model: modelId,
      index,
      url: img.url,
      width: img.width,
      height: img.height,
      contentType: img.content_type,
    });

    const response = await downloadFalFile(img.url, `image:${modelId}:${index}`);
    if (!response.ok) {
      let responseSnippet = "";
      try {
        responseSnippet = (await response.text()).slice(0, 500);
      } catch {
        responseSnippet = "(failed to read response body)";
      }

      console.error("[fal.ai] Generated image download failed", {
        model: modelId,
        index,
        url: img.url,
        status: response.status,
        statusText: response.statusText,
        responseSnippet,
      });
      throw new Error(`Failed to download fal.ai image: ${response.status}`);
    }

    console.log("[fal.ai] Generated image download succeeded", {
      model: modelId,
      index,
      url: img.url,
      status: response.status,
      contentType: response.headers.get("content-type"),
      contentLength: response.headers.get("content-length"),
    });

    const buffer = Buffer.from(await response.arrayBuffer());

    images.push({
      imageData: buffer,
      width: img.width || dimensions.width,
      height: img.height || dimensions.height,
      mimeType: img.content_type || "image/png",
      durationMs: Date.now() - startTime,
    });
  }

  const totalDurationMs = Date.now() - startTime;
  console.log("[fal.ai] Image generation complete", {
    model: modelId,
    totalDurationMs,
    imageCount: images.length,
  });

  return { images, totalDurationMs };
}

const FAL_INPAINT_MODEL = "fal-ai/nano-banana-2/edit";
const INPAINT_TIMEOUT_MS = 120_000;

export async function inpaintFalImage(params: InpaintImageParams): Promise<GenerateImageResult> {
  ensureFalInitialized();

  const startTime = Date.now();

  // Upload image and mask to fal temporary storage if they are base64/data URLs
  const [imageUrl, maskUrl] = await Promise.all([
    resolveToUrl(params.imageData),
    resolveToUrl(params.maskData),
  ]);

  // Nano Banana 2 Edit has no mask parameter, but it's multimodal (Gemini).
  // Pass both images and instruct it that the second image is a mask.
  const inpaintPrompt =
    `The first image is the original. The second image is a mask where white areas indicate the region to edit. ` +
    `Edit ONLY the masked (white) region in the original image: ${params.prompt}. ` +
    `Keep everything outside the masked region exactly the same.`;

  console.log("[fal.ai] Starting inpainting", {
    model: FAL_INPAINT_MODEL,
    imageUrl: imageUrl.slice(0, 80),
    maskUrl: maskUrl.slice(0, 80),
  });

  const result = await withRetry(
    () =>
      fal.subscribe(FAL_INPAINT_MODEL, {
        input: {
          prompt: inpaintPrompt,
          image_urls: [imageUrl, maskUrl],
          aspect_ratio: "auto",
          output_format: "png",
        },
        timeout: INPAINT_TIMEOUT_MS,
      }),
    "inpaint",
  );

  const data = result.data as {
    images: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
  };

  if (!data.images || data.images.length === 0) {
    throw new Error("No inpainted image returned from fal.ai");
  }

  const img = data.images[0];
  const response = await downloadFalFile(img.url, "inpaint");
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai inpainted image: ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log("[fal.ai] Inpainting complete", { durationMs, imageSizeBytes: buffer.length });

  return {
    imageData: buffer,
    width: img.width || 1024,
    height: img.height || 1024,
    mimeType: img.content_type || "image/png",
    durationMs,
  };
}

// ---------------------------------------------------------------------------
// Video Generation
// ---------------------------------------------------------------------------

const VIDEO_GENERATE_TIMEOUT_MS = 600_000; // 10 minutes

export async function generateFalVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "kling-v3-pro";
  const hasReferenceImage = !!params.referenceImage;

  // Pick the right endpoint (text-to-video vs image-to-video)
  const endpointMap = hasReferenceImage ? FAL_VIDEO_I2V_MAP : FAL_VIDEO_T2V_MAP;
  const falEndpoint = endpointMap[modelId];
  if (!falEndpoint) {
    throw new Error(`Video model ${modelId} is not supported by fal.ai provider`);
  }

  // Build fal.ai input — duration is a string enum on fal.ai
  const input: Record<string, unknown> = {
    prompt: params.prompt,
    duration: String(params.duration || 5),
    aspect_ratio: params.aspectRatio || "16:9",
  };

  // Add reference image for image-to-video (param name varies by model)
  if (hasReferenceImage) {
    const imageUrl = await resolveToUrl(params.referenceImage!);
    if (modelId === "seedance-v1.5-pro") {
      input.image_url = imageUrl;
    } else {
      input.start_image_url = imageUrl;
    }
  }

  console.log("[fal.ai] Starting video generation", {
    model: modelId,
    falEndpoint,
    mode: hasReferenceImage ? "image-to-video" : "text-to-video",
    duration: input.duration,
    aspectRatio: input.aspect_ratio,
  });

  const result = await withRetry(
    () =>
      fal.subscribe(falEndpoint, {
        input,
        timeout: VIDEO_GENERATE_TIMEOUT_MS,
        logs: true,
        onQueueUpdate: (update) => {
          if (update.status === "IN_PROGRESS") {
            for (const log of update.logs || []) {
              console.log(`[fal.ai] ${modelId}:`, log.message);
            }
          }
        },
      }),
    `generateVideo(${modelId})`,
  );

  const data = result.data as {
    video: { url: string; content_type?: string; file_size?: number };
  };

  if (!data.video?.url) {
    throw new Error("No video returned from fal.ai");
  }

  // Download video as Buffer (same pattern as image generation)
  const response = await downloadFalFile(data.video.url, `video:${modelId}`);
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai video: ${response.status}`);
  }
  const videoData = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log("[fal.ai] Video generation complete", {
    model: modelId,
    durationMs,
    videoSizeBytes: videoData.length,
  });

  return {
    videoData,
    mimeType: data.video.content_type || "video/mp4",
    durationMs,
  };
}
